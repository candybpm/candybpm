import { LECTURE_DES_COULOIRS, legende, lire, repetitionDuCadre, type CleDeLegende, type GrapheDeFlux, type Noeud } from '@atelier/projections';
import { useEffect, useRef } from 'react';
import { Icone } from './Icone';
import { useTextes } from '../textes/langue';
import { Vignette, VignetteDeCle } from './Symbole';

interface Props {
  readonly noeud: Noeud | null;
  readonly graphe: GrapheDeFlux;
  readonly nomAppele: string | null;
  /** Le symbole choisi dans la légende, dont le schéma désigne toutes les occurrences. */
  readonly genre: CleDeLegende | null;
  readonly surGenre: (genre: CleDeLegende | null) => void;
  /** La légende est repliée sur une ligne, sauf si on l'ouvre ou qu'on l'épingle. */
  readonly ouverte: boolean;
  readonly epinglee: boolean;
  readonly surOuvrir: (ouverte: boolean) => void;
  readonly surEpingler: (epinglee: boolean) => void;
  readonly surDerouler: () => void;
  /** Ouvre la planche de tous les symboles, y compris ceux que ce schéma n'emploie pas. */
  readonly surPlanche: () => void;
}

/** Le panneau qui apprend à lire : le nom du symbole, ce qu'il dit ici, la règle à retenir. */
export const Lecture = ({ noeud, graphe, nomAppele, genre, surGenre, ouverte, epinglee, surOuvrir, surEpingler, surDerouler, surPlanche }: Props) => {
  const t = useTextes();
  const langue = t.langue === 'en' ? 'en' : 'fr';
  // Un symbole choisi dans la légende : sa description se montre en entier, sans qu'il faille faire défiler.
  const description = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (genre) description.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [genre]);
  if (!noeud) {
    const entrees = legende(graphe, langue);
    const montree = entrees.find((e) => e.cle === genre) ?? null;
    const deplie = ouverte || epinglee;
    return (
      <aside
        aria-label={t.lecture.zone}
        // Plus haute quand un symbole est choisi : sa règle se lit d'un trait, sous la liste des symboles.
        className={`relative ${deplie && montree ? 'max-h-[75%]' : 'max-h-[45%]'} shrink-0 overflow-y-auto border-t border-trait bg-feuille px-6 transition-[max-height] duration-200 ${deplie ? 'py-4' : 'py-2'}`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            aria-expanded={deplie}
            onClick={() => (epinglee ? surEpingler(false) : surOuvrir(!ouverte))}
            className="flex min-w-0 items-center gap-2.5 rounded-lg py-1 pr-2 text-left"
          >
            <Icone nom="chevron-right" taille={15} className={`text-encre-douce transition-transform ${deplie ? 'rotate-90' : ''}`} />
            <span className="text-[14.5px] font-medium text-encre">{t.lecture.legende}</span>
            {!deplie && (
              <span aria-hidden="true" className="flex items-center gap-1">
                {entrees.map((e) => (
                  <VignetteDeCle key={e.cle} cle={e.cle} taille={20} />
                ))}
              </span>
            )}
          </button>
          {deplie && (
            <button
              type="button"
              aria-pressed={epinglee}
              title={epinglee ? t.lecture.desepingler : t.lecture.epingler}
              aria-label={epinglee ? t.lecture.desepingler : t.lecture.epingler}
              onClick={() => surEpingler(!epinglee)}
              className={`rounded-lg px-1.5 py-0.5 text-[13px] transition-colors ${epinglee ? 'bg-accent-doux text-accent' : 'text-encre-douce hover:bg-creux hover:text-encre'}`}
            >
              <Icone nom={epinglee ? 'pin' : 'pin-off'} taille={15} />
            </button>
          )}
          {deplie && <p className="text-[13px] text-encre-douce">{t.lecture.invite}</p>}
          {deplie && (
            <button type="button" onClick={surPlanche} className="rounded-lg px-1.5 py-1 text-[13px] font-medium text-accent hover:bg-accent-doux">
              {t.planche.ouvrir}
            </button>
          )}
          <button
            type="button"
            onClick={surDerouler}
            data-guide="derouler"
            className="ml-auto flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1 text-[13px] font-medium text-feuille transition-opacity hover:opacity-90"
          >
            <Icone nom="play" taille={13} />
            {t.derouler.lancer}
          </button>
        </div>
        {deplie && (
          <>
        <ul aria-label={t.lecture.legende} className="mt-2.5 flex flex-wrap gap-1.5">
          {entrees.map((e) => {
            const choisie = e.cle === montree?.cle;
            return (
              <li key={e.cle}>
                <button
                  type="button"
                  aria-pressed={choisie}
                  onClick={() => surGenre(choisie ? null : e.cle)}
                  className={`flex items-center gap-2 rounded-xl border py-1 pl-1.5 pr-3 text-left text-[13px] font-medium transition-colors ${choisie ? 'border-accent bg-accent-doux text-encre' : 'border-trait bg-papier text-encre-douce hover:border-accent/60 hover:text-encre'}`}
                >
                  <VignetteDeCle cle={e.cle} taille={26} choisi={choisie} />
                  {e.symbole}
                  {e.noeuds.length > 1 && <span className="text-[12px] font-normal text-encre-douce">×{e.noeuds.length}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {montree ? (
          <div ref={description} key={montree.cle} aria-live="polite" data-description className="apparait mt-3 max-w-3xl rounded-xl bg-accent-doux/70 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">
              {montree.symbole} · {montree.forme}
            </p>
            <p className="mt-0.5 text-[14px] leading-relaxed text-encre">{montree.regle}</p>
            <p className="mt-1 text-[12.5px] text-encre-douce">{t.lecture.designes(montree.noeuds.length)}</p>
          </div>
        ) : (
          <p className="mt-2.5 max-w-3xl text-[13px] leading-relaxed text-encre-douce">{LECTURE_DES_COULOIRS[langue]}</p>
        )}
          </>
        )}
      </aside>
    );
  }
  const lecture = lire(noeud, graphe, nomAppele, langue);
  return (
    <aside aria-label={t.lecture.zone} aria-live="polite" className="relative max-h-[45%] shrink-0 overflow-y-auto border-t border-trait bg-feuille px-6 py-4">
      <div key={noeud.id} className="apparait flex items-start gap-4">
        <div className="rounded-xl border border-trait bg-papier p-2">
          <Vignette genre={noeud.genre} taille={52} repetition={(noeud.genre === 'debut-du-sous-processus' ? repetitionDuCadre(graphe, noeud) : noeud.repetition)?.mode} />
        </div>
        <div className="grid min-w-0 flex-1 gap-x-8 gap-y-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{t.lecture.ceSymbole}</p>
            <p className="text-lg font-semibold leading-snug tracking-tight text-encre">{lecture.symbole}</p>
            <p className="text-[13px] text-encre-douce">{lecture.forme}.</p>
            <p className="mt-2 text-[14px] leading-relaxed text-encre">{lecture.ici}</p>
          </div>
          <div className="rounded-xl bg-accent-doux/70 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">{t.lecture.aRetenir}</p>
            <p className="mt-0.5 text-[14px] leading-relaxed text-encre">{lecture.regle}</p>
          </div>
        </div>
      </div>
    </aside>
  );
};
