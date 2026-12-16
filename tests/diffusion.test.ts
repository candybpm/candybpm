/**
 * Confirmation de l'ADR « export BPMN de diffusion » (D2). Le fichier exporté :
 * - est valide contre les schémas XSD de BPMN 2.0 publiés par l'OMG (copie livrée par
 *   bpmn-moddle), vérifiés par xmllint ;
 * - est relu par `bpmn-moddle`, le métamodèle de bpmn.io, sans un seul avertissement :
 *   c'est lui qui voit les références non résolues, que le XSD laisse passer ;
 * - a des identifiants uniques dans tout le fichier, de la forme exigée par XML.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { BpmnModdle } from 'bpmn-moddle';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ajouterProcessus, atelierVide, creerActivite, creerAppel, creerAttente, type Atelier } from '@atelier/domaine';
import { echapperMarkdown, echapperXml, exporterEnBpmn, exporterEnProcedure, processusDiffuses } from '@atelier/projections';
import { recitsAuHasard } from './appui/hasard';
import { atelierExemple, compteur, processusAvec } from './appui/recits';

const relire = async (xml: string) => {
  const { rootElement, warnings } = await new BpmnModdle().fromXML(xml);
  return { racine: rootElement as unknown as { rootElements: { $type: string; id: string; flowElements?: { $type: string; id: string }[] }[] }, warnings };
};

const XSD = join(dirname(createRequire(import.meta.url).resolve('bpmn-moddle/package.json')), 'resources/bpmn/xsd/BPMN20.xsd');

/** Rend le diagnostic de xmllint, vide si le fichier est conforme aux schémas. */
const contreLesSchemas = (xml: string): string => {
  try {
    execFileSync('xmllint', ['--noout', '--schema', XSD, '-'], { input: xml, stdio: ['pipe', 'pipe', 'pipe'] });
    return '';
  } catch (e) {
    const erreur = e as { code?: string; stderr?: Buffer };
    if (erreur.code === 'ENOENT') throw new Error('xmllint est introuvable : installer libxml2-utils (la CI le fait).');
    return String(erreur.stderr);
  }
};

const identifiants = (xml: string): string[] => [...xml.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1] as string);

/** NCName : ce qu'XML accepte comme identifiant (ni chiffre en tête, ni deux-points). */
const NCNAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

const verifierLeFichier = async (xml: string) => {
  const { warnings } = await relire(xml);
  expect(warnings.map((w) => w.message)).toEqual([]);
  const ids = identifiants(xml);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) expect(id).toMatch(NCNAME);
};

describe('export BPMN de diffusion', () => {
  it('un récit avec appel donne un fichier valide, processus appelés inclus', async () => {
    const { atelier, accueil, achat } = atelierExemple();
    const xml = exporterEnBpmn(atelier, accueil.id) as string;
    await verifierLeFichier(xml);
    const { racine } = await relire(xml);
    const processus = racine.rootElements.filter((e) => e.$type === 'bpmn:Process');
    expect(processus).toHaveLength(2);
    expect(xml).toContain(`name="${echapperXml(achat.nom)}"`);
    // L'appel désigne le second processus du fichier.
    expect(xml).toMatch(new RegExp(`<bpmn:callActivity id="Element_[^"]+" name="Commander auprès d’un fournisseur" calledElement="Processus_${achat.id}">`));
    // Les activités racontées sont de simples tâches ; l'attente d'une date, un événement minuterie.
    const genres = new Set(processus.flatMap((p) => p.flowElements ?? []).map((e) => e.$type));
    expect(genres).toEqual(
      new Set([
        'bpmn:StartEvent', 'bpmn:EndEvent', 'bpmn:Task', 'bpmn:CallActivity', 'bpmn:IntermediateCatchEvent',
        'bpmn:ExclusiveGateway', 'bpmn:ParallelGateway', 'bpmn:SequenceFlow',
      ]),
    );
    expect(xml).toContain('<bpmn:timerEventDefinition');
  });

  it('est conforme aux schémas XSD de BPMN 2.0, qui refusent un attribut étranger', () => {
    const { atelier, accueil } = atelierExemple();
    const xml = exporterEnBpmn(atelier, accueil.id) as string;
    expect(contreLesSchemas(xml)).toBe('');
    expect(contreLesSchemas(xml.replace('<bpmn:task ', '<bpmn:task etranger="1" '))).toMatch(/not allowed/);
  });

  it('propriété : tout récit tiré au hasard est conforme aux schémas XSD', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        const r = ajouterProcessus(atelierVide(), processus);
        fc.pre(r.ok);
        if (r.ok) expect(contreLesSchemas(exporterEnBpmn(r.valeur, processus.id) as string)).toBe('');
      }),
      { seed: 20261212, numRuns: 40 },
    );
  }, 60_000);

  it('chaque élément du flux a sa forme dans le diagramme, chaque acteur son couloir', async () => {
    const { atelier, accueil } = atelierExemple();
    const xml = exporterEnBpmn(atelier, accueil.id) as string;
    const elements = [...xml.matchAll(/<bpmn:(?:task|callActivity|startEvent|endEvent|intermediateCatchEvent|exclusiveGateway|parallelGateway|sequenceFlow|lane|participant) id="([^"]+)"/g)].map((m) => m[1]);
    for (const id of elements) expect(xml).toContain(`bpmnElement="${id}"`);
    for (const acteur of ['Chargé RH', 'Manager', 'Service informatique', 'Acheteur', 'Responsable achats'])
      expect(xml).toMatch(new RegExp(`<bpmn:lane id="Couloir_proc-\\d+_\\d" name="${acteur}">`));
  });

  it('un processus appelé deux fois, ou par un appelé, n’est écrit qu’une fois', () => {
    const gen = compteur();
    const feuille = processusAvec(gen, [creerActivite(gen, 'A', 'Faire')], { nom: 'Feuille' });
    const milieu = processusAvec(gen, [creerAppel(gen, 'B', feuille.id)], { nom: 'Milieu' });
    const tete = processusAvec(gen, [creerAppel(gen, 'C', milieu.id), creerAppel(gen, 'C', feuille.id)], { nom: 'Tête' });
    let atelier: Atelier = atelierVide();
    for (const p of [feuille, milieu, tete]) {
      const r = ajouterProcessus(atelier, p);
      if (r.ok) atelier = r.valeur;
    }
    expect(processusDiffuses(atelier, tete.id).map((p) => p.nom)).toEqual(['Tête', 'Milieu', 'Feuille']);
    expect(exporterEnBpmn(atelier, tete.id)?.match(/<bpmn:process /g)).toHaveLength(3);
  });

  it('un appel non choisi reste un appel, sans processus désigné ; un processus inconnu ne donne rien', async () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerAppel(gen, 'A')], { nom: '' });
    const r = ajouterProcessus(atelierVide(), p);
    const atelier = r.ok ? r.valeur : atelierVide();
    const xml = exporterEnBpmn(atelier, p.id, 'en') as string;
    await verifierLeFichier(xml);
    expect(xml).toContain('name="Process to be chosen"');
    expect(xml).not.toContain('calledElement');
    expect(xml).toContain('name="Untitled process"');
    expect(exporterEnBpmn(atelier, 'absent')).toBeNull();
    expect(exporterEnProcedure(atelier, 'absent')).toBeNull();
  });

  it('le texte du narrateur ne peut pas casser le fichier', async () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerActivite(gen, '<Chef & "adjoint">', 'Signer l’acte \u0007 <b>vite</b>')], {
      nom: 'R&D <test>',
    });
    const r = ajouterProcessus(atelierVide(), p);
    const xml = exporterEnBpmn(r.ok ? r.valeur : atelierVide(), p.id) as string;
    await verifierLeFichier(xml);
    expect(xml).toContain('name="R&amp;D &lt;test&gt;"');
    expect(xml).toContain('name="&lt;Chef &amp; &quot;adjoint&quot;&gt;"');
    expect(xml).not.toContain('\u0007');
  });

  it('propriété : tout récit, même inachevé, donne un fichier valide aux identifiants uniques', async () => {
    await fc.assert(
      fc.asyncProperty(recitsAuHasard, async (processus) => {
        const r = ajouterProcessus(atelierVide(), processus);
        fc.pre(r.ok);
        if (r.ok) await verifierLeFichier(exporterEnBpmn(r.valeur, processus.id) as string);
      }),
      { seed: 20261212, numRuns: 150 },
    );
  }, 60_000);
});

describe('procédure rédigée', () => {
  it('suit le récit, avec ses chemins et les processus appelés', () => {
    const { atelier, accueil } = atelierExemple();
    const texte = exporterEnProcedure(atelier, accueil.id) as string;
    expect(texte).toContain('# Accueillir un nouveau collaborateur');
    expect(texte).toContain('1. **Chargé RH** : Créer le dossier du collaborateur.');
    expect(texte).toContain('2. En même temps :');
    expect(texte).toContain('**Manager** lance le processus « Commander auprès d’un fournisseur » (décrit plus bas)');
    expect(texte).toContain('**Manager** attend une date ou un délai : Jour d’arrivée.');
    expect(texte).toContain('- Si la réponse est « Non » :');
    expect(texte).toContain('→ le processus se termine : Contrat rompu.');
    expect(texte).toContain('On reprend la suite.');
    expect(texte).toContain('\n---\n\n# Processus appelé : Commander auprès d’un fournisseur');
  });

  it('existe en anglais, et dit ce qui reste à préciser', () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerActivite(gen, '', ''), creerAppel(gen, 'Clerk')], { nom: '', service: '' });
    const r = ajouterProcessus(atelierVide(), p);
    const texte = exporterEnProcedure(r.ok ? r.valeur : atelierVide(), p.id, 'en') as string;
    expect(texte).toContain('# Untitled process');
    expect(texte).toContain('- **Responsible department**: _to be specified_');
    expect(texte).toContain('1. **_to be specified_**: _to be specified_.');
    expect(texte).toContain('2. **Clerk** starts another process, still to be chosen.');
    const vide = processusAvec(gen, [], { nom: 'Rien' });
    const r2 = ajouterProcessus(atelierVide(), vide);
    expect(exporterEnProcedure(r2.ok ? r2.valeur : atelierVide(), vide.id, 'en')).toContain('No step has been told yet.');
  });

  it('dit chaque sorte d’étape dans les deux langues', () => {
    const { atelier, accueil } = atelierExemple();
    const anglais = exporterEnProcedure(atelier, accueil.id, 'en') as string;
    for (const phrase of [
      '- **It all starts when**: Demande reçue',
      '2. At the same time:',
      '- Path 2:',
      '**Manager** starts the process “Commander auprès d’un fournisseur” (described below).',
      'Once all these paths are done, carry on with what follows.',
      '**Manager** waits for a date or a delay: Jour d’arrivée.',
      '**Manager** asks: La période d’essai est-elle concluante ?',
      '- If the answer is “Oui”:',
      '  Carry on with what follows.',
      '→ the process ends: Contrat rompu.',
      '# Called process: Commander auprès d’un fournisseur',
      'End: Demande traitée.',
    ])
      expect(anglais).toContain(phrase);

    const gen = compteur();
    const p = processusAvec(gen, [creerAttente(gen, 'Juriste', 'Avis du notaire', 'message'), creerAppel(gen, '')]);
    const r = ajouterProcessus(atelierVide(), p);
    const francais = exporterEnProcedure(r.ok ? r.valeur : atelierVide(), p.id) as string;
    expect(francais).toContain('1. **Juriste** attend une réponse\u00A0: Avis du notaire.');
    expect(francais).toContain('2. **Juriste** lance un autre processus, encore à choisir.');
    expect(exporterEnProcedure(r.ok ? r.valeur : atelierVide(), p.id, 'en')).toContain('1. **Juriste** waits for an answer: Avis du notaire.');
  });

  it('le texte du narrateur ne devient pas de la mise en forme', () => {
    expect(echapperMarkdown('*gras* _x_ [lien](y) # titre')).toBe('\\*gras\\* \\_x\\_ \\[lien\\](y) \\# titre');
  });
});
