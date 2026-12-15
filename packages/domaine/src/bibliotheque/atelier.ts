/**
 * L'atelier : ce qui lie les processus entre eux (appels, extraction, suppression).
 * Toutes les opérations sont pures : elles rendent un nouvel atelier ou un refus.
 */

import { reecrire, trouverChemin, trouverEtape } from '../recit/edition';
import {
  appels,
  creerAppel,
  type Appel,
  type Atelier,
  type Etape,
  type GenerateurId,
  type Id,
  type Processus,
} from '../recit/recit';
import { refuser, reussite, type Resultat } from '../partage/resultat';

export const atelierVide = (): Atelier => ({ processus: {} });

const avec = (atelier: Atelier, processus: Processus): Atelier => ({
  processus: { ...atelier.processus, [processus.id]: processus },
});

/**
 * Range dans l'atelier la nouvelle version d'un processus déjà présent.
 * Refuse si cette version appelle, même indirectement, le processus lui-même.
 */
export const remplacerProcessus = (atelier: Atelier, processus: Processus): Resultat<Atelier> => {
  if (!(processus.id in atelier.processus)) return refuser({ motif: 'processus-introuvable', processusId: processus.id });
  const suivant = avec(atelier, processus);
  const boucle = appels(processus).find((cible) => atteint(suivant, cible, processus.id));
  if (boucle !== undefined) return refuser({ motif: 'appel-circulaire', processusId: processus.id, cibleId: boucle });
  return reussite(suivant);
};

export const ajouterProcessus = (atelier: Atelier, processus: Processus): Resultat<Atelier> =>
  processus.id in atelier.processus
    ? refuser({ motif: 'identifiant-deja-pris', id: processus.id })
    : reussite(avec(atelier, processus));

/**
 * Ajoute plusieurs processus d'un coup, ceux d'un fichier importé : tous ou aucun. Comme à l'ouverture d'un fichier,
 * aucun ne doit fermer une boucle d'appels.
 */
export const ajouterDesProcessus = (atelier: Atelier, liste: readonly Processus[]): Resultat<Atelier> => {
  let courant = atelier;
  for (const p of liste) {
    const r = ajouterProcessus(courant, p);
    if (!r.ok) return r;
    courant = r.valeur;
  }
  for (const p of liste) {
    const boucle = appels(p).find((cible) => atteint(courant, cible, p.id));
    if (boucle !== undefined) return refuser({ motif: 'appel-circulaire', processusId: p.id, cibleId: boucle });
  }
  return reussite(courant);
};

/** `de` appelle-t-il `cible`, directement ou par une chaîne d'appels ? Vrai aussi si `de === cible`. */
export const atteint = (atelier: Atelier, de: Id, cible: Id): boolean => {
  const vus = new Set<Id>();
  const pile = [de];
  while (pile.length) {
    const id = pile.pop() as Id;
    if (id === cible) return true;
    if (vus.has(id)) continue;
    vus.add(id);
    const processus = atelier.processus[id];
    if (processus) pile.push(...appels(processus));
  }
  return false;
};

/** Qui appelle ce processus : directement, puis par transitivité (analyse d'impact). */
export const appelants = (atelier: Atelier, id: Id): { directs: Id[]; tous: Id[] } => {
  const autres = Object.values(atelier.processus).filter((p) => p.id !== id);
  const directs = autres.filter((p) => appels(p).includes(id)).map((p) => p.id);
  const tous = autres.filter((p) => appels(p).some((c) => atteint(atelier, c, id))).map((p) => p.id);
  return { directs, tous };
};

/** Refuse tant qu'un autre processus l'appelle : l'interface ne décide pas à la place du domaine. */
export const supprimerProcessus = (atelier: Atelier, id: Id): Resultat<Atelier> => {
  if (!(id in atelier.processus)) return refuser({ motif: 'processus-introuvable', processusId: id });
  const { directs } = appelants(atelier, id);
  if (directs.length) return refuser({ motif: 'encore-appele', processusId: id, appelants: directs });
  const { [id]: _retire, ...reste } = atelier.processus;
  return reussite({ processus: reste });
};

/** Fait pointer une étape d'appel vers un processus. Refuse l'appel qui fermerait une boucle. */
export const choisirProcessusAppele = (
  atelier: Atelier,
  processusId: Id,
  etapeId: Id,
  cibleId: Id | null,
): Resultat<Atelier> => {
  const processus = atelier.processus[processusId];
  if (!processus) return refuser({ motif: 'processus-introuvable', processusId });
  const etape = trouverEtape(processus.etapes, etapeId);
  if (!etape) return refuser({ motif: 'etape-introuvable', etapeId });
  if (etape.type !== 'appel') return refuser({ motif: 'etape-pas-un-appel', etapeId });
  if (cibleId !== null) {
    if (!(cibleId in atelier.processus)) return refuser({ motif: 'processus-introuvable', processusId: cibleId });
    if (atteint(atelier, cibleId, processusId)) return refuser({ motif: 'appel-circulaire', processusId, cibleId });
  }
  const etapes = reecrire(processus.etapes, 'racine', (liste) =>
    liste.map((e) => (e.id === etapeId ? ({ ...e, processusId: cibleId } as Appel) : e)),
  );
  return reussite(avec(atelier, { ...processus, etapes }));
};

export interface Extraction {
  readonly atelier: Atelier;
  readonly nouveauProcessusId: Id;
  readonly appelId: Id;
}

export interface CadreExtrait {
  readonly nom?: string;
  readonly service?: string;
  readonly declencheur?: string;
  readonly resultat?: string;
}

/** Où se trouve la sélection dans sa liste : premier rang et longueur, ou un refus. */
const situer = (liste: readonly Etape[], etapeIds: readonly Id[]): Resultat<{ premier: number; nombre: number }> => {
  if (!etapeIds.length) return refuser({ motif: 'selection-vide' });
  const rangs = etapeIds.map((id) => liste.findIndex((e) => e.id === id)).sort((a, b) => a - b);
  const premier = rangs[0] as number;
  if (premier < 0) return refuser({ motif: 'etape-introuvable', etapeId: etapeIds[rangs.indexOf(-1)] ?? '' });
  if (rangs.some((rang, i) => rang !== premier + i)) return refuser({ motif: 'selection-non-contigue' });
  return reussite({ premier, nombre: rangs.length });
};

const premierActeur = (etapes: readonly Etape[]): string =>
  etapes.map((e) => (e.type === 'parallele' ? '' : e.acteur)).find((a) => a.trim()) ?? '';

/**
 * Sort des étapes qui se suivent dans une même liste, en fait un processus à part
 * et les remplace par un appel. `conteneur` : 'racine' ou l'identifiant d'un chemin.
 */
export const extraire = (
  atelier: Atelier,
  processusId: Id,
  conteneur: Id | 'racine',
  etapeIds: readonly Id[],
  cadre: CadreExtrait,
  gen: GenerateurId,
): Resultat<Extraction> => {
  const processus = atelier.processus[processusId];
  if (!processus) return refuser({ motif: 'processus-introuvable', processusId });
  const liste = conteneur === 'racine' ? processus.etapes : trouverChemin(processus.etapes, conteneur)?.etapes;
  if (!liste) return refuser({ motif: 'etape-introuvable', etapeId: conteneur });
  const place = situer(liste, etapeIds);
  if (!place.ok) return place;
  const { premier, nombre } = place.valeur;

  const sorties = liste.slice(premier, premier + nombre);
  const nouveau: Processus = {
    id: gen('proc'),
    nom: cadre.nom ?? '',
    service: cadre.service ?? processus.service,
    declencheur: cadre.declencheur ?? '',
    resultat: cadre.resultat ?? '',
    beneficiaire: processus.beneficiaire,
    etapes: sorties,
    // Un processus extrait n'a encore été rejoué sur aucun cas.
    rejeux: [],
  };
  if (nouveau.id in atelier.processus) return refuser({ motif: 'identifiant-deja-pris', id: nouveau.id });
  const appel = creerAppel(gen, premierActeur(sorties), nouveau.id);
  const etapes = reecrire(processus.etapes, 'racine', (l, c) =>
    c === conteneur ? [...l.slice(0, premier), appel, ...l.slice(premier + nombre)] : l,
  );
  const suivant = avec(avec(atelier, { ...processus, etapes }), nouveau);
  return reussite({ atelier: suivant, nouveauProcessusId: nouveau.id, appelId: appel.id });
};
