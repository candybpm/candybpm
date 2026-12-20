import { describe, expect, it } from 'vitest';
import { cadreEntre, peindreLesMarques, pousser } from './marques';

const IMAGE = { largeur: 100, hauteur: 80 };

describe('les cadres sur la capture', () => {
  it('se tracent dans n’importe quel sens, sans sortir de l’image', () => {
    expect(cadreEntre({ x: 60, y: 50 }, { x: -20, y: 10 }, IMAGE)).toEqual({ x: 0, y: 10, largeur: 60, hauteur: 40 });
  });

  it('un simple clic ne pose rien', () => {
    expect(cadreEntre({ x: 10, y: 10 }, { x: 12, y: 60 }, IMAGE)).toBeNull();
  });

  it('au clavier, se déplacent ou s’agrandissent sans sortir de l’image', () => {
    const cadre = { x: 80, y: 10, largeur: 15, hauteur: 10 };

    expect(pousser(cadre, 50, 0, false, IMAGE)).toEqual({ ...cadre, x: 85 });
    expect(pousser(cadre, 50, -50, true, IMAGE)).toEqual({ ...cadre, largeur: 20, hauteur: 6 });
  });

  it('un masque est opaque, et passe avant les cadres qui entourent', () => {
    const gestes: string[] = [];
    const pinceau = { fillRect: () => gestes.push(`aplat ${String(pinceau.fillStyle)}`), strokeRect: () => gestes.push('contour'), fillStyle: '' };
    const cadre = { x: 0, y: 0, largeur: 10, hauteur: 10 };
    peindreLesMarques(pinceau as unknown as CanvasRenderingContext2D, [{ ...cadre, outil: 'entourer' }, { ...cadre, outil: 'masquer' }], 3, '#e6096b');

    expect(gestes).toEqual(['aplat #111827', 'contour']);
  });
});
