import { describe, expect, it } from 'vitest';
import { legende, lire, projeterEnGrapheDeFlux } from '@atelier/projections';
import { atelierExemple, compteur, processusAvec } from '../../../tests/appui/recits';

describe('légende du schéma', () => {
  const { accueil } = atelierExemple();
  const graphe = projeterEnGrapheDeFlux(accueil);

  it('ne montre que les symboles employés, dans l’ordre de lecture, avec leurs occurrences', () => {
    const l = legende(graphe);
    expect(l.map((e) => e.cle)).toEqual([
      'debut', 'activite', 'appel', 'attente-echeance', 'aiguillage', 'ouverture-parallele', 'jonction-parallele', 'fin',
    ]);
    const activites = l.find((e) => e.cle === 'activite');
    expect(activites?.noeuds).toEqual(graphe.noeuds.filter((n) => n.genre === 'activite').map((n) => n.id));
    // Deux fins : l'issue du processus et la rupture du contrat.
    expect(l.at(-1)?.noeuds).toHaveLength(2);
  });

  it('reprend mot pour mot le nom et la règle que donne la lecture d’un symbole, dans les deux langues', () => {
    for (const langue of ['fr', 'en'] as const)
      for (const entree of legende(graphe, langue)) {
        const noeud = graphe.noeuds.find((n) => n.id === entree.noeuds[0]);
        const lecture = lire(noeud!, graphe, null, langue);
        expect([entree.symbole, entree.forme, entree.regle]).toEqual([lecture.symbole, lecture.forme, lecture.regle]);
      }
    expect(legende(graphe, 'en')[0]?.symbole).toBe('Start event');
  });

  it('un récit vide n’a que son début et sa fin', () => {
    const gen = compteur();
    expect(legende(projeterEnGrapheDeFlux(processusAvec(gen, []))).map((e) => e.cle)).toEqual(['debut', 'fin']);
  });
});
