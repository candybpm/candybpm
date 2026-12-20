import type { ReactNode } from 'react';
import type { Cadre as CadreDuProcessus, Processus } from '@atelier/domaine';
import type { ConseilADire } from '@atelier/projections';
import { useTextes } from '../textes/langue';
import { Conseil, type SurEcarter } from './Conseil';
import { Blanc, Texte } from './Recit';

/** Le déclencheur et le résultat ouvrent et ferment le récit : ils vivent sur son fil, pas ici. */
const CHAMPS = ['beneficiaire', 'service'] as const;

/**
 * La carte d'identité du processus : son nom, pour qui il existe, qui en répond. Écrite comme une phrase
 * à trous : on lit ce qu'on remplit.
 */
export const Cadre = ({
  processus,
  surChange,
  conseils,
  surEcarter,
  children,
}: {
  processus: Processus;
  surChange: (cadre: CadreDuProcessus) => void;
  conseils: readonly ConseilADire[];
  surEcarter: SurEcarter;
  /** Ce qui complète la carte d'identité du processus, sous ses lignes. */
  children?: ReactNode;
}) => {
  const t = useTextes();
  return (
    <section aria-label={t.cadre.zone} className="@container mt-5 rounded-[1.25rem] border border-trait bg-feuille px-5 pt-4 pb-4 shadow-feuille">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{t.cadre.zone}</h2>
      <div data-guide="nom">
      <Texte
        className="mt-1 text-[21px] font-semibold leading-tight tracking-tight text-encre"
        etiquette={t.cadre.nom}
        exemple={t.cadre.nomExemple}
        valeur={processus.nom}
        surChange={(nom) => surChange({ nom })}
      />
      </div>
      {/* Étroit (320 px, zoom), l'invite passe au-dessus de sa réponse plutôt que de l'écraser (RGAA 10.11). */}
      <dl className="mt-2.5 grid grid-cols-1 items-baseline gap-x-3 gap-y-1 text-[14px] leading-relaxed @xs:grid-cols-[auto_minmax(0,1fr)]">
        {CHAMPS.map((champ) => {
          const [invite = '', exemple = ''] = t.cadre[champ];
          return (
            <div key={champ} className="contents">
              <dt className="text-encre-douce">{invite}</dt>
              <dd className="m-0 min-w-0">
                <Blanc valeur={processus[champ]} etiquette={invite} exemple={exemple} fort aLaLigne surChange={(v) => surChange({ [champ]: v })} />
              </dd>
            </div>
          );
        })}
      </dl>
      {children}
      {conseils.length > 0 && (
        <div className="mt-3 border-t border-trait pt-2" aria-label={t.coach.zone}>
          {conseils.map((c) => (
            <Conseil key={c.regle} conseil={c} deplie surEcarter={surEcarter} />
          ))}
        </div>
      )}
    </section>
  );
};
