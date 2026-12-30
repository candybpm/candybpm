import type { Disposition } from '@atelier/projections';
import { memo, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { useTextes } from '../textes/langue';
import { Icone } from './Icone';
import { sansSelection } from './sans-selection';
import { borner, cranPrecedent, cranSuivant, defilementAncre, defilementCentre, depasse, elanDuGeste, glisseSurLElan, plusPetit, tailleDeLaMiniCarte, tracesRecentes, zoneVisible, ZOOM_MAX, zoomPourToutVoir, type Cadre, type Rectangle, type Trace } from './vue-du-schema';

/** Un bouton posé sur le schéma. */
export const OUTIL = 'grid h-8 w-8 place-items-center rounded-lg text-encre-douce transition-colors hover:bg-creux hover:text-encre aria-disabled:cursor-default aria-disabled:opacity-45 aria-disabled:hover:bg-transparent';

/** Le cadre est assez grand pour qu'une mini-carte y aide plus qu'elle n'y cache. */
const PLACE_POUR_LA_MINI_CARTE = { largeur: 480, hauteur: 300 };
/** En deçà, un appui qui tremble reste un clic. */
const DEBUT_DU_GLISSER = 5;

/** Un cadre qui suit la hauteur de son dessin rétrécit avec lui : « tout voir » compte la hauteur qu'il peut prendre. */
interface Mesures extends Cadre {
  readonly hauteurPossible: number;
}
const mesurer = (el: HTMLElement): Mesures => {
  const style = getComputedStyle(el);
  return {
    largeur: el.clientWidth,
    hauteur: el.clientHeight,
    gauche: el.scrollLeft,
    haut: el.scrollTop,
    margeGauche: parseFloat(style.paddingLeft) || 0,
    margeHaut: parseFloat(style.paddingTop) || 0,
    hauteurPossible: Math.max(el.clientHeight, parseFloat(style.maxHeight) || 0),
  };
};
const pourToutVoir = (disposition: Disposition, m: Mesures): number => zoomPourToutVoir(disposition, { ...m, hauteur: m.hauteurPossible });

/** Le schéma réduit à ses masses : des couloirs, des flèches, des places. Rien ne s'y lit, on s'y repère. */
const Silhouette = memo(({ disposition }: { disposition: Disposition }) => (
  <>
    {[...disposition.couloirs, ...disposition.piscines].map((bande, i) => (
      <rect key={i} x={0} y={bande.y} width={disposition.largeur} height={bande.hauteur} fill={i % 2 ? 'var(--fond)' : 'var(--feuille)'} stroke="var(--trait)" vectorEffect="non-scaling-stroke" />
    ))}
    {disposition.arcs.map((arc) => (
      <polyline key={arc.id} points={arc.points.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--trait-fort)" vectorEffect="non-scaling-stroke" />
    ))}
    {disposition.noeuds.map((n) => (
      <rect key={n.id} x={n.x - n.demiLargeur} y={n.y - n.demiHauteur} width={2 * n.demiLargeur} height={2 * n.demiHauteur} rx={Math.min(n.demiHauteur, 14)} fill="var(--encre-douce)" />
    ))}
  </>
));

/** Pour la souris et le doigt seulement : au clavier, le cadre défile déjà, et chaque symbole vient dans la vue. */
const MiniCarte = ({ disposition, vue, surPoint }: { disposition: Disposition; vue: Rectangle; surPoint: (point: { x: number; y: number }) => void }) => {
  const { largeur, hauteur } = tailleDeLaMiniCarte(disposition);
  const viser = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    surPoint({ x: ((e.clientX - r.left) / r.width) * disposition.largeur, y: ((e.clientY - r.top) / r.height) * disposition.hauteur });
  };
  return (
    <div data-mini-carte aria-hidden="true" className="absolute bottom-4 right-4 z-20 rounded-xl border border-trait-fort bg-feuille p-1.5 shadow-feuille">
      <svg
        width={largeur}
        height={hauteur}
        viewBox={`0 0 ${disposition.largeur} ${disposition.hauteur}`}
        preserveAspectRatio="none"
        className="block cursor-pointer touch-none select-none"
        onMouseDown={sansSelection}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          viser(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && viser(e)}
      >
        <Silhouette disposition={disposition} />
        <rect data-zone-visible x={vue.x} y={vue.y} width={vue.largeur} height={vue.hauteur} fill="var(--accent)" fillOpacity={0.14} stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
};

interface Props {
  readonly disposition: Disposition;
  /** Ce qu'on regarde : en changer rend sa taille au schéma. */
  readonly sujet: string;
  /** Les boutons d'à côté, posés avant ceux du zoom. */
  readonly outils?: ReactNode;
  readonly outilsADroite?: boolean;
  /** La forme du cadre qui défile, et ce que la page veut en dire. */
  readonly className: string;
  readonly zone?: HTMLAttributes<HTMLDivElement>;
  readonly children: ReactNode;
}

/**
 * Le cadre où le schéma défile, avec son zoom et sa mini-carte. Le dessin ne sait rien du zoom : c'est le cadre qui
 * l'agrandit, donc l'image exportée n'en dépend pas, et les noms des couloirs restent en vue.
 */
export const CadreDuSchema = ({ disposition, sujet, outils, outilsADroite = false, className, zone, children }: Props) => {
  const t = useTextes().barre;
  const cadre = useRef<HTMLDivElement>(null);
  const [zoom, poserZoom] = useState(1);
  const [mesures, poserMesures] = useState<Mesures | null>(null);
  const [annonce, annoncer] = useState('');
  const voulu = useRef(1);
  const aDefiler = useRef<{ gauche: number; haut: number } | null>(null);
  const [sujetVu, voirSujet] = useState(sujet);
  if (sujetVu !== sujet) {
    voirSujet(sujet);
    poserZoom(1);
    annoncer('');
  }

  // Lâché en plein geste, le schéma continue sur son élan et ralentit ; tout autre geste l'arrête.
  const image = useRef<number | null>(null);
  const arreter = (): boolean => {
    if (image.current === null) return false;
    cancelAnimationFrame(image.current);
    image.current = null;
    return true;
  };
  const lancer = (el: HTMLElement, elan: { x: number; y: number }, depart: number) => {
    const { scrollLeft: gauche, scrollTop: haut } = el;
    let vu = { gauche, haut };
    const avancer = (maintenant: number) => {
      image.current = null;
      // Le clavier ou la mini-carte a mené ailleurs : on n'y revient pas.
      if (el.scrollLeft !== vu.gauche || el.scrollTop !== vu.haut) return;
      const { x, y, fini } = glisseSurLElan(elan, Math.max(0, maintenant - depart));
      el.scrollLeft = gauche - x;
      el.scrollTop = haut - y;
      vu = { gauche: el.scrollLeft, haut: el.scrollTop };
      if (!fini) image.current = requestAnimationFrame(avancer);
    };
    image.current = requestAnimationFrame(avancer);
  };

  const changer = (vers: number, ancre?: { x: number; y: number }) => {
    const el = cadre.current;
    if (!el) return;
    arreter();
    const ici = mesurer(el);
    voulu.current = borner(vers, Math.min(zoom, plusPetit(pourToutVoir(disposition, mesurer(el)))));
    aDefiler.current = defilementAncre(ici, ancre ?? { x: ici.largeur / 2, y: ici.hauteur / 2 }, zoom, voulu.current);
    poserZoom(voulu.current);
    annoncer(t.zoom(Math.round(voulu.current * 100)));
  };
  const toutVoir = () => {
    const el = cadre.current;
    if (!el) return;
    changer(pourToutVoir(disposition, mesurer(el)));
    if (aDefiler.current) aDefiler.current = { gauche: 0, haut: 0 };
  };

  useLayoutEffect(() => {
    voulu.current = zoom;
    const el = cadre.current;
    if (!el) return;
    if (aDefiler.current) {
      el.scrollLeft = aDefiler.current.gauche;
      el.scrollTop = aDefiler.current.haut;
      aDefiler.current = null;
    }
    poserMesures(mesurer(el));
    return () => void arreter();
  }, [zoom, disposition]);

  useEffect(() => {
    const el = cadre.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const veilleur = new ResizeObserver(() => poserMesures(mesurer(el)));
    veilleur.observe(el);
    return () => veilleur.disconnect();
  }, []);

  // Ctrl ou ⌘ et la molette, ou deux doigts qui s'écartent : React écoute la molette sans pouvoir retenir la page.
  const surMolette = useRef<(e: WheelEvent) => void>(() => undefined);
  useEffect(() => {
    surMolette.current = (e) => {
      arreter();
      const el = cadre.current;
      if (!el || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const pas = Math.max(-60, Math.min(60, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
      changer(voulu.current * Math.exp(-pas * 0.006), { x: e.clientX - r.left, y: e.clientY - r.top });
    };
  });
  useEffect(() => {
    const el = cadre.current;
    const ecouter = (e: WheelEvent) => surMolette.current(e);
    el?.addEventListener('wheel', ecouter, { passive: false });
    return () => el?.removeEventListener('wheel', ecouter);
  }, []);

  // Glisser à la souris déplace le schéma ; au doigt, le navigateur le fait déjà.
  const appui = useRef<{ x: number; y: number; gauche: number; haut: number; glisse: boolean; retient: boolean; traces: Trace[] } | null>(null);
  const aGlisse = useRef(false);
  const deborde = mesures !== null && depasse(disposition, mesures, zoom);
  const relacher = () => {
    // Un appui qui retient le schéma dans son élan n'est pas un clic non plus.
    aGlisse.current = appui.current !== null && (appui.current.glisse || appui.current.retient);
    appui.current = null;
    cadre.current?.removeAttribute('data-glisse');
  };

  const assezHaut = mesures !== null && mesures.hauteur >= PLACE_POUR_LA_MINI_CARTE.hauteur;
  const avecMiniCarte = deborde && assezHaut && mesures.largeur >= PLACE_POUR_LA_MINI_CARTE.largeur;
  // La place de la mini-carte, laissée sous le dessin : on peut toujours faire remonter ce qu'elle couvre.
  const sousLeDessin = avecMiniCarte ? tailleDeLaMiniCarte(disposition).hauteur + 24 : 0;
  const pourcent = Math.round(zoom * 100);
  const auPlusPetit = mesures !== null && zoom <= plusPetit(pourToutVoir(disposition, mesures)) + 0.001;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className={`outils-du-schema absolute top-3 z-30 flex gap-0.5 rounded-xl border border-trait bg-feuille p-1 shadow-feuille ${outilsADroite ? 'right-3' : 'left-3'}`}>
        {outils}
        <button type="button" onClick={() => changer(cranPrecedent(zoom, 0))} aria-disabled={auPlusPetit} title={t.reduireSchema} aria-label={t.reduireSchema} className={OUTIL}>
          <Icone nom="zoom-out" taille={17} />
        </button>
        <button type="button" onClick={() => changer(1)} title={t.tailleNormale(pourcent)} aria-label={t.tailleNormale(pourcent)} className="h-8 min-w-12 rounded-lg px-1 text-[13px] font-medium tabular-nums text-encre-douce transition-colors hover:bg-creux hover:text-encre">
          {t.pourcent(pourcent)}
        </button>
        <button type="button" onClick={() => changer(cranSuivant(zoom))} aria-disabled={zoom >= ZOOM_MAX} title={t.agrandirSchema} aria-label={t.agrandirSchema} className={OUTIL}>
          <Icone nom="zoom-in" taille={17} />
        </button>
        <button type="button" onClick={toutVoir} title={t.toutLeSchema} aria-label={t.toutLeSchema} className={OUTIL}>
          <Icone nom="scan" taille={17} />
        </button>
        <span aria-live="polite" className="sr-only">
          {annonce}
        </span>
      </div>
      <div
        {...zone}
        ref={cadre}
        className={`${className} overflow-auto ${deborde ? 'cursor-grab data-glisse:cursor-grabbing data-glisse:select-none' : ''}`}
        // Un symbole atteint au clavier vient sous les boutons et au-dessus de la mini-carte ; un cadre trop bas n'a pas cette place.
        style={assezHaut ? { scrollPaddingTop: mesures.margeHaut, scrollPaddingBottom: sousLeDessin } : undefined}
        onScroll={(e) => poserMesures(mesurer(e.currentTarget))}
        onMouseDown={(e) => appui.current && sansSelection(e)}
        onPointerDown={(e) => {
          aGlisse.current = false;
          const retient = arreter();
          const el = e.currentTarget;
          const r = el.getBoundingClientRect();
          // Sur une barre de défilement, c'est elle qu'on tient.
          if (!deborde || e.pointerType !== 'mouse' || e.button !== 0 || e.clientX - r.left > el.clientWidth || e.clientY - r.top > el.clientHeight) return;
          appui.current = { x: e.clientX, y: e.clientY, gauche: el.scrollLeft, haut: el.scrollTop, glisse: false, retient, traces: [{ x: e.clientX, y: e.clientY, quand: e.timeStamp }] };
        }}
        onPointerMove={(e) => {
          const a = appui.current;
          if (!a) return;
          a.traces = [...tracesRecentes(a.traces, e.timeStamp), { x: e.clientX, y: e.clientY, quand: e.timeStamp }];
          const [dx, dy] = [e.clientX - a.x, e.clientY - a.y];
          if (!a.glisse) {
            if (Math.hypot(dx, dy) < DEBUT_DU_GLISSER) return;
            a.glisse = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.setAttribute('data-glisse', '');
          }
          e.currentTarget.scrollLeft = a.gauche - dx;
          e.currentTarget.scrollTop = a.haut - dy;
        }}
        onPointerUp={(e) => {
          const a = appui.current;
          relacher();
          const elan = a?.glisse && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? elanDuGeste(a.traces, e.timeStamp) : null;
          if (elan) lancer(e.currentTarget, elan, e.timeStamp);
        }}
        onPointerCancel={relacher}
        onPointerLeave={() => {
          if (!appui.current?.glisse) appui.current = null;
        }}
        onClickCapture={(e) => {
          // Le relâchement d'un glisser n'est pas un clic : il ne choisit rien, et n'oublie pas ce qui était choisi.
          if (!aGlisse.current) return;
          aGlisse.current = false;
          e.stopPropagation();
        }}
      >
        <div data-zoom={pourcent} className="w-max" style={zoom === 1 ? undefined : { zoom, ['--zoom' as string]: zoom }}>
          {children}
        </div>
        {sousLeDessin > 0 && <div aria-hidden="true" style={{ height: sousLeDessin }} />}
      </div>
      {avecMiniCarte && (
        <MiniCarte
          disposition={disposition}
          vue={zoneVisible(disposition, mesures, zoom)}
          surPoint={(point) => {
            const el = cadre.current;
            if (!el) return;
            arreter();
            const vers = defilementCentre(mesurer(el), point, zoom);
            el.scrollLeft = vers.gauche;
            el.scrollTop = vers.haut;
          }}
        />
      )}
    </div>
  );
};
