/** Le plein écran du navigateur : c'est ici, hors des composants, que l'API Fullscreen entre. */
export interface PleinEcran {
  /** Met l'élément en plein écran, ou en sort s'il y est déjà. */
  readonly basculer: (element: HTMLElement) => void;
  /** Prévient à chaque entrée ou sortie, y compris par la touche Échap ; rend de quoi se désabonner. */
  readonly suivre: (surChange: (actif: boolean) => void) => () => void;
}

export const pleinEcranDuNavigateur: PleinEcran = {
  basculer: (element) => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void element.requestFullscreen?.();
  },
  suivre: (surChange) => {
    const ecouter = () => surChange(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', ecouter);
    return () => document.removeEventListener('fullscreenchange', ecouter);
  },
};
