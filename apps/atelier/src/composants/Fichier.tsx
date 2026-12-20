import { useTextes } from '../textes/langue';
import { Icone } from './Icone';
import { useMenu } from './menu';

const ENTREE = 'flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-creux';

/**
 * Le menu « Fichier » : d'où viennent les processus, un fichier ou le dossier partagé avec les collègues. Chaque entrée
 * dit à quoi elle sert. Enregistrer et relire le dossier, qu'on fait tous les jours, restent à côté, à un clic.
 */
export const Fichier = ({
  surOuvrir,
  surDossier,
  dejaUnDossier,
}: {
  surOuvrir: (fichier: File) => void;
  /** Choisir le dossier partagé ; `null` quand ce navigateur ne sait pas écrire dans un dossier. */
  surDossier: (() => void) | null;
  /** Un dossier est déjà branché, ou retenu de la dernière visite : on en choisit un autre. */
  dejaUnDossier: boolean;
}) => {
  const t = useTextes();
  const { menu, refermer } = useMenu();
  const dossier = dejaUnDossier ? t.dossier.autre : t.dossier.choisir;
  return (
    <details ref={menu} className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-encre-douce transition-colors hover:bg-creux hover:text-encre [&::-webkit-details-marker]:hidden">
        <Icone nom="folder-open" />
        {t.fichier.menu}{' '}
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="apparait absolute left-0 z-40 mt-1.5 w-[min(21rem,calc(100vw-2rem))] rounded-xl border border-trait bg-feuille p-1.5 shadow-lg">
        <label className={`${ENTREE} cursor-pointer focus-within:bg-creux has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent`}>
          <Icone nom="folder-open" className="mt-0.5 text-encre-douce" />
          <span>
            <span className="block text-[13.5px] font-medium text-encre">{t.fichier.ouvrir}</span>
            <span className="block text-[12.5px] leading-snug text-encre-douce">{t.fichier.ouvrirAide}</span>
          </span>
          <input
            type="file"
            accept=".json,application/json,.bpmn,.xml"
            className="sr-only"
            aria-label={t.fichier.ouvrirAide}
            onChange={(e) => {
              const choisi = e.target.files?.[0];
              e.target.value = '';
              if (!choisi) return;
              refermer();
              surOuvrir(choisi);
            }}
          />
        </label>
        {surDossier ? (
          <button
            type="button"
            onClick={() => {
              refermer();
              surDossier();
            }}
            className={ENTREE}
          >
            <Icone nom="folder-tree" className="mt-0.5 text-encre-douce" />
            <span>
              <span className="block text-[13.5px] font-medium text-encre">{dossier}</span>
              <span className="block text-[12.5px] leading-snug text-encre-douce">{t.dossier.choisirAide}</span>
            </span>
          </button>
        ) : (
          <p className="mx-3 mb-1.5 mt-1 border-t border-trait pt-2 text-[12px] leading-snug text-encre-douce">{t.dossier.ailleurs}</p>
        )}
      </div>
    </details>
  );
};
