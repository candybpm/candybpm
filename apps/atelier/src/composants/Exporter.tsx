import type { Atelier, Id } from '@atelier/domaine';
import { exporterEnBpmn, exporterEnProcedure, type Langue } from '@atelier/projections';
import { useTextes } from '../textes/langue';
import { Entree, Rubrique } from './MenuDEnTete';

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
 * de ce qui sort n'est relu, l'atelier reste la source. C'est une rubrique du menu « Ce processus ».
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
  const sortir = (contenu: string | null, extension: string, type: string) => {
    if (contenu !== null) telecharger(nomDeFichier(nom, extension), contenu, type);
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
  const ajoutees = enPlus?.({ atelier, processusId, nom, langue }) ?? [];
  const choix = [...lesSiennes.map((s) => ajoutees.find((a) => a.cle === s.cle) ?? s), ...ajoutees.filter((a) => !lesSiennes.some((s) => s.cle === a.cle))];
  return (
    <Rubrique titre={t.exporter.titre}>
      {choix.map((c) => (
        <Entree key={c.cle} icone="download" titre={c.titre} aide={c.aide} surClic={c.agir} />
      ))}
      <p className="mx-3 mt-1 text-[12px] leading-snug text-encre-douce">{t.exporter.sensUnique}</p>
    </Rubrique>
  );
};
