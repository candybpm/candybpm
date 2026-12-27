import { useTextes } from '../textes/langue';
import { DansLEntree, Entree, ENTREE, useRefermer } from './MenuDEnTete';

/**
 * D'où viennent les processus, dans le menu : un fichier, ou le dossier partagé avec les collègues. Enregistrer et relire
 * le dossier, qu'on fait tous les jours, restent dans la barre.
 */
export const Fichier = ({
  surOuvrir,
  surDossier,
  dejaUnDossier,
}: {
  surOuvrir: (fichier: File) => void;
  /** Choisir le dossier partagé ; `null` quand ce navigateur ne sait pas écrire dans un dossier, `undefined` quand il n'y a rien à choisir. */
  surDossier: (() => void) | null | undefined;
  /** Un dossier est déjà branché, ou retenu de la dernière visite : on en choisit un autre. */
  dejaUnDossier: boolean;
}) => {
  const t = useTextes();
  const refermer = useRefermer();
  return (
    <>
      <label className={`${ENTREE} cursor-pointer focus-within:bg-creux has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-accent`}>
        <DansLEntree icone="folder-open" titre={t.fichier.ouvrir} aide={t.fichier.ouvrirAide} />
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
        <Entree icone="folder-tree" titre={dejaUnDossier ? t.dossier.autre : t.dossier.choisir} aide={t.dossier.choisirAide} surClic={surDossier} />
      ) : (
        surDossier === null && <p className="mx-3 mb-1 mt-1 text-[12px] leading-snug text-encre-douce">{t.dossier.ailleurs}</p>
      )}
    </>
  );
};
