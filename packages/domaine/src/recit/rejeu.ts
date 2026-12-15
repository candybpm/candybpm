/**
 * Rejouer un cas réel (stresseur S15 : un modèle bien formé peut être faux).
 * Avant de publier, on suit pas à pas un cas qui a vraiment eu lieu et l'on dit si le
 * récit l'a suivi. Le rejeu est gardé avec le processus, avec l'empreinte du récit
 * rejoué : dès que le récit change, on sait que ce rejeu ne vaut plus pour lui.
 * Couche domaine : la date est donnée par l'appelant, jamais lue ici (règle 4).
 */

import type { Id } from '../partage/identite';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import type { Processus, Rejeu } from './recit';

/** Ce que l'appelant fournit ; l'empreinte est posée par le domaine. */
export type RejeuAGarder = Omit<Rejeu, 'empreinte'>;

/**
 * L'empreinte du récit : déclencheur, résultat et étapes, sans les identifiants, pour
 * qu'une copie renumérotée garde ses rejeux. FNV-1a sur 32 bits, en hexadécimal.
 */
export const empreinte = (processus: Processus): string => {
  const texte = JSON.stringify(
    { declencheur: processus.declencheur, resultat: processus.resultat, etapes: processus.etapes },
    (cle, valeur: unknown) => (cle === 'id' ? undefined : valeur),
  );
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};

/** Vrai si le rejeu a été fait sur le récit tel qu'il est maintenant. */
export const rejeuAJour = (processus: Processus, rejeu: Rejeu): boolean => rejeu.empreinte === empreinte(processus);

/** Garde un rejeu. Un cas sans nom ne prouve rien ; un écart sans remarque ne dit pas quoi corriger. */
export const garderRejeu = (processus: Processus, rejeu: RejeuAGarder): Resultat<Processus> => {
  if (!rejeu.cas.trim()) return refuser({ motif: 'cas-sans-nom' });
  if (rejeu.verdict === 'ecart' && !rejeu.remarque.trim()) return refuser({ motif: 'ecart-sans-remarque' });
  if (processus.rejeux.some((r) => r.id === rejeu.id)) return refuser({ motif: 'identifiant-deja-pris', id: rejeu.id });
  return reussite({ ...processus, rejeux: [...processus.rejeux, { ...rejeu, cas: rejeu.cas.trim(), remarque: rejeu.remarque.trim(), empreinte: empreinte(processus) }] });
};

export const retirerRejeu = (processus: Processus, rejeuId: Id): Resultat<Processus> =>
  processus.rejeux.some((r) => r.id === rejeuId)
    ? reussite({ ...processus, rejeux: processus.rejeux.filter((r) => r.id !== rejeuId) })
    : refuser({ motif: 'rejeu-introuvable', rejeuId });
