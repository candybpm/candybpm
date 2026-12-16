import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTextes } from '../textes/langue';

/** Une proposition prête à montrer. Sans `poser`, elle dit seulement où cela se raconte. */
export interface Trouvaille {
  readonly cle: string;
  readonly symbole: ReactNode;
  readonly titre: string;
  /** Où elle agit, quand ce n'est pas à la place de l'étape qui vient : « sous « Valider la facture » ». */
  readonly lieu?: string;
  readonly poser?: () => void;
}

/** Au-delà de trois, on relirait un menu. */
const TROUVAILLES_AU_PLUS = 3;

/**
 * « Ou dites-le avec vos mots » : sous les six gestes, un champ où l'on décrit ce qui se passe. Il propose, sans jamais
 * rien poser de lui-même ; et quand il ne reconnaît rien, il le dit.
 */
export const Recherche = ({ trouver, surPlanche }: { trouver: (texte: string) => readonly Trouvaille[]; surPlanche: () => void }) => {
  const t = useTextes();
  const mots = t.recit.recherche;
  const [texte, ecrire] = useState('');
  const id = useId();
  const zone = useRef<HTMLDivElement>(null);
  const dit = texte.trim() !== '';
  const trouvailles = dit ? trouver(texte).slice(0, TROUVAILLES_AU_PLUS) : [];
  // Le menu est souvent au bas de l'écran : ce qu'on propose se montre à mesure qu'on écrit, sans faire défiler.
  useEffect(() => {
    if (dit) zone.current?.scrollIntoView?.({ block: 'nearest' });
  }, [dit, trouvailles.length]);
  return (
    <div ref={zone} data-recherche className="mx-2.5 mt-1.5 mb-1 scroll-mb-3 border-t border-trait pt-2">
      <label htmlFor={id} className="block text-[12.5px] font-medium text-encre">
        {mots.etiquette}
      </label>
      <input
        id={id}
        className="blanc mt-0.5 w-full text-[13.5px]"
        value={texte}
        placeholder={mots.exemple}
        autoComplete="off"
        onChange={(e) => ecrire(e.target.value)}
        // Entrée ne pose rien : elle mène à la première proposition, que l'on valide en connaissance de cause.
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          zone.current?.querySelector<HTMLElement>('button')?.focus();
        }}
      />
      <p role="status" className="sr-only">
        {trouvailles.length > 0 ? mots.nombre(trouvailles.length) : ''}
      </p>
      {trouvailles.length > 0 && (
        <ul aria-label={mots.propositions} className="mt-1.5 grid gap-0.5">
          {trouvailles.map((x) => {
            const contenu = (
              <>
                {x.symbole}
                <span className="min-w-0">
                  <span className={`block text-[13.5px] ${x.poser ? 'font-medium text-encre' : 'text-encre-douce'}`}>{x.titre}</span>
                  {x.lieu && <span className="block text-[12.5px] text-encre-douce">{x.lieu}</span>}
                </span>
              </>
            );
            return (
              <li key={x.cle} data-trouvaille={x.cle}>
                {x.poser ? (
                  <button type="button" onClick={x.poser} className="flex w-full items-center gap-2.5 rounded-xl bg-accent-doux/60 px-2 py-1.5 text-left transition-colors hover:bg-accent-doux">
                    {contenu}
                  </button>
                ) : (
                  <p className="flex items-center gap-2.5 px-2 py-1.5">{contenu}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {dit && !trouvailles.length && (
        <div data-rien className="mt-1.5 text-[12.5px] text-encre-douce">
          <p>{mots.rien}</p>
          <button type="button" onClick={surPlanche} className="mt-1 rounded-lg px-1.5 py-1 text-[12.5px] font-medium text-accent hover:bg-accent-doux">
            {mots.voirLaPlanche}
          </button>
        </div>
      )}
      {/* Un imprévu n'est pas une étape de plus, mais c'est ici qu'on le cherche : on dit où il se raconte. */}
      {!dit && (
        <p data-ailleurs className="mt-1.5 text-[12.5px] text-encre-douce">
          {t.recit.ailleursQueDansLeMenu}
        </p>
      )}
    </div>
  );
};
