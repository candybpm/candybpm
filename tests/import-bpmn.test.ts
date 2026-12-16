/**
 * Confirmation de l'ADR « import BPMN de reprise ». Un fichier exporté par l'atelier se relit sans aucune remarque, et
 * le récit relu s'exporte à l'identique ; un fichier d'un autre outil, « bien rangé », se relit avec un rapport de ce
 * qui a été approché ou laissé de côté ; un schéma emmêlé est refusé, avec sa raison.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ajouterDesProcessus, ajouterProcessus, atelierVide, creerCheminDeDecision, creerDecision, creerReprise, PROFONDEUR_MAX_DU_RECIT, profondeurDuRecit, reconnaitreAtelier, verifierBonneFormation, type Atelier, type Processus } from '@atelier/domaine';
import { descendants, enfantsNommes, exporterEnBpmn, importerBpmn, lireXml, type ElementXml } from '@atelier/projections';
import { recitsAuHasard } from './appui/hasard';
import { sansIdentifiants } from './appui/bpmn';
import { atelierExemple, compteur, processusAvec } from './appui/recits';

/** Range tous les processus relus dans un atelier vide. */
const ranger = (processus: readonly Processus[]): Atelier => {
  let atelier = atelierVide();
  for (const p of processus) {
    const r = ajouterProcessus(atelier, p);
    if (!r.ok) throw new Error(`rangement refusé : ${JSON.stringify(r)}`);
    atelier = r.valeur;
  }
  return atelier;
};

/**
 * Ce que dit un fichier, sans ses identifiants ni sa mise en page : pour chaque processus, chaque flèche décrite par ce
 * qu'elle relie (genre, nom, couloir, ce que porte l'événement, ce qui est dessiné replié), et chaque élément. Deux
 * récits qui ne diffèrent que par l'endroit où l'on range une étape après un choix disent la même chose. Le couloir
 * d'un début, d'une fin, d'une jonction ou d'un « en même temps » n'est pas raconté : l'atelier le déduit de l'acteur d'avant, il n'entre pas dans le sens.
 */
const sens = (xml: string): string[] => {
  const racine = lireXml(xml) as ElementXml;
  const replies = new Set(descendants(racine, 'BPMNShape').filter((s) => s.attributs.isExpanded === 'false').map((s) => s.attributs.bpmnElement));
  const nomDuProcessus = new Map(descendants(racine, 'participant').map((p) => [p.attributs.processRef, p.attributs.name ?? '']));
  const lignes: string[] = [];
  for (const proc of enfantsNommes(racine, 'process')) {
    const couloir = new Map<string, string>();
    for (const lane of descendants(proc, 'lane')) for (const ref of enfantsNommes(lane, 'flowNodeRef')) couloir.set(ref.texte.trim(), lane.attributs.name ?? '');
    const parId = new Map<string, ElementXml>();
    const ranger = (el: ElementXml): void => {
      for (const e of el.enfants) {
        if (e.attributs.id) parId.set(e.attributs.id, e);
        ranger(e);
      }
    };
    ranger(proc);
    const decrire = (id: string | undefined): string => {
      const e = parId.get(id ?? '');
      if (!e) return `?${id}`;
      const defs = e.enfants.filter((x) => x.nom.endsWith('EventDefinition') || x.nom.endsWith('LoopCharacteristics')).map((x) => `${x.nom}${x.attributs.isSequential ?? ''}`);
      const appele = e.attributs.calledElement ? nomDuProcessus.get(e.attributs.calledElement) : '';
      const bord = e.attributs.attachedToRef ? `@${decrire(e.attributs.attachedToRef)}${e.attributs.cancelActivity ?? ''}` : '';
      const docs = e.enfants.filter((x) => x.nom === 'documentation' || x.nom === 'text').map((x) => x.texte.trim());
      // Une association dit ce qu'elle relie : une note à son étape, un document à l'activité qui le lit ou le produit.
      const refs = [e.attributs.sourceRef, e.attributs.targetRef, ...e.enfants.filter((x) => x.nom === 'sourceRef' || x.nom === 'targetRef').map((x) => x.texte.trim())];
      const relie = e.nom.endsWith('ssociation') ? refs.filter(Boolean).map((r) => (r === id ? '' : (parId.get(r ?? '')?.attributs.name ?? parId.get(r ?? '')?.nom))).join('⇢') : '';
      const deduit = e.nom === 'startEvent' || e.nom === 'endEvent' || e.nom === 'parallelGateway' || e.attributs.gatewayDirection === 'Converging';
      // L'objet de données prend le nom de la première mention : selon l'ordre du récit, « facture » ou « Facture ».
      const nom = e.nom === 'dataObject' ? (e.attributs.name ?? '').toLocaleLowerCase('fr') : (e.attributs.name ?? '');
      return [e.nom, nom, deduit ? '' : (couloir.get(e.attributs.id ?? '') ?? ''), defs.join('+'), appele, bord, docs.join('|'), relie, replies.has(e.attributs.id) ? 'replié' : ''].join('·');
    };
    const tete = `${nomDuProcessus.get(proc.attributs.id) ?? ''} ⟩ `;
    // Une jonction exclusive où n'arrive qu'une flèche ne dit rien : on la traverse.
    const flux = descendants(proc, 'sequenceFlow');
    const neDitRien = new Set(
      [...parId.values()]
        .filter((e) => e.nom === 'exclusiveGateway' && flux.filter((f) => f.attributs.targetRef === e.attributs.id).length === 1 && flux.filter((f) => f.attributs.sourceRef === e.attributs.id).length === 1)
        .map((e) => e.attributs.id),
    );
    const traverser = (id: string | undefined): string | undefined => (neDitRien.has(id) ? traverser(flux.find((f) => f.attributs.sourceRef === id)?.attributs.targetRef) : id);
    for (const f of flux) if (!neDitRien.has(f.attributs.sourceRef)) lignes.push(`${tete}${decrire(f.attributs.sourceRef)} → ${decrire(traverser(f.attributs.targetRef))} : ${f.attributs.name ?? ''}${parId.get(f.attributs.sourceRef ?? '')?.attributs.default === f.attributs.id ? ' (par défaut)' : ''}`);
    for (const [id, e] of parId) if (e.nom !== 'sequenceFlow' && e.nom !== 'flowNodeRef' && !neDitRien.has(id)) lignes.push(`${tete}${decrire(id)}`);
  }
  return lignes.sort();
};

/** Exporte, relit, réexporte : rend les deux fichiers et les remarques. */
const allerRetour = (atelier: Atelier, id: string) => {
  const avant = exporterEnBpmn(atelier, id) as string;
  const relu = importerBpmn(avant, compteur());
  if (!relu.ok) throw new Error(`refus : ${relu.pourquoi} ${JSON.stringify(relu.remarques)}`);
  const reluRange = ranger(relu.processus);
  const apres = exporterEnBpmn(reluRange, relu.principal) as string;
  return { avant, apres, remarques: relu.remarques, atelier: reluRange, principal: relu.principal };
};

describe('lecture XML', () => {
  it('lit préfixes, entités, CDATA et commentaires', () => {
    const el = lireXml('<?xml version="1.0"?><!-- x --><a:r xmlns:a="u" b:c="1 &amp; 2"><a:e>&lt;ok&gt; &#233;<![CDATA[<brut>]]></a:e></a:r>');
    expect(el?.nom).toBe('r');
    expect(el?.attributs.c).toBe('1 & 2');
    expect(el?.enfants[0]?.texte).toBe('<ok> é<brut>');
  });

  it('refuse ce qui n’est pas du XML bien formé', () => {
    expect(lireXml('<a><b></a></b>')).toBeNull();
    expect(lireXml('{"nom": "pas du xml"}')).toBeNull();
  });
});

describe('import BPMN : aller-retour', () => {
  it('l’exemple se relit sans remarque et se réexporte à l’identique', () => {
    const { atelier, accueil } = atelierExemple();
    const { avant, apres, remarques } = allerRetour(atelier, accueil.id);
    expect(remarques).toEqual([]);
    expect(sansIdentifiants(apres)).toBe(sansIdentifiants(avant));
  });

  it('tout récit tiré au hasard se relit sans remarque, dit la même chose, et se relit ensuite à l’identique', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        // Un récit qui a un constat (une étape inatteignable…) se relit avec une remarque, et c'est juste.
        fc.pre(verifierBonneFormation(processus).length === 0);
        const r = ajouterProcessus(atelierVide(), processus);
        fc.pre(r.ok);
        if (!r.ok) return;
        const premier = allerRetour(r.valeur, processus.id);
        expect(premier.remarques).toEqual([]);
        expect(sens(premier.apres)).toEqual(sens(premier.avant));
        const second = allerRetour(premier.atelier, premier.principal);
        expect(second.remarques).toEqual([]);
        expect(sansIdentifiants(second.apres)).toBe(sansIdentifiants(second.avant));
      }),
      { seed: 20261214, numRuns: 300 },
    );
  }, 60_000);
});

describe('import BPMN : boucles emboîtées', () => {
  it('une décision du corps qui s’arrête n’est pas prise pour le contrôle, quand celui-ci ramène à une boucle plus large', () => {
    const gen = compteur();
    const arret = { ...creerDecision(gen, 'A', 'On continue ?'), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Abandon', arreteTout: true })] };
    const interieure = creerReprise(gen, 'A', 'Corrigé ?', [arret]);
    const large = creerReprise(gen, 'A', 'Complet ?');
    const p = processusAvec(gen, [{ ...large, chemins: large.chemins.map((c, i) => (i === 1 ? { ...c, etapes: [interieure] } : c)) as unknown as typeof large.chemins }]);
    const { avant, apres, remarques } = allerRetour(ranger([p]), p.id);
    expect(remarques).toEqual([]);
    expect(sens(apres)).toEqual(sens(avant));
  });
});

describe('import BPMN : fichiers d’autres outils', () => {
  const lire = (nom: string): string => readFileSync(join(__dirname, 'appui/bpmn', nom), 'utf8');

  it('un fichier « bien rangé » se relit en récit, avec le rapport de ce qui a été laissé de côté', () => {
    const r = importerBpmn(lire('autre-outil.bpmn'), compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    const [p] = r.processus;
    expect(p?.nom).toBe('Traiter une réclamation');
    expect(p?.service).toBe('Relation client');
    expect(p?.natureDuDeclencheur).toBe('message');
    expect(p?.partenaireDuDeclencheur).toBe('Client');
    expect(p?.resultat).toBe('Client informé');
    expect(p?.etapes.map((e) => e.type)).toEqual(['reprise', 'parallele', 'activite']);
    const [reprise, parallele, repondre] = p?.etapes ?? [];
    // La boucle : le corps (couloir le plus intérieur, avec sa note), puis la correction qui revient.
    expect(reprise).toMatchObject({ libelle: 'Le dossier est-il complet ?', sortie: 'Oui', retour: 'Non', acteur: 'Conseiller' });
    expect(reprise?.type === 'reprise' && reprise.chemins[0]?.etapes[0]).toMatchObject({ libelle: 'Enregistrer la réclamation', notes: [{ texte: 'Vérifier le numéro de contrat' }] });
    expect(reprise?.type === 'reprise' && reprise.chemins[1]?.etapes[0]).toMatchObject({ type: 'envoi', libelle: 'Demander les pièces' });
    expect(parallele?.type === 'parallele' && parallele.chemins.map((c) => c.etapes[0])).toMatchObject([
      { libelle: 'Analyser le litige', documents: [{ nom: 'Contrat', sens: 'lu' }] },
      { libelle: 'Calculer le geste commercial', executant: 'logiciel' },
    ]);
    expect(repondre).toMatchObject({ libelle: 'Répondre au client', imprevus: [{ nature: 'delai', libelle: 'Sous 8 jours', fin: { libelle: 'Réclamation classée' } }] });
    expect(r.remarques.map((m) => (m.code === 'ignore' || m.code === 'approche' ? `${m.code} ${m.element} ${m.nom}` : m.code))).toEqual([
      'ignore dataStoreReference Base clients',
      'ignore group ',
      'ignore standardLoopCharacteristics Analyser le litige',
      'ignore intermediateThrowEvent · signal Litige instruit',
    ]);
  });

  it('un élément que le récit ne connaît pas devient une activité, notée à revoir', () => {
    const xml = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="P" name="Traiter">
      <startEvent id="d"/><sequenceFlow id="f1" sourceRef="d" targetRef="t"/>
      <complexBehaviorTask id="t" name="Négocier"/><sequenceFlow id="f2" sourceRef="t" targetRef="i"/>
      <intermediateCatchEvent id="i" name="Feu vert"><conditionalEventDefinition/></intermediateCatchEvent><sequenceFlow id="f3" sourceRef="i" targetRef="f"/>
      <endEvent id="f" name="Fait"><escalationEventDefinition/></endEvent></process></definitions>`;
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    const [negocier, feuVert] = r.processus[0]?.etapes ?? [];
    expect(negocier).toMatchObject({ type: 'activite', libelle: 'Négocier' });
    expect(negocier?.notes?.[0]?.texte).toContain('À revoir');
    expect(feuVert).toMatchObject({ type: 'attente', nature: 'condition', libelle: 'Feu vert' });
    expect(r.remarques.map((m) => m.code)).toEqual(['approche', 'approche']);
  });

  it('un appel vers un processus du fichier est relié ; le principal est celui que personne n’appelle', () => {
    const xml = `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
      <bpmn:process id="Sous" name="Vérifier"><bpmn:startEvent id="d2"/><bpmn:sequenceFlow id="g1" sourceRef="d2" targetRef="v"/><bpmn:task id="v" name="Contrôler"/><bpmn:sequenceFlow id="g2" sourceRef="v" targetRef="e2"/><bpmn:endEvent id="e2"/></bpmn:process>
      <bpmn:process id="Haut" name="Commander"><bpmn:startEvent id="d1"/><bpmn:sequenceFlow id="h1" sourceRef="d1" targetRef="a"/>
        <bpmn:callActivity id="a" calledElement="Sous"/><bpmn:sequenceFlow id="h2" sourceRef="a" targetRef="b"/>
        <bpmn:callActivity id="b" calledElement="Ailleurs" name="Payer"/><bpmn:sequenceFlow id="h3" sourceRef="b" targetRef="e1"/><bpmn:endEvent id="e1"/></bpmn:process>
    </bpmn:definitions>`;
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    const [verifier, commander] = r.processus;
    expect(r.principal).toBe(commander?.id);
    expect(commander?.etapes).toMatchObject([{ type: 'appel', processusId: verifier?.id }, { type: 'appel', processusId: null }]);
    expect(r.remarques).toEqual([{ code: 'appel-a-choisir', processus: 'Commander', nom: 'Ailleurs' }]);
  });

  it('un appel qui fermerait une boucle d’appels reste à choisir', () => {
    const processus = (id: string, appele: string) =>
      `<process id="${id}" name="${id}"><startEvent id="${id}d"/><sequenceFlow id="${id}f" sourceRef="${id}d" targetRef="${id}a"/><callActivity id="${id}a" calledElement="${appele}"/></process>`;
    const r = importerBpmn(`<definitions>${processus('A', 'B')}${processus('B', 'A')}${processus('C', 'C')}</definitions>`, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([
      { code: 'appel-circulaire', processus: 'B', nom: 'A' },
      { code: 'appel-circulaire', processus: 'C', nom: 'C' },
    ]);
    expect(ajouterDesProcessus(atelierVide(), r.processus).ok).toBe(true);
  });

  it('un schéma emmêlé est refusé, avec sa raison ; les autres processus du fichier entrent quand même', () => {
    const emmele = `<process id="X" name="Emmêlé"><startEvent id="d"/><sequenceFlow id="f0" sourceRef="d" targetRef="g1"/>
      <exclusiveGateway id="g1"/><sequenceFlow id="f1" sourceRef="g1" targetRef="g2"/><sequenceFlow id="f2" sourceRef="g1" targetRef="g3"/>
      <exclusiveGateway id="g2"/><sequenceFlow id="f3" sourceRef="g2" targetRef="j"/><sequenceFlow id="f4" sourceRef="g2" targetRef="k"/>
      <exclusiveGateway id="g3"/><sequenceFlow id="f5" sourceRef="g3" targetRef="j"/><sequenceFlow id="f6" sourceRef="g3" targetRef="k"/>
      <task id="j" name="J"/><sequenceFlow id="f7" sourceRef="j" targetRef="e1"/><endEvent id="e1"/>
      <task id="k" name="K"/><sequenceFlow id="f8" sourceRef="k" targetRef="e2"/><endEvent id="e2"/></process>`;
    const boucle = `<process id="Y" name="En rond"><startEvent id="d"/><sequenceFlow id="f0" sourceRef="d" targetRef="t"/>
      <task id="t" name="Faire"/><sequenceFlow id="f1" sourceRef="t" targetRef="p"/>
      <parallelGateway id="p"/><sequenceFlow id="f2" sourceRef="p" targetRef="t"/><sequenceFlow id="f3" sourceRef="p" targetRef="e"/><endEvent id="e"/></process>`;
    const sain = `<process id="Z" name="Sain"><startEvent id="d"/><sequenceFlow id="f0" sourceRef="d" targetRef="e"/><endEvent id="e"/></process>`;
    const r = importerBpmn(`<definitions>${emmele}${boucle}${sain}</definitions>`, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.processus.map((p) => p.nom)).toEqual(['Sain']);
    expect(r.remarques).toEqual([
      { code: 'refuse', processus: 'Emmêlé', raison: 'jonctions-croisees' },
      { code: 'refuse', processus: 'En rond', raison: 'boucle-libre' },
    ]);
  });

  it('ce qui n’est pas du BPMN, ou n’a aucun processus à raconter, est refusé', () => {
    expect(importerBpmn('{"version": 1}', compteur())).toMatchObject({ ok: false, pourquoi: 'pas-du-bpmn' });
    expect(importerBpmn('<html><body/></html>', compteur())).toMatchObject({ ok: false, pourquoi: 'pas-du-bpmn' });
    expect(importerBpmn('<definitions><collaboration id="c"><participant id="p" name="Client"/></collaboration></definitions>', compteur())).toMatchObject({ ok: false, pourquoi: 'aucun-processus' });
  });

  it('un fichier exporté en anglais se relit sans remarque', () => {
    const { atelier, accueil } = atelierExemple();
    const avant = exporterEnBpmn(atelier, accueil.id, 'en') as string;
    const r = importerBpmn(avant, compteur(), 'en');
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(sansIdentifiants(exporterEnBpmn(ranger(r.processus), r.principal, 'en') as string)).toBe(sansIdentifiants(avant));
  });
});

describe('import BPMN : un fichier hostile ne fait rien de plus que ce qu’il dit', () => {
  it('ni entité déclarée, ni fichier local lu, ni expansion sans fin', () => {
    expect(lireXml('<!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/passwd">]><definitions a="&x;"/>')).toBeNull();
    expect(lireXml('<!DOCTYPE d [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><r>&b;</r>')).toBeNull();
  });

  it('une entité inconnue reste telle quelle, sans aller chercher dans le prototype', () => {
    const el = lireXml('<r a="&constructor;" __proto__="x">&toString;&#1;&#x110000;</r>');
    expect(el?.attributs.a).toBe('&constructor;');
    expect(el?.texte).toBe('&toString;');
    expect(Object.getPrototypeOf(el?.attributs)).toBe(Object.prototype);
  });

  it('un nom qui contient du HTML reste du texte', () => {
    const r = importerBpmn('<definitions><process id="p" name="&lt;img src=x onerror=alert(1)&gt;"><startEvent id="d"/></process></definitions>', compteur());
    expect(r.ok && r.processus[0]?.nom).toBe('<img src=x onerror=alert(1)>');
  });

  it('un récit importé se relit toujours : trop de blocs emboîtés, et le processus est refusé', () => {
    // Des décisions emboîtées : chacune s'ouvre dans la précédente et se referme avant elle.
    const cascade = (n: number) => {
      let x = '<definitions><process id="p" name="Poupées"><startEvent id="d"/><sequenceFlow id="f0" sourceRef="d" targetRef="g0"/><task id="t" name="Faire"/>';
      for (let i = 0; i < n; i++) {
        const dedans = i + 1 < n ? `g${i + 1}` : 't';
        const ferme = i + 1 < n ? `j${i + 1}` : 't';
        x += `<exclusiveGateway id="g${i}" name="Q${i} ?"/><exclusiveGateway id="j${i}"/><sequenceFlow id="a${i}" sourceRef="g${i}" targetRef="${dedans}"/>`;
        x += `<sequenceFlow id="b${i}" sourceRef="g${i}" targetRef="j${i}"/><sequenceFlow id="c${i}" sourceRef="${ferme}" targetRef="j${i}"/>`;
      }
      return `${x}<sequenceFlow id="z" sourceRef="j0" targetRef="e"/><endEvent id="e"/></process></definitions>`;
    };
    const permis = importerBpmn(cascade(PROFONDEUR_MAX_DU_RECIT), compteur());
    if (!permis.ok) throw new Error(permis.pourquoi);
    expect(profondeurDuRecit(permis.processus[0]!.etapes)).toBe(PROFONDEUR_MAX_DU_RECIT);
    const atelier = ranger(permis.processus);
    expect(reconnaitreAtelier(JSON.parse(JSON.stringify(atelier)))).toEqual(atelier);
    expect(importerBpmn(cascade(PROFONDEUR_MAX_DU_RECIT + 1), compteur())).toMatchObject({ ok: false, remarques: [{ code: 'refuse', raison: 'trop-imbrique' }] });
  });

  it('un fichier trop imbriqué ou trop vaste est refusé, sans épuiser la pile', () => {
    expect(lireXml('<a>'.repeat(10_000) + '</a>'.repeat(10_000))).toBeNull();
    expect(importerBpmn(`<definitions>${'<a>'.repeat(10_000)}${'</a>'.repeat(10_000)}</definitions>`, compteur())).toMatchObject({ ok: false, pourquoi: 'pas-du-bpmn' });
    expect(importerBpmn(`<definitions>${' '.repeat(10_000_001)}</definitions>`, compteur())).toMatchObject({ ok: false, pourquoi: 'trop-gros' });
    let longue = '<definitions><process id="p"><startEvent id="d"/>';
    for (let i = 0; i < 20_000; i++) longue += `<task id="t${i}"/><sequenceFlow id="f${i}" sourceRef="${i ? `t${i - 1}` : 'd'}" targetRef="t${i}"/>`;
    expect(importerBpmn(`${longue}</process></definitions>`, compteur()).ok).toBe(true);
    let cascade = '<definitions><process id="p"><startEvent id="d"/><sequenceFlow id="f0" sourceRef="d" targetRef="g0"/>';
    for (let i = 0; i < 5000; i++) cascade += `<exclusiveGateway id="g${i}"/><sequenceFlow id="a${i}" sourceRef="g${i}" targetRef="e${i}"/><endEvent id="e${i}"/><sequenceFlow id="b${i}" sourceRef="g${i}" targetRef="g${i + 1}"/>`;
    expect(importerBpmn(`${cascade}<endEvent id="g5000"/></process></definitions>`, compteur())).toMatchObject({ ok: false, pourquoi: 'trop-gros' });
  }, 30_000);
});
