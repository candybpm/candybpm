/**
 * Projection : atelier → voisinage d'appels d'un processus (analyse d'impact).
 *
 * Qui lance ce processus, directement ou par l'intermédiaire d'un autre, et ce qu'il lance
 * lui-même. Dans un service, un appel lit l'état courant du processus appelé (ADR
 * « réutilisation entre services », D1) : ce qu'on change ici change chez ceux qui le lancent.
 * La règle reste au domaine (`appelants`, `appels`) ; cette projection ne fait que la présenter.
 */

import { appelants, appels, type Atelier, type Id } from '@atelier/domaine';

export interface Voisin {
  readonly id: Id;
  readonly nom: string;
  readonly service: string;
  /** Vrai si le voisin relève d'un autre service que le processus regardé. */
  readonly autreService: boolean;
}

export interface Voisinage {
  readonly lancePar: readonly Voisin[];
  /** Ceux qui le lancent par l'intermédiaire d'un autre processus, sans le lancer eux-mêmes. */
  readonly lanceParRicochet: readonly Voisin[];
  readonly lance: readonly Voisin[];
}

const service = (texte: string): string => texte.trim().toLocaleLowerCase();

export const voisinage = (atelier: Atelier, id: Id): Voisinage => {
  const regarde = atelier.processus[id];
  if (!regarde) return { lancePar: [], lanceParRicochet: [], lance: [] };
  const voisin = (autre: Id): Voisin[] => {
    const p = atelier.processus[autre];
    return p ? [{ id: p.id, nom: p.nom, service: p.service, autreService: service(p.service) !== service(regarde.service) }] : [];
  };
  const { directs, tous } = appelants(atelier, id);
  return {
    lancePar: directs.flatMap(voisin),
    lanceParRicochet: tous.filter((a) => !directs.includes(a)).flatMap(voisin),
    lance: [...new Set(appels(regarde))].filter((a) => a !== id).flatMap(voisin),
  };
};
