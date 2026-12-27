import { useId, useRef, useState } from 'react';
import { useTextes } from '../textes/langue';
import { Blanc } from './Recit';

/** Des services qu'aucun récit ne nomme encore, et d'où ils viennent : une page bâtie sur l'atelier peut en connaître. */
export interface ServicesEnPlus {
  readonly titre: string;
  readonly noms: readonly string[];
}

const simple = (texte: string): string => texte.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/**
 * Le service qui répond du processus. Pendant qu'on est dans le champ, les services que nomment les autres processus
 * se proposent dessous : un clic évite d'écrire « RH » ici et « Ressources humaines » là. On reste libre d'en écrire un
 * autre. La liste se pose par-dessus la page, sans la déplacer.
 */
export const ChampDuService = ({ valeur, connus, enPlus, etiquette, exemple, surChange }: { valeur: string; connus: readonly string[]; /** Redemandés à chaque entrée dans le champ. */ enPlus?: (() => ServicesEnPlus) | undefined; etiquette: string; exemple: string; surChange: (v: string) => void }) => {
  const t = useTextes();
  const aide = useId();
  const cadre = useRef<HTMLDivElement>(null);
  // Fermée, ou ouverte : sur tous les services tant qu'on n'a rien écrit, puis sur ceux qui ressemblent.
  const [liste, montrer] = useState<'fermee' | 'entiere' | 'filtree'>('fermee');
  const [plus, relire] = useState(() => enPlus?.());
  const dejaNommes = new Set(connus.map(simple));
  const groupes = [
    { titre: t.cadre.servicesConnus, noms: connus },
    { titre: plus?.titre ?? '', noms: (plus?.noms ?? []).filter((s) => !dejaNommes.has(simple(s))) },
  ]
    .map((g) => ({ ...g, noms: g.noms.filter((s) => s !== valeur.trim() && (liste !== 'filtree' || simple(s).includes(simple(valeur)))) }))
    .filter((g) => g.noms.length);
  const aChoisir = connus.length > 0 || (plus?.noms.length ?? 0) > 0;
  const choisir = (service: string) => {
    surChange(service);
    cadre.current?.querySelector('textarea')?.focus();
    montrer('fermee');
  };
  return (
    <div
      ref={cadre}
      className="relative"
      onFocus={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        relire(enPlus?.());
        montrer('entiere');
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && montrer('fermee')}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || liste === 'fermee') return;
        e.stopPropagation();
        cadre.current?.querySelector('textarea')?.focus();
        montrer('fermee');
      }}
    >
      <Blanc
        valeur={valeur}
        etiquette={etiquette}
        exemple={exemple}
        fort
        aLaLigne
        aide={aChoisir ? aide : undefined}
        surChange={(v) => {
          montrer('filtree');
          surChange(v);
        }}
      />
      {aChoisir && <span id={aide} hidden>{t.cadre.servicesConnusAide}</span>}
      {liste !== 'fermee' && groupes.length > 0 && (
        <div data-services className="apparait absolute left-0 top-full z-40 mt-1 max-h-[min(24rem,50vh)] w-max max-w-full overflow-y-auto rounded-xl border border-trait bg-feuille p-1.5 shadow-lg">
          {groupes.map((g) => (
            <div key={g.titre} role="group" aria-label={g.titre}>
              <p aria-hidden className="px-2 pb-1 pt-0.5 text-[12px] text-encre-douce">{g.titre}</p>
              {g.noms.map((s) => (
                // Le champ garde le focus à l'appui : sans cela, Safari fermerait la liste avant le clic.
                <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choisir(s)} className="block w-full rounded-lg px-2 py-1.5 text-left text-[14px] text-encre hover:bg-creux focus-visible:bg-creux">
                  {s}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
