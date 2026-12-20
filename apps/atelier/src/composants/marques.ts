/** Les cadres tracés sur la capture, en pixels de l'image : entourer ce qui compte, masquer ce qui ne doit pas partir. */
export type Outil = 'entourer' | 'masquer';

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Cadre extends Point {
  readonly largeur: number;
  readonly hauteur: number;
}
export interface Marque extends Cadre {
  readonly outil: Outil;
}
type Taille = Pick<Cadre, 'largeur' | 'hauteur'>;

/** En dessous, c'est un clic, pas un cadre. */
const COTE_MIN = 6;
const borner = (v: number, max: number) => Math.min(Math.max(v, 0), max);

/** Le cadre entre deux points, tiré dans n'importe quel sens, tenu dans l'image ; null si c'est un simple clic. */
export const cadreEntre = (a: Point, b: Point, image: Taille): Cadre | null => {
  const [x1, x2] = [borner(Math.min(a.x, b.x), image.largeur), borner(Math.max(a.x, b.x), image.largeur)];
  const [y1, y2] = [borner(Math.min(a.y, b.y), image.hauteur), borner(Math.max(a.y, b.y), image.hauteur)];
  const cadre = { x: x1, y: y1, largeur: x2 - x1, hauteur: y2 - y1 };
  return cadre.largeur < COTE_MIN || cadre.hauteur < COTE_MIN ? null : cadre;
};

/** Le cadre qu'on déplace ou qu'on agrandit d'un pas, au clavier, sans sortir de l'image. */
export const pousser = (c: Cadre, dx: number, dy: number, agrandir: boolean, image: Taille): Cadre =>
  agrandir
    ? {
        ...c,
        largeur: Math.min(Math.max(c.largeur + dx, COTE_MIN), image.largeur - c.x),
        hauteur: Math.min(Math.max(c.hauteur + dy, COTE_MIN), image.hauteur - c.y),
      }
    : { ...c, x: borner(c.x + dx, image.largeur - c.largeur), y: borner(c.y + dy, image.hauteur - c.hauteur) };

/** La couleur sucrée de la page, lisible sur l'écran de jour comme de nuit : une image ne connaît pas les variables de style. */
export const couleurDuTrait = (): string => getComputedStyle(document.documentElement).getPropertyValue('--sucre').trim() || '#e6096b';

/**
 * Peint les marques dans l'image elle-même. Un masque est un aplat opaque : ce qu'il couvre n'existe plus dans
 * l'image qui part. Les masques passent d'abord, pour qu'un cadre reste visible par-dessus.
 */
export const peindreLesMarques = (pinceau: CanvasRenderingContext2D, marques: readonly Marque[], trait: number, couleur: string): void => {
  for (const m of marques.filter((m) => m.outil === 'masquer')) {
    pinceau.fillStyle = '#111827';
    pinceau.fillRect(m.x, m.y, m.largeur, m.hauteur);
  }
  for (const m of marques.filter((m) => m.outil === 'entourer')) {
    pinceau.strokeStyle = couleur;
    pinceau.lineWidth = trait;
    pinceau.strokeRect(m.x, m.y, m.largeur, m.hauteur);
  }
};
