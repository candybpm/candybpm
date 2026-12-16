// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ADRESSE_DES_AVIS, lienDuCourriel, navigateurLisible } from './avis';

describe('le mail préparé', () => {
  it('garde accents, retours à la ligne et signes qui couperaient un lien', () => {
    const lien = new URL(lienDuCourriel('Avis & idées', 'À 100 % ?\nOui # non & peut-être'));

    expect(lien.pathname).toBe(ADRESSE_DES_AVIS);
    expect(lien.searchParams.get('subject')).toBe('Avis & idées');
    expect(lien.searchParams.get('body')).toBe('À 100 % ?\r\nOui # non & peut-être');
  });
});

describe('le navigateur, en clair', () => {
  it.each([
    ['Edge 142, Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0'],
    ['Chrome 142, macOS', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'],
    ['Firefox 144, Linux', 'Mozilla/5.0 (X11; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0'],
    ['Safari 26, macOS', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'],
    ['', 'un navigateur inconnu'],
  ])('%s', (attendu, agent) => expect(navigateurLisible(agent)).toBe(attendu));
});
