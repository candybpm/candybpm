import type { GenerateurId } from '@atelier/domaine';

/** Identifiants tirés au hasard par le navigateur : c'est ici, hors du domaine, que le hasard entre. */
export const identifiantsDuNavigateur: GenerateurId = (prefixe) => `${prefixe}-${crypto.randomUUID().slice(0, 8)}`;
