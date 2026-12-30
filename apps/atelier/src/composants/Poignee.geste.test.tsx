// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Poignee } from './Poignee';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('dans Safari, appuyer sur la poignée ne commence pas une sélection de texte, et lui donne le focus', () => {
  vi.stubGlobal('GestureEvent', class {});
  render(<Poignee zone={{ current: null }} recitADroite={false} largeur={undefined} surLargeur={() => undefined} />);
  const poignee = screen.getByRole('separator', { name: 'Largeur du récit' });
  const appui = createEvent.mouseDown(poignee);

  fireEvent(poignee, appui);

  expect(appui.defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(poignee);
});
