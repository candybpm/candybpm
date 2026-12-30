import type { MouseEvent } from 'react';

/**
 * À poser sur `onMouseDown` de ce qui se glisse. Quand le pointeur va vite, Safari sélectionne le texte de la page entre
 * deux mesures : on refuse la sélection dès l'appui. Ce refus empêche aussi le focus de bouger ; on le déplace donc comme
 * le navigateur l'aurait fait, sans le cadre bleu qu'il réserve au clavier. Dans un champ, l'appui reste le sien.
 * Les autres navigateurs n'ont pas ce défaut : on n'y touche à rien. `GestureEvent` n'existe que dans le moteur de Safari.
 */
export const sansSelection = (e: MouseEvent<Element>): void => {
  if (!('GestureEvent' in window)) return;
  const cible = (e.target as Element).closest<HTMLElement>('a[href], button, input, select, textarea, [contenteditable], [tabindex]');
  if (cible?.matches('input, select, textarea, [contenteditable]')) return;
  e.preventDefault();
  if (!cible) return (document.activeElement as HTMLElement | null)?.blur();
  cible.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
};
