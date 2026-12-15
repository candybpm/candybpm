import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * Garde des contrastes (RGAA, critères 3.2 et 3.3) sur les jetons de styles.css, dans les deux ambiances.
 * Le texte demande 4,5:1 sur les fonds où il se pose ; un élément graphique qui porte une information
 * (symbole, pastille d'acteur) demande 3:1. Les pastilles redisent le nom écrit à côté d'elles :
 * la couleur n'est jamais seule à dire qui fait (critère 3.1), mais elle doit rester visible.
 */
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');

const jetons = (selecteur: string): Record<string, string> => {
  const debut = css.indexOf(selecteur);
  const bloc = css.slice(css.indexOf('{', debut) + 1, css.indexOf('}', debut));
  return Object.fromEntries([...bloc.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
};

const luminance = (hex: string): number => {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
};

const contraste = (a: string, b: string): number => {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair! + 0.05) / (sombre! + 0.05);
};

/** Le voile de l'acteur survolé dans le récit : sa teinte mêlée au fond, comme le fait color-mix. */
const voile = (teinte: string, fond: string, part: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) => Math.round(part * parseInt(teinte.slice(i, i + 2), 16) + (1 - part) * parseInt(fond.slice(i, i + 2), 16)))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('');

/** La part de couleur du voile, telle que styles.css la pose. */
const PART_DU_VOILE = Number(/--part-du-voile:\s*([\d.]+)%/.exec(css)?.[1]) / 100;

const AMBIANCES = { jour: jetons(":root,\n[data-theme='jour']"), nuit: jetons("[data-theme='nuit']") };
const ACTEURS = Array.from({ length: 8 }, (_, i) => `acteur-${i}`);
const FONDS = ['feuille', 'fond', 'bande', 'creux'];

describe.each(Object.entries(AMBIANCES))('contrastes, ambiance %s', (_, j) => {
  it('lit tous les jetons attendus', () => {
    for (const nom of ['encre', 'encre-douce', ...FONDS, ...ACTEURS]) expect(j[nom], nom).toMatch(/^#/);
  });

  it('écrit le texte à 4,5:1 au moins sur chaque fond', () => {
    for (const texte of ['encre', 'encre-douce'])
      for (const fond of FONDS) expect(contraste(j[texte]!, j[fond]!), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(4.5);
  });

  it('trace le focus, en accent, à 3:1 au moins sur chaque fond (RGAA 3.3, 10.7)', () => {
    for (const fond of FONDS) expect(contraste(j['accent']!, j[fond]!), `accent sur ${fond}`).toBeGreaterThanOrEqual(3);
  });

  it('écrit le texte d’accent, et le texte clair sur l’accent, à 4,5:1 au moins', () => {
    expect(contraste(j['accent']!, j['feuille']!), 'accent sur feuille').toBeGreaterThanOrEqual(4.5);
    expect(contraste(j['feuille']!, j['accent']!), 'feuille sur accent').toBeGreaterThanOrEqual(4.5);
  });

  it('garde chaque pastille d’acteur à 3:1 au moins sur les fonds du récit et des couloirs', () => {
    for (const acteur of ACTEURS)
      for (const fond of FONDS) expect(contraste(j[acteur]!, j[fond]!), `${acteur} sur ${fond}`).toBeGreaterThanOrEqual(3);
  });

  it('laisse le texte lisible sous le voile de l’acteur survolé', () => {
    expect(PART_DU_VOILE).toBeGreaterThan(0);
    for (const acteur of ACTEURS)
      for (const texte of ['encre', 'encre-douce']) {
        const fond = voile(j[acteur]!, j.feuille!, PART_DU_VOILE);
        expect(contraste(j[texte]!, fond), `${texte} sous le voile de ${acteur}`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it('garde chaque symbole à 3:1 au moins sur son propre fond', () => {
    for (const famille of ['debut', 'fin', 'attente', 'passerelle'])
      expect(contraste(j[`sym-${famille}`]!, j[`sym-${famille}-fond`]!), famille).toBeGreaterThanOrEqual(3);
  });
});

it('donne à la nuit choisie par le système les mêmes jetons que la nuit choisie au bouton', () => {
  expect(jetons(":root:not([data-theme='jour'])")).toEqual(AMBIANCES.nuit);
});
