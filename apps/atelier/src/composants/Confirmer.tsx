import { useEffect, useId, useState } from 'react';
import { useTextes } from '../textes/langue';
import { Icone } from './Icone';

/**
 * Confirmer un geste qu'on ne veut pas faire par mégarde : il faut taper le mot demandé
 * (« SUPPRIMER », ou « DELETE » en anglais). Échap ou « Annuler » referment sans rien faire.
 */
export const Confirmer = ({ titre, explication, bouton, surConfirmer, surAnnuler }: { titre: string; explication: string; /** À la place de « Supprimer définitivement », quand on peut revenir en arrière. */ bouton?: string | undefined; surConfirmer: () => void; surAnnuler: () => void }) => {
  const t = useTextes();
  const [mot, ecrire] = useState('');
  const idTitre = useId();
  const idTexte = useId();
  const juste = mot.trim() === t.confirmer.mot;
  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && surAnnuler();
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [surAnnuler]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-encre/40 p-4 backdrop-blur-[2px]" onClick={surAnnuler}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        aria-describedby={idTexte}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (juste) surConfirmer();
        }}
        className="apparait w-full max-w-md rounded-2xl border border-trait bg-feuille p-5 shadow-feuille"
      >
        <h2 id={idTitre} className="flex items-center gap-2 text-[16px] font-semibold text-encre">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-chaud-doux text-chaud">
            <Icone nom="triangle-alert" taille={17} />
          </span>
          {titre}
        </h2>
        <p id={idTexte} className="mt-2 text-[14px] leading-relaxed text-encre-douce">
          {explication}
        </p>
        <label className="mt-4 block text-[13px] text-encre">
          {t.confirmer.tapez(t.confirmer.mot)}
          <input
            autoFocus
            value={mot}
            onChange={(e) => ecrire(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="mt-1.5 block w-full rounded-lg border border-trait bg-papier px-3 py-2 font-mono text-[14px] tracking-wider text-encre outline-none focus:border-chaud"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={surAnnuler} className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-encre-douce hover:bg-creux hover:text-encre">
            {t.confirmer.annuler}
          </button>
          <button
            type="submit"
            disabled={!juste}
            className="flex items-center gap-1.5 rounded-lg bg-chaud px-3 py-1.5 text-[13.5px] font-medium text-feuille transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            <Icone nom="trash-2" taille={15} />
            {bouton ?? t.confirmer.supprimer}
          </button>
        </div>
      </form>
    </div>
  );
};
