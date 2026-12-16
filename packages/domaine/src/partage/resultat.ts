/** Une opération du domaine réussit, ou refuse en disant pourquoi (règle 2). */

import type { Id } from './identite';

export type Refus =
  | { readonly motif: 'processus-introuvable'; readonly processusId: Id }
  | { readonly motif: 'etape-introuvable'; readonly etapeId: Id }
  | { readonly motif: 'etape-pas-un-appel'; readonly etapeId: Id }
  | { readonly motif: 'encore-appele'; readonly processusId: Id; readonly appelants: readonly Id[] }
  | { readonly motif: 'appel-circulaire'; readonly processusId: Id; readonly cibleId: Id }
  | { readonly motif: 'selection-vide' }
  | { readonly motif: 'selection-non-contigue' }
  | { readonly motif: 'identifiant-deja-pris'; readonly id: Id }
  | { readonly motif: 'chemin-introuvable'; readonly cheminId: Id }
  | { readonly motif: 'pas-un-chemin-de-decision'; readonly cheminId: Id }
  | { readonly motif: 'etape-sans-chemins'; readonly etapeId: Id }
  | { readonly motif: 'il-faut-deux-chemins'; readonly etapeId: Id }
  | { readonly motif: 'chemins-fixes'; readonly etapeId: Id }
  | { readonly motif: 'pas-une-activite'; readonly etapeId: Id }
  /** Seul un sous-processus rattrape une escalade, et il ne prévoit rien d'autre sur son bord. */
  | { readonly motif: 'pas-un-sous-processus'; readonly etapeId: Id }
  | { readonly motif: 'imprevu-deja-prevu'; readonly etapeId: Id; readonly nature: 'delai' | 'echec' | 'relance' | 'escalade' | 'message' | 'condition' }
  /** Dire l'étape avec ce mot ferait perdre du texte, des étapes ou une issue. */
  | { readonly motif: 'mot-qui-perdrait'; readonly etapeId: Id }
  | { readonly motif: 'deja-ce-geste'; readonly etapeId: Id }
  /** Mise dans un sous-processus ou une boucle, l'étape rendrait le récit mal formé. */
  | { readonly motif: 'bloc-impossible'; readonly etapeId: Id }
  | { readonly motif: 'document-introuvable'; readonly documentId: Id }
  | { readonly motif: 'note-introuvable'; readonly noteId: Id }
  | { readonly motif: 'nom-vide' }
  | { readonly motif: 'nom-inchange' }
  | { readonly motif: 'nom-introuvable'; readonly nom: string }
  | { readonly motif: 'ecart-sans-motif' }
  | { readonly motif: 'ecart-introuvable' }
  | { readonly motif: 'cas-sans-nom' }
  | { readonly motif: 'ecart-sans-remarque' }
  | { readonly motif: 'rejeu-introuvable'; readonly rejeuId: Id }
  | { readonly motif: 'deplacement-impossible'; readonly etapeId: Id };

export type Resultat<T> =
  | { readonly ok: true; readonly valeur: T }
  | { readonly ok: false; readonly refus: Refus };

export const reussite = <T>(valeur: T): Resultat<T> => ({ ok: true, valeur });
export const refuser = (refus: Refus): Resultat<never> => ({ ok: false, refus });
