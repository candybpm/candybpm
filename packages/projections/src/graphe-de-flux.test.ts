import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerParallele,
  type Etape,
} from '@atelier/domaine';
import { jouerLesJetons, projeterEnGrapheDeFlux } from '@atelier/projections';
import { atelierExemple, compteur, processusAvec } from '../../../tests/appui/recits';

describe('projection en graphe de flux', () => {
  it('projette un récit vide en un début relié à une fin', () => {
    const graphe = projeterEnGrapheDeFlux(processusAvec(compteur(), []));

    expect(graphe.noeuds.map((n) => [n.genre, n.libelle])).toEqual([['debut', 'Demande reçue'], ['fin', 'Demande traitée']]);
    expect(graphe.arcs).toMatchObject([{ de: 'debut', vers: 'fin' }]);
  });

  it('porte la réponse sur l’arc et relie directement un chemin vide à la suite', () => {
    const { achat } = atelierExemple();
    const [, decision, emettre] = achat.etapes;

    const graphe = projeterEnGrapheDeFlux(achat);

    const sortants = graphe.arcs.filter((a) => a.de === decision?.id);
    expect(sortants.map((a) => a.libelle)).toEqual(['Oui', 'Non']);
    expect(sortants[1]?.vers).toBe(`${decision?.id}:jonction`);
    expect(graphe.arcs.some((a) => a.de === `${decision?.id}:jonction` && a.vers === emettre?.id)).toBe(true);
  });

  it('ne pose pas de jonction quand un seul chemin continue, et nomme la fin de l’autre', () => {
    const { accueil } = atelierExemple();
    const decision = accueil.etapes.find((e) => e.type === 'decision');

    const graphe = projeterEnGrapheDeFlux(accueil);

    expect(graphe.noeuds.some((n) => n.id === `${decision?.id}:jonction`)).toBe(false);
    expect(graphe.noeuds.filter((n) => n.genre === 'fin').map((n) => n.libelle)).toEqual(['Contrat rompu', 'Demande traitée']);
  });

  it('ouvre et referme un parallèle, et garde l’appel comme un seul nœud', () => {
    const { accueil, achat } = atelierExemple();

    const graphe = projeterEnGrapheDeFlux(accueil);

    const jonction = graphe.noeuds.find((n) => n.genre === 'jonction-parallele');
    expect(graphe.arcs.filter((a) => a.vers === jonction?.id)).toHaveLength(3);
    expect(graphe.noeuds.find((n) => n.genre === 'appel')).toMatchObject({ processusId: achat.id, acteur: 'Manager' });
  });

  it('rattache chaque nœud à l’élément du récit dont il vient', () => {
    const { accueil } = atelierExemple();
    const ids = new Set<string>();
    const noter = (etapes: readonly Etape[]): void =>
      etapes.forEach((e) => {
        ids.add(e.id);
        if (e.type === 'decision' || e.type === 'parallele') e.chemins.forEach((c) => (ids.add(c.id), noter(c.etapes)));
      });
    noter(accueil.etapes);

    const graphe = projeterEnGrapheDeFlux(accueil);

    for (const noeud of graphe.noeuds) {
      const o = noeud.origine;
      if (o.sorte === 'etape') expect(ids.has(o.etapeId)).toBe(true);
      else if (o.sorte === 'chemin') expect(ids.has(o.cheminId)).toBe(true);
      else expect(['debut', 'fin']).toContain(noeud.id);
    }
  });

  it('donne à chaque nœud et à chaque arc un identifiant unique', () => {
    const { accueil } = atelierExemple();

    const graphe = projeterEnGrapheDeFlux(accueil);

    expect(new Set(graphe.noeuds.map((n) => n.id)).size).toBe(graphe.noeuds.length);
    expect(new Set(graphe.arcs.map((a) => a.id)).size).toBe(graphe.arcs.length);
  });

  it('fait hériter l’acteur de l’étape précédente quand le récit ne le dit pas', () => {
    const gen = compteur();
    const sansActeur = creerActivite(gen, '', 'Classer le dossier');
    const processus = processusAvec(gen, [creerActivite(gen, 'Manager', 'Valider la demande'), sansActeur]);

    const graphe = projeterEnGrapheDeFlux(processus);

    expect(graphe.noeuds.find((n) => n.id === sansActeur.id)?.acteur).toBe('Manager');
    expect(graphe.noeuds.find((n) => n.genre === 'debut')?.acteur).toBe('Manager');
  });
});

describe('jeu de jetons', () => {
  it('trouve sains les trois récits d’exemple', () => {
    const { accueil, achat, paie } = atelierExemple();

    expect([accueil, achat, paie].map((p) => jouerLesJetons(projeterEnGrapheDeFlux(p)).sain)).toEqual([true, true, true]);
  });

  it('voit le blocage d’une jonction quand un chemin parallèle s’est terminé (défaut F3)', () => {
    const gen = compteur();
    const decision: Etape = {
      ...creerDecision(gen, 'Manager', 'Continuer ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Abandon' })],
    };
    const parallele: Etape = {
      ...creerParallele(gen),
      chemins: [creerCheminParallele(gen, [decision]), creerCheminParallele(gen, [creerActivite(gen, 'Manager', 'Prévenir l’équipe')])],
    };

    const bilan = jouerLesJetons(projeterEnGrapheDeFlux(processusAvec(gen, [parallele])));

    expect(bilan.sain).toBe(false);
    expect(bilan.defauts.some((d) => d.sorte === 'blocage')).toBe(true);
  });

  it('voit l’étape que personne n’atteint (défaut F2)', () => {
    const gen = compteur();
    const suite = creerActivite(gen, 'Manager', 'Archiver le dossier');
    const decision: Etape = {
      ...creerDecision(gen, 'Manager', 'Est-ce conforme ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui', [], { libelle: 'Accepté' }), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Refusé' })],
    };

    const bilan = jouerLesJetons(projeterEnGrapheDeFlux(processusAvec(gen, [decision, suite])));

    expect(bilan.defauts).toContainEqual({ sorte: 'noeud-jamais-atteint', noeudId: suite.id });
  });

  it('dit que son bilan ne prouve rien quand la limite l’a interrompu', () => {
    const { accueil } = atelierExemple();

    const bilan = jouerLesJetons(projeterEnGrapheDeFlux(accueil), 3);

    expect(bilan).toMatchObject({ complet: false, sain: false, etatsExplores: 3 });
  });
});
