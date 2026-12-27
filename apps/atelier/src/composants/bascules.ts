/**
 * Les bascules de la page, animées : le beau nourrit l'âme.
 *
 * - Jour ↔ nuit : la nouvelle ambiance s'étend en cercle depuis le bouton, comme une encre qui se répand.
 * - Français ↔ anglais : les textes passent d'une langue à l'autre en un fondu léger, avec un peu de flou.
 *
 * - Un processus ↔ un autre : l'en-tête ne bouge pas, le récit glisse et se déroule, le schéma se dessine de gauche à
 *   droite, dans le sens où il se lit.
 *
 * Le navigateur photographie la page avant le changement, l'applique, puis anime de l'une à l'autre (transition de
 * vue). Sans cette fonction (navigateur ancien), ou si le système demande moins de mouvement (RGAA 13.8), le
 * changement se fait d'un coup, sans rien perdre.
 */
import { flushSync } from 'react-dom';

type Transition = { readonly ready: Promise<void>; readonly finished: Promise<void> };
type DocumentAvecTransition = Document & { startViewTransition?: (changer: () => void) => Transition };

export type Bascule = 'encre' | 'langue' | 'processus' | 'processus-voile';

const DUREE_DE_L_ENCRE = 650;

/** La bascule en cours : une autre peut commencer avant sa fin, et c'est alors à elle de ranger la racine. */
let enCours: Transition | null = null;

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
  enCours = transition;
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
  void transition.finished
    .finally(() => {
      if (enCours !== transition) return;
      enCours = null;
      delete racine.dataset.bascule;
    })
    .catch(() => {});
};

/** Une fenêtre ou un panneau couvre-t-il cette zone ? Neuf points suffisent : ils sont plus grands que l'écart entre eux. */
const estCouverte = (zone: Element): boolean => {
  const r = zone.getBoundingClientRect();
  const [gauche, droite, haut, bas] = [Math.max(r.left, 0), Math.min(r.right, window.innerWidth), Math.max(r.top, 0), Math.min(r.bottom, window.innerHeight)];
  if (droite <= gauche || bas <= haut) return false;
  return [0.08, 0.5, 0.92].some((x) =>
    [0.08, 0.5, 0.92].some((y) => {
      const vu = document.elementFromPoint(gauche + (droite - gauche) * x, haut + (bas - haut) * y);
      // La liste où l'on vient de choisir est encore ouverte à cet instant ; elle se referme avec le passage.
      return vu !== null && !zone.contains(vu) && !vu.closest('[data-choix-du-processus]');
    }),
  );
};

/**
 * Passer d'un processus à un autre. `sens` : 1 s'il vient après dans la liste, -1 avant ; le récit glisse de ce côté.
 * Les zones animées à part passeraient devant une fenêtre ouverte : s'il y en a une, un simple fondu suffit.
 */
export const changerDeProcessusEnBeaute = (sens: 1 | -1, changer: () => void): void => {
  const zones = [...document.querySelectorAll('#le-recit, #le-schema')];
  document.documentElement.style.setProperty('--sens', String(sens));
  basculerEnBeaute(zones.some(estCouverte) ? 'processus-voile' : 'processus', null, () => {
    // Un autre récit se lit depuis son début, et son schéma aussi.
    for (const zone of document.querySelectorAll('#le-recit, .feuille-du-schema')) zone.scrollTo?.(0, 0);
    changer();
  });
};
