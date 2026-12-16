import { describe, expect, it } from 'vitest';
import { resoudreLesCouleurs } from './image-svg';

describe('les couleurs de l’image du schéma', () => {
  const valeurDe = (v: string) => (v === '--encre' ? '#141823' : '');

  it('écrit la couleur à la place de la variable, sinon celle de repli', () => {
    expect(resoudreLesCouleurs('<a fill="var(--encre, #000)" stroke="var(--x, #fff)" color="var(--y)"/>', valeurDe)).toBe('<a fill="#141823" stroke="#fff" color="#000"/>');
  });

  it('rend une teinte transparente lisible par tous les logiciels', () => {
    expect(resoudreLesCouleurs('<a stroke="color-mix(in srgb, var(--encre) 22%, transparent)"/>', valeurDe)).toBe('<a stroke="rgba(20,24,35,0.22)"/>');
    expect(resoudreLesCouleurs('<a stroke="color-mix(in srgb, var(--x, #fa0) 22%, transparent)"/>', valeurDe)).toBe('<a stroke="rgba(255,170,0,0.22)"/>');
  });

  it('ne touche pas à un libellé qui parle de variables', () => {
    expect(resoudreLesCouleurs('<text>var(--encre)</text>', valeurDe)).toBe('<text>var(--encre)</text>');
  });
});
