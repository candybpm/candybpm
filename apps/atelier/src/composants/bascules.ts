/**
 * Les deux bascules d'ambiance, animées : le beau nourrit l'âme.
 *
 * - Jour ↔ nuit : la nouvelle ambiance s'étend en cercle depuis le bouton, comme une encre qui se répand.
 * - Français ↔ anglais : les textes passent d'une langue à l'autre en un fondu léger, avec un peu de flou.
 *
 * Le navigateur photographie la page avant le changement, l'applique, puis anime de l'une à l'autre (transition de
 * vue). Sans cette fonction (navigateur ancien), ou si le système demande moins de mouvement (RGAA 13.8), le
 * changement se fait d'un coup, sans rien perdre.
 */
import { flushSync } from 'react-dom';

type Transition = { readonly ready: Promise<void>; readonly finished: Promise<void> };
type DocumentAvecTransition = Document & { startViewTransition?: (changer: () => void) => Transition };

export type Bascule = 'encre' | 'langue';

const DUREE_DE_L_ENCRE = 650;

/** Applique `changer` (un changement d'état React, et son reflet sur la racine) avec l'effet de la bascule. */
export const basculerEnBeaute = (effet: Bascule, depuis: Element | null, changer: () => void): void => {
  const doc = document as DocumentAvecTransition;
  const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (!doc.startViewTransition || calme) {
    changer();
    return;
  }
  const racine = document.documentElement;
  racine.dataset.bascule = effet;
  // La photographie d'après doit montrer le nouvel état : React le rend tout de suite, pas au prochain tour.
  const transition = doc.startViewTransition(() => flushSync(changer));
  if (effet === 'encre') {
    const r = depuis?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth;
    const y = r ? r.top + r.height / 2 : 0;
    // Le cercle finit assez grand pour couvrir le coin le plus éloigné du bouton.
    const rayon = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    void transition.ready
      .then(() =>
        racine.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rayon}px at ${x}px ${y}px)`] },
          { duration: DUREE_DE_L_ENCRE, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' },
        ),
      )
      .catch(() => {});
  }
  void transition.finished.finally(() => delete racine.dataset.bascule).catch(() => {});
};
