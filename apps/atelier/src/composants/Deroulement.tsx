import {
  intitulerLePas,
  raconterLAttente,
  situer,
  type GrapheDeFlux,
  type Marquage,
  type Pas,
} from '@atelier/projections';
import { useEffect, useRef, useState } from 'react';
import { Icone } from './Icone';
import { useTextes } from '../textes/langue';
import { Vignette } from './Symbole';

interface Props {
  readonly graphe: GrapheDeFlux;
  readonly nomsAppeles: ReadonlyMap<string, string>;
  readonly marquage: Marquage;
  /** Ce qui s'est passé, pas après pas ; le dernier est mis en avant. */
  readonly journal: readonly string[];
  readonly surPas: (pas: Pas) => void;
  readonly surRecommencer: () => void;
  readonly surArreter: () => void;
  /** Le cas réel suivi, nommé par la personne ; vide, c'est un simple déroulement. */
  readonly cas: string;
  readonly surCas: (cas: string) => void;
  /** Garde le rejeu du cas réel : le récit l'a suivi, ou s'en est écarté. */
  readonly surGarder: (verdict: 'conforme' | 'ecart', remarque: string) => void;
  /** Le rejeu vient d'être gardé : on le confirme ici, le déroulement reste ouvert. */
  readonly garde: 'conforme' | 'ecart' | null;
}

/**
 * Dérouler le processus pas à pas : la personne fait avancer les jetons elle-même, et chaque
 * pas est expliqué. On y comprend ce que veulent dire les losanges en les traversant.
 */
export const Deroulement = ({ graphe, nomsAppeles, marquage, journal, surPas, surRecommencer, surArreter, cas, surCas, surGarder, garde }: Props) => {
  const t = useTextes();
  const [ecart, ouvrirEcart] = useState(false);
  const [remarque, ecrireRemarque] = useState('');
  // Changer le nom du cas peut faire repartir le déroulement : le focus reste alors dans le champ, où l'on tape.
  const champCas = useRef<HTMLInputElement>(null);
  const onTapeLeCas = () => typeof document !== 'undefined' && document.activeElement === champCas.current;
  useEffect(() => {
    if (garde === null) return;
    ouvrirEcart(false);
    ecrireRemarque('');
  }, [garde]);
  // Une fois le rejeu gardé, on ne le garde pas une seconde fois : changer le cas ou recommencer rouvre les boutons.
  const suivi = cas.trim().length > 0 && garde === null;
  const secondaire = 'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-medium transition-colors';
  const langue = t.langue === 'en' ? 'en' : 'fr';
  const situation = situer(graphe, marquage);
  const genre = (id: string) => graphe.noeuds.find((n) => n.id === id)?.genre ?? 'activite';
  const dernier = journal.at(-1) ?? '';
  return (
    <aside aria-label={t.derouler.zone} className="relative max-h-[55%] shrink-0 overflow-y-auto border-t border-trait bg-feuille px-6 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-[15px] font-medium text-encre">
          {t.derouler.titre} <span className="text-[13px] font-normal text-encre-douce">· {t.derouler.numero(journal.length)}</span>
        </p>
        <span className="ml-auto flex gap-1">
          <button type="button" onClick={surRecommencer} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-medium text-encre-douce hover:bg-creux hover:text-encre">
            <Icone nom="rotate-ccw" taille={14} />
                  {t.derouler.recommencer}
          </button>
          <button type="button" onClick={surArreter} className="rounded-lg px-2.5 py-1 text-[13px] font-medium text-encre-douce hover:bg-creux hover:text-encre">
            {t.derouler.arreter}
          </button>
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px]">
        <label className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="text-encre-douce">{t.derouler.casReel}</span>
          <input
            ref={champCas}
            value={cas}
            onChange={(e) => surCas(e.target.value)}
            placeholder={t.derouler.casExemple}
            title={t.derouler.casAide}
            size={cas ? cas.length + 2 : t.derouler.casExemple.length + 1}
            className="blanc min-w-0 max-w-full font-medium"
          />
        </label>
        {garde !== null && (
          <p role="status" className={`apparait flex basis-full items-center gap-1.5 font-medium ${garde === 'conforme' ? 'text-accent' : 'text-chaud'}`}>
            <Icone nom="check" taille={14} />
            {garde === 'conforme' ? t.derouler.garde(cas.trim()) : t.derouler.ecartGarde(cas.trim())}
          </p>
        )}
        {suivi && !ecart && (
          <button type="button" onClick={() => ouvrirEcart(true)} className={`${secondaire} text-chaud hover:bg-chaud-doux`}>
            <Icone nom="x" taille={14} />
            {t.derouler.pasAinsi}
          </button>
        )}
      </div>
      {suivi && ecart && (
        <form
          className="apparait mt-2 flex flex-wrap items-baseline gap-2 rounded-xl bg-chaud-doux px-3 py-2 text-[13px]"
          onSubmit={(e) => {
            e.preventDefault();
            surGarder('ecart', remarque);
          }}
        >
          <label className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <span className="text-encre">{t.derouler.remarque}</span>
            <input
              autoFocus
              value={remarque}
              onChange={(e) => ecrireRemarque(e.target.value)}
              placeholder={t.derouler.remarqueExemple}
              size={Math.max(t.derouler.remarqueExemple.length, remarque.length) + 1}
              className="blanc min-w-0 max-w-full"
            />
          </label>
          <button type="submit" disabled={!remarque.trim()} className="rounded-lg bg-chaud px-3 py-1 font-medium text-feuille disabled:opacity-40">
            {t.derouler.garderEcart}
          </button>
          <button type="button" onClick={() => ouvrirEcart(false)} className={`${secondaire} text-encre-douce hover:bg-creux`}>
            {t.derouler.annulerEcart}
          </button>
        </form>
      )}
      <div className="mt-2.5 grid gap-x-5 gap-y-3 md:grid-cols-[minmax(0,1.35fr)_minmax(16rem,1fr)]">
        <div key={journal.length} aria-live="polite" className="apparait rounded-xl bg-accent-doux/70 px-4 py-3 text-[14px] leading-relaxed text-encre">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">{t.derouler.ceQuiSePasse}</p>
          <p className="mt-0.5">{dernier}</p>
          {situation.attentes.map((a) => (
            <p key={a.noeudId} className="mt-1.5 text-[13px] text-encre-douce">
              {raconterLAttente(a, langue)}
            </p>
          ))}
        </div>
        <div>
          {situation.termine || situation.bloque ? (
            <>
              <p className={`text-[14px] leading-relaxed ${situation.bloque ? 'text-chaud' : 'font-medium text-encre'}`}>
                {situation.bloque ? t.derouler.bloque : t.derouler.termine}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {suivi && situation.termine && (
                  <button
                    type="button"
                    autoFocus
                    onClick={() => surGarder('conforme', '')}
                    className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[14px] font-medium text-feuille transition-opacity hover:opacity-90"
                  >
                    <Icone nom="check" taille={15} />
                    {t.derouler.conforme}
                  </button>
                )}
                <button
                  type="button"
                  autoFocus={!(suivi && situation.termine)}
                  onClick={surRecommencer}
                  className={
                    suivi && situation.termine
                      ? 'flex items-center gap-1.5 rounded-xl px-4 py-2 text-[14px] font-medium text-encre-douce hover:bg-creux hover:text-encre'
                      : 'flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[14px] font-medium text-feuille transition-opacity hover:opacity-90'
                  }
                >
                  <Icone nom="rotate-ccw" taille={14} />
                  {t.derouler.recommencer}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-encre-douce">
                {situation.pas.length > 1 ? t.derouler.pourAvancerChoix : t.derouler.pourAvancer}
              </p>
              <ul key={journal.length} data-guide="pas" aria-label={t.derouler.ensuite} className="mt-1.5 grid gap-1.5">
                {situation.pas.map((pas, i) => (
                  <li key={`${pas.noeudId}>${pas.poses.join()}`}>
                    <button
                      type="button"
                      autoFocus={i === 0 && !onTapeLeCas()}
                      onClick={() => surPas(pas)}
                      className="flex w-full items-center gap-2.5 rounded-xl bg-accent py-2 pl-2 pr-3.5 text-left text-[14px] font-medium text-feuille shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-feuille">
                        <Vignette genre={genre(pas.noeudId)} taille={22} />
                      </span>
                      <span className="min-w-0 flex-1">{intitulerLePas(graphe, pas, langue, nomsAppeles.get(pas.noeudId) ?? null)}</span>
                      <Icone nom="play" taille={13} className="opacity-80" />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[12.5px] leading-snug text-encre-douce">{t.derouler.aussi}</p>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
