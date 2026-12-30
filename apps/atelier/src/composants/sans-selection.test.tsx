// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sansSelection } from './sans-selection';

beforeEach(() => void vi.stubGlobal('GestureEvent', class {}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const appuyerSur = (nom: string): boolean => {
  const cible = screen.getByTestId(nom);
  const appui = createEvent.mouseDown(cible);
  fireEvent(cible, appui);
  return appui.defaultPrevented;
};

it('dans Safari, un appui ne commence pas de sélection, et le focus va où le navigateur l’aurait mis', () => {
  render(
    <>
      <input data-testid="ailleurs" />
      <div onMouseDown={sansSelection}>
        <span data-testid="fond" />
        <div tabIndex={0} data-testid="symbole">
          <span data-testid="texte du symbole" />
        </div>
        <input data-testid="champ" />
      </div>
    </>,
  );
  screen.getByTestId('ailleurs').focus();

  const focus = vi.spyOn(screen.getByTestId('symbole'), 'focus');

  expect(appuyerSur('texte du symbole')).toBe(true);
  // Le cadre bleu reste au clavier.
  expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
  expect(document.activeElement).toBe(screen.getByTestId('symbole'));

  screen.getByTestId('ailleurs').focus();
  expect(appuyerSur('fond')).toBe(true);
  expect(document.activeElement).toBe(document.body);

  expect(appuyerSur('champ')).toBe(false);
});

it('ailleurs que dans Safari, l’appui est laissé au navigateur', () => {
  vi.unstubAllGlobals();
  render(<span data-testid="fond" onMouseDown={sansSelection} />);

  expect(appuyerSur('fond')).toBe(false);
});
