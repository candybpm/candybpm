import { useEffect, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { useTextes } from '../textes/langue';
import { Icone } from './Icone';
import { cadreEntre, couleurDuTrait, peindreLesMarques, pousser, type Cadre, type Marque, type Outil, type Point } from './marques';

const FLECHES: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const OUTILS: readonly Outil[] = ['entourer', 'masquer'];

/**
 * La capture avant l'envoi. Ce qu'on voit est l'image qui partira : les cadres y sont peints, pas posés dessus.
 * À la souris on trace ; au clavier, les flèches déplacent un cadre, avec Maj elles l'agrandissent, Entrée le pose.
 */
export const Capture = ({ photo, toile }: { photo: HTMLCanvasElement; toile: RefObject<HTMLCanvasElement | null> }) => {
  const t = useTextes();
  const [outil, choisirOutil] = useState<Outil>('entourer');
  const [marques, marquer] = useState<readonly Marque[]>([]);
  const [trace, tracer] = useState<readonly [Point, Point] | null>(null);
  const [auClavier, deplacer] = useState<Cadre | null>(null);
  const image = { largeur: photo.width, hauteur: photo.height };
  const enCours = trace ? cadreEntre(...trace, image) : auClavier;

  useEffect(() => {
    const pinceau = toile.current?.getContext('2d');
    if (!pinceau) return;
    pinceau.drawImage(photo, 0, 0);
    peindreLesMarques(pinceau, enCours ? [...marques, { ...enCours, outil }] : marques, Math.max(3, photo.width / 400), couleurDuTrait());
  });

  const poser = (cadre: Cadre | null) => {
    if (cadre) marquer((m) => [...m, { ...cadre, outil }]);
    tracer(null);
    deplacer(null);
  };
  const pointSous = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * photo.width) / r.width, y: ((e.clientY - r.top) * photo.height) / r.height };
  };
  const touche = (e: KeyboardEvent) => {
    const sens = FLECHES[e.key];
    if (sens) {
      e.preventDefault();
      const pas = photo.width / 60;
      const depart = { x: photo.width * 0.4, y: photo.height * 0.4, largeur: photo.width * 0.2, hauteur: photo.height * 0.1 };
      deplacer(auClavier ? pousser(auClavier, sens[0] * pas, sens[1] * pas, e.shiftKey, image) : depart);
    } else if (e.key === 'Enter' && auClavier) {
      e.preventDefault();
      poser(auClavier);
    } else if (e.key === 'Escape' && auClavier) {
      // Échap renonce au cadre en cours ; la fenêtre, elle, reste ouverte.
      e.stopPropagation();
      deplacer(null);
    }
  };

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t.avis.outils}>
        {OUTILS.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={outil === o}
            onClick={() => choisirOutil(o)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium ${outil === o ? 'bg-accent-doux text-accent' : 'text-encre-douce hover:bg-creux hover:text-encre'}`}
          >
            <span aria-hidden="true" className="h-3 w-4 rounded-[3px]" style={o === 'masquer' ? { background: 'currentColor' } : { border: '2px solid var(--sucre)' }} />
            {t.avis[o]}
          </button>
        ))}
        <button
          type="button"
          disabled={!marques.length}
          onClick={() => marquer((m) => m.slice(0, -1))}
          className="ml-auto flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-encre-douce hover:bg-creux hover:text-encre disabled:opacity-35"
        >
          <Icone nom="undo-2" taille={14} />
          {t.avis.retirer}
        </button>
      </div>
      <canvas
        ref={toile}
        width={photo.width}
        height={photo.height}
        tabIndex={0}
        role="application"
        aria-label={t.avis.image(marques.length)}
        aria-describedby="avis-tracer"
        onKeyDown={touche}
        onBlur={() => deplacer(null)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          tracer([pointSous(e), pointSous(e)]);
        }}
        onPointerMove={(e) => trace && tracer([trace[0], pointSous(e)])}
        onPointerUp={() => poser(enCours)}
        onPointerCancel={() => tracer(null)}
        className="mx-auto mt-1.5 block h-auto max-h-[45vh] w-auto max-w-full cursor-crosshair touch-none rounded-lg border border-trait-fort"
      />
      <p id="avis-tracer" className="mt-1.5 text-[12.5px] leading-snug text-encre-douce">
        {t.avis.tracer}
      </p>
    </div>
  );
};
