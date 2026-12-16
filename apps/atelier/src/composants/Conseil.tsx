import { useRef, useState } from 'react';
import type { Conseil as ConseilDuCoach, ConseilADire } from '@atelier/projections';
import { useTextes } from '../textes/langue';

/** Écarte un conseil, avec la raison que la personne en donne. */
export type SurEcarter = (conseil: ConseilDuCoach, motif: string) => void;

const PETIT = 'rounded-md px-1.5 py-0.5 text-[12px] text-encre-douce transition-colors hover:bg-creux hover:text-encre focus-visible:outline-2 focus-visible:outline-accent';

/** La raison, obligatoire : sans elle, les collègues ne sauraient pas pourquoi la règle ne vaut pas ici. */
const Motif = ({ conseil, surEcarter, surRenoncer }: { conseil: ConseilADire; surEcarter: SurEcarter; surRenoncer: () => void }) => {
  const t = useTextes();
  // Écarté autrefois, puis revenu parce que l'étape a changé : la raison d'alors est proposée, à confirmer ou à corriger.
  const [motif, ecrire] = useState(conseil.motifPasse ?? '');
  return (
    <form
      className="apparait mt-1 rounded-xl bg-accent-doux/70 px-3 py-2"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        surRenoncer();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!motif.trim()) return;
        // Le conseil va disparaître, et le focus avec lui : on le rend au premier champ de ce qu'il visait.
        e.currentTarget.closest('[data-etape], [data-borne], section')?.querySelector<HTMLElement>('textarea, input')?.focus();
        surEcarter(conseil, motif);
      }}
    >
      <label className="block">
        <span className="text-encre">{t.coach.pourquoiEcarter}</span>
        <input autoFocus required value={motif} onChange={(e) => ecrire(e.target.value)} placeholder={t.coach.motifExemple} className="blanc mt-0.5 block w-full text-encre" />
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={!motif.trim()} className="rounded-lg bg-accent px-2.5 py-1 font-medium text-feuille disabled:opacity-40">
          {t.coach.ecarterCeConseil}
        </button>
        <button type="button" onClick={surRenoncer} className={PETIT}>
          {t.coach.garderLeConseil}
        </button>
      </div>
    </form>
  );
};

/**
 * Un conseil du coach : discret, jamais rouge, jamais compté comme une faute
 * (ADR « coach pédagogique », D3). Replié, il dit le titre ; déplié, il dit
 * pourquoi, donne un exemple, et peut être écarté avec un motif.
 */
export const Conseil = ({ conseil, deplie, surEcarter }: { conseil: ConseilADire; deplie: boolean; surEcarter: SurEcarter }) => {
  const t = useTextes();
  const [enTrain, demander] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  return (
    <div data-conseil={conseil.regle} className="apparait mt-1.5 flex items-start gap-2 text-[12.5px] leading-relaxed">
      <span aria-hidden="true" className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-accent">
          <span className="sr-only">{conseil.niveau === 'repere' ? t.coach.repere : t.coach.conseil} : </span>
          {conseil.titre}
        </p>
        {deplie && (
          <>
            <p className="text-encre-douce">
              {conseil.pourquoi} <span className="text-encre">{t.coach.exemple} {conseil.exemple}</span>
            </p>
            {conseil.motifPasse !== undefined && <p className="text-encre-douce">{t.coach.revenu(conseil.motifPasse)}</p>}
            {enTrain ? (
              <Motif
                conseil={conseil}
                surEcarter={surEcarter}
                surRenoncer={() => {
                  demander(false);
                  requestAnimationFrame(() => bouton.current?.focus());
                }}
              />
            ) : (
              <button
                ref={bouton}
                type="button"
                aria-label={t.coach.ecarterLeConseil(conseil.titre)}
                title={t.coach.ecarterAide}
                onClick={(e) => {
                  e.stopPropagation();
                  demander(true);
                }}
                className={`-ml-1.5 ${PETIT}`}
              >
                {t.coach.ecarter}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
