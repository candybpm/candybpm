import { useEffect, useRef, type RefObject } from 'react';

/** Rend le focus au bouton du menu où se trouve cet élément, ou à l'élément s'il n'est dans aucun ; rend ce qui l'a reçu. */
export const rendreLeFocusAuMenu = (element: HTMLElement | null): HTMLElement | null => {
  const cible = element?.closest('details')?.querySelector('summary') ?? element;
  cible?.focus();
  return cible;
};

/**
 * Un menu de l'en-tête, bâti sur <details> : il se referme quand on clique ailleurs, qu'on en sort au clavier
 * ou qu'on appuie sur Échap.
 * Échap rend le focus à son bouton, pour qui navigue au clavier.
 */
export const useMenu = (): { readonly menu: RefObject<HTMLDetailsElement | null>; readonly refermer: () => void } => {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dehors = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && menu.current?.removeAttribute('open');
    // Sans destination (fenêtre quittée, clic sur du vide), le focus n'est pas « sorti » : le menu reste ouvert.
    const sorti = (e: FocusEvent) =>
      e.relatedTarget && menu.current?.contains(e.target as Node) && !menu.current.contains(e.relatedTarget as Node) && menu.current.removeAttribute('open');
    const echap = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !menu.current?.open) return;
      if (menu.current.contains(document.activeElement)) menu.current.querySelector('summary')?.focus();
      menu.current.removeAttribute('open');
    };
    document.addEventListener('pointerdown', dehors);
    document.addEventListener('focusout', sorti);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('pointerdown', dehors);
      document.removeEventListener('focusout', sorti);
      document.removeEventListener('keydown', echap);
    };
  }, []);
  return { menu, refermer: () => menu.current?.removeAttribute('open') };
};
