import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerAppel,
  creerAttente,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerParallele,
  type Etape,
  type Processus,
} from '@atelier/domaine';
import { garderRejeu, type RejeuAGarder } from '@atelier/domaine';
import { coacher, expliquer, projeterEnGrapheDeFlux, REGLES, type Regle } from '@atelier/projections';
import { atelierExemple, compteur, processusAvec } from '../../../tests/appui/recits';

/** Le repère « rejouez un cas réel » vaut pour tout récit de trois étapes ; il a ses propres tests, plus bas. */
const sansRejeu = <T extends { regle: Regle }>(conseils: readonly T[]): T[] => conseils.filter((c) => c.regle !== 'aucun-cas-rejoue');
const regles = (p: Processus, langue: 'fr' | 'en' = 'fr'): Regle[] => sansRejeu(coacher(p, projeterEnGrapheDeFlux(p), langue)).map((c) => c.regle);
const garder = (p: Processus, r: RejeuAGarder): Processus => {
  const g = garderRejeu(p, r);
  if (!g.ok) throw new Error(g.refus.motif);
  return g.valeur;
};
const avecActivite = (libelle: string, langue: 'fr' | 'en' = 'fr'): Regle[] => {
  const gen = compteur();
  return regles(processusAvec(gen, [creerActivite(gen, 'Manager', libelle)]), langue);
};

describe('coach : le cadre', () => {
  it('ne dit rien d’un cadre complet nommé par un verbe', () => {
    expect(regles(processusAvec(compteur(), []))).toEqual([]);
  });

  it('signale chaque champ du cadre manquant, avec sa cible', () => {
    const p = processusAvec(compteur(), [], { nom: '', service: '', declencheur: '', resultat: '', beneficiaire: '' });

    const conseils = coacher(p, projeterEnGrapheDeFlux(p));

    expect(conseils.map((c) => c.cible)).toEqual(['nom', 'declencheur', 'resultat', 'beneficiaire', 'service'].map((champ) => ({ sorte: 'cadre', champ })));
    expect(conseils.every((c) => c.niveau === 'conseil' && c.pourquoi && c.exemple)).toBe(true);
  });

  it('demande un verbe dans le nom, sans se laisser tromper par « Dossier »', () => {
    expect(regles(processusAvec(compteur(), [], { nom: 'Recrutement' }))).toEqual(['cadre-nom-sans-verbe']);
    expect(regles(processusAvec(compteur(), [], { nom: 'Dossier complet' }))).toEqual(['cadre-nom-sans-verbe']);
    expect(regles(processusAvec(compteur(), [], { nom: 'Se réunir en comité' }))).toEqual([]);
  });
});

describe('coach : les intitulés d’activité', () => {
  it.each([
    ['Valider la demande', []],
    ['Faire le bilan d’intégration', ['activite-verbe-vague']],
    ['La facture', ['activite-commence-par-article']],
    ['Validation de la demande', ['activite-forme-nominale']],
    ['Gérer les congés', ['activite-verbe-vague']],
    ['Vérifie le dossier', ['activite-pas-infinitif']],
    ['', ['activite-sans-intitule']],
    // Neuf mots courts tiennent dans la boîte, mais c'est déjà une phrase ; plus long, le schéma le couperait : on le dit.
    ['Dire au client où en est le dossier ce soir', ['activite-trop-longue']],
    ['Vérifier que la pièce jointe correspond bien au formulaire signé', ['intitule-coupe']],
  ] as const)('« %s »', (libelle, attendu) => {
    expect(avecActivite(libelle)).toEqual(attendu);
  });

  it('en anglais, reconnaît l’article, le nom et le verbe vague, sans juger l’infinitif', () => {
    expect(avecActivite('Approve the request', 'en')).toEqual([]);
    expect(avecActivite('The invoice', 'en')).toEqual(['activite-commence-par-article']);
    expect(avecActivite('Approval of the request', 'en')).toEqual(['activite-forme-nominale']);
    expect(avecActivite('Handle the leave', 'en')).toEqual(['activite-verbe-vague']);
    expect(coacher(processusAvec(compteur(), [], { nom: '' }), { noeuds: [], arcs: [], sousProcessus: [], documents: [], annotations: [] }, 'en')[0]?.titre).toBe('Name the process');
  });
});

describe('coach : les autres étapes', () => {
  it('demande une seule fois qui fait l’étape, les suivantes héritant de l’acteur', () => {
    const gen = compteur();
    const premiere = creerActivite(gen, '', 'Ouvrir le dossier');

    const conseils = coacher(processusAvec(gen, [premiere, creerActivite(gen, '', 'Classer le dossier')]), { noeuds: [], arcs: [], sousProcessus: [], documents: [], annotations: [] });

    expect(conseils).toMatchObject([{ regle: 'etape-sans-acteur', cible: { sorte: 'etape', etapeId: premiere.id } }]);
  });

  it('juge la question d’une décision et ses réponses', () => {
    const gen = compteur();
    const d = (libelle: string, reponses: string[], fin = false): Etape => ({
      ...creerDecision(gen, 'Manager', libelle),
      chemins: reponses.map((r) => creerCheminDeDecision(gen, r, [], fin ? { libelle: '' } : null)),
    });

    expect(regles(processusAvec(gen, [d('', ['Oui', 'Non'])]))).toEqual(['decision-sans-question']);
    expect(regles(processusAvec(gen, [d('Dossier complet', ['Oui', 'Non'])]))).toEqual(['decision-pas-une-question']);
    expect(regles(processusAvec(gen, [d('Vérifier le dossier', ['Oui', 'Non'])]))).toEqual(['decision-comme-activite']);
    expect(regles(processusAvec(gen, [d('Est-ce complet ?', ['Oui', ''])]))).toEqual(['decision-reponse-absente']);
    expect(regles(processusAvec(gen, [d('Est-ce complet ?', ['Oui', 'oui'])]))).toEqual(['decision-reponses-identiques']);
    expect(regles(processusAvec(gen, [d('Est-ce complet ?', ['Oui', 'Non'], true)]))).toEqual(['issue-sans-nom', 'issue-sans-nom']);
  });

  it('signale un chemin parallèle vide, une attente sans objet et un appel non choisi', () => {
    const gen = compteur();
    const parallele: Etape = { ...creerParallele(gen), chemins: [creerCheminParallele(gen, [creerActivite(gen, 'A', 'Préparer le colis')]), creerCheminParallele(gen)] };

    expect(regles(processusAvec(gen, [parallele, creerAttente(gen, 'A'), creerAppel(gen, 'A')]))).toEqual(['parallele-chemin-vide', 'attente-sans-objet', 'appel-non-choisi']);
  });

  it('signale plus de neuf étapes à un même niveau, sur la dixième', () => {
    const gen = compteur();
    const etapes = Array.from({ length: 10 }, (_, i) => creerActivite(gen, 'A', `Valider la pièce ${i}`));

    expect(sansRejeu(coacher(processusAvec(gen, etapes), { noeuds: [], arcs: [], sousProcessus: [], documents: [], annotations: [] }))).toMatchObject([{ regle: 'trop-d-etapes', cible: { etapeId: etapes[9]!.id }, titre: '10 étapes à ce niveau' }]);
  });

  it('compte les passages de relais comme un repère, pas comme un conseil', () => {
    const gen = compteur();
    const etapes = ['A', 'B', 'A', 'B', 'A'].map((acteur, i) => creerActivite(gen, acteur, `Valider la pièce ${i}`));

    const conseils = sansRejeu(coacher(processusAvec(gen, etapes), projeterEnGrapheDeFlux(processusAvec(gen, etapes))));

    expect(conseils).toMatchObject([{ regle: 'passages-de-relais', niveau: 'repere', titre: '4 passages de relais entre acteurs' }]);
  });

  it('donne à l’atelier d’exemple un conseil, « Faire » est vague, et un repère sur les relais', () => {
    const { accueil, achat, paie } = atelierExemple();

    expect([accueil, achat, paie].flatMap((p) => regles(p))).toEqual(['activite-verbe-vague', 'passages-de-relais']);
  });
});

describe('coach : la justesse, par un cas réel rejoué', () => {
  const recit = (gen = compteur()) => processusAvec(gen, ['Recevoir', 'Vérifier', 'Classer'].map((v) => creerActivite(gen, 'A', `${v} la demande`)));
  const rejeu = (verdict: 'conforme' | 'ecart' = 'conforme') => ({ id: 'r1', cas: 'Demande Martin', date: '2026-12-12', parcours: [], verdict, remarque: verdict === 'ecart' ? 'On relance avant de classer' : '' });
  const pourLeProcessus = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).filter((c) => c.cible.sorte === 'processus');

  it('invite à rejouer un cas réel dès trois étapes, comme un repère', () => {
    expect(pourLeProcessus(recit())).toMatchObject([{ regle: 'aucun-cas-rejoue', niveau: 'repere' }]);
    const gen = compteur();
    expect(pourLeProcessus(processusAvec(gen, [creerActivite(gen, 'A', 'Recevoir la demande')]))).toEqual([]);
  });

  it('se tait après un rejeu conforme sur le récit actuel, et le redit quand le récit change', () => {
    const p = garder(recit(), rejeu());
    expect(pourLeProcessus(p)).toEqual([]);

    const change = { ...p, resultat: 'Demande classée' };
    expect(pourLeProcessus(change)).toMatchObject([{ regle: 'rejeu-a-refaire', niveau: 'repere', pourquoi: expect.stringContaining('Demande Martin') }]);
  });

  it('signale un écart constaté sur le récit actuel', () => {
    expect(pourLeProcessus(garder(recit(), rejeu('ecart')))).toMatchObject([{ regle: 'ecart-constate', niveau: 'conseil' }]);
  });
});

describe('coach : chaque règle s’explique dans les deux langues', () => {
  it.each(REGLES)('%s', (regle) => {
    for (const langue of ['fr', 'en'] as const) {
      const { titre, pourquoi, exemple } = expliquer(regle, langue, '3');
      expect([titre, pourquoi, exemple].every((t) => t.trim().length > 3)).toBe(true);
    }
  });

  it('garde en français les guillemets collés à leur mot', () => {
    expect(expliquer('activite-verbe-vague', 'fr', 'gérer').titre).toBe('«\u00a0gérer\u00a0» est trop vague');
    expect(expliquer('activite-verbe-vague', 'en', 'handle').titre).toBe('“handle” is too vague');
  });
});
