/**
 * Le dossier partagé (ADR « stockage des récits », brouillon, D2) : ce qu'on décide avant
 * d'écrire le fichier d'un processus dans un dossier que d'autres modifient aussi.
 *
 * Rien ne s'y écrase en silence. On n'écrit que si le fichier est encore celui qu'on a lu ou
 * écrit ; sinon l'enregistrement est refusé, et l'on peut garder sa version comme une copie
 * à côté de celle du collègue.
 */

import type { Atelier, GenerateurId, Id, Processus } from '../recit/recit';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import { ouvrirFichier, versFichier, type FichierDeProcessus } from './fichier';

/** Une valeur JSON dont les clés sont rangées : deux contenus égaux donnent le même texte. */
const ranger = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(ranger);
  if (typeof v !== 'object' || v === null) return v;
  const objet = v as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(objet)
      .filter((k) => objet[k] !== undefined)
      .sort()
      .map((k) => [k, ranger(objet[k])]),
  );
};

/**
 * Le texte canonique du fichier : clés rangées, deux espaces, une fin de ligne. Le même
 * processus s'écrit toujours de la même façon, quel que soit l'ordre où il a été construit ;
 * un fichier réenregistré sans changement ne change donc pas, et ne crée aucun faux conflit.
 */
export const texteDuFichier = (fichier: FichierDeProcessus): string => `${JSON.stringify(ranger(fichier), null, 2)}\n`;

/** Deux versions d'un processus disent-elles la même chose, quel que soit l'ordre de leurs champs ? */
export const memeProcessus = (a: Processus, b: Processus): boolean => JSON.stringify(ranger(a)) === JSON.stringify(ranger(b));

/** Ce qu'on fait du fichier au moment d'enregistrer. */
export type Ecriture = 'ecrire' | 'inchange' | 'change-ailleurs';

/**
 * Décide l'écriture d'un fichier du dossier.
 * - `connu` : le texte qu'on a lu ou écrit pour ce fichier, `null` si on ne l'a jamais vu ;
 * - `surDisque` : son texte à l'instant, `null` s'il n'existe pas ;
 * - `aEcrire` : ce qu'on veut y mettre.
 *
 * Un fichier absent s'écrit. Un fichier qui contient déjà ce qu'on veut écrire reste tel quel.
 * Un fichier encore égal à ce qu'on en connaissait s'écrit. Tout autre cas veut dire que
 * quelqu'un l'a changé depuis : on refuse.
 */
export const deciderEcriture = (connu: string | null, surDisque: string | null, aEcrire: string): Ecriture => {
  if (surDisque === null) return 'ecrire';
  if (surDisque === aEcrire) return 'inchange';
  return surDisque === connu ? 'ecrire' : 'change-ailleurs';
};

/**
 * Le nom de fichier d'un processus dans le dossier : celui qu'il y a déjà s'il en a un, sinon
 * son nom proposé, numéroté s'il est pris par un autre fichier.
 */
export const nomDansLeDossier = (dejaLa: string | undefined, propose: string, pris: ReadonlySet<string>): string => {
  if (dejaLa !== undefined) return dejaLa;
  if (!pris.has(propose)) return propose;
  const point = propose.indexOf('.');
  const base = point < 0 ? propose : propose.slice(0, point);
  const suite = point < 0 ? '' : propose.slice(point);
  let n = 2;
  while (pris.has(`${base}-${n}${suite}`)) n++;
  return `${base}-${n}${suite}`;
};

/**
 * Deux versions du même processus se sont croisées : celle de ce navigateur et celle qu'un
 * collègue a enregistrée dans le dossier. On ne choisit pas à la place des gens : la version
 * du dossier reprend la place du processus, et la nôtre entre à côté comme une copie, sous
 * un autre nom, avec des identifiants neufs. Rien n'est perdu.
 */
export const separerLesVersions = (
  atelier: Atelier,
  id: Id,
  duDossier: FichierDeProcessus,
  nomDeLaCopie: (nom: string) => string,
  gen: GenerateurId,
): Resultat<{ readonly atelier: Atelier; readonly copieId: Id }> => {
  const local = versFichier(atelier, id);
  if (!local || duDossier.processus.id !== id) return refuser({ motif: 'processus-introuvable', processusId: id });
  const nommee: FichierDeProcessus = { ...local, processus: { ...local.processus, nom: nomDeLaCopie(local.processus.nom) } };
  const copie = ouvrirFichier(atelier, nommee, 'copie', gen);
  if (!copie.ok) return copie;
  const remis = ouvrirFichier(copie.valeur.atelier, duDossier, 'remplacer', gen);
  if (!remis.ok) return remis;
  return reussite({ atelier: remis.valeur.atelier, copieId: copie.valeur.processusId });
};
