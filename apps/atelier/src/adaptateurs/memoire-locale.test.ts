// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { garder, relire } from './memoire-locale';

const V3 = 'atelier-de-processus:v3';
const V4 = 'atelier-de-processus:v4';
const V5 = 'atelier-de-processus:v5';
const V6 = 'atelier-de-processus:v6';
const vide = { processus: {} };

describe('La mémoire du navigateur', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('relit ce que la 1.0 a gardé, puis écrit ailleurs sans y toucher', () => {
    const ancien = JSON.stringify(vide);
    localStorage.setItem(V3, ancien);
    expect(relire()).toEqual(vide);
    expect(garder(vide)).toBe(true);
    expect(localStorage.getItem(V3)).toBe(ancien);
    expect(localStorage.getItem(V6)).toBe(JSON.stringify(vide));
  });

  it('relit d’abord la 1.1, plus récente que la 1.0, et n’y touche pas non plus', () => {
    const dans11 = JSON.stringify({ processus: {}, note: '1.1' });
    localStorage.setItem(V3, 'illisible');
    localStorage.setItem(V4, dans11);
    expect(relire()).toEqual(vide);
    garder(vide);
    expect(localStorage.getItem(V4)).toBe(dans11);
  });

  it('relit d’abord la 1.2, la plus récente des trois, et n’y touche pas : elle refuserait « on rejoint » et recouvrirait tout', () => {
    const dans12 = JSON.stringify({ processus: {}, note: '1.2' });
    localStorage.setItem(V4, 'illisible');
    localStorage.setItem(V5, dans12);
    expect(relire()).toEqual(vide);
    garder(vide);
    expect(localStorage.getItem(V5)).toBe(dans12);
    expect(localStorage.getItem(V6)).toBe(JSON.stringify(vide));
  });

  it('préfère ce qu’elle a gardé, quoi qu’une page plus ancienne ait écrit depuis', () => {
    garder(vide);
    localStorage.setItem(V5, 'écrit par une 1.2');
    localStorage.setItem(V4, 'écrit par une 1.1');
    localStorage.setItem(V3, 'écrit par une 1.0');
    expect(relire()).toEqual(vide);
  });

  it('met de côté ce qu’elle ne sait pas lire, au lieu de le perdre', () => {
    localStorage.setItem(V6, '{"processus":{"p":{"nouveau":true}}}');
    expect(relire()).toBeNull();
    garder(vide);
    expect(localStorage.getItem('atelier-de-processus:illisible')).toBe('{"processus":{"p":{"nouveau":true}}}');
  });

  it('mémoire pleine : les copies d’avant laissent la place, et reviennent si cela ne suffit pas', () => {
    const poser = Storage.prototype.setItem;
    const plein = (toujours: boolean) =>
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, cle: string, valeur: string) {
        if (cle === V6 && (toujours || this.getItem(V3) !== null)) throw new Error('plein');
        poser.call(this, cle, valeur);
      });
    localStorage.setItem(V3, 'ancien');
    localStorage.setItem(V4, 'moins ancien');
    plein(true);
    expect(garder(vide)).toBe(false);
    expect([localStorage.getItem(V3), localStorage.getItem(V4)]).toEqual(['ancien', 'moins ancien']);
    vi.restoreAllMocks();
    plein(false);
    expect(garder(vide)).toBe(true);
    expect(localStorage.getItem(V3)).toBeNull();
  });
});
