// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MoyensDeLAvis } from '../adaptateurs/avis';
import { Version } from './Version';

afterEach(cleanup);

const moyens = (): MoyensDeLAvis => ({
  navigateur: 'Chrome 142, Windows',
  photographier: vi.fn(() => Promise.reject(new Error('toile indisponible'))),
  copierLImage: vi.fn(),
  copierLeTexte: vi.fn(() => Promise.reject(new Error('refusé'))),
  telechargerLImage: vi.fn(),
  ouvrirLaMessagerie: vi.fn(),
});

describe('donner un avis', () => {
  it('ne propose rien quand la page n’en a pas les moyens', () => {
    render(<Version langue="fr" />);

    expect(screen.queryByText('Donner un avis')).toBeNull();
  });

  it('ne photographie rien sans qu’on le demande, et prépare le mail', async () => {
    const m = moyens();
    render(<Version langue="fr" avis={m} />);
    fireEvent.click(screen.getByText('Donner un avis'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Une idée' } });
    fireEvent.click(screen.getByText('Préparer le mail'));
    await screen.findByText('Le mail est prêt');

    expect(m.photographier).not.toHaveBeenCalled();
    expect(m.copierLImage).not.toHaveBeenCalled();
    expect(m.ouvrirLaMessagerie).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText('Copier le texte'));
    await screen.findByText('Ce navigateur refuse la copie.');
  });

  it('une capture impossible se dit, se décoche, et n’empêche pas l’avis', async () => {
    const m = moyens();
    render(<Version langue="fr" avis={m} />);
    fireEvent.click(screen.getByText('Donner un avis'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Une idée' } });
    const tape = screen.getByRole<HTMLInputElement>('checkbox');
    fireEvent.click(tape);
    await screen.findByText(/n’a pas pu faire la capture/);

    expect(tape.checked).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Préparer le mail' }).disabled).toBe(false);
  });
});
