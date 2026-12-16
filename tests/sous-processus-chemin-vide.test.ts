/**
 * Un chemin sans étape, dans un sous-processus, file sous les symboles sur sa propre rangée : le cadre doit descendre
 * jusqu'à lui. Sans quoi la flèche en sort et y revient, ce que BPMN interdit.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, creerCheminDeDecision, creerDecision, creerImprevu, creerSousProcessus, type Etape, type GenerateurId } from '@atelier/domaine';
import { disposer, projeterEnGrapheDeFlux } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const CONTENUS: readonly [string, (gen: GenerateurId) => Etape][] = [
  ['un délai sans étape', (gen) => ({ ...creerActivite(gen, '', 'Préparer'), imprevus: [creerImprevu(gen, 'delai', '8 jours')] })],
  ['une réponse sans étape', (gen) => ({ ...creerDecision(gen, '', 'Complet ?'), chemins: [creerCheminDeDecision(gen, 'Non', [creerActivite(gen, '', 'Compléter')]), creerCheminDeDecision(gen, 'Oui')] })],
];

describe('un chemin vide reste dans le cadre de son sous-processus', () => {
  for (const [nom, contenu] of CONTENUS)
    for (const bord of [false, true])
      for (const repete of [false, true])
        it(`${nom}${bord ? ', avec un délai sur le cadre' : ''}${repete ? ', refait pour chaque élément' : ''}`, () => {
          const gen = compteur();
          const sp = {
            ...creerSousProcessus(gen, 'A', 'Instruire', [contenu(gen)]),
            ...(bord ? { imprevus: [creerImprevu(gen, 'delai', '30 jours', [creerActivite(gen, 'A', 'Reprendre')])] } : {}),
            ...(repete ? { repetition: { quoi: 'dossier', mode: 'a-la-suite' as const } } : {}),
          };
          const g = projeterEnGrapheDeFlux(processusAvec(gen, [sp, creerActivite(gen, 'A', 'Notifier')]));
          const d = disposer(g);
          const cadre = d.cadres[0]!;
          const dedans = new Set(g.noeuds.filter((n) => n.dans === sp.id).map((n) => n.id));
          const internes = g.arcs.filter((a) => dedans.has(a.de) && dedans.has(a.vers)).map((a) => a.id);
          expect(internes.length).toBeGreaterThan(2);
          for (const arc of d.arcs.filter((a) => internes.includes(a.id)))
            for (const [, y] of arc.points) {
              expect(y).toBeGreaterThan(cadre.y);
              expect(y).toBeLessThan(cadre.y + cadre.hauteur);
            }
          // Ce que porte le bas du cadre ne tombe sur rien.
          for (const n of d.noeuds.filter((x) => !dedans.has(x.id) && g.noeuds.find((m) => m.id === x.id)?.accroche === undefined && x.x > cadre.x && x.x < cadre.x + cadre.largeur))
            expect(n.y - n.demiHauteur).toBeGreaterThan(cadre.y + cadre.hauteur);
        });
});
