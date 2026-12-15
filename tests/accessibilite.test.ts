/**
 * Accessibilité mesurée, pas supposée.
 * - Contraste WCAG 2.1, calculé depuis la feuille de style : 4,5:1 pour le texte (AA),
 *   3:1 pour les symboles du schéma et les contours qui portent un sens (1.4.11).
 * - Les deux thèmes : le bloc « nuit » du bouton et celui du réglage système restent identiques.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../apps/atelier/src/styles.css'), 'utf8');

const bloc = (debut: string): Record<string, string> => {
  const i = css.indexOf(debut);
  const corps = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  return Object.fromEntries([...corps.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1] as string, (m[2] as string).toLowerCase()]));
};

const THEMES = { jour: bloc("[data-theme='jour'] {"), nuit: bloc("[data-theme='nuit'] {") };

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Mélange une couleur posée avec une opacité sur un fond (ex. un fond à 70 %). */
const melange = (avant: string, fond: string, opacite: number): string =>
  `#${[1, 3, 5]
    .map((i) => Math.round(parseInt(avant.slice(i, i + 2), 16) * opacite + parseInt(fond.slice(i, i + 2), 16) * (1 - opacite)).toString(16).padStart(2, '0'))
    .join('')}`;

export const contraste = (a: string, b: string): number => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
};

type Couleurs = Record<string, string>;
/** [ce qu'on lit, sur quoi, seuil, où on le voit] */
const COUPLES: [(c: Couleurs) => string, (c: Couleurs) => string, number, string][] = [
  [(c) => c.encre!, (c) => c.fond!, 4.5, 'texte sur le papier'],
  [(c) => c.encre!, (c) => c.feuille!, 4.5, 'texte sur une carte'],
  [(c) => c.encre!, (c) => c.creux!, 4.5, 'texte d’un bouton survolé'],
  [(c) => c['encre-douce']!, (c) => c.feuille!, 4.5, 'texte secondaire sur une carte'],
  [(c) => c['encre-douce']!, (c) => c.fond!, 4.5, 'texte secondaire sur le papier'],
  [(c) => c['encre-douce']!, (c) => c.creux!, 4.5, 'texte secondaire survolé'],
    [(c) => c['encre-douce']!, (c) => melange(c['accent-doux']!, c.feuille!, 0.7), 4.5, 'attente dans le déroulement'],
  [(c) => c.accent!, (c) => c.feuille!, 4.5, 'lien et bouton d’accent'],
  [(c) => c.accent!, (c) => c.fond!, 4.5, 'réponse écrite sur une flèche'],
  [(c) => c.accent!, (c) => melange(c['accent-doux']!, c.feuille!, 0.7), 4.5, 'titre « À retenir »'],
  [(c) => c.feuille!, (c) => c.accent!, 4.5, 'texte d’un bouton plein'],
  [(c) => c.encre!, (c) => c['accent-doux']!, 4.5, 'règle à retenir'],
  [(c) => c.chaud!, (c) => c.feuille!, 4.5, 'avertissement sur une carte'],
  [(c) => c.chaud!, (c) => c['chaud-doux']!, 4.5, 'bouton d’un bandeau d’alerte'],
  [(c) => c.encre!, (c) => c['chaud-doux']!, 4.5, 'texte d’un bandeau d’alerte'],
  [(c) => c['sym-trait']!, (c) => c.feuille!, 3, 'contour d’une activité'],
  [(c) => c['sym-debut']!, (c) => c['sym-debut-fond']!, 3, 'événement de début'],
  [(c) => c['sym-fin']!, (c) => c['sym-fin-fond']!, 3, 'événement de fin'],
  [(c) => c['sym-attente']!, (c) => c['sym-attente-fond']!, 3, 'attente'],
  [(c) => c['sym-passerelle']!, (c) => c['sym-passerelle-fond']!, 3, 'passerelle'],
  [(c) => c['sym-debut']!, (c) => c.fond!, 3, 'début sur une bande grise'],
  [(c) => c['sym-passerelle']!, (c) => c.feuille!, 3, 'passerelle sur une bande blanche'],
  [(c) => c['encre-douce']!, (c) => c.feuille!, 3, 'flèches du schéma'],
  [(c) => c.accent!, (c) => c.fond!, 3, 'contour de focus'],
];

describe('contraste des couleurs, dans les deux thèmes', () => {
  for (const [nom, couleurs] of Object.entries(THEMES))
    it(`thème ${nom} : chaque couple lu atteint son seuil WCAG`, () => {
      const ecarts = COUPLES.flatMap(([avant, fond, seuil, ou]) => {
        const r = contraste(avant(couleurs), fond(couleurs));
        return r + 1e-9 >= seuil ? [] : [`${ou} : ${r.toFixed(2)} < ${seuil}`];
      });
      expect(ecarts).toEqual([]);
    });

  it('l’exemple d’un blanc à remplir est écrit en pleine couleur', () => {
    expect(css).toMatch(/\.blanc::placeholder \{[^}]*color: var\(--encre-douce\);[^}]*opacity: 1;/);
  });

  it('le thème nuit du bouton et celui du réglage système sont le même', () => {
    const systeme = bloc(":root:not([data-theme='jour']) {");
    expect(systeme).toEqual(THEMES.nuit);
  });

  it('le calcul suit la définition WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(melange('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
