/**
 * Où en est un processus, et qui l'a modifié en dernier. Pour des collègues qui travaillent
 * chacun leur tour sur le même dossier. Le nom et l'heure viennent de l'appelant (règle 4).
 */

import type { Avancement, Modification, Processus } from '../recit/recit';
import { memeProcessus } from './dossier';

/** Le processus avec ce suivi, les clés toujours dans le même ordre et absentes quand elles n'ont rien à dire. */
const avecSuivi = (processus: Processus, avancement: Avancement | undefined, modification: Modification | undefined): Processus => {
  const { avancement: _a, modification: _m, ...reste } = processus;
  return {
    ...reste,
    ...(avancement && avancement !== 'en-cours' ? { avancement } : {}),
    ...(modification ? { modification } : {}),
  };
};

export const definirAvancement = (processus: Processus, avancement: Avancement): Processus =>
  avecSuivi(processus, avancement, processus.modification);

export const avecModification = (processus: Processus, modification: Modification | undefined): Processus =>
  avecSuivi(processus, processus.avancement, modification);

/** Deux versions disent-elles la même chose, sans regarder qui les a enregistrées ? */
export const memeContenu = (a: Processus, b: Processus): boolean =>
  memeProcessus(avecModification(a, undefined), avecModification(b, undefined));

/**
 * Le processus à écrire. `connu` est la version du dernier enregistrement ou de la dernière
 * lecture. Si rien n'a changé depuis, sa signature reste : enregistrer sans rien modifier ne
 * fait pas de vous l'auteur d'une modification.
 */
export const signer = (processus: Processus, connu: Processus | null, par: string, le: string): Processus =>
  avecModification(processus, connu && memeContenu(connu, processus) ? connu.modification : { par: par.trim(), le });
