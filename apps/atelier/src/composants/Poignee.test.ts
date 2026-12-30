import { describe, expect, it } from 'vitest';
import { borner, colonnes, RECIT_AU_MOINS, SCHEMA_AU_MOINS } from './Poignee';

describe('la largeur du récit', () => {
  it('laisse au récit et au schéma de quoi se lire', () => {
    expect(borner(600, 1400)).toBe(600);
    expect(borner(10, 1400)).toBe(RECIT_AU_MOINS);
    expect(borner(5000, 1400)).toBe(1400 - 12 - SCHEMA_AU_MOINS);
  });

  it('garde les colonnes d’origine tant que personne n’a rien réglé, et suit le côté du récit', () => {
    expect(colonnes(undefined, false)).toBe('minmax(24rem, 32rem) 12px minmax(0, 1fr)');
    expect(colonnes(600, true)).toBe('minmax(0, 1fr) 12px clamp(320px, 600px, calc(100% - 396px))');
  });
});
