import { rejeuAJour, type Id, type Processus } from '@atelier/domaine';
import { Icone } from './Icone';
import { useTextes } from '../textes/langue';

/**
 * Les cas réels rejoués sur ce processus : la preuve que le schéma suit le travail réel.
 * Un rejeu fait sur un récit qui a changé depuis est dit tel quel, sans être effacé.
 */
export const Rejeux = ({ processus, surRetirer }: { processus: Processus; surRetirer: (id: Id) => void }) => {
  const t = useTextes();
  if (!processus.rejeux.length) return null;
  return (
    <section aria-label={t.rejeux.zone} className="mt-4 border-t border-trait pt-3">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{t.rejeux.zone}</h3>
      <ul className="mt-1.5 grid gap-1">
        {processus.rejeux.map((r) => {
          const aJour = rejeuAJour(processus, r);
          return (
            <li key={r.id} className="group/rejeu flex min-w-0 flex-wrap items-baseline gap-x-2 text-[13px]">
              <Icone nom={r.verdict === 'conforme' ? 'check' : 'x'} taille={14} className={`self-center ${r.verdict === 'conforme' ? 'text-accent' : 'text-chaud'}`} />
              <span className="font-medium text-encre">{r.cas}</span>
              <span className="text-encre-douce">
                {[r.date, r.verdict === 'conforme' ? t.rejeux.conforme : t.rejeux.ecart(r.remarque), t.rejeux.parcours(r.parcours.length)].filter(Boolean).join(' · ')}
              </span>
              {!aJour && <span className="rounded-full bg-chaud-doux px-2 text-[12px] text-chaud">{t.rejeux.ancien}</span>}
              <button
                type="button"
                title={t.rejeux.retirer}
                aria-label={t.rejeux.retirer}
                onClick={() => surRetirer(r.id)}
                className="ml-auto rounded-md px-1.5 text-encre-douce opacity-0 transition-opacity hover:bg-creux hover:text-encre focus-visible:opacity-100 group-hover/rejeu:opacity-100"
              >
                <Icone nom="x" taille={14} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
