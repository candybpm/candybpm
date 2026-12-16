import type { Processus } from '@atelier/domaine';
import type { Conseil, ConseilsTries } from '@atelier/projections';
import { direCible } from '../textes/dire';
import { useTextes } from '../textes/langue';

/**
 * Les conseils écartés, avec leur motif : repliés, pour qu'un récit relu par un collègue dise ce qu'on a choisi
 * d'ignorer et pourquoi. Aucun compte : ce n'est ni un score, ni une dette.
 */
export const ConseilsEcartes = ({
  processus,
  ecartes,
  surRetablir,
  surMontrer,
}: {
  processus: Processus;
  ecartes: ConseilsTries['ecartes'];
  surRetablir: (conseil: Conseil) => void;
  surMontrer: (etapeId: string) => void;
}) => {
  const t = useTextes();
  if (!ecartes.length) return null;
  return (
    <details data-conseils-ecartes className="mt-4 rounded-2xl border border-trait px-4 py-2.5 text-[12.5px] leading-relaxed" onClick={(e) => e.stopPropagation()}>
      <summary className="cursor-pointer font-medium text-encre-douce hover:text-encre">{t.coach.ecartes}</summary>
      <ul className="mt-1.5 grid gap-2">
        {ecartes.map(({ conseil, motif, date }) => {
          const { cible } = conseil;
          const ou = direCible(t, processus, cible);
          return (
            <li key={`${conseil.regle}:${conseil.objet}:${JSON.stringify(cible)}`} className="flex min-w-0 items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-encre">
                  {conseil.titre}{' '}
                  {cible.sorte === 'etape' ? (
                    <button type="button" onClick={() => surMontrer(cible.etapeId)} className="text-left text-accent underline-offset-2 hover:underline">
                      {ou}
                    </button>
                  ) : (
                    <span className="text-encre-douce">{ou}</span>
                  )}
                </p>
                <p className="text-encre-douce">{t.coach.motif(motif, date)}</p>
              </div>
              <button
                type="button"
                aria-label={t.coach.retablirLeConseil(conseil.titre)}
                onClick={() => surRetablir(conseil)}
                className="shrink-0 rounded-md px-1.5 py-0.5 text-encre-douce ring-1 ring-trait transition-colors hover:bg-creux hover:text-encre"
              >
                {t.coach.retablir}
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
};
