import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { useTextes } from '../textes/langue';
import { sansSelection } from './sans-selection';

/** Le récit reste lisible, et le schéma garde sa place : en pixels. */
export const RECIT_AU_MOINS = 320;
export const SCHEMA_AU_MOINS = 384;
/** La colonne de la poignée : à elle seule, elle ne recouvre ni le schéma, ni la barre de défilement du récit. */
const EPAISSEUR = 12;
/** Ce que déplace une flèche du clavier ; avec Maj, quatre fois plus. */
const PAS = 16;

/** La largeur demandée, tenue entre les deux bornes. */
export const borner = (largeur: number, enTout: number): number => Math.round(Math.max(RECIT_AU_MOINS, Math.min(largeur, enTout - EPAISSEUR - SCHEMA_AU_MOINS)));

/** Les colonnes de la zone de travail ; sans largeur choisie, celles d'origine. Un écran devenu plus petit reste borné. */
export const colonnes = (largeur: number | undefined, recitADroite: boolean): string => {
  const recit = largeur === undefined ? 'minmax(24rem, 32rem)' : `clamp(${RECIT_AU_MOINS}px, ${largeur}px, calc(100% - ${EPAISSEUR + SCHEMA_AU_MOINS}px))`;
  return recitADroite ? `minmax(0, 1fr) ${EPAISSEUR}px ${recit}` : `${recit} ${EPAISSEUR}px minmax(0, 1fr)`;
};

/**
 * La poignée entre le récit et le schéma. Pendant le geste, elle n'écrit que les colonnes : la page entière ne se
 * redessine qu'au lâcher, une fois, avec la largeur à retenir.
 */
export const Poignee = ({ zone, recitADroite, largeur, surLargeur }: {
  /** La grille qui contient le récit et le schéma. */
  readonly zone: RefObject<HTMLElement | null>;
  readonly recitADroite: boolean;
  readonly largeur: number | undefined;
  /** Sans largeur : celle d'origine. */
  readonly surLargeur: (largeur: number | undefined) => void;
}) => {
  const t = useTextes();
  const geste = useRef<{ readonly x: number; readonly depart: number; largeur: number | undefined } | null>(null);
  const [mesure, mesurer] = useState({ recit: 512, enTout: 1280 });
  const lire = () => ({ recit: Math.round(zone.current?.querySelector('#le-recit')?.getBoundingClientRect().width ?? 512), enTout: zone.current?.clientWidth ?? 1280 });

  useEffect(() => {
    const [main, recit] = [zone.current, zone.current?.querySelector('#le-recit')];
    if (!main || !recit || typeof ResizeObserver === 'undefined') return;
    const veilleur = new ResizeObserver(() => mesurer(lire()));
    veilleur.observe(main);
    veilleur.observe(recit);
    return () => veilleur.disconnect();
  }, [recitADroite]);

  const montrer = (l: number | undefined) => zone.current?.style.setProperty('--colonnes', colonnes(l, recitADroite));
  const finir = (garder: boolean) => {
    const g = geste.current;
    geste.current = null;
    if (!g) return;
    if (garder && g.largeur !== undefined) surLargeur(g.largeur);
    else montrer(largeur);
  };
  const bouger = (e: PointerEvent) => {
    const g = geste.current;
    if (!g) return;
    const ecart = (e.clientX - g.x) * (recitADroite ? -1 : 1);
    // Un simple clic, même tremblé, ne change rien.
    if (g.largeur === undefined && Math.abs(ecart) < 3) return;
    g.largeur = borner(g.depart + ecart, lire().enTout);
    montrer(g.largeur);
  };
  const auClavier = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && geste.current) {
      e.preventDefault();
      return finir(false);
    }
    const { recit, enTout } = lire();
    const pas = (e.shiftKey ? 4 : 1) * PAS * (recitADroite ? -1 : 1);
    const voulue = e.key === 'ArrowLeft' ? recit - pas : e.key === 'ArrowRight' ? recit + pas : e.key === 'Home' ? 0 : e.key === 'End' ? Infinity : null;
    if (voulue === null) return;
    e.preventDefault();
    surLargeur(borner(voulue, enTout));
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t.barre.largeurDuRecit}
      aria-controls="le-recit"
      aria-valuenow={mesure.recit}
      aria-valuemin={RECIT_AU_MOINS}
      aria-valuemax={Math.max(RECIT_AU_MOINS, mesure.enTout - EPAISSEUR - SCHEMA_AU_MOINS)}
      aria-valuetext={t.barre.largeurEnPixels(mesure.recit)}
      title={t.barre.largeurDuRecitAide}
      onMouseDown={sansSelection}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        geste.current = { x: e.clientX, depart: lire().recit, largeur: undefined };
      }}
      onPointerMove={bouger}
      onPointerUp={() => finir(true)}
      onPointerCancel={() => finir(false)}
      onDoubleClick={() => surLargeur(undefined)}
      onKeyDown={auClavier}
      className="group relative hidden cursor-col-resize touch-none select-none items-center justify-center lg:flex"
    >
      <span aria-hidden="true" className="absolute inset-y-0 w-px bg-trait" />
      <span aria-hidden="true" className="relative h-9 w-1.5 rounded-full bg-encre-douce/60 transition-colors group-hover:bg-accent group-focus-visible:bg-accent group-active:bg-accent" />
    </div>
  );
};
