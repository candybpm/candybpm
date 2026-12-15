import type { Id } from '@atelier/domaine';
import type { Voisin, Voisinage as VoisinageDuProcessus } from '@atelier/projections';
import { useTextes } from '../textes/langue';
import { Vignette } from './Symbole';

/**
 * Où ce processus est réutilisé, et ce qu'il réutilise : l'analyse d'impact, dite avant
 * qu'on modifie. Les noms ouvrent le processus voisin. Rien ne s'affiche pour un processus isolé.
 */
export const Voisinage = ({ voisinage, surOuvrir }: { voisinage: VoisinageDuProcessus; surOuvrir: (id: Id) => void }) => {
  const t = useTextes();
  const { lancePar, lanceParRicochet, lance } = voisinage;
  if (!lancePar.length && !lanceParRicochet.length && !lance.length) return null;
  const dependants = [...lancePar, ...lanceParRicochet];
  const lignes: [string, readonly Voisin[]][] = [
    [t.voisinage.lancePar, lancePar],
    [t.voisinage.ricochet, lanceParRicochet],
    [t.voisinage.lance, lance],
  ];
  return (
    <div aria-label={t.voisinage.zone} className="mt-4 border-t border-trait pt-3 text-[13.5px] leading-relaxed">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5">
        {lignes
          .filter(([, liste]) => liste.length)
          .map(([intitule, liste]) => (
            <div key={intitule} className="contents">
              <dt className="text-encre-douce">{intitule}</dt>
              <dd className="m-0 flex min-w-0 flex-wrap gap-1.5">
                {liste.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => surOuvrir(v.id)}
                    title={t.voisinage.ouvrir}
                    className="inline-flex max-w-full items-center gap-2 rounded-xl bg-creux/70 py-1 pr-2.5 pl-1.5 text-left text-[13px] font-medium text-encre ring-1 ring-transparent transition-colors hover:bg-accent-doux hover:text-accent hover:ring-accent/30"
                  >
                    <Vignette genre="appel" taille={22} />
                    <span className="min-w-0">
                      <span className="block leading-snug">{v.nom.trim() || t.sansNom}</span>
                      {v.autreService && ' '}
                      {v.autreService && <span className="block text-[11.5px] font-normal leading-snug text-encre-douce"><span className="sr-only">·</span>{" "}{v.service.trim() || t.sansService}</span>}
                    </span>
                  </button>
                ))}
              </dd>
            </div>
          ))}
      </dl>
      {dependants.length > 0 && (
        <p className="mt-2.5 text-[12.5px] text-encre-douce">
          {t.voisinage.consequence}
          {dependants.some((v) => v.autreService) && <span className="text-chaud"> {t.voisinage.autreService}</span>}
        </p>
      )}
    </div>
  );
};
