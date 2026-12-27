import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTextes } from '../textes/langue';
import { Icone } from './Icone';

const LARGEUR = 288;
const ECART = 8;

/**
 * Un « ? » à côté d'un mot, qui l'explique. Une seule façon de le faire dans toute la page : le mot reste nu, et qui veut
 * comprendre survole ou presse. Échap, un clic ailleurs ou un défilement referment. On peut entrer dans la bulle sans
 * qu'elle parte (WCAG 1.4.13). Un lecteur d'écran lit l'explication avec le bouton : la bulle ne la lui répète pas.
 */
export const Bulle = ({ sujet, children }: { /** Le mot expliqué, tel qu'il est écrit à côté. */ sujet: string; children: string }) => {
  const t = useTextes();
  const id = useId();
  const bouton = useRef<HTMLButtonElement>(null);
  const bulle = useRef<HTMLSpanElement>(null);
  const depart = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Survolée, elle part avec la souris ; pressée, elle reste.
  const [ouverte, ouvrir] = useState<'non' | 'survol' | 'fixe'>('non');
  const [pose, poser] = useState({ left: 0, top: 0, width: LARGEUR });
  const montrer = (comment: 'survol' | 'fixe') => {
    clearTimeout(depart.current);
    const r = bouton.current!.getBoundingClientRect();
    const width = Math.min(LARGEUR, window.innerWidth - 2 * ECART);
    poser({ left: Math.max(ECART, Math.min(r.left - 12, window.innerWidth - width - ECART)), top: r.bottom + 4, width });
    ouvrir(comment);
  };
  const partir = () => {
    clearTimeout(depart.current);
    depart.current = setTimeout(() => ouvrir((o) => (o === 'survol' ? 'non' : o)), 180);
  };
  useEffect(() => () => clearTimeout(depart.current), []);
  useEffect(() => {
    if (ouverte === 'non') return;
    // Sous le bouton d'ordinaire ; au-dessus, quand le bas de la fenêtre la couperait.
    const hauteur = bulle.current?.offsetHeight ?? 0;
    const r = bouton.current!.getBoundingClientRect();
    if (r.bottom + 4 + hauteur > window.innerHeight && r.top - 4 - hauteur > 0) poser((p) => ({ ...p, top: r.top - 4 - hauteur }));
    const fermer = () => ouvrir('non');
    const touche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      fermer();
    };
    const ailleurs = (e: Event) => !bouton.current?.contains(e.target as Node) && !bulle.current?.contains(e.target as Node) && fermer();
    window.addEventListener('keydown', touche, true);
    window.addEventListener('pointerdown', ailleurs, true);
    window.addEventListener('scroll', ailleurs, true);
    window.addEventListener('resize', fermer);
    return () => {
      window.removeEventListener('keydown', touche, true);
      window.removeEventListener('pointerdown', ailleurs, true);
      window.removeEventListener('scroll', ailleurs, true);
      window.removeEventListener('resize', fermer);
    };
  }, [ouverte]);
  return (
    <>
      <button
        ref={bouton}
        type="button"
        data-bulle
        aria-label={t.bulle(sujet)}
        aria-describedby={id}
        aria-expanded={ouverte !== 'non'}
        onPointerEnter={(e) => e.pointerType === 'mouse' && ouverte === 'non' && montrer('survol')}
        onPointerLeave={partir}
        onBlur={() => ouvrir('non')}
        onClick={(e) => {
          e.stopPropagation();
          if (ouverte === 'fixe') ouvrir('non');
          else montrer('fixe');
        }}
        className="inline-grid size-6 shrink-0 place-items-center rounded-full align-middle text-encre-douce transition-colors hover:bg-accent-doux hover:text-accent aria-expanded:bg-accent-doux aria-expanded:text-accent"
      >
        <Icone nom="circle-question-mark" taille={15} />
      </button>
      <span id={id} hidden>{children}</span>
      {ouverte !== 'non' &&
        createPortal(
          <span
            ref={bulle}
            data-bulle-ouverte
            aria-hidden="true"
            style={pose}
            onPointerEnter={() => clearTimeout(depart.current)}
            onPointerLeave={partir}
            className="fixed z-50 block whitespace-pre-line rounded-xl border border-trait-fort bg-feuille px-3.5 py-2.5 text-[13px] font-normal leading-relaxed text-encre shadow-lg"
          >
            {children}
          </span>,
          document.body,
        )}
    </>
  );
};
