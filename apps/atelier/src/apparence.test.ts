/** Garde du système visuel de l'atelier : une taille, un arrondi ou un bouton hors du système se voit ici, pas à l'écran. */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const DOSSIERS = [import.meta.dirname, resolve(import.meta.dirname, 'composants')];
const vues = DOSSIERS.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).map((f) => ({ f, texte: readFileSync(resolve(d, f), 'utf8') })));
const trouve = (motif: RegExp, admis: readonly string[] = []) => vues.flatMap(({ f, texte }) => [...texte.matchAll(motif)].filter((t) => !admis.includes(t[1]!)).map((t) => `${f} : ${t[0]}`));

it('sept tailles de texte, pas une de plus', () => {
  expect(vues.length).toBeGreaterThan(20);
  expect(trouve(/text-\[([\d.]+)px\]/g, ['12', '13', '14', '15', '17', '20', '24'])).toEqual([]);
  expect(trouve(/\btext-(xs|sm|base|lg|xl|\dxl)\b/g)).toEqual([]);
});

it('un arrondi par sorte d’objet', () => {
  // 3 px : les coins dessinés sur la capture d'un avis.
  expect(trouve(/\brounded-(\[[^\]]+\]|sm|md|lg|xl|2xl|3xl)/g, ['lg', '[10px]', 'xl', '2xl', '[20px]', '[3px]'])).toEqual([]);
});

it('un bouton plein vient du système, et un bouton éteint l’est partout autant', () => {
  expect(trouve(/className="[^"]*\bbg-(?:accent|chaud) [^"]*\btext-feuille\b[^"]*"/g)).toEqual([]);
  expect(trouve(/disabled:opacity-(\d+)/g, ['45'])).toEqual([]);
});

it('un seul trait sous les champs, jamais de pointillé', () => {
  const feuille = readFileSync(resolve(import.meta.dirname, 'styles.css'), 'utf8');
  expect(feuille).not.toMatch(/dotted|dashed/);
});
