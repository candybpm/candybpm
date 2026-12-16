/**
 * Écarter un conseil du coach, avec un motif (stresseur S21). Le motif est obligatoire, voyage avec le processus, et ne
 * vaut que pour ce que le conseil visait : si l'étape change, le conseil revient, avec la raison d'alors.
 */
import { describe, expect, it } from 'vitest';
import {
  avecModification,
  comparerAuFichier,
  creerActivite,
  creerCheminDeDecision,
  creerCheminInclusif,
  creerDecision,
  creerInclusive,
  definirCadre,
  definirNatureDuDeclencheur,
  deplacerEtape,
  ecartAJour,
  ecarterConseil,
  empreinte,
  insererEtape,
  lireFichier,
  ouvrirFichier,
  reformulerChemin,
  reformulerEtape,
  retablirConseil,
  retirerEtape,
  texteDuFichier,
  versFichier,
  type Processus,
  type Resultat,
} from '@atelier/domaine';
import { coacher, projeterEnGrapheDeFlux, trierLesConseils, type Conseil, type Regle } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const ok = <T>(r: Resultat<T>): T => {
  if (!r.ok) throw new Error(`refus : ${JSON.stringify(r.refus)}`);
  return r.valeur;
};
const tries = (p: Processus) => trierLesConseils(p, coacher(p, projeterEnGrapheDeFlux(p)));
const conseil = (p: Processus, regle: Regle): Conseil => {
  const c = coacher(p, projeterEnGrapheDeFlux(p)).find((x) => x.regle === regle);
  if (!c) throw new Error(`le coach ne dit pas ${regle}`);
  return c;
};
const ecarter = (p: Processus, regle: Regle, motif = 'C’est le mot de notre métier'): Processus => ok(ecarterConseil(p, conseil(p, regle), motif, '2026-12-15'));
const dites = (p: Processus): string[] => tries(p).aDire.map((c) => c.regle);

/** « Gérer » est vague pour le coach ; puis un « selon le cas » sans chemin par défaut. */
const recit = () => {
  const gen = compteur();
  const gerer = creerActivite(gen, 'Comptable', 'Gérer la facture');
  const payer = creerActivite(gen, 'Comptable', 'Payer la facture');
  const cas = { ...creerInclusive(gen, 'RH', 'Que faut-il ?'), chemins: [creerCheminInclusif(gen, 'Toujours', [payer]), creerCheminInclusif(gen, 'Un badge', [creerActivite(gen, 'RH', 'Commander le badge')])] };
  return { gen, gerer, payer, cas, p: processusAvec(gen, [gerer, cas]) };
};

describe('écarter un conseil', () => {
  it('demande un motif, et ne tait que ce conseil-là', () => {
    const { p, gerer } = recit();
    const c = conseil(p, 'activite-verbe-vague');
    expect(ecarterConseil(p, c, '   ', '')).toMatchObject({ ok: false, refus: { motif: 'ecart-sans-motif' } });
    const avant = dites(p);
    const apres = ecarter(p, 'activite-verbe-vague', '  C’est le mot de notre métier ');
    expect(dites(apres)).toEqual(avant.filter((r) => r !== 'activite-verbe-vague'));
    expect(tries(apres).ecartes).toMatchObject([{ conseil: { regle: 'activite-verbe-vague', cible: { etapeId: gerer.id } }, motif: 'C’est le mot de notre métier', date: '2026-12-15' }]);
    // Le coach, lui, dit toujours la même chose du même récit.
    expect(coacher(apres, projeterEnGrapheDeFlux(apres))).toEqual(coacher(p, projeterEnGrapheDeFlux(p)));
    // Écarter ne change pas le récit : un cas rejoué vaut toujours.
    expect(empreinte(apres)).toBe(empreinte(p));
  });

  it('se rétablit sans laisser de trace, et refuse ce qui n’est pas écarté ou n’existe plus', () => {
    const { p, gerer } = recit();
    const c = conseil(p, 'activite-verbe-vague');
    expect(ok(retablirConseil(ecarter(p, 'activite-verbe-vague'), c))).toEqual(p);
    expect(retablirConseil(p, c)).toMatchObject({ ok: false, refus: { motif: 'ecart-introuvable' } });
    expect(ecarterConseil(ok(retirerEtape(p, gerer.id)), c, 'Motif', '')).toMatchObject({ ok: false, refus: { motif: 'etape-introuvable' } });
  });

  it('revient quand l’étape change, avec la raison d’alors, et s’écarte à nouveau sans doublon', () => {
    const { p, gerer } = recit();
    const ecarte = ecarter(p, 'activite-verbe-vague');
    const change = ok(reformulerEtape(ecarte, gerer.id, { libelle: 'Gérer la facture et le devis' }));
    expect(tries(change).ecartes).toEqual([]);
    expect(tries(change).aDire.find((c) => c.regle === 'activite-verbe-vague')?.motifPasse).toBe('C’est le mot de notre métier');
    expect(tries(p).aDire.every((c) => c.motifPasse === undefined)).toBe(true);
    const encore = ecarter(change, 'activite-verbe-vague', 'Toujours vrai');
    expect(encore.conseilsEcartes).toHaveLength(1);
    expect(tries(encore).ecartes).toMatchObject([{ motif: 'Toujours vrai' }]);
    // Défaire le changement rend aussi son écart à l'étape.
    expect(dites(ok(reformulerEtape(change, gerer.id, { libelle: 'Gérer la facture' })))).not.toContain('activite-verbe-vague');
  });

  it('tient quand on touche ailleurs, déplace l’étape ou reformule un travail au fond du choix ; pas si le choix change', () => {
    const { gen, p, payer, cas } = recit();
    const ecarte = ecarter(p, 'inclusive-sans-defaut', 'La première condition est toujours vraie');
    const tient = (q: Processus) => !dites(q).includes('inclusive-sans-defaut');
    expect(tient(ok(reformulerEtape(ecarte, payer.id, { libelle: 'Régler la facture' })))).toBe(true);
    expect(tient(ok(deplacerEtape(ecarte, cas.id, -1)))).toBe(true);
    expect(tient(ok(insererEtape(ecarte, 'racine', 0, creerActivite(gen, 'RH', 'Classer'))))).toBe(true);
    expect(tient(ok(reformulerChemin(ecarte, cas.chemins[0]!.id, { condition: 'Parfois' })))).toBe(false);
    expect(tient(ok(retirerEtape(ecarte, payer.id)))).toBe(false);
  });

  it('distingue deux conseils de la même règle sur la même étape', () => {
    const gen = compteur();
    const d = { ...creerDecision(gen, 'A', 'Lequel ?'), chemins: [creerCheminDeDecision(gen, 'Oui', [], { libelle: '' }), creerCheminDeDecision(gen, 'Non', [], { libelle: '' })] };
    const p = processusAvec(gen, [d]);
    const ecarte = ecarter(p, 'issue-sans-nom');
    expect(tries(ecarte).aDire.filter((c) => c.regle === 'issue-sans-nom').map((c) => c.objet)).toEqual(['Non']);
  });

  it('vaut aussi pour le cadre et pour le processus entier', () => {
    const { p } = recit();
    const daté = definirCadre(p, { declencheur: 'Chaque lundi' });
    const ecarte = ecarter(daté, 'declencheur-calendrier', 'Le jour varie');
    expect(dites(ecarte)).not.toContain('declencheur-calendrier');
    expect(dites(definirCadre(ecarte, { declencheur: 'Chaque mardi' }))).toContain('declencheur-calendrier');
    expect(dites(definirCadre(ecarte, { resultat: 'Autre chose' }))).not.toContain('declencheur-calendrier');
    const ecart = ecarte.conseilsEcartes![0]!;
    expect(ecartAJour(definirNatureDuDeclencheur(ecarte, 'message'), ecart)).toBe(false);

    const gen = compteur();
    const trois = processusAvec(gen, ['Lire', 'Payer', 'Classer'].map((v) => creerActivite(gen, 'A', `${v} la facture`)));
    const sansCas = ecarter(trois, 'aucun-cas-rejoue', 'Processus pas encore en service');
    expect(dites(sansCas)).not.toContain('aucun-cas-rejoue');
    const sansNom = processusAvec(gen, [], { beneficiaire: '' });
    expect(dites(ecarter(sansNom, 'cadre-beneficiaire-absent'))).not.toContain('cadre-beneficiaire-absent');
  });

  it('oublie, au prochain écart, ceux dont l’étape a disparu', () => {
    const { p, gerer } = recit();
    const sans = ok(retirerEtape(ecarter(p, 'activite-verbe-vague'), gerer.id));
    expect(sans.conseilsEcartes).toHaveLength(1);
    expect(tries(sans).ecartes).toEqual([]);
    expect(ecarter(sans, 'inclusive-sans-defaut').conseilsEcartes).toMatchObject([{ regle: 'inclusive-sans-defaut' }]);
  });

  it('voyage dans le fichier, suit son étape dans une copie, et ne crée pas de faux conflit', () => {
    const { p } = recit();
    const un = ecarter(ecarter(p, 'activite-verbe-vague'), 'inclusive-sans-defaut', 'La première est toujours vraie');
    // Un geste fait après l'écart range les champs autrement que la relecture : le contenu, lui, est le même.
    const ecarte = definirNatureDuDeclencheur(avecModification(un, { par: 'Moi', le: '2026-12-15T10:00' }), 'message');
    const atelier = { processus: { [ecarte.id]: ecarte } };
    const lu = lireFichier(JSON.parse(texteDuFichier(versFichier(atelier, ecarte.id)!)));
    if (!lu.ok) throw new Error('refus');
    expect(lu.fichier.processus).toEqual(ecarte);
    expect(comparerAuFichier(atelier, lu.fichier)).toBe('identique');
    expect(tries(lu.fichier.processus).ecartes).toHaveLength(2);

    const { atelier: deux, processusId } = ok(ouvrirFichier(atelier, lu.fichier, 'copie', compteur2()));
    const copie = deux.processus[processusId]!;
    expect(copie.etapes[0]!.id).not.toBe(ecarte.etapes[0]!.id);
    expect(tries(copie).ecartes.map((e) => e.motif)).toEqual(tries(ecarte).ecartes.map((e) => e.motif));
  });

  it('refuse un fichier dont un écart est mal formé, et garde une règle qu’il ne connaît pas', () => {
    const { p } = recit();
    const lire = (change: object) => {
      const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: ecarter(p, 'activite-verbe-vague') } }, p.id)));
      Object.assign(fichier.processus.conseilsEcartes[0], change);
      return lireFichier(fichier);
    };
    expect(lire({}).ok).toBe(true);
    for (const faux of [{ motif: ' ' }, { motif: 3 }, { cible: null }, { cible: { sorte: 'cadre', champ: 'couleur' } }, { cible: { sorte: 'etape' } }, { cible: { sorte: 'ailleurs' } }, { objet: null }])
      expect(lire(faux).ok, JSON.stringify(faux)).toBe(false);
    const inconnue = lire({ regle: 'regle-de-demain', cible: { sorte: 'processus' } });
    expect(inconnue.ok && inconnue.fichier.processus.conseilsEcartes).toMatchObject([{ regle: 'regle-de-demain' }]);
    expect(inconnue.ok && tries(inconnue.fichier.processus).ecartes).toEqual([]);
  });
});

/** Des identifiants qui ne se confondent pas avec ceux du premier compteur. */
const compteur2 = () => {
  let n = 0;
  return (prefixe: string) => `${prefixe}-copie-${++n}`;
};
