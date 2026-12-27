import type { ReactNode } from 'react';
import type { Cadre as CadreDuProcessus, Processus } from '@atelier/domaine';
import type { ConseilADire } from '@atelier/projections';
import { useTextes } from '../textes/langue';
import { Bulle } from './Bulle';
import { ChampDuService, type ServicesEnPlus } from './ChampDuService';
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
  servicesConnus,
  servicesEnPlus,
  children,
}: {
  processus: Processus;
  surChange: (cadre: CadreDuProcessus) => void;
  conseils: readonly ConseilADire[];
  surEcarter: SurEcarter;
  /** Les services que nomment les autres processus, à proposer. */
  servicesConnus: readonly string[];
  servicesEnPlus?: (() => ServicesEnPlus) | undefined;
  /** Ce qui complète la carte d'identité du processus, sous ses lignes. */
  children?: ReactNode;
}) => {
  const t = useTextes();
  return (
    <section aria-label={t.cadre.zone} className="@container mt-5 rounded-2xl border border-trait bg-feuille px-5 pt-4 pb-4 shadow-feuille has-[[data-services]]:relative has-[[data-services]]:z-30">
      <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{t.cadre.zone}</h2>
      <div data-guide="nom">
      <Texte
        className="mt-1 text-[20px] font-semibold leading-tight tracking-tight text-encre"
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
              <dt className="flex items-center gap-0.5 text-encre-douce">
                {invite}
                <Bulle sujet={invite}>{t.cadre.aides[champ]}</Bulle>
              </dt>
              <dd className="m-0 min-w-0">
                {champ === 'service' ? (
                  <ChampDuService key={processus.id} valeur={processus.service} connus={servicesConnus} enPlus={servicesEnPlus} etiquette={invite} exemple={exemple} surChange={(service) => surChange({ service })} />
                ) : (
                  <Blanc valeur={processus[champ]} etiquette={invite} exemple={exemple} fort aLaLigne surChange={(v) => surChange({ [champ]: v })} />
                )}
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
