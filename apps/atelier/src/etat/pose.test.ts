import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ECART, MARGE, auMilieu, partVisible, poser, type Boite } from './pose';

const CARTE = { l: 344, h: 200 };
const FENETRE = { l: 1440, h: 900 };
const boite = (left: number, top: number, l: number, h: number): Boite => ({ left, top, right: left + l, bottom: top + h });

describe('poser la carte du guide', () => {
  it('se pose à droite de la cible, le bec en face de son milieu', () => {
    expect(poser(boite(40, 400, 400, 40), CARTE, FENETRE, ['droite'])).toEqual({ x: 440 + ECART, y: 320, cote: 'droite', bec: 100 });
  });

  it('passe de l’autre côté quand la place manque', () => {
    expect(poser(boite(1000, 400, 400, 40), CARTE, FENETRE, ['droite', 'gauche']).cote).toBe('gauche');
  });

  it('reste sous l’en-tête, sauf pour montrer l’un de ses boutons', () => {
    expect(poser(boite(40, 100, 400, 40), CARTE, FENETRE, ['droite'], 53).y).toBe(53 + MARGE);
    expect(poser(boite(700, 8, 120, 36), CARTE, FENETRE, ['bas'], 53)).toMatchObject({ y: 44 + ECART, cote: 'bas' });
  });

  it('sans cible, ou devant une cible trop grande, se range dans un coin et n’a pas de bec', () => {
    expect(poser(null, CARTE, FENETRE).cote).toBeNull();
    expect(poser(boite(10, 10, 1420, 880), CARTE, FENETRE).cote).toBeNull();
    expect(partVisible(boite(0, 950, 100, 40), FENETRE)).toBeNull();
  });

  it('sur un téléphone, se cale en bas, ou en haut si ce qu’elle montre est en bas', () => {
    const telephone = { l: 390, h: 780 };
    expect(poser(boite(20, 200, 350, 40), CARTE, telephone)).toMatchObject({ y: 780 - 200 - MARGE, cote: null });
    expect(poser(boite(20, 720, 350, 40), CARTE, telephone).y).toBe(MARGE);
  });

  it('le bravo se met au milieu', () => {
    expect(auMilieu(CARTE, FENETRE)).toMatchObject({ x: 548, cote: null });
  });

  it('où que soit la cible : dans la fenêtre ; et avec un bec, jamais sur la cible, le bec toujours en face d’elle', () => {
    const nombre = (max: number) => fc.integer({ min: 0, max });
    fc.assert(
      fc.property(nombre(1400), nombre(880), nombre(900), nombre(700), (x, y, l, h) => {
        const cible = boite(x, y, l + 4, h + 4);
        const p = poser(cible, CARTE, FENETRE, ['droite', 'gauche', 'bas', 'haut'], 53);
        expect(p.x >= 0 && p.y >= 0 && p.x + CARTE.l <= FENETRE.l && p.y + CARTE.h <= FENETRE.h).toBe(true);
        if (p.cote === null) return;
        const vue = partVisible(cible, FENETRE)!;
        expect(p.x < vue.right && p.x + CARTE.l > vue.left && p.y < vue.bottom && p.y + CARTE.h > vue.top).toBe(false);
        const lateral = p.cote === 'droite' || p.cote === 'gauche';
        const [bec, debut, fin] = lateral ? [p.y + p.bec, vue.top, vue.bottom] : [p.x + p.bec, vue.left, vue.right];
        expect(bec >= debut && bec <= fin).toBe(true);
      }),
    );
  });
});
