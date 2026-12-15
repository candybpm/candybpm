import type { Conseil as ConseilDuCoach } from '@atelier/projections';
import { useTextes } from '../textes/langue';

/**
 * Un conseil du coach : discret, jamais rouge, jamais compté comme une faute
 * (ADR « coach pédagogique », D3). Replié, il dit le titre ; déplié, il dit
 * pourquoi et donne un exemple.
 */
export const Conseil = ({ conseil, deplie }: { conseil: ConseilDuCoach; deplie: boolean }) => {
  const t = useTextes();
  return (
    <div className="apparait mt-1.5 flex items-start gap-2 text-[12.5px] leading-relaxed">
      <span aria-hidden="true" className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
      <div className="min-w-0">
        <p className="font-medium text-accent">
          <span className="sr-only">{conseil.niveau === 'repere' ? t.coach.repere : t.coach.conseil} : </span>
          {conseil.titre}
        </p>
        {deplie && (
          <p className="text-encre-douce">
            {conseil.pourquoi} <span className="text-encre">{t.coach.exemple} {conseil.exemple}</span>
          </p>
        )}
      </div>
    </div>
  );
};
