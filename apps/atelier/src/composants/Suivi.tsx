import { useId } from 'react';
import type { Avancement, Processus } from '@atelier/domaine';
import { useTextes } from '../textes/langue';
import { Bulle } from './Bulle';

const AVANCEMENTS: readonly Avancement[] = ['en-cours', 'a-relire', 'valide'];

/** Où en est le processus, qui l'a modifié en dernier, et le nom dont on signe soi-même ; `nom` nul : il est déjà connu. */
export const Suivi = ({
  processus,
  surAvancement,
  nom,
  surNom,
}: {
  processus: Processus;
  surAvancement: (avancement: Avancement) => void;
  nom: string | null;
  surNom: (nom: string) => void;
}) => {
  const t = useTextes();
  const id = useId();
  const m = processus.modification;
  return (
    <div className="mt-3 grid gap-1.5 border-t border-trait pt-3 text-[13px] text-encre-douce">
      <div className="flex items-center gap-0.5">
        <label htmlFor={id}>{t.suivi.avancement}</label>
        <Bulle sujet={t.suivi.avancement}>{t.suivi.avancementAide}</Bulle>
        <select id={id} className="ml-1.5 blanc font-medium text-encre" value={processus.avancement ?? 'en-cours'} onChange={(e) => surAvancement(e.target.value as Avancement)}>
          {AVANCEMENTS.map((a) => (
            <option key={a} value={a}>
              {t.suivi.etats[a]}
            </option>
          ))}
        </select>
      </div>
      {m && <p>{t.suivi.modifie(m.par, m.le)}</p>}
      {/* À l'étroit, le champ passe sous son invite plutôt que de rogner l'exemple (RGAA 10.11). */}
      {nom !== null && (
        <label className="flex flex-wrap items-baseline gap-x-2">
          {t.suivi.votreNom}
          <input className="blanc max-w-full grow text-encre" value={nom} placeholder={t.suivi.votreNomExemple} onChange={(e) => surNom(e.target.value)} />
        </label>
      )}
    </div>
  );
};
