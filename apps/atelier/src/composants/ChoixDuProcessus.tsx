import { useEffect, useId, useRef, useState } from 'react';
import type { Id } from '@atelier/domaine';
import { Icone } from './Icone';
import type { NomDIcone } from './icones-lucide';

export interface Groupe {
  readonly service: string;
  readonly processus: readonly { readonly id: Id; readonly nom: string; readonly note?: string }[];
}

/**
 * Choisir le processus ouvert. Une liste maison plutôt que celle du système : elle s'ouvre
 * toujours vers le bas, dans la page, et se parcourt au clavier (flèches, Entrée, Échap).
 */
/** Un geste proposé au bas de la liste, hors des processus : par exemple, ajouter les exemples. */
export interface ActionDeLaListe {
  readonly libelle: string;
  readonly aide: string;
  readonly signe: NomDIcone;
  readonly surClic: () => void;
}

export const ChoixDuProcessus = ({
  etiquette,
  groupes,
  ouvert,
  aucun,
  surChoix,
  actions = [],
}: {
  etiquette: string;
  groupes: readonly Groupe[];
  ouvert: Id | null;
  /** Ce que dit la liste quand elle n'a rien à montrer. */
  aucun: string;
  surChoix: (id: Id) => void;
  actions?: readonly ActionDeLaListe[];
}) => {
  const [deplie, deplier] = useState(false);
  const tous = groupes.flatMap((g) => g.processus);
  const [actif, activer] = useState(0);
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const idListe = useId();
  const nomOuvert = tous.find((p) => p.id === ouvert)?.nom ?? '';

  useEffect(() => {
    if (!deplie) return;
    const dehors = (e: MouseEvent) => !racine.current?.contains(e.target as Node) && deplier(false);
    document.addEventListener('mousedown', dehors);
    return () => document.removeEventListener('mousedown', dehors);
  }, [deplie]);
  useEffect(() => {
    if (deplie) racine.current?.querySelector(`[data-rang="${actif}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [deplie, actif]);

  const ouvrirLaListe = () => {
    activer(Math.max(0, tous.findIndex((p) => p.id === ouvert)));
    deplier(true);
  };
  const choisir = (rang: number) => {
    const p = tous[rang];
    deplier(false);
    if (p && p.id !== ouvert) surChoix(p.id);
  };

  let rang = 0;
  return (
    <div ref={racine} data-choix-du-processus className="relative">
      <button
        ref={bouton}
        type="button"
        role="combobox"
        aria-label={etiquette}
        aria-haspopup="listbox"
        aria-expanded={deplie}
        aria-controls={idListe}
        aria-activedescendant={deplie ? `${idListe}-${actif}` : undefined}
        onClick={() => (deplie ? deplier(false) : ouvrirLaListe())}
        onKeyDown={(e) => {
          if (e.key === 'Escape') return deplier(false);
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!deplie) return ouvrirLaListe();
            activer((a) => Math.min(tous.length - 1, Math.max(0, a + (e.key === 'ArrowDown' ? 1 : -1))));
          }
          if ((e.key === 'Enter' || e.key === ' ') && deplie) {
            e.preventDefault();
            choisir(actif);
          }
        }}
        className="flex max-w-[9rem] min-[1366px]:max-w-[12.5rem] min-[1536px]:max-w-[15rem] min-[2000px]:max-w-[22rem] items-center gap-2 rounded-lg border border-trait bg-papier py-1 pl-2.5 pr-2 text-left text-[14px] font-medium text-encre transition-colors hover:border-accent/50"
      >
        <span className="min-w-0 flex-1 truncate">{tous.length ? nomOuvert : <span className="font-normal text-encre-douce">{aucun}</span>}</span>
        <Icone nom="chevron-down" taille={15} className={`text-encre-douce transition-transform ${deplie ? 'rotate-180' : ''}`} />
      </button>
      {deplie && (
        <div className="apparait absolute left-0 top-full z-40 mt-1.5 flex max-h-[min(30rem,72vh)] w-max min-w-full max-w-[min(28rem,90vw)] flex-col rounded-xl border border-trait bg-feuille shadow-feuille">
        {!tous.length && <p id={idListe} className="px-4 py-3 text-[14px] text-encre-douce">{aucun}</p>}
        {tous.length > 0 && <ul id={idListe} role="listbox" aria-label={etiquette} className="min-h-0 overflow-auto p-1.5">
          {groupes.map((g) => (
            <li key={g.service} role="presentation">
              <p role="presentation" className="px-2.5 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-encre-douce">
                {g.service}
              </p>
              <ul role="group" aria-label={g.service}>
                {g.processus.map((p) => {
                  const r = rang++;
                  const choisi = p.id === ouvert;
                  return (
                    <li
                      key={p.id}
                      id={`${idListe}-${r}`}
                      data-rang={r}
                      role="option"
                      aria-selected={choisi}
                      onMouseEnter={() => activer(r)}
                      onClick={() => choisir(r)}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[14px] ${r === actif ? 'bg-accent-doux text-encre' : 'text-encre'} ${choisi ? 'font-semibold' : ''}`}
                    >
                      <span className="min-w-0 flex-1">{p.nom}</span>
                      {p.note && <span className="shrink-0 rounded-full bg-creux px-2 text-[12px] font-medium text-encre-douce">{p.note}</span>}
                      {choisi && <Icone nom="check" taille={14} className="text-accent" />}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>}
        {actions.length > 0 && (
          <div className="border-t border-trait p-1.5">
            {actions.map((action) => (
              <button
                key={action.libelle}
                type="button"
                title={action.aide}
                onClick={() => {
                  deplier(false);
                  // Ce bouton disparaît avec la liste : le focus reste sur elle, et y revient après une fenêtre.
                  bouton.current?.focus();
                  action.surClic();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium text-accent transition-colors hover:bg-accent-doux"
              >
                <Icone nom={action.signe} taille={14} />
                {action.libelle}
              </button>
            ))}
          </div>
        )}
        </div>
      )}
    </div>
  );
};
