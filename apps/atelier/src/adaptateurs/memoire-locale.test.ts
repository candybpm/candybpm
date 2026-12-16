// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { garder, relire } from './memoire-locale';

const V3 = 'atelier-de-processus:v3';
const V4 = 'atelier-de-processus:v4';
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
    expect(localStorage.getItem(V4)).toBe(JSON.stringify(vide));
  });

  it('préfère ce que la 1.1 a gardé, quoi qu’une page 1.0 ait écrit depuis', () => {
    garder(vide);
    localStorage.setItem(V3, 'écrit par une 1.0');
    expect(relire()).toEqual(vide);
  });

  it('met de côté ce qu’elle ne sait pas lire, au lieu de le perdre', () => {
    localStorage.setItem(V4, '{"processus":{"p":{"nouveau":true}}}');
    expect(relire()).toBeNull();
    garder(vide);
    expect(localStorage.getItem('atelier-de-processus:illisible')).toBe('{"processus":{"p":{"nouveau":true}}}');
  });

  it('mémoire pleine : la copie de la 1.0 laisse la place, et revient si cela ne suffit pas', () => {
    const poser = Storage.prototype.setItem;
    const plein = (toujours: boolean) =>
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, cle: string, valeur: string) {
        if (cle === V4 && (toujours || this.getItem(V3) !== null)) throw new Error('plein');
        poser.call(this, cle, valeur);
      });
    localStorage.setItem(V3, 'ancien');
    plein(true);
    expect(garder(vide)).toBe(false);
    expect(localStorage.getItem(V3)).toBe('ancien');
    vi.restoreAllMocks();
    plein(false);
    expect(garder(vide)).toBe(true);
    expect(localStorage.getItem(V3)).toBeNull();
  });
});
