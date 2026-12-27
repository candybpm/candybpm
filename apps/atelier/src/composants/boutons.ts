/**
 * Les boutons et les champs, par rang : une seule source pour toute la page. Une vue n'a qu'un bouton principal : ce que la personne est venue faire.
 * Tous font au moins 40 px de haut, la même graisse et le même arrondi ; le rang se lit au fond, pas à la taille.
 */
const FORME = 'inline-flex items-center justify-center gap-1.5 rounded-[10px] font-semibold leading-tight transition-[background-color,border-color,filter,opacity] disabled:cursor-default disabled:opacity-45';
const BOUTON = `${FORME} min-h-10 px-4 py-2 text-[14px]`;
/** Dans une liste serrée, à côté d'un nom : un cran plus petit, la même forme. */
const PETIT_BOUTON = `${FORME} min-h-9 px-3 py-1.5 text-[14px]`;
/** Principal : un seul par vue. */
export const PLEIN = `${BOUTON} bg-accent text-feuille shadow-[0_1px_2px_rgb(67_56_202/0.35)] hover:brightness-110 disabled:hover:brightness-100`;
/** Secondaire : un geste possible, sans engagement ; son contour le distingue du texte. */
export const BORDE = `${BOUTON} border border-trait-fort bg-feuille text-encre hover:border-encre-douce hover:bg-creux disabled:hover:bg-feuille`;
/** Discret : fermer, annuler, ranger. */
export const DISCRET = `${BOUTON} text-encre-douce hover:bg-creux hover:text-encre disabled:hover:bg-transparent`;
/** Les mêmes, un cran plus petits, pour les lignes d'une liste. */
export const BORDE_PETIT = `${PETIT_BOUTON} border border-trait-fort bg-feuille text-encre hover:border-encre-douce hover:bg-creux disabled:hover:bg-feuille`;
export const DISCRET_PETIT = `${PETIT_BOUTON} text-encre-douce hover:bg-creux hover:text-encre disabled:hover:bg-transparent`;
/** Un lien vers un autre endroit de la page : la couleur d'un lien, la forme d'un bouton. */
export const LIEN = `${FORME} min-h-10 px-2 py-2 text-[14px] text-accent hover:bg-accent-doux`;
/** Une icône seule, carrée ; son nom est dans `aria-label`. */
export const ICONE = `${FORME} size-10 shrink-0 text-encre-douce hover:bg-creux hover:text-encre`;
/** Dans l'en-tête : une entrée vers un endroit de l'outil ; ouverte, elle prend la teinte de ce qui est choisi. */
export const EN_TETE = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-encre-douce transition-colors hover:bg-creux hover:text-encre aria-expanded:bg-accent-doux aria-expanded:text-accent disabled:opacity-45 disabled:hover:bg-transparent';
const PETIT_GESTE = 'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-medium transition-colors disabled:cursor-default disabled:opacity-45';
/** Un petit geste dans une ligne de texte ou de liste : écarter, défaire, garder. */
export const GESTE = `${PETIT_GESTE} text-encre-douce hover:bg-creux hover:text-encre`;
/** Le même, quand c'est lui qu'on attend. */
export const GESTE_LIEN = `${PETIT_GESTE} text-accent hover:bg-accent-doux`;
/** Prudence : un geste à regarder à deux fois, qui n'est pas une faute. */
export const PRUDENCE = `${BOUTON} bg-chaud text-feuille hover:brightness-110`;
/** Changer de vue, sans rien décider : un segment blanc sur un fond creux. Répondre à une question, c'est `CHOISI`. */
export const SEGMENTS = 'flex max-w-full flex-wrap gap-1 rounded-xl bg-creux p-1';
export const segment = (choisi: boolean): string => `inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[14px] font-semibold transition-colors ${choisi ? 'bg-feuille text-encre shadow-[0_1px_2px_rgb(20_24_35/0.14)]' : 'text-encre-douce hover:text-encre'}`;
/** Une case à cocher, à côté de sa phrase. */
export const CASE = 'mt-0.5 size-4 shrink-0 accent-accent';
/** Danger : un geste qui ne se défait pas ; jamais seul, toujours après une phrase qui dit ce qu'il fait. */
export const DANGER = `${BOUTON} bg-[var(--sym-fin)] text-feuille hover:brightness-110`;
/** Parmi plusieurs réponses au contour égal, celle qu'on a donnée. */
export const CHOISI = `${BOUTON} border border-accent bg-accent-doux text-accent`;
/** Un champ à remplir : même hauteur et même arrondi que les boutons, à côté desquels il se tient. */
export const CHAMP = 'mt-1 block min-h-10 w-full rounded-[10px] border border-(--bord-champ) bg-feuille focus-visible:border-transparent px-3 py-2 text-[14px] font-normal text-encre';
/** Une liste à choix, dans un formulaire : un champ comme les autres, avec sa flèche (`.liste`, dans la feuille de style). */
export const LISTE = `liste ${CHAMP}`;
/** La même, dans une ligne : à côté d'un nom ou d'une étiquette, elle prend la largeur de ce qu'elle dit. */
export const LISTE_EN_LIGNE = 'liste inline-block min-h-10 min-w-32 max-w-full rounded-[10px] border border-(--bord-champ) bg-feuille focus-visible:border-transparent px-3 py-2 text-[14px] text-encre';
/** Un champ à côté de son bouton, sur une même ligne. */
export const CHAMP_EN_LIGNE = 'min-h-10 min-w-0 flex-1 basis-56 rounded-[10px] border border-(--bord-champ) bg-feuille focus-visible:border-transparent px-3 py-2 text-[14px] text-encre';
