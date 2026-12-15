import { ICONES, type NomDIcone } from './icones-lucide';

/**
 * Une icône Lucide embarquée (voir scripts/icones.mjs). Décorative : le texte ou l'étiquette
 * du bouton qui la porte dit ce qu'elle fait. Elle prend la couleur du texte qui l'entoure.
 */
export const Icone = ({ nom, taille = 16, className = '' }: { nom: NomDIcone; taille?: number; className?: string }) => (
  <svg
    aria-hidden="true"
    width={taille}
    height={taille}
    viewBox="0 0 24 24"
    className={`shrink-0 ${className}`}
    dangerouslySetInnerHTML={{ __html: ICONES[nom] }}
  />
);
