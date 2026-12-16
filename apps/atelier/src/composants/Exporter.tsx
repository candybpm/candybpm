import { useEffect, useRef } from 'react';
import type { Atelier, Id } from '@atelier/domaine';
import { exporterEnBpmn, exporterEnProcedure, type Langue } from '@atelier/projections';
import { useTextes } from '../textes/langue';

export type Telecharger = (nomDeFichier: string, contenu: string, type: string) => void;

/** Une entrée du menu : ce qu'elle remet, et à quoi cela sert. */
export interface Sortie {
  readonly cle: string;
  readonly titre: string;
  readonly aide: string;
  readonly agir: () => void;
}

/** Ce qu'on exporte : de quoi bâtir une sortie. */
export interface AExporter {
  readonly atelier: Atelier;
  readonly processusId: Id;
  readonly nom: string;
  readonly langue: Langue;
}

/** Les sorties qu'une page bâtie sur l'atelier ajoute aux siennes, ou met à la place de celle de même clé ; l'atelier seul n'en a pas. */
export type SortiesEnPlus = (quoi: AExporter) => readonly Sortie[];

/** Un nom de fichier sûr partout, tiré du nom du processus. */
export const nomDeFichier = (nom: string, extension: string): string => {
  const base = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return `${base || 'processus'}.${extension}`;
};

/**
 * L'export de diffusion (ADR « export BPMN de diffusion ») : le schéma en BPMN 2.0 pour les
 * outils de modélisation, son image pour un README ou un document, la procédure rédigée pour tous
 * les autres. La procédure montre l'image : les deux fichiers sortent ensemble. À sens unique (D1) : rien
 * de ce qui sort n'est relu, l'atelier reste la source.
 */
export const Exporter = ({
  atelier,
  processusId,
  nom,
  langue,
  dessiner,
  telecharger,
  enPlus,
}: AExporter & {
  /** Le schéma en image ; `null` tant qu'il n'y a rien à dessiner. */
  dessiner: () => string | null;
  telecharger: Telecharger;
  enPlus?: SortiesEnPlus | undefined;
}) => {
  const t = useTextes();
  const menu = useRef<HTMLDetailsElement>(null);
  // Un menu se referme quand on clique ailleurs ou qu'on appuie sur Échap.
  useEffect(() => {
    const fermer = (e: Event) => {
      const dehors = e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current?.contains(e.target as Node);
      if (dehors) menu.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('pointerdown', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, []);
  const sortir = (contenu: string | null, extension: string, type: string) => {
    if (contenu !== null) telecharger(nomDeFichier(nom, extension), contenu, type);
    menu.current?.removeAttribute('open');
  };
  const lesSiennes: readonly Sortie[] = [
    {
      cle: 'bpmn',
      titre: t.exporter.bpmn,
      aide: t.exporter.bpmnAide,
      agir: () => sortir(exporterEnBpmn(atelier, processusId, langue), 'bpmn', 'application/xml'),
    },
    {
      cle: 'image',
      titre: t.exporter.image,
      aide: t.exporter.imageAide,
      agir: () => sortir(dessiner(), 'svg', 'image/svg+xml'),
    },
    {
      cle: 'procedure',
      titre: t.exporter.procedure,
      aide: t.exporter.procedureAide,
      agir: () => {
        const image = dessiner();
        sortir(exporterEnProcedure(atelier, processusId, langue, image === null ? null : nomDeFichier(nom, 'svg')), 'md', 'text/markdown');
        sortir(image, 'svg', 'image/svg+xml');
      },
    },
  ];
  const ajoutees = (enPlus?.({ atelier, processusId, nom, langue }) ?? []).map((s) => ({
    ...s,
    agir: () => {
      menu.current?.removeAttribute('open');
      s.agir();
    },
  }));
  const choix = [...lesSiennes.map((s) => ajoutees.find((a) => a.cle === s.cle) ?? s), ...ajoutees.filter((a) => !lesSiennes.some((s) => s.cle === a.cle))];
  return (
    <details ref={menu} className="group relative">
      <summary className="cursor-pointer list-none rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-encre-douce transition-colors hover:bg-creux hover:text-encre [&::-webkit-details-marker]:hidden">
        {t.exporter.titre} <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="apparait absolute left-0 z-30 mt-1.5 w-[19rem] rounded-xl border border-trait bg-feuille p-1.5 shadow-lg">
        {choix.map((c) => (
          <button
            key={c.cle}
            type="button"
            onClick={c.agir}
            className="block w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-creux"
          >
            <span className="block text-[13.5px] font-medium text-encre">{c.titre}</span>
            <span className="block text-[12.5px] leading-snug text-encre-douce">{c.aide}</span>
          </button>
        ))}
        <p className="mx-3 mb-1.5 mt-1 border-t border-trait pt-2 text-[12px] leading-snug text-encre-douce">{t.exporter.sensUnique}</p>
      </div>
    </details>
  );
};
