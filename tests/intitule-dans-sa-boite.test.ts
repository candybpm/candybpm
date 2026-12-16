/**
 * Un intitulé trop long pour sa boîte : le schéma le coupe, sans jamais déborder, et le coach montre ce qu'on en lit.
 * Les deux s'appuient sur la même mesure : le conseil dit exactement ce qui est dessiné.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, creerImprevu, creerSousProcessus, type Etape, type Executant, type NatureDImprevu } from '@atelier/domaine';
import { coacher, projeterEnGrapheDeFlux, texteDansLaBoite, type Langue } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const LONG = 'Réceptionner les justificatifs complémentaires manquants';
const JUSTE = 'Contrôler les justificatifs reçus hier';

const etudier = (faire: (gen: ReturnType<typeof compteur>) => Etape, langue: Langue = 'fr') => {
  const gen = compteur();
  const etape = faire(gen);
  const p = processusAvec(gen, [etape]);
  const g = projeterEnGrapheDeFlux(p);
  const coupes = coacher(p, g, langue).filter((c) => c.regle === 'intitule-coupe');
  const noeud = g.noeuds.find((n) => n.id === etape.id);
  return { coupes, ecrit: noeud && texteDansLaBoite(g, noeud, noeud.libelle) };
};

describe('L’intitulé tient-il dans sa boîte ?', () => {
  it('trop long, le schéma le coupe et le coach montre ce qu’on en lit, même à moins de neuf mots', () => {
    const { coupes, ecrit } = etudier((g) => creerActivite(g, 'A', LONG));
    expect(LONG.split(' ').length).toBeLessThan(9);
    expect(ecrit!.tient).toBe(false);
    expect(ecrit!.lignes).toHaveLength(3);
    expect(ecrit!.lignes.at(-1)).toMatch(/…$/);
    expect(coupes).toHaveLength(1);
    expect(coupes[0]!.objet).toBe(ecrit!.lignes.join(' '));
    expect(coupes[0]!.pourquoi.replace(/[\u00a0\u202f]/g, ' ')).toContain(`« ${coupes[0]!.objet} »`);
    expect(etudier((g) => creerActivite(g, 'A', LONG), 'en').coupes[0]!.titre).toBe('The label does not fit in its box');
  });

  it('court, rien n’est dit ni coupé ; vide non plus', () => {
    for (const libelle of [JUSTE, 'Vérifier', '']) {
      const { coupes, ecrit } = etudier((g) => creerActivite(g, 'A', libelle));
      expect(coupes, libelle).toEqual([]);
      expect(ecrit!.lignes.join(' '), libelle).toBe(libelle);
    }
  });

  it('une boîte marquée a moins de place : le même texte peut tenir dans l’une et pas dans l’autre', () => {
    const libelle = 'Contrôler les justificatifs reçus hier au soir';
    const executants: readonly Executant[] = ['personne', 'ecran', 'main', 'logiciel', 'regle'];
    const vus = executants.map((executant) => etudier((g) => ({ ...creerActivite(g, 'A', libelle), executant })).coupes.length);
    expect(vus).toEqual([0, 1, 1, 1, 1]);
  });

  it('un sous-processus replié tient dans une boîte ; déplié, son nom a la place du cadre', () => {
    const faire = (replie: boolean, natures: readonly NatureDImprevu[] = [], libelle = LONG) => (g: ReturnType<typeof compteur>): Etape => ({
      ...creerSousProcessus(g, 'A', libelle, [creerActivite(g, '', 'Faire')]),
      ...(replie ? { replie: true as const } : {}),
      ...(natures.length ? { imprevus: natures.map((n) => creerImprevu(g, n, 'Cas')) } : {}),
    });
    expect(etudier(faire(true)).coupes).toHaveLength(1);
    expect(etudier(faire(false)).coupes).toEqual([]);
    // Cinq événements sur son bord : son « + » remonte, et il ne reste que deux lignes.
    const cinq = ['relance', 'message', 'condition', 'delai', 'echec'] as const;
    const troisLignes = 'Contrôler les justificatifs reçus hier soir';
    expect(etudier(faire(true, [], troisLignes)).coupes).toEqual([]);
    expect(etudier(faire(true, cinq, troisLignes)).coupes).toHaveLength(1);
  });

  it('un mot plus long que la boîte est coupé lui aussi : rien ne déborde', () => {
    const { coupes, ecrit } = etudier((g) => creerActivite(g, 'A', 'Ouvrir https://exemple.test/dossiers/2026/12/pieces/justificatives'));
    for (const l of ecrit!.lignes) expect(l.length).toBeLessThanOrEqual(19);
    expect(coupes).toHaveLength(1);
  });
});
