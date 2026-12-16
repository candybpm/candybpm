/**
 * « Une personne, à l'écran » et « une personne, à la main » : la tâche utilisateur et la tâche manuelle de BPMN.
 * Récit, fichier, schéma, lecture, pas à pas, coach, procédure, BPMN à l'aller et au retour.
 */
import { describe, expect, it } from 'vitest';
import { changerDeMot, creerActivite, lireFichier, motDe, versFichier, type Activite, type Executant } from '@atelier/domaine';
import {
  chercherUnGeste,
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  intitulerLePas,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type Langue,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[\u00a0\u202f]/g, ' ');

const CAS = [
  { executant: 'ecran', genre: 'activite-ecran', balise: 'userTask', fr: 'Tâche utilisateur', en: 'User task', dit: 'à l’écran', says: 'on screen' },
  { executant: 'main', genre: 'activite-manuelle', balise: 'manualTask', fr: 'Tâche manuelle', en: 'Manual task', dit: 'à la main', says: 'by hand' },
] as const;

const exemple = (executant: Executant, libelle = 'Remettre le badge') => {
  const gen = compteur();
  const etape = creerActivite(gen, 'Accueil', libelle, executant);
  const p = processusAvec(gen, [etape], { nom: 'Accueillir' });
  return { gen, etape, p, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};

describe.each(CAS)('une personne, $dit', ({ executant, genre, balise, fr, en, dit, says }) => {
  it('se relit depuis un fichier', () => {
    const { p, atelier } = exemple(executant);
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(relu.ok && relu.fichier.processus.etapes).toEqual(p.etapes);
  });

  it('se dessine et se lit, dans le couloir de la personne', () => {
    const { etape, g } = exemple(executant);
    const n = g.noeuds.find((x) => x.id === etape.id)!;
    expect(n).toMatchObject({ genre, acteur: 'Accueil' });
    expect(lire(n, g).symbole).toBe(fr);
    expect(plat(lire(n, g).ici)).toMatch(new RegExp(`^Accueil fait ce travail ${dit}, .*: « Remettre le badge »\\.$`));
    expect(lire(n, g, null, 'en').symbole).toBe(en);
    expect(legende(g).map((e) => e.cle)).toContain(genre);
  });

  it('se joue pas à pas et s’écrit dans la procédure', () => {
    const { p, g, atelier } = exemple(executant);
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    expect(plat(intitulerLePas(g, pas))).toBe(`Accueil, ${dit} : « Remettre le badge »`);
    expect(intitulerLePas(g, pas, 'en')).toBe(`Accueil, ${says}: “Remettre le badge”`);
    expect(raconterLePas(g, pas, franchir(m, pas))).toContain(dit);
    expect(raconterLePas(g, pas, franchir(m, pas), 'en')).toContain(says);
    expect(plat(exporterEnProcedure(atelier, p.id))).toMatch(new RegExp(`\\*\\*Accueil\\*\\* \\(${dit}[^)]*\\) : Remettre le badge\\.`));
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain(`**Accueil** (${says}`);
  });

  it('part en BPMN avec son type, et en revient', () => {
    const { p, atelier } = exemple(executant);
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(new RegExp(`<bpmn:${balise} id="[^"]+" name="Remettre le badge"`));
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(r.processus[0]!.etapes[0]).toMatchObject({ type: 'activite', executant, libelle: 'Remettre le badge' });
  });

  it('se dit et se dédit sans perdre le texte ni la personne', () => {
    const { gen, etape, p } = exemple('personne');
    const r = changerDeMot(p, etape.id, executant, gen);
    const dite = r.ok ? (r.valeur.etapes[0] as Activite) : null;
    expect(dite).toEqual({ ...etape, executant });
    expect(motDe(dite!)).toBe(executant);
  });
});

describe('à l’écran, ou à la main ?', () => {
  it('une étape encore vide quitte le couloir de la personne pour un logiciel, et y revient', () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerActivite(gen, 'Accueil')]);
    const dire = (q: typeof p, mot: Exclude<Executant, 'envoi' | 'reception'>) => {
      const r = changerDeMot(q, q.etapes[0]!.id, mot, gen, 'Accueil');
      if (!r.ok) throw new Error(r.refus.motif);
      return r.valeur;
    };
    expect(dire(p, 'main').etapes[0]).toMatchObject({ executant: 'main', acteur: 'Accueil' });
    const logiciel = dire(p, 'logiciel');
    expect(logiciel.etapes[0]).toMatchObject({ executant: 'logiciel', acteur: '' });
    expect(dire(logiciel, 'ecran').etapes[0]).toMatchObject({ executant: 'ecran', acteur: 'Accueil' });
  });

  it('le coach doute d’une main qui tape au clavier, et de rien d’autre', () => {
    const doute = (executant: Executant, libelle: string, langue: Langue = 'fr'): boolean => {
      const { p, g } = exemple(executant, libelle);
      return coacher(p, g, langue).some((c) => c.regle === 'main-ou-ecran');
    };
    for (const t of ['Saisir la commande', 'Envoyer un courriel', 'Remplir le formulaire en ligne', 'Mettre à jour le tableur']) expect(doute('main', t), t).toBe(true);
    for (const t of ['Remettre le badge', 'Ranger le dossier papier', 'Signer le contrat', '']) expect(doute('main', t), t).toBe(false);
    expect(doute('ecran', 'Saisir la commande')).toBe(false);
    expect(doute('personne', 'Saisir la commande')).toBe(false);
    expect(doute('main', 'Update the spreadsheet', 'en')).toBe(true);
    expect(doute('main', 'Hand over the badge', 'en')).toBe(false);
  });

  it.each([
    ['ranger le dossier papier', 'main', 'fr'],
    ['saisir la demande à l’écran', 'ecran', 'fr'],
    ['le logiciel calcule automatiquement', 'logiciel', 'fr'],
    ['préparer le dossier', 'personne', 'fr'],
    ['sign it by hand', 'main', 'en'],
    ['enter the order on the computer', 'ecran', 'en'],
  ] as const)('« %s » → %s', (texte, mot, langue) => expect(chercherUnGeste(texte, langue)[0]).toMatchObject({ sorte: 'etape', geste: 'faire', mot }));
});
