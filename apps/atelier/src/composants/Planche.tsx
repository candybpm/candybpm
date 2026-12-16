import { planche, type CleDeLegende, type RayonDePlanche } from '@atelier/projections';
import { useEffect, useId, useRef, useState } from 'react';
import type { Textes } from '../textes/fr';
import { useTextes } from '../textes/langue';
import { Icone } from './Icone';
import { VignetteDeCle } from './Symbole';

const titreDuRayon = (rayon: RayonDePlanche, t: Textes): string => {
  switch (rayon) {
    case 'et-si':
      return t.recit.etSi;
    case 'a-tout-moment':
      return t.recit.aToutMoment;
    case 'pour-chaque':
      return t.recit.plusieursFois;
    case 'avec-quoi':
      return t.recit.avecQuoi;
    case 'bornes':
    case 'calcule':
      return t.planche.rayons[rayon];
    default:
      return t.recit.gestes[rayon][0] ?? '';
  }
};

/**
 * La planche : tous les symboles que l'atelier sait dessiner, rangés par la façon de les raconter. On y apprend la
 * notation, on n'y pose rien : un symbole vient toujours du récit.
 */
export const Planche = ({ presents, surFermer }: { presents: ReadonlySet<CleDeLegende>; surFermer: () => void }) => {
  const t = useTextes();
  const [ouvert, ouvrir] = useState<CleDeLegende | null>(null);
  const idTitre = useId();
  const idTexte = useId();
  const cadre = useRef<HTMLDivElement>(null);
  const fermer = useRef<HTMLButtonElement>(null);
  // Le focus revient, à la fermeture, là d'où la fenêtre a été ouverte.
  const [origine] = useState(() => document.activeElement);
  useEffect(() => fermer.current?.focus(), []);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return surFermer();
      if (e.key !== 'Tab' || !cadre.current) return;
      // La tabulation tourne dans la fenêtre : la page derrière attend.
      const cibles = [...cadre.current.querySelectorAll<HTMLElement>('button')];
      const bout = e.shiftKey ? cibles[0] : cibles.at(-1);
      if (document.activeElement !== bout && cadre.current.contains(document.activeElement)) return;
      e.preventDefault();
      (e.shiftKey ? cibles.at(-1) : cibles[0])?.focus();
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [surFermer]);
  useEffect(() => () => void (origine instanceof HTMLElement && origine.isConnected && origine.focus()), [origine]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-encre/40 p-4 backdrop-blur-[2px]" onClick={surFermer}>
      <div
        ref={cadre}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        aria-describedby={idTexte}
        data-planche
        onClick={(e) => e.stopPropagation()}
        className="apparait flex max-h-[min(54rem,92vh)] w-full max-w-4xl flex-col rounded-2xl border border-trait bg-feuille shadow-feuille"
      >
        <div className="flex items-start gap-3 border-b border-trait px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={idTitre} className="text-[17px] font-semibold text-encre">
              {t.planche.titre}
            </h2>
            <p id={idTexte} className="mt-0.5 text-[13.5px] leading-relaxed text-encre-douce">
              {t.planche.explication}
            </p>
          </div>
          <button ref={fermer} type="button" aria-label={t.planche.fermer} title={t.planche.fermer} onClick={surFermer} className="rounded-lg p-1.5 text-encre-douce hover:bg-creux hover:text-encre">
            <Icone nom="x" taille={17} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">
          {planche(t.langue === 'en' ? 'en' : 'fr').map(({ rayon, symboles }) => (
            <section key={rayon} data-rayon={rayon} aria-labelledby={`${idTitre}-${rayon}`} className="mt-4">
              <h3 id={`${idTitre}-${rayon}`} className="text-[14px] font-semibold text-encre">
                {titreDuRayon(rayon, t)}
              </h3>
              <ul className="mt-1.5 grid items-start gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {symboles.map((s) => {
                  const deplie = ouvert === s.cle;
                  return (
                    <li key={s.cle} data-symbole={s.cle} className={`rounded-xl border transition-colors ${deplie ? 'border-accent bg-accent-doux/60' : 'border-trait bg-papier hover:border-accent/60'}`}>
                      <button type="button" aria-expanded={deplie} onClick={() => ouvrir(deplie ? null : s.cle)} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left">
                        <VignetteDeCle cle={s.cle} taille={38} />
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-medium text-encre">{t.planche.mots[s.cle]}</span>
                          <span className="block text-[12.5px] text-encre-douce">{s.symbole}</span>
                          {presents.has(s.cle) && <span className="block text-[12px] font-medium text-accent">{t.planche.present}</span>}
                        </span>
                      </button>
                      {deplie && (
                        <div className="px-3 pb-3 text-[13px] leading-relaxed">
                          <p className="text-encre-douce">{s.forme}.</p>
                          <p className="mt-1 text-encre">{s.regle}</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
