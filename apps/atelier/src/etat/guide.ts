/**
 * Le guide : six gestes pour raconter un premier processus, sur un processus d'essai.
 * Une étape est acquise quand le processus a réellement changé, pas sur un clic : on compare ce que l'écran sait
 * déjà du processus à un relevé pris au début de l'étape. Fonctions pures ; ces seuils sont de la pédagogie,
 * pas des règles métier.
 */

import { parcourir, type Id, type Processus } from '@atelier/domaine';

/** Ce que le guide lit de l'écran. */
export interface Releve {
  /** Le processus a un nom. */
  readonly nomme: boolean;
  /** Activités dont on a dit qui fait quoi. */
  readonly activitesDites: number;
  /** Questions posées, c'est-à-dire écrites : là où les chemins se séparent. */
  readonly questionsPosees: number;
  /** Symboles du schéma que la personne a choisis pour les lire, depuis le début de la visite. */
  readonly symbolesLus: number;
  /** Pas franchis en déroulant, depuis le début de la visite. */
  readonly pas: number;
}

export const ETAPES_DU_GUIDE = ['nom', 'etape', 'schema', 'question', 'derouler', 'garder'] as const;
export type EtapeDuGuide = (typeof ETAPES_DU_GUIDE)[number];

const SEPARATIONS: ReadonlySet<string> = new Set(['decision', 'parallele', 'inclusive', 'course']);

/** Le relevé d'un processus ; les deux compteurs viennent de l'écran, qui seul sait ce qu'on a cliqué. */
export const relever = (processus: Processus | undefined, symbolesLus: number, pas: number): Releve => {
  let activitesDites = 0;
  let questionsPosees = 0;
  if (processus)
    parcourir(processus.etapes, (e) => {
      if (e.type === 'activite' && e.acteur.trim() && e.libelle.trim()) activitesDites++;
      if (SEPARATIONS.has(e.type) && (!('libelle' in e) || e.libelle.trim())) questionsPosees++;
    });
  return { nomme: !!processus?.nom.trim(), activitesDites, questionsPosees, symbolesLus, pas };
};

/**
 * L'étape est-elle acquise ? `depart` est le relevé pris quand elle a commencé. La dernière ne s'acquiert pas :
 * elle montre où garder son travail, et c'est la personne qui termine.
 */
export const acquise = (etape: EtapeDuGuide, depart: Releve, present: Releve): boolean => {
  switch (etape) {
    case 'nom':
      return present.nomme;
    case 'etape':
      return present.activitesDites > 0;
    case 'schema':
      return present.symbolesLus > depart.symbolesLus;
    case 'question':
      return present.questionsPosees > 0;
    case 'derouler':
      return present.pas > depart.pas;
    case 'garder':
      return false;
  }
};

/** Les étapes où l'on écrit : on attend que la personne ait fini sa phrase avant de passer à la suite. */
export const ON_Y_ECRIT: ReadonlySet<EtapeDuGuide> = new Set(['nom', 'etape', 'question']);

/**
 * `neuf` : jamais proposé. `passe` : écarté. `etape` vaut le nombre d'étapes quand toutes sont acquises : c'est le
 * moment du bravo. `processusId` : le processus d'essai que le guide suit.
 */
export interface EtatDuGuide {
  readonly statut: 'neuf' | 'en-cours' | 'fini' | 'passe';
  readonly etape: number;
  readonly processusId: Id | null;
}

export const GUIDE_NEUF: EtatDuGuide = { statut: 'neuf', etape: 0, processusId: null };

/** Relit un état gardé ; tout ce qui est absent ou illisible vaut « jamais proposé ». */
export const lireLEtatDuGuide = (brut: string | null): EtatDuGuide => {
  if (!brut) return GUIDE_NEUF;
  try {
    const v = JSON.parse(brut) as Partial<EtatDuGuide> | null;
    const statut = v?.statut;
    if (statut !== 'en-cours' && statut !== 'fini' && statut !== 'passe') return GUIDE_NEUF;
    const etape = v?.etape;
    const processusId = typeof v?.processusId === 'string' ? v.processusId : null;
    // Un guide en cours sans son processus d'essai ne peut pas reprendre : il est écarté.
    if (statut === 'en-cours' && processusId === null) return { statut: 'passe', etape: 0, processusId: null };
    const valide = typeof etape === 'number' && Number.isInteger(etape) && etape >= 0 && etape <= ETAPES_DU_GUIDE.length;
    return { statut, etape: statut === 'en-cours' && valide ? etape : 0, processusId: statut === 'en-cours' ? processusId : null };
  } catch {
    return GUIDE_NEUF;
  }
};

/** Ce que la page branche pour que le guide se souvienne, d'une visite à l'autre, qu'il a été vu. */
export interface MemoireDuGuide {
  readonly relire: () => EtatDuGuide;
  readonly garder: (etat: EtatDuGuide) => void;
}
