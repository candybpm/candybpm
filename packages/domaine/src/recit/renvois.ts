/**
 * Les renvois d'un récit : un chemin qui, à son bout, rejoint une étape écrite ailleurs (« on rejoint : Prévenir le
 * client »). L'étape n'est écrite qu'une fois ; le schéma y mène plusieurs flèches.
 *
 * Un renvoi n'est suivi que si le schéma reste sain :
 * - l'étape visée existe ;
 * - elle est sur le même fil : la suite du processus, ou celle du même sous-processus. Questions, courses et chemins de
 *   secours n'en changent pas, puisqu'un seul de leurs chemins est suivi. On n'entre ni ne sort ainsi d'un bloc « en même
 *   temps », « selon le cas » ou à refaire : sa jonction attendrait un chemin qui n'arrive pas. Une autre réponse du
 *   contrôle, elle, est déjà sortie de la boucle : elle reste sur le fil ;
 * - elle ne ramène jamais au même chemin : recommencer se raconte par une reprise.
 */

import { aDesBords, cheminsDe, estUnRenvoi, interrompt, toutesLesEtapes, type Chemin, type Etape, type Id, type Processus } from './recit';

export type CauseDuRenvoi = 'sans-cible' | 'autre-fil' | 'retour-en-arriere';

export interface RenvoiImpossible {
  readonly cheminId: Id;
  readonly cibleId: Id;
  readonly cause: CauseDuRenvoi;
}

/** Les étapes que ces chemins rejoignent, à toute profondeur. */
export const etapesRejointes = (etapes: readonly Etape[]): ReadonlySet<Id> => {
  const cibles = new Set<Id>();
  const pile: (readonly Etape[])[] = [etapes];
  while (pile.length)
    for (const etape of pile.pop() as readonly Etape[])
      for (const chemin of cheminsDe(etape)) {
        if ('fin' in chemin && estUnRenvoi(chemin.fin)) cibles.add(chemin.fin.rejoint);
        pile.push(chemin.etapes);
      }
  return cibles;
};

/** Une liste d'étapes à sa place : le fil où elle se déroule, nul dans un bloc où aucun renvoi ne tient, et ce qui la porte. */
interface Liste {
  readonly etapes: readonly Etape[];
  readonly fil: Id | null;
  readonly chemin: Chemin | null;
  readonly porteur: Place | null;
}
interface Place {
  readonly liste: Liste;
  readonly rang: number;
}

/** Le fil d'un chemin : celui de son étape s'il est suivi seul, le sien s'il part à part, aucun dans un bloc qui se referme. */
const filDuChemin = (etape: Etape, chemin: Chemin, fil: Id | null): Id | null => {
  if (etape.type === 'decision' || etape.type === 'course') return fil;
  if (etape.type === 'reprise') return 'reponse' in chemin ? fil : null;
  if (etape.type === 'parallele' || etape.type === 'inclusive') return null;
  const secours = aDesBords(etape) ? (etape.imprevus ?? []).find((i) => i.id === chemin.id) : undefined;
  return secours && interrompt(secours) ? fil : chemin.id;
};

/** Le plan du récit : la place de chaque étape et la liste de chaque chemin, dans l'ordre du récit, et ce qui vient après une étape. */
const situer = (processus: Pick<Processus, 'etapes' | 'aToutMoment'>) => {
  const places = new Map<Id, Place>();
  const listes = new Map<Id, Liste>();
  /** Les listes de chaque étape, pour les suivre sans les ranger de nouveau. */
  const listesDe = new Map<Etape, readonly Liste[]>();
  const ranger = (liste: Liste): void =>
    liste.etapes.forEach((etape, rang) => {
      const place = { liste, rang };
      places.set(etape.id, place);
      const siennes = cheminsDe(etape).map((chemin): Liste => ({ etapes: chemin.etapes, fil: filDuChemin(etape, chemin, liste.fil), chemin, porteur: place }));
      listesDe.set(etape, siennes);
      for (const l of siennes) {
        if (l.chemin) listes.set(l.chemin.id, l);
        ranger(l);
      }
    });
  ranger({ etapes: processus.etapes, fil: 'racine', chemin: null, porteur: null });
  for (const moment of processus.aToutMoment ?? []) ranger({ etapes: [moment], fil: null, chemin: null, porteur: null });

  /** Les chemins au bout desquels on peut arriver à partir de cette étape. */
  const apres = (depart: Id): ReadonlySet<Id> => {
    const chemins = new Set<Id>();
    const vues = new Set<Id>();
    const pile: Place[] = [];
    const aller = (id: Id): void => {
      const place = places.get(id);
      if (place) pile.push(place);
    };
    const auBout = (liste: Liste): void => {
      // Compté à son bout, et non à son entrée : un renvoi peut entrer dans un chemin par le milieu.
      if (liste.chemin) chemins.add(liste.chemin.id);
      if (liste.chemin && 'fin' in liste.chemin && liste.chemin.fin !== null) {
        if (estUnRenvoi(liste.chemin.fin)) aller(liste.chemin.fin.rejoint);
      } else if (liste.porteur) pile.push({ liste: liste.porteur.liste, rang: liste.porteur.rang + 1 });
    };
    aller(depart);
    while (pile.length) {
      const { liste, rang } = pile.pop() as Place;
      const etape = liste.etapes[rang];
      if (!etape) {
        auBout(liste);
        continue;
      }
      if (vues.has(etape.id)) continue;
      vues.add(etape.id);
      pile.push({ liste, rang: rang + 1 });
      for (const l of listesDe.get(etape) ?? []) pile.push({ liste: l, rang: 0 });
    }
    return chemins;
  };

  /** Ce qui empêche ce chemin de rejoindre cette étape ; nul si rien. */
  const empeche = (liste: Liste, cible: Id): CauseDuRenvoi | null => {
    const place = places.get(cible);
    if (!place) return 'sans-cible';
    if (liste.fil === null || place.liste.fil !== liste.fil) return 'autre-fil';
    return liste.chemin && apres(cible).has(liste.chemin.id) ? 'retour-en-arriere' : null;
  };
  return { places, listes, empeche };
};

/** Les renvois que le schéma suit, par chemin, et ceux qu'il ne peut pas suivre, dans l'ordre du récit. */
export const examinerLesRenvois = (processus: Pick<Processus, 'etapes' | 'aToutMoment'>): { readonly suivis: ReadonlyMap<Id, Id>; readonly impossibles: readonly RenvoiImpossible[] } => {
  const suivis = new Map<Id, Id>();
  const impossibles: RenvoiImpossible[] = [];
  if (!etapesRejointes(toutesLesEtapes(processus)).size) return { suivis, impossibles };
  const { listes, empeche } = situer(processus);
  for (const [cheminId, liste] of listes) {
    if (!liste.chemin || !('fin' in liste.chemin) || !estUnRenvoi(liste.chemin.fin)) continue;
    const cibleId = liste.chemin.fin.rejoint;
    const cause = empeche(liste, cibleId);
    if (cause) impossibles.push({ cheminId, cibleId, cause });
    else suivis.set(cheminId, cibleId);
  }
  return { suivis, impossibles };
};

/** Une étape qu'un chemin peut rejoindre, et le chemin où elle est écrite : nuls tous deux dans la suite du processus. */
export interface EtapeARejoindre {
  readonly etape: Etape;
  readonly chemin: Chemin | null;
  readonly porteur: Etape | null;
}

/**
 * Les étapes que ce chemin de question, de course ou de contrôle peut rejoindre, dans l'ordre du récit : celles que les règles
 * acceptent, sauf celle qui le suit déjà. La rejoindre, c'est reprendre la suite, et cela se dit ainsi.
 */
export const etapesARejoindre = (processus: Pick<Processus, 'etapes' | 'aToutMoment'>, cheminId: Id): readonly EtapeARejoindre[] => {
  const { places, listes, empeche } = situer(processus);
  const depart = listes.get(cheminId);
  const ouvre = depart?.porteur?.liste.etapes[depart.porteur.rang];
  if (!depart?.chemin || !('fin' in depart.chemin) || (ouvre?.type !== 'decision' && ouvre?.type !== 'course' && ouvre?.type !== 'reprise')) return [];
  let [suite, place]: [Etape | undefined, Place | null] = [undefined, depart.porteur];
  while (place && !suite) {
    suite = place.liste.etapes[place.rang + 1];
    const { chemin, porteur }: Liste = place.liste;
    place = chemin && 'fin' in chemin && chemin.fin !== null ? null : porteur;
  }
  return [...places].flatMap(([id, { liste, rang }]) => {
    const etape = liste.etapes[rang] as Etape;
    if (id === suite?.id || empeche(depart, id) !== null) return [];
    return [{ etape, chemin: liste.chemin, porteur: liste.porteur ? (liste.porteur.liste.etapes[liste.porteur.rang] as Etape) : null }];
  });
};
