// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChampDuService, type ServicesEnPlus } from './ChampDuService';

afterEach(cleanup);

const Essai = ({ depart = '', connus = ['Ressources humaines', 'Achats', 'Comptabilité'], enPlus }: { depart?: string; connus?: string[]; enPlus?: () => ServicesEnPlus }) => {
  const [valeur, ecrire] = useState(depart);
  return (
    <>
      <ChampDuService valeur={valeur} connus={connus} enPlus={enPlus} etiquette="Service" exemple="quel service ?" surChange={ecrire} />
      <button type="button">Ailleurs</button>
    </>
  );
};
const champ = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Service' });
const proposes = () => screen.queryAllByRole('button').map((b) => b.textContent).filter((x) => x !== 'Ailleurs');

describe('le service du processus', () => {
  it('propose les services déjà nommés pendant qu’on est dans le champ, et seulement là', async () => {
    const u = userEvent.setup();
    render(<Essai />);
    expect(proposes()).toEqual([]);
    await u.click(champ());
    expect(proposes()).toEqual(['Ressources humaines', 'Achats', 'Comptabilité']);
    await u.click(screen.getByText('Comptabilité'));
    expect(champ().value).toBe('Comptabilité');
    expect(document.activeElement).toBe(champ());
    expect(proposes()).toEqual([]);

    await u.click(screen.getByText('Ailleurs'));
    await u.click(champ());
    expect(proposes()).toEqual(['Ressources humaines', 'Achats']);
    await u.click(screen.getByText('Ailleurs'));
    expect(proposes()).toEqual([]);
  });

  it('retient ceux qui ressemblent, sans regarder accents ni majuscules, et laisse écrire autre chose', async () => {
    const u = userEvent.setup();
    render(<Essai />);
    await u.type(champ(), 'COMPTABILITE');
    expect(proposes()).toEqual(['Comptabilité']);
    await u.type(champ(), ' générale');
    expect(proposes()).toEqual([]);
    expect(champ().value).toBe('COMPTABILITE générale');
  });

  it('se conduit au clavier : tabulation pour choisir, Échap pour fermer', async () => {
    const u = userEvent.setup();
    render(<Essai />);
    await u.tab();
    await u.keyboard('{Escape}');
    expect([proposes(), document.activeElement]).toEqual([[], champ()]);
    await u.keyboard('a{Backspace}{Tab}{Tab}{Enter}');
    expect([champ().value, proposes()]).toEqual(['Achats', []]);
    expect(document.activeElement).toBe(champ());
  });

  it('ajoute sous leur titre les services qu’une page connaît, sans redire ceux des récits, et les relit à chaque entrée', async () => {
    const u = userEvent.setup();
    let noms = ['Finances', 'ACHATS'];
    render(<Essai connus={['Achats']} enPlus={() => ({ titre: 'Ailleurs connus', noms })} />);
    await u.click(champ());
    expect(proposes()).toEqual(['Achats', 'Finances']);
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Services déjà nommés', 'Ailleurs connus']);
    await u.type(champ(), 'fin');
    expect(proposes()).toEqual(['Finances']);

    noms = ['Finances', 'Qualité'];
    await u.click(screen.getByText('Ailleurs'));
    await u.clear(champ());
    expect(proposes()).toEqual(['Achats', 'Finances', 'Qualité']);
    await u.click(screen.getByText('Qualité'));
    expect(champ().value).toBe('Qualité');
  });

  it('ne propose rien quand aucun autre processus n’a de service', async () => {
    render(<Essai connus={[]} />);
    await userEvent.setup().click(champ());
    expect(proposes()).toEqual([]);
    expect(champ().getAttribute('aria-describedby')).toBeNull();
  });
});
