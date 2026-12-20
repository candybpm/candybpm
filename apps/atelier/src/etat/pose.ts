/**
 * Où poser la carte du guide : à côté de ce qu'elle montre, du côté où il y a la place, sans jamais le recouvrir.
 * Pur calcul, sans DOM. La carte porte un bec, court et droit, qui touche la cible ; quand aucun côté n'a la place,
 * elle se range dans un coin et le bec disparaît : mieux vaut pas de flèche qu'une flèche tordue.
 */

export interface Boite {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
export interface Taille {
  readonly l: number;
  readonly h: number;
}
export type Cote = 'droite' | 'gauche' | 'bas' | 'haut';

export interface Pose {
  /** Le coin haut gauche de la carte, dans la fenêtre. */
  readonly x: number;
  readonly y: number;
  /** Le côté de la cible où la carte s'est posée ; `null` : rangée dans un coin, sans bec. */
  readonly cote: Cote | null;
  /** Où le bec sort de la carte, le long de son bord, depuis son coin haut gauche. */
  readonly bec: number;
}

const COTES: readonly Cote[] = ['droite', 'gauche', 'bas', 'haut'];
/** L'air entre la carte et le bord de la fenêtre. */
export const MARGE = 12;
/** L'air entre la cible et la carte : la place du halo et du bec. */
export const ECART = 18;
/** Le bec ne sort jamais d'un coin arrondi de la carte. */
const COIN = 26;
/** En dessous, l'écran est un téléphone : la carte tient toute la largeur, en bas ou en haut. */
export const ETROIT = 640;

const borner = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/** La part de la boîte qu'on voit dans la fenêtre ; `null` si elle est hors champ. */
export const partVisible = (boite: Boite, fenetre: Taille): Boite | null => {
  const vue = { left: Math.max(boite.left, 0), top: Math.max(boite.top, 0), right: Math.min(boite.right, fenetre.l), bottom: Math.min(boite.bottom, fenetre.h) };
  return vue.right - vue.left > 1 && vue.bottom - vue.top > 1 ? vue : null;
};

/** Au milieu de la fenêtre : la place du bravo, quand il n'y a plus rien à montrer. */
export const auMilieu = (carte: Taille, fenetre: Taille): Pose => ({
  x: Math.max(0, (fenetre.l - carte.l) / 2),
  y: Math.max(MARGE, (fenetre.h - carte.h) * 0.42),
  cote: null,
  bec: 0,
});

const dansUnCoin = (carte: Taille, fenetre: Taille): Pose => ({
  x: Math.max(MARGE, fenetre.l - carte.l - MARGE - 4),
  y: Math.max(MARGE, fenetre.h - carte.h - MARGE - 4),
  cote: null,
  bec: 0,
});

/**
 * La pose de la carte. `preferes` : les côtés à essayer d'abord, dans l'ordre ; les autres suivent.
 * `cible` absente ou hors champ : la carte attend dans le coin bas droit. `plafond` : le bas de l'en-tête, que la carte
 * ne recouvre pas, sauf pour montrer l'un de ses boutons.
 */
export const poser = (cible: Boite | null, carte: Taille, fenetre: Taille, preferes: readonly Cote[] = COTES, plafond = 0): Pose => {
  const vue = cible && partVisible(cible, fenetre);
  if (fenetre.l < ETROIT) {
    // Sur un écran étroit, la carte se cale en bas ; en haut si ce qu'elle montre est justement en bas.
    const enBas = fenetre.h - carte.h - MARGE;
    const cache = vue !== null && vue !== undefined && (vue.top + vue.bottom) / 2 > enBas - ECART;
    return { x: Math.max(0, (fenetre.l - carte.l) / 2), y: cache ? MARGE : Math.max(MARGE, enBas), cote: null, bec: 0 };
  }
  if (!vue) return dansUnCoin(carte, fenetre);

  const yMin = (vue.bottom > plafond ? Math.max(0, plafond) : 0) + MARGE;
  const cx = (vue.left + vue.right) / 2;
  const cy = (vue.top + vue.bottom) / 2;
  const place: Record<Cote, number> = {
    droite: fenetre.l - vue.right - ECART - MARGE - carte.l,
    gauche: vue.left - ECART - MARGE - carte.l,
    bas: fenetre.h - vue.bottom - ECART - MARGE - carte.h,
    haut: vue.top - ECART - yMin - carte.h,
  };
  const ordre = [...preferes, ...COTES.filter((c) => !preferes.includes(c))];
  for (const cote of ordre) {
    if (place[cote] < 0) continue;
    if (cote === 'droite' || cote === 'gauche') {
      const y = borner(cy - carte.h / 2, yMin, fenetre.h - carte.h - MARGE);
      const bec = borner(cy - y, COIN, carte.h - COIN);
      // Le bec doit toucher la cible : sinon ce côté ne vaut rien, on essaie le suivant.
      if (y + bec < vue.top || y + bec > vue.bottom) continue;
      return { x: cote === 'droite' ? vue.right + ECART : vue.left - ECART - carte.l, y, cote, bec };
    }
    const x = borner(cx - carte.l / 2, MARGE, fenetre.l - carte.l - MARGE);
    const bec = borner(cx - x, COIN, carte.l - COIN);
    if (x + bec < vue.left || x + bec > vue.right) continue;
    return { x, y: cote === 'bas' ? vue.bottom + ECART : vue.top - ECART - carte.h, cote, bec };
  }
  // Aucun côté n'a la place : la cible est une grande zone. La carte se range dans son coin bas droit, sans bec.
  return {
    x: borner(vue.right - carte.l - MARGE - 4, MARGE, fenetre.l - carte.l - MARGE),
    y: borner(vue.bottom - carte.h - MARGE - 4, MARGE, fenetre.h - carte.h - MARGE),
    cote: null,
    bec: 0,
  };
};
