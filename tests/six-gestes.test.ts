/**
 * Six gestes, puis un mot : l'étape change de symbole sans rien perdre de ce qui est raconté, et un mot qui perdrait
 * quelque chose est refusé.
 */
import { describe, expect, it } from 'vitest';
import {
  changerDeGeste,
  changerDeMot,
  creerActivite,
  creerAppel,
  creerAttente,
  creerCheminDeDecision,
  creerCourse,
  creerDecision,
  creerEnvoi,
  creerEscalade,
  creerInclusive,
  creerImprevu,
  creerDocument,
  creerNote,
  creerParallele,
  creerParGeste,
  creerReprise,
  creerSousProcessus,
  gesteDe,
  GESTES,
  motDe,
  MOTS_DU_GESTE,
  peutSeDire,
  verifierBonneFormation,
  type Etape,
  type Geste,
  type Mot,
} from '@atelier/domaine';
import { compteur, processusAvec } from './appui/recits';

const gen = compteur();
/** L'étape, dite avec ce mot, ou le motif du refus. */
const dire = (etape: Etape, mot: Mot, acteur = 'Comptable'): Etape | string => {
  const r = changerDeMot(processusAvec(gen, [etape]), etape.id, mot, gen, acteur);
  return r.ok ? r.valeur.etapes[0]! : r.refus.motif;
};
const REFUS = 'mot-qui-perdrait';

describe('six gestes, puis un mot', () => {
  it('chaque étape a un geste et un mot, et une étape neuve se dit avec tous les mots de son geste, aller et retour', () => {
    const neuves = [creerActivite(gen, 'A'), creerAttente(gen, 'A'), creerEnvoi(gen, 'A'), creerDecision(gen, 'A'), creerReprise(gen, 'A'), creerSousProcessus(gen, 'A')];
    expect(neuves.map(gesteDe)).toEqual(GESTES);
    expect(GESTES).toHaveLength(6);
    for (const neuve of neuves)
      for (const mot of MOTS_DU_GESTE[gesteDe(neuve)]) {
        const autre = dire(neuve, mot, 'A') as Etape;
        expect(motDe(autre)).toBe(mot);
        expect(autre.id).toBe(neuve.id);
        const retour = dire(autre, motDe(neuve), 'A') as Etape;
        // Les chemins d'une course ou d'un sous-processus naissent neufs : tout le reste revient à l'identique.
        const sansId = (e: Etape) => JSON.stringify(e).replace(/"id":"[^"]*"/g, '');
        expect(sansId(retour)).toBe(sansId(neuve));
        expect(verifierBonneFormation(processusAvec(gen, [autre])).filter((c) => c.code !== 'escalade-hors-sous-processus').map((c) => c.code)).toEqual(
          verifierBonneFormation(processusAvec(gen, [neuve])).map((c) => c.code),
        );
      }
  });

  it('un mot d’un autre geste, ou une étape absente, est refusé', () => {
    expect(dire(creerActivite(gen, 'A'), 'premier')).toBe(REFUS);
    expect(dire(creerReprise(gen, 'A'), 'un-seul')).toBe(REFUS);
    expect(changerDeMot(processusAvec(gen, []), 'x', 'personne', gen)).toMatchObject({ ok: false, refus: { motif: 'etape-introuvable' } });
  });

  it('faire : un logiciel ne garde pas la personne reprise de l’étape d’avant, sauf si le travail est déjà dit', () => {
    expect(dire(creerActivite(gen, 'Comptable'), 'logiciel')).toMatchObject({ executant: 'logiciel', acteur: '' });
    expect(dire(creerActivite(gen, 'Annuaire'), 'logiciel')).toMatchObject({ acteur: 'Annuaire' });
    expect(dire(creerActivite(gen, 'Comptable', 'Payer'), 'logiciel')).toMatchObject({ acteur: 'Comptable', libelle: 'Payer' });
    expect(dire(creerActivite(gen, '', '', 'logiciel'), 'personne')).toMatchObject({ acteur: 'Comptable' });
  });

  it('attendre : ce qu’on attend, et de qui, passe dans le chemin de même nature, et en revient', () => {
    const attente = { ...creerAttente(gen, 'A', 'Accord du client', 'message'), partenaire: 'Le client', notes: [creerNote(gen, 'Par écrit')] };
    const course = dire(attente, 'premier') as Extract<Etape, { type: 'course' }>;
    expect(course.chemins.map((c) => [c.nature, c.libelle, c.partenaire])).toEqual([['message', 'Accord du client', 'Le client'], ['echeance', '', undefined]]);
    expect(course.notes).toEqual(attente.notes);
    expect(dire(course, 'message')).toEqual(attente);
    // Deux événements racontés, ou une étape sur un chemin : une seule attente ne suffirait plus.
    const [a, b] = course.chemins;
    expect(dire({ ...course, chemins: [a!, { ...b!, libelle: '8 jours' }] }, 'message')).toBe(REFUS);
    expect(dire({ ...course, chemins: [{ ...a!, etapes: [creerActivite(gen)] }, b!] }, 'message')).toBe(REFUS);
    expect(dire({ ...course, chemins: [a!, { ...b!, fin: { libelle: 'Abandon' } }] }, 'echeance')).toBe(REFUS);
    expect(dire(creerCourse(gen, 'A'), 'echeance')).toMatchObject({ type: 'attente', nature: 'echeance', acteur: 'A' });
  });

  it('prévenir : le texte reste ; un envoi à quelqu’un de nommé ne devient pas une escalade', () => {
    expect(dire(creerEnvoi(gen, 'A', 'Écart'), 'escalade')).toMatchObject({ type: 'escalade', libelle: 'Écart', acteur: 'A' });
    expect(dire(creerEscalade(gen, 'A', 'Écart'), 'envoi')).toMatchObject({ type: 'envoi', libelle: 'Écart' });
    expect(dire({ ...creerEnvoi(gen, 'A', 'Avis'), partenaire: 'La banque' }, 'escalade')).toBe(REFUS);
  });

  it('séparer : les étapes, les réponses et « Sinon » suivent ; une question ou une issue ne s’efface pas', () => {
    const faire = creerActivite(gen, 'B', 'Commander');
    const chemins = [creerCheminDeDecision(gen, 'Fournitures', [faire]), { ...creerCheminDeDecision(gen, 'Autre'), parDefaut: true as const }];
    const decision = { ...creerDecision(gen, 'A', 'Quel achat ?'), chemins };
    const inclusive = dire(decision, 'plusieurs') as Extract<Etape, { type: 'inclusive' }>;
    expect(inclusive).toMatchObject({ libelle: 'Quel achat ?', acteur: 'A', chemins: [{ id: chemins[0]!.id, condition: 'Fournitures', etapes: [faire] }, { condition: 'Autre', parDefaut: true }] });
    expect(dire(inclusive, 'un-seul')).toEqual(decision);
    expect(dire(decision, 'tous')).toBe(REFUS);
    expect(dire(inclusive, 'tous')).toBe(REFUS);
    const finie = { ...creerDecision(gen, 'A'), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Refus' })] };
    expect(dire(finie, 'tous')).toBe(REFUS);
    expect(dire(finie, 'plusieurs')).toBe(REFUS);

    // « En même temps » n'a pas d'acteur : celui d'avant pose la question.
    const parallele = creerParallele(gen);
    const trois = { ...parallele, chemins: [...parallele.chemins, { id: 'c3', etapes: [faire] }] };
    expect(dire(trois, 'un-seul')).toMatchObject({ acteur: 'Comptable', chemins: [{ reponse: '' }, { reponse: '' }, { reponse: '', etapes: [faire] }] });
    expect(dire(parallele, 'un-seul')).toMatchObject({ chemins: [{ reponse: 'Oui' }, { reponse: 'Non' }] });
    expect(dire(creerInclusive(gen, 'A'), 'tous')).toMatchObject({ type: 'parallele' });
  });

  it('regrouper : « pour chaque » reste ; un nom, une étape ou un processus choisi ne s’efface pas', () => {
    const repetition = { quoi: 'établissement', mode: 'a-la-suite' } as const;
    const sp = { ...creerSousProcessus(gen, 'A'), repetition };
    const appel = dire(sp, 'ailleurs');
    expect(appel).toMatchObject({ type: 'appel', processusId: null, acteur: 'A', repetition });
    expect(dire(appel as Etape, 'sur-place')).toMatchObject({ type: 'sous-processus', repetition });
    expect(dire(creerSousProcessus(gen, 'A', 'Préparer'), 'ailleurs')).toBe(REFUS);
    expect(dire(creerSousProcessus(gen, 'A', '', [creerActivite(gen)]), 'ailleurs')).toBe(REFUS);
    expect(peutSeDire(creerAppel(gen, 'A', 'p1'), 'sur-place')).toBe(false);
    expect(peutSeDire(creerAppel(gen, 'A'), 'sur-place')).toBe(true);
  });
});

describe('changer de geste', () => {
  const changer = (etape: Etape, geste: Geste, dedans = false, autres: readonly Etape[] = []) => {
    const p = processusAvec(gen, [etape, ...autres]);
    const r = changerDeGeste(p, etape.id, creerParGeste(geste, gen, 'Avant', dedans));
    return r.ok ? { etape: r.valeur.processus.etapes[0]!, pertes: r.valeur.pertes, montre: r.valeur.etapeId } : r.refus.motif;
  };

  it('une activité devient une attente, un message ou une question : sa place, son acteur, son texte et ses notes restent', () => {
    const notes = [creerNote(gen, 'Par écrit')];
    const faire = { ...creerActivite(gen, 'Comptable', 'Accord du client'), notes };
    for (const [geste, type] of [['attendre', 'attente'], ['prevenir', 'envoi'], ['separer', 'decision']] as const)
      expect(changer(faire, geste)).toMatchObject({ etape: { type, id: faire.id, acteur: 'Comptable', libelle: 'Accord du client', notes }, pertes: [], montre: faire.id });
    expect(changer(creerActivite(gen), 'attendre')).toMatchObject({ etape: { acteur: 'Avant' } });
  });

  it('dit tout ce qui se perdrait', () => {
    const riche: Etape = {
      ...creerActivite(gen, 'A', 'Préparer'),
      documents: [creerDocument(gen, 'lu', 'Devis'), creerDocument(gen, 'produit', 'Bon')],
      repetition: { quoi: 'ligne', mode: 'a-la-suite' },
      imprevus: [creerImprevu(gen, 'delai', '8 jours', [creerActivite(gen, 'A', 'Relancer')], { libelle: 'Abandon' })],
    };
    expect(changer(riche, 'attendre')).toMatchObject({
      pertes: [{ quoi: 'etapes', nombre: 1 }, { quoi: 'issues', nombre: 1 }, { quoi: 'imprevus', nombre: 1 }, { quoi: 'documents', nombre: 2 }, { quoi: 'repetition', texte: 'ligne' }],
    });
    const decision = { ...creerDecision(gen, 'A', 'Complet ?'), chemins: [creerCheminDeDecision(gen, 'Complet', [creerActivite(gen), creerActivite(gen)]), creerCheminDeDecision(gen, '')] };
    expect(changer(decision, 'faire')).toMatchObject({ etape: { libelle: 'Complet ?' }, pertes: [{ quoi: 'entrees', textes: ['Complet'] }, { quoi: 'etapes', nombre: 2 }] });
    expect(changer(creerDecision(gen, 'A'), 'faire')).toMatchObject({ pertes: [] });
    const course = creerCourse(gen, 'A');
    expect(changer({ ...course, chemins: [{ ...course.chemins[0]!, libelle: 'Réponse', partenaire: 'Le client' }, course.chemins[1]!] }, 'faire')).toMatchObject({ pertes: [{ quoi: 'entrees', textes: ['Réponse'] }, { quoi: 'partenaire', texte: 'Le client' }] });
    expect(changer(creerAppel(gen, 'A', 'p1'), 'faire')).toMatchObject({ pertes: [{ quoi: 'appel' }] });
    // Dans un sous-processus, regrouper, c'est appeler : un appel n'a pas de texte à lui.
    expect(changer(creerActivite(gen, 'A', 'Préparer'), 'regrouper', true)).toMatchObject({ etape: { type: 'appel' }, pertes: [{ quoi: 'texte', texte: 'Préparer' }] });
  });

  it('un message garde celui avec qui on l’échange, dans les deux sens', () => {
    const envoi = { ...creerEnvoi(gen, 'A', 'Devis'), partenaire: 'Le client' };
    const attente = changer(envoi, 'attendre');
    expect(attente).toMatchObject({ etape: { type: 'attente', nature: 'message', partenaire: 'Le client' }, pertes: [] });
    expect(changer((attente as { etape: Etape }).etape, 'prevenir')).toMatchObject({ etape: envoi, pertes: [] });
    expect(changer(envoi, 'faire')).toMatchObject({ pertes: [{ quoi: 'partenaire', texte: 'Le client' }] });
  });

  it('un sous-processus ou une boucle prend l’étape en dedans, sans rien perdre', () => {
    const faire = { ...creerActivite(gen, 'Comptable', 'Payer'), documents: [creerDocument(gen, 'lu', 'Facture')] };
    expect(changer(faire, 'regrouper')).toMatchObject({ etape: { type: 'sous-processus', acteur: 'Comptable', libelle: '', chemins: [{ etapes: [{ ...faire, acteur: '' }] }] }, pertes: [] });
    const boucle = changer(faire, 'recommencer') as { etape: Etape; montre: string };
    expect(boucle).toMatchObject({ etape: { type: 'reprise', acteur: 'Comptable', chemins: [{ etapes: [faire] }, { etapes: [] }] }, pertes: [] });
    expect(boucle.montre).toBe(boucle.etape.id);
    expect(boucle.montre).not.toBe(faire.id);
  });

  it('un sous-processus tient dans un seul couloir : on dit qui changerait de couloir', () => {
    const p = creerParallele(gen);
    const menes = (a: string, b: string) => ({ ...p, chemins: [a, b].map((nom, i) => ({ ...p.chemins[i]!, etapes: [creerActivite(gen, nom, 'Faire')] })) });
    expect(changer(menes('RH', 'Informaticien'), 'regrouper')).toMatchObject({ etape: { acteur: 'Avant' }, pertes: [{ quoi: 'couloirs', noms: ['RH', 'Informaticien'], vers: 'Avant' }] });
    expect(changer(menes('RH', 'RH'), 'regrouper')).toMatchObject({ etape: { acteur: 'RH' }, pertes: [] });
  });

  it('refuse un bloc qui rendrait le récit mal formé, le même geste, une étape absente', () => {
    const finie = { ...creerDecision(gen, 'A', 'Accordé ?'), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Refus' })] };
    expect(changer(finie, 'regrouper')).toBe('bloc-impossible');
    const toujours = { ...finie, chemins: finie.chemins.map((c) => ({ ...c, fin: { libelle: 'Fin' } })) };
    expect(changer(toujours, 'recommencer')).toBe('bloc-impossible');
    const avecCadre = { ...creerDecision(gen, 'A', 'Accordé ?'), chemins: [creerCheminDeDecision(gen, 'Oui', [creerSousProcessus(gen, 'A', 'Instruire', [creerActivite(gen)])]), creerCheminDeDecision(gen, 'Non')] };
    expect(changer(avecCadre, 'regrouper')).toBe('bloc-impossible');
    expect(changer(creerActivite(gen, 'A'), 'faire')).toBe('deja-ce-geste');
    expect(changerDeGeste(processusAvec(gen, []), 'x', creerActivite(gen))).toMatchObject({ ok: false, refus: { motif: 'etape-introuvable' } });
  });
});
