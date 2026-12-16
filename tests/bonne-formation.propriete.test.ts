/**
 * Garde de la propriété « tout récit bien formé donne un diagramme sain » :
 * des récits tirés au hasard sont projetés puis joués en jetons.
 * La graine est fixée : un échec se rejoue à l'identique.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { verifierBonneFormation } from '@atelier/domaine';
import { jouerLesJetons, projeterEnGrapheDeFlux } from '@atelier/projections';
import { recitsAuHasard as recits } from './appui/hasard';

const reglages = { seed: 20261212, numRuns: 300 };
/** Au-delà, le récit tiré est écarté : un bilan interrompu ne prouve rien, on ne s'appuie pas dessus. */
const LIMITE = 4_000;
/** Cinq secondes sur un poste, plus d'une minute sur la machine de la CI quand elle est chargée. */
const DELAI = 180_000;

describe('propriété : bonne formation du récit et santé du diagramme', () => {
  it('un récit sans constat donne un graphe où aucun déroulement ne se bloque et où tout sert', () => {
    fc.assert(
      fc.property(recits, (processus) => {
        fc.pre(verifierBonneFormation(processus).length === 0);
        const bilan = jouerLesJetons(projeterEnGrapheDeFlux(processus), LIMITE);
        fc.pre(bilan.complet);
        expect(bilan.defauts).toEqual([]);
      }),
      reglages,
    );
  }, DELAI);

  it('une étape déclarée inatteignable n’est traversée par aucun déroulement', () => {
    fc.assert(
      fc.property(recits, (processus) => {
        const inatteignables = verifierBonneFormation(processus).flatMap((c) => (c.code === 'etape-inatteignable' ? [c.etapeId] : []));
        fc.pre(inatteignables.length > 0);
        const graphe = projeterEnGrapheDeFlux(processus);
        const bilan = jouerLesJetons(graphe, LIMITE);
        fc.pre(bilan.complet);
        const jamais = bilan.defauts.flatMap((d) => (d.sorte === 'noeud-jamais-atteint' ? [d.noeudId] : []));
        // Le nœud par lequel on entre dans l'étape : le sien, ou le début du cadre d'un sous-processus déplié.
        const entree = (id: string): string =>
          graphe.noeuds.find((n) => n.id === id)?.id ?? graphe.noeuds.find((n) => n.genre === 'debut-du-sous-processus' && n.origine?.sorte === 'etape' && n.origine.etapeId === id)?.id ?? id;
        // Le contenu d'un sous-processus replié n'est pas dessiné : aucun jeton ne peut l'y traverser, ni l'y montrer.
        const dessines = new Set(graphe.noeuds.map((n) => n.id));
        for (const id of inatteignables.filter((i) => dessines.has(entree(i)))) expect(jamais).toContain(entree(id));
      }),
      reglages,
    );
  }, DELAI);

  it('un graphe malsain vient toujours d’un récit qui porte un constat', () => {
    fc.assert(
      fc.property(recits, (processus) => {
        const bilan = jouerLesJetons(projeterEnGrapheDeFlux(processus), LIMITE);
        fc.pre(bilan.complet && !bilan.sain);
        expect(verifierBonneFormation(processus).length).toBeGreaterThan(0);
      }),
      reglages,
    );
  }, DELAI);
});
