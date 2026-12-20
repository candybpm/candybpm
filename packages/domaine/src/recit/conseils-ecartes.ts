/**
 * Écarter un conseil du coach (stresseur S21 : le coach se trompe, et l'on cesse de le lire).
 * Le motif est obligatoire : c'est lui qui apprend aux collègues pourquoi la règle ne vaut pas ici. Il voyage avec le
 * processus. L'écart ne vaut que pour ce qu'il visait : si l'étape change, le conseil revient, et l'on en juge à nouveau.
 * Couche domaine : la date est donnée par l'appelant, jamais lue ici (règle 4).
 */

import { hacher } from '../partage/hachage';
import { ranger } from '../partage/ranger';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import { trouverEtape } from './edition';
import { toutesLesEtapes } from './recit';
import type { CibleDeConseil, ConseilEcarte, Processus } from './recit';

/** Ce qui désigne un conseil : sa règle, ce qu'elle relevait, et où. */
export type ConseilVise = Pick<ConseilEcarte, 'regle' | 'objet' | 'cible'>;

/**
 * L'empreinte de ce que vise un conseil ; `null` si l'étape n'existe plus. D'une étape, on garde ses propres mots et
 * ceux de ses chemins, sans les identifiants. Des étapes qu'elle contient, seulement s'il n'y en a aucune, une ou
 * plusieurs : reformuler un travail au fond d'une décision ne change rien à la question posée.
 */
export const empreinteDeLaCible = (processus: Processus, cible: CibleDeConseil): string | null => {
  switch (cible.sorte) {
    case 'processus':
      return hacher('');
    case 'cadre': {
      const { champ } = cible;
      const autour =
        champ === 'declencheur'
          ? [processus.natureDuDeclencheur, processus.partenaireDuDeclencheur]
          : champ === 'resultat'
            ? [processus.natureDuResultat, processus.partenaireDuResultat]
            : [];
      return hacher(JSON.stringify([processus[champ], ...autour]));
    }
    case 'etape': {
      const etape = trouverEtape(toutesLesEtapes(processus), cible.etapeId);
      if (!etape) return null;
      // Les clés rangées : la même étape, relue d'un fichier ou construite geste par geste, a la même empreinte.
      return hacher(
        JSON.stringify(ranger(etape), (cle, valeur: unknown) => (cle === 'id' ? undefined : cle === 'rejoint' ? true : cle === 'etapes' && Array.isArray(valeur) ? Math.min(valeur.length, 2) : valeur)),
      );
    }
  }
};

const memeCible = (a: CibleDeConseil, b: CibleDeConseil): boolean =>
  a.sorte === b.sorte && (a.sorte !== 'etape' || a.etapeId === (b as typeof a).etapeId) && (a.sorte !== 'cadre' || a.champ === (b as typeof a).champ);

/** Cet écart porte-t-il sur ce conseil-là ? Sans dire s'il vaut encore. */
export const estLEcartDe = (ecart: ConseilVise, conseil: ConseilVise): boolean =>
  ecart.regle === conseil.regle && ecart.objet === conseil.objet && memeCible(ecart.cible, conseil.cible);

/** Vrai tant que ce que visait le conseil n'a pas changé. */
export const ecartAJour = (processus: Processus, ecart: ConseilEcarte): boolean => ecart.empreinte === empreinteDeLaCible(processus, ecart.cible);

/** Les écarts du processus ; sans aucun, il redevient exactement ce qu'il était, sans trace. */
const avecEcarts = (processus: Processus, ecarts: readonly ConseilEcarte[]): Processus => {
  const { conseilsEcartes: _, ...reste } = processus;
  return ecarts.length ? { ...reste, conseilsEcartes: ecarts } : reste;
};

/** Écarte un conseil. Au passage, oublie les écarts dont l'étape a disparu : ils ne désignent plus rien. */
export const ecarterConseil = (processus: Processus, conseil: ConseilVise, motif: string, date: string): Resultat<Processus> => {
  if (!motif.trim()) return refuser({ motif: 'ecart-sans-motif' });
  const empreinte = empreinteDeLaCible(processus, conseil.cible);
  if (empreinte === null) return refuser({ motif: 'etape-introuvable', etapeId: conseil.cible.sorte === 'etape' ? conseil.cible.etapeId : '' });
  const autres = (processus.conseilsEcartes ?? []).filter((e) => !estLEcartDe(e, conseil) && empreinteDeLaCible(processus, e.cible) !== null);
  return reussite(avecEcarts(processus, [...autres, { regle: conseil.regle, objet: conseil.objet, cible: conseil.cible, motif: motif.trim(), date, empreinte }]));
};

/** Rétablit un conseil écarté : le coach le redira tant qu'il s'applique. */
export const retablirConseil = (processus: Processus, conseil: ConseilVise): Resultat<Processus> => {
  const ecarts = processus.conseilsEcartes ?? [];
  return ecarts.some((e) => estLEcartDe(e, conseil)) ? reussite(avecEcarts(processus, ecarts.filter((e) => !estLEcartDe(e, conseil)))) : refuser({ motif: 'ecart-introuvable' });
};
