import { useEffect, useRef, type RefObject } from 'react';

/**
 * Un menu de l'en-tête, bâti sur <details> : il se referme quand on clique ailleurs ou qu'on appuie sur Échap.
 * Échap rend le focus à son bouton, pour qui navigue au clavier.
 */
export const useMenu = (): { readonly menu: RefObject<HTMLDetailsElement | null>; readonly refermer: () => void } => {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dehors = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && menu.current?.removeAttribute('open');
    const echap = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !menu.current?.open) return;
      if (menu.current.contains(document.activeElement)) menu.current.querySelector('summary')?.focus();
      menu.current.removeAttribute('open');
    };
    document.addEventListener('pointerdown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('pointerdown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, []);
  return { menu, refermer: () => menu.current?.removeAttribute('open') };
};
