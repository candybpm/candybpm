/** Les calculs du zoom et de la mini-carte, sans navigateur : des mesures entrent, des mesures sortent. */
export interface Taille {
  readonly largeur: number;
  readonly hauteur: number;
}
/** Le cadre qui défile : ce qu'il montre, où il en est, et la marge laissée à gauche et en haut du dessin. */
export interface Cadre extends Taille {
  readonly gauche: number;
  readonly haut: number;
  readonly margeGauche: number;
  readonly margeHaut: number;
}
export interface Rectangle extends Taille {
  readonly x: number;
  readonly y: number;
}

const CRANS = [0.25, 0.35, 0.5, 0.65, 0.8, 1, 1.25, 1.5, 2] as const;
export const ZOOM_MAX = CRANS[CRANS.length - 1]!;
const ZOOM_MIN = CRANS[0];
/** Marge laissée à droite et en bas du dessin quand on le montre en entier. */
const MARGE = 16;
/** En dessous, un symbole ne se distingue plus, même sur un très grand schéma. */
const PLANCHER = 0.05;

const entre = (min: number, valeur: number, max: number): number => Math.max(min, Math.min(max, valeur));

/** Montré en entier, un très grand schéma peut être plus petit que le premier cran : il n'est pas agrandi de force. */
export const plusPetit = (toutVoir: number): number => Math.min(ZOOM_MIN, toutVoir);
export const borner = (zoom: number, min: number): number => entre(min, zoom, ZOOM_MAX);
export const cranSuivant = (zoom: number): number => CRANS.find((c) => c > zoom + 0.001) ?? ZOOM_MAX;
export const cranPrecedent = (zoom: number, min: number): number => [...CRANS].reverse().find((c) => c < zoom - 0.001) ?? Math.min(zoom, min);

/** Le zoom qui montre tout le dessin dans le cadre ; un petit dessin garde sa taille. */
export const zoomPourToutVoir = (dessin: Taille, cadre: Omit<Cadre, 'gauche' | 'haut'>): number =>
  entre(PLANCHER, Math.min((cadre.largeur - cadre.margeGauche - MARGE) / dessin.largeur, (cadre.hauteur - cadre.margeHaut - MARGE) / dessin.hauteur), 1);

export const depasse = (dessin: Taille, cadre: Cadre, zoom: number): boolean =>
  dessin.largeur * zoom + cadre.margeGauche > cadre.largeur + 1 || dessin.hauteur * zoom + cadre.margeHaut > cadre.hauteur + 1;

/** Où faire défiler pour que le point du dessin qui est sous `ancre` y reste une fois le zoom changé. */
export const defilementAncre = (cadre: Cadre, ancre: { readonly x: number; readonly y: number }, avant: number, apres: number): { gauche: number; haut: number } => ({
  gauche: Math.max(0, ((cadre.gauche + ancre.x - cadre.margeGauche) / avant) * apres + cadre.margeGauche - ancre.x),
  haut: Math.max(0, ((cadre.haut + ancre.y - cadre.margeHaut) / avant) * apres + cadre.margeHaut - ancre.y),
});

/** La part du dessin que le cadre montre, dans les mesures du dessin. */
export const zoneVisible = (dessin: Taille, cadre: Cadre, zoom: number): Rectangle => {
  const x = entre(0, (cadre.gauche - cadre.margeGauche) / zoom, dessin.largeur);
  const y = entre(0, (cadre.haut - cadre.margeHaut) / zoom, dessin.hauteur);
  return {
    x,
    y,
    largeur: entre(0, (cadre.gauche + cadre.largeur - cadre.margeGauche) / zoom, dessin.largeur) - x,
    hauteur: entre(0, (cadre.haut + cadre.hauteur - cadre.margeHaut) / zoom, dessin.hauteur) - y,
  };
};

/** Où faire défiler pour mettre ce point du dessin au milieu du cadre. */
export const defilementCentre = (cadre: Cadre, point: { readonly x: number; readonly y: number }, zoom: number): { gauche: number; haut: number } => ({
  gauche: Math.max(0, point.x * zoom + cadre.margeGauche - cadre.largeur / 2),
  haut: Math.max(0, point.y * zoom + cadre.margeHaut - cadre.hauteur / 2),
});

/** La taille de la mini-carte : les proportions du dessin, dans une boîte qui ne grandit pas. */
export const tailleDeLaMiniCarte = (dessin: Taille): Taille => {
  const echelle = Math.min(200 / dessin.largeur, 120 / dessin.hauteur);
  return { largeur: Math.max(24, Math.round(dessin.largeur * echelle)), hauteur: Math.max(24, Math.round(dessin.hauteur * echelle)) };
};

/** Où était la souris, et quand (en millisecondes). */
export interface Trace {
  readonly x: number;
  readonly y: number;
  readonly quand: number;
}
/** Seuls les derniers instants du geste donnent l'élan : une main qui s'arrête avant de lâcher n'en laisse pas. */
const MEMOIRE_DU_GESTE = 80;
/** Le temps, en millisecondes, que met l'élan à perdre les deux tiers de sa vitesse. */
const FREIN = 280;
/** En pixels par milliseconde : en deçà, le geste était posé ; au-delà, on perdrait le schéma de vue. */
const ELAN_MIN = 0.1;
const ELAN_MAX = 4;

export const tracesRecentes = (traces: readonly Trace[], maintenant: number): Trace[] => traces.filter((t) => maintenant - t.quand <= MEMOIRE_DU_GESTE);

/** La vitesse de la main au moment où elle lâche, ou rien si elle s'était arrêtée. */
export const elanDuGeste = (traces: readonly Trace[], maintenant: number): { x: number; y: number } | null => {
  const recentes = tracesRecentes(traces, maintenant);
  const debut = recentes[0];
  const fin = recentes[recentes.length - 1];
  if (!debut || !fin || fin.quand <= debut.quand) return null;
  const duree = maintenant - debut.quand;
  const [x, y] = [(fin.x - debut.x) / duree, (fin.y - debut.y) / duree];
  const vitesse = Math.hypot(x, y);
  if (vitesse < ELAN_MIN) return null;
  const part = Math.min(1, ELAN_MAX / vitesse);
  return { x: x * part, y: y * part };
};

/** Le chemin fait sur l'élan après ce temps : vif d'abord, puis de plus en plus lent, jusqu'à l'arrêt. */
export const glisseSurLElan = (elan: { readonly x: number; readonly y: number }, temps: number): { x: number; y: number; fini: boolean } => {
  const reste = Math.exp(-temps / FREIN);
  return { x: elan.x * FREIN * (1 - reste), y: elan.y * FREIN * (1 - reste), fini: Math.hypot(elan.x, elan.y) * FREIN * reste < 0.5 };
};
