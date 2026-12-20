/**
 * Rejouer un cas réel (stresseur S15 : un modèle bien formé peut être faux).
 * Avant de publier, on suit pas à pas un cas qui a vraiment eu lieu et l'on dit si le
 * récit l'a suivi. Le rejeu est gardé avec le processus, avec l'empreinte du récit
 * rejoué : dès que le récit change, on sait que ce rejeu ne vaut plus pour lui.
 * Couche domaine : la date est donnée par l'appelant, jamais lue ici (règle 4).
 */

import { hacher } from '../partage/hachage';
import type { Id } from '../partage/identite';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import { parcourir, toutesLesEtapes, type Processus, type Rejeu } from './recit';

/** Ce que l'appelant fournit ; l'empreinte est posée par le domaine. */
export type RejeuAGarder = Omit<Rejeu, 'empreinte'>;

/**
 * L'empreinte du récit : déclencheur, résultat et étapes, sans les identifiants, pour
 * qu'une copie renumérotée garde ses rejeux. L'étape que rejoint un chemin y figure donc par son rang dans le récit.
 */
export const empreinte = (processus: Processus): string => {
  const rangs = new Map<Id, number>();
  parcourir(toutesLesEtapes(processus), (e) => void rangs.set(e.id, rangs.size));
  const texte = JSON.stringify(
    { declencheur: processus.declencheur, resultat: processus.resultat, etapes: processus.etapes, ...(processus.aToutMoment ? { aToutMoment: processus.aToutMoment } : {}) },
    (cle, valeur: unknown) => (cle === 'id' ? undefined : cle === 'rejoint' ? (rangs.get(valeur as Id) ?? null) : valeur),
  );
  return hacher(texte);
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
