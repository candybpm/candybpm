import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerParallele,
  estBienForme,
  verifierBonneFormation,
  type Etape,
  type GenerateurId,
} from '@atelier/domaine';
import { atelierExemple, compteur, processusAvec } from '../../../../tests/appui/recits';

const decisionQuiTermineTout = (gen: GenerateurId): Etape => ({
  ...creerDecision(gen, 'Manager', 'Est-ce conforme ?'),
  chemins: [
    creerCheminDeDecision(gen, 'Oui', [], { libelle: 'Accepté' }),
    creerCheminDeDecision(gen, 'Non', [], { libelle: 'Refusé' }),
  ],
});

describe('bonne formation du récit', () => {
  it('tient les trois récits d’exemple pour bien formés', () => {
    const { accueil, achat, paie } = atelierExemple();

    expect([accueil, achat, paie].map(estBienForme)).toEqual([true, true, true]);
  });

  it('signale l’étape écrite après une décision dont tous les chemins se terminent', () => {
    const gen = compteur();
    const suite = creerActivite(gen, 'Manager', 'Archiver le dossier');
    const processus = processusAvec(gen, [decisionQuiTermineTout(gen), suite]);

    expect(verifierBonneFormation(processus)).toEqual([{ code: 'etape-inatteignable', etapeId: suite.id }]);
  });

  it('le signale aussi quand l’arrêt est enfoui dans un chemin', () => {
    const gen = compteur();
    const suite = creerActivite(gen, 'Manager', 'Archiver le dossier');
    const englobante: Etape = {
      ...creerDecision(gen, 'Manager', 'Le dossier est-il complet ?'),
      chemins: [
        creerCheminDeDecision(gen, 'Oui', [decisionQuiTermineTout(gen)]),
        creerCheminDeDecision(gen, 'Non', [], { libelle: 'Dossier renvoyé' }),
      ],
    };
    const processus = processusAvec(gen, [englobante, suite]);

    expect(verifierBonneFormation(processus)).toEqual([{ code: 'etape-inatteignable', etapeId: suite.id }]);
  });

  it('ne signale que la première étape inatteignable d’une suite, pas ce qu’elle contient', () => {
    const gen = compteur();
    const premiere = creerActivite(gen, 'Manager', 'Archiver le dossier');
    const processus = processusAvec(gen, [decisionQuiTermineTout(gen), premiere, decisionQuiTermineTout(gen)]);

    const constats = verifierBonneFormation(processus);

    expect(constats.filter((c) => c.code === 'etape-inatteignable')).toHaveLength(2);
    expect(constats[0]).toEqual({ code: 'etape-inatteignable', etapeId: premiere.id });
  });

  it('signale une fin de processus placée dans un chemin parallèle, même sous une décision', () => {
    const gen = compteur();
    const fautif = creerCheminDeDecision(gen, 'Non', [], { libelle: 'Abandon' });
    const decision: Etape = { ...creerDecision(gen, 'Manager', 'Continuer ?'), chemins: [creerCheminDeDecision(gen, 'Oui'), fautif] };
    const parallele: Etape = {
      ...creerParallele(gen),
      chemins: [creerCheminParallele(gen, [decision]), creerCheminParallele(gen, [creerActivite(gen, 'Manager', 'Prévenir l’équipe')])],
    };
    const processus = processusAvec(gen, [parallele]);

    expect(verifierBonneFormation(processus)).toEqual([
      { code: 'fin-dans-parallele', cheminId: fautif.id, paralleleId: parallele.id },
    ]);
  });

  it('signale deux éléments qui portent le même identifiant', () => {
    const gen = compteur();
    const activite = creerActivite(gen, 'Manager', 'Valider la demande');
    const processus = processusAvec(gen, [activite, activite]);

    expect(verifierBonneFormation(processus)).toEqual([{ code: 'identifiant-en-double', id: activite.id }]);
  });
});
