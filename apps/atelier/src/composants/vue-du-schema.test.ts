import { describe, expect, it } from 'vitest';
import { elanDuGeste, glisseSurLElan, borner, cranPrecedent, cranSuivant, defilementAncre, defilementCentre, depasse, plusPetit, tailleDeLaMiniCarte, zoneVisible, zoomPourToutVoir, ZOOM_MAX, type Cadre } from './vue-du-schema';

const cadre: Cadre = { largeur: 1000, hauteur: 600, gauche: 0, haut: 0, margeGauche: 16, margeHaut: 56 };
const grand = { largeur: 4000, hauteur: 1500 };

describe('le zoom du schéma', () => {
  it('avance et recule d’un cran, et s’arrête aux bouts', () => {
    expect(cranSuivant(1)).toBe(1.25);
    expect(cranPrecedent(1, 0.25)).toBe(0.8);
    expect(cranSuivant(0.72)).toBe(0.8);
    expect(cranPrecedent(0.72, 0.25)).toBe(0.65);
    expect(cranSuivant(ZOOM_MAX)).toBe(ZOOM_MAX);
    expect(cranPrecedent(0.25, 0.25)).toBe(0.25);
    expect(cranPrecedent(0.25, 0.1)).toBe(0.1);
    expect(cranPrecedent(0.1, 0.25)).toBe(0.1);
    expect(borner(9, 0.25)).toBe(ZOOM_MAX);
    expect(borner(0.01, 0.25)).toBe(0.25);
  });

  it('« tout voir » fait tenir un grand schéma, et n’agrandit pas un petit', () => {
    const zoom = zoomPourToutVoir(grand, cadre);
    expect(depasse(grand, cadre, 1)).toBe(true);
    expect(depasse(grand, cadre, zoom)).toBe(false);
    expect(zoomPourToutVoir({ largeur: 300, hauteur: 200 }, cadre)).toBe(1);
    expect(plusPetit(0.1)).toBe(0.1);
    expect(plusPetit(0.8)).toBe(0.25);
  });

  it('garde sous le pointeur le point du dessin qui y était', () => {
    const defile = { ...cadre, gauche: 800, haut: 300 };
    const ancre = { x: 420, y: 210 };
    const point = (c: Cadre, zoom: number) => [(c.gauche + ancre.x - 16) / zoom, (c.haut + ancre.y - 56) / zoom];
    const apres = defilementAncre(defile, ancre, 1, 1.5);
    const [x, y] = point({ ...defile, ...apres }, 1.5);
    expect(x).toBeCloseTo(point(defile, 1)[0]!);
    expect(y).toBeCloseTo(point(defile, 1)[1]!);
  });
});

describe('la mini-carte', () => {
  it('montre la zone affichée, sans sortir du dessin', () => {
    expect(zoneVisible(grand, cadre, 1)).toEqual({ x: 0, y: 0, largeur: 984, hauteur: 544 });
    expect(zoneVisible(grand, { ...cadre, gauche: 1016, haut: 256 }, 0.5)).toEqual({ x: 2000, y: 400, largeur: 2000, hauteur: 1100 });
  });

  it('mène au point visé : il vient au milieu du cadre', () => {
    const vers = defilementCentre(cadre, { x: 2000, y: 750 }, 1);
    const vue = zoneVisible(grand, { ...cadre, ...vers }, 1);
    expect(vue.x + vue.largeur / 2).toBeCloseTo(2000);
    expect(vue.y + vue.hauteur / 2).toBeCloseTo(750);
    expect(defilementCentre(cadre, { x: 0, y: 0 }, 1)).toEqual({ gauche: 0, haut: 0 });
  });

  it('garde les proportions du dessin dans une petite boîte', () => {
    expect(tailleDeLaMiniCarte(grand)).toEqual({ largeur: 200, hauteur: 75 });
    expect(tailleDeLaMiniCarte({ largeur: 500, hauteur: 1000 })).toEqual({ largeur: 60, hauteur: 120 });
  });
});

describe('l’élan du schéma qu’on lâche', () => {
  const geste = [0, 16, 32, 48].map((quand) => ({ x: quand * 2, y: -quand, quand }));

  it('reprend la vitesse de la main, sans dépasser la limite', () => {
    const elan = elanDuGeste(geste, 48)!;
    expect(elan.x).toBeCloseTo(2);
    expect(elan.y).toBeCloseTo(-1);
    const vif = elanDuGeste([{ x: 0, y: 0, quand: 0 }, { x: 900, y: 0, quand: 10 }], 10)!;
    expect(vif.x).toBeCloseTo(4);
  });

  it('n’existe pas si la main s’est arrêtée, ou allait trop lentement', () => {
    expect(elanDuGeste(geste, 200)).toBeNull();
    expect(elanDuGeste([], 0)).toBeNull();
    expect(elanDuGeste([{ x: 0, y: 0, quand: 0 }, { x: 2, y: 0, quand: 60 }], 60)).toBeNull();
  });

  it('avance de moins en moins, puis s’arrête', () => {
    const a = [0, 100, 200, 300].map((t) => glisseSurLElan({ x: 2, y: 0 }, t).x);
    const pas = [a[1]! - a[0]!, a[2]! - a[1]!, a[3]! - a[2]!];
    expect(a[0]).toBe(0);
    expect(pas[0]).toBeGreaterThan(pas[1]!);
    expect(pas[1]).toBeGreaterThan(pas[2]!);
    expect(pas[2]).toBeGreaterThan(0);
    expect(glisseSurLElan({ x: 2, y: 0 }, 300).fini).toBe(false);
    expect(glisseSurLElan({ x: 4, y: 0 }, 2500).fini).toBe(true);
  });
});
