// @vitest-environment jsdom
/**
 * L'accessibilité, rejouée à chaque pull request : axe-core passe sur l'écran de chaque processus d'exemple,
 * en français puis en anglais, de jour puis de nuit.
 *
 * jsdom ne dessine rien : ce qui tient au rendu (contraste, taille des cibles, texte visible) est l'affaire
 * de l'audit en navigateur, `pnpm audit-rgaa`. Ici, la structure : noms accessibles, rôles et attributs ARIA,
 * étiquettes des champs, langue, titres, listes, identifiants uniques.
 */
import { cleanup, render } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { Atelier } from './Atelier';
import { atelierDExemple } from './exemple';
import { compteur } from '../../../tests/appui/recits';

afterEach(cleanup);

/** Ce que jsdom ne sait pas juger, faute de mise en page. */
const SANS_RENDU = ['color-contrast', 'color-contrast-enhanced', 'target-size', 'label-content-name-mismatch', 'scrollable-region-focusable'];

const auditer = async () => {
  const r = await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules: Object.fromEntries(SANS_RENDU.map((id) => [id, { enabled: false }])),
    resultTypes: ['violations'],
  });
  return r.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
};

describe('l’accessibilité de l’écran', () => {
  for (const langue of ['fr', 'en'] as const)
    for (const theme of ['jour', 'nuit'] as const)
      it(`n’a aucune violation axe sur les processus d’exemple (${langue}, ${theme})`, async () => {
        const gen = compteur();
        const { atelier } = atelierDExemple(gen, langue);
        for (const id of Object.keys(atelier.processus)) {
          document.documentElement.lang = langue;
          // Ce que porte index.html, que jsdom ne charge pas.
          document.title = 'candyBPM';
          render(<Atelier depart={atelier} ouvert={id} gen={gen} apparence={{ langue, theme, recitADroite: false }} aujourdhui={() => '2026-12-12'} />);
          expect(await auditer(), `processus ${atelier.processus[id]?.nom}`).toEqual([]);
          cleanup();
        }
      });
});
