/**
 * Garde l'atelier dans la mémoire du navigateur, pour ne rien perdre en fermant l'onglet.
 * Provisoire : le stockage en fichiers partagés fait l'objet d'une ADR encore en brouillon.
 */

import { reconnaitreAtelier, type Atelier } from '@atelier/domaine';
import { lireLEtatDuGuide, type MemoireDuGuide } from '../etat/guide';

const CLE = 'atelier-de-processus:v6';
/**
 * Là où écrivaient la 1.2, la 1.1, puis la 1.0. On les relit au premier lancement, la plus récente d'abord, sans jamais y écrire :
 * une page plus ancienne rouverte sur le même poste ne reconnaît pas les mots nouveaux, et remplacerait tout par son exemple.
 */
const CLES_D_AVANT = ['atelier-de-processus:v5', 'atelier-de-processus:v4', 'atelier-de-processus:v3'] as const;
/** Ce que cette version n'a pas su lire, écrit sans doute par une plus récente : gardé de côté avant d'être recouvert. */
const CLE_DE_COTE = 'atelier-de-processus:illisible';

const reconnaitre = (brut: string): Atelier | null => {
  try {
    return reconnaitreAtelier(JSON.parse(brut));
  } catch {
    return null;
  }
};

export const relire = (): Atelier | null => {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut === null) {
      for (const cle of CLES_D_AVANT) {
        const ancien = localStorage.getItem(cle);
        const atelier = ancien === null ? null : reconnaitre(ancien);
        if (atelier !== null) return atelier;
      }
      return null;
    }
    const atelier = reconnaitre(brut);
    if (atelier === null) localStorage.setItem(CLE_DE_COTE, brut);
    return atelier;
  } catch {
    return null;
  }
};

/** Vrai si l'atelier est gardé ; faux si la mémoire est pleine ou interdite : l'écran doit alors le dire. */
export const garder = (atelier: Atelier): boolean => {
  const brut = JSON.stringify(atelier);
  try {
    localStorage.setItem(CLE, brut);
    return true;
  } catch {
    return garderSansLesCopiesDAvant(brut);
  }
};

/** Mémoire pleine : les copies des versions d'avant cèdent leur place au travail en cours, et reviennent si cela n'a pas suffi. */
const garderSansLesCopiesDAvant = (brut: string): boolean => {
  try {
    const copies = CLES_D_AVANT.flatMap((cle) => {
      const ancien = localStorage.getItem(cle);
      return ancien === null ? [] : [[cle, ancien] as const];
    });
    if (!copies.length) return false;
    for (const [cle] of copies) localStorage.removeItem(cle);
    try {
      localStorage.setItem(CLE, brut);
      return true;
    } catch {
      for (const [cle, ancien] of copies) localStorage.setItem(cle, ancien);
      return false;
    }
  } catch {
    return false;
  }
};

const CLE_APPARENCE = 'atelier-de-processus:apparence';

export interface ApparenceGardee {
  readonly langue: 'fr' | 'en';
  readonly theme: 'jour' | 'nuit';
  readonly recitADroite: boolean;
  readonly largeurDuRecit?: number;
}

/** Le dernier état des trois boutons ; à défaut, la langue et le thème du système, le récit à gauche. */
export const relireApparence = (): ApparenceGardee => {
  const systeme: ApparenceGardee = {
    langue: navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en',
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'nuit' : 'jour',
    recitADroite: false,
  };
  try {
    const brut: unknown = JSON.parse(localStorage.getItem(CLE_APPARENCE) ?? 'null');
    if (typeof brut !== 'object' || brut === null) return systeme;
    const a = brut as Record<string, unknown>;
    return {
      langue: a.langue === 'fr' || a.langue === 'en' ? a.langue : systeme.langue,
      theme: a.theme === 'jour' || a.theme === 'nuit' ? a.theme : systeme.theme,
      recitADroite: a.recitADroite === true,
      ...(typeof a.largeurDuRecit === 'number' && a.largeurDuRecit > 0 ? { largeurDuRecit: a.largeurDuRecit } : {}),
    };
  } catch {
    return systeme;
  }
};

export const garderApparence = (apparence: ApparenceGardee): void => {
  try {
    localStorage.setItem(CLE_APPARENCE, JSON.stringify(apparence));
  } catch {
    // Sans mémoire, les boutons marchent quand même, le temps de la visite.
  }
};

const CLE_SIGNATAIRE = 'atelier-de-processus:signataire';

/** Le nom dont la personne signe ses enregistrements, sur ce navigateur. */
export const relireSignataire = (): string => {
  try {
    return localStorage.getItem(CLE_SIGNATAIRE) ?? '';
  } catch {
    return '';
  }
};

export const garderSignataire = (nom: string): void => {
  try {
    localStorage.setItem(CLE_SIGNATAIRE, nom);
  } catch {
    // Sans mémoire, le nom vaut pour la visite.
  }
};

const CLE_GUIDE = 'atelier-de-processus:guide';

/** Le guide se souvient qu'il a été vu, et où l'on en était : il ne s'impose qu'à la toute première visite. */
export const memoireDuGuide: MemoireDuGuide = {
  relire: () => {
    try {
      return lireLEtatDuGuide(localStorage.getItem(CLE_GUIDE));
    } catch {
      // Sans mémoire, on ne saura jamais qu'il a été vu : mieux vaut ne pas l'imposer à chaque lancement.
      return { statut: 'passe', etape: 0, processusId: null };
    }
  },
  garder: (etat) => {
    try {
      localStorage.setItem(CLE_GUIDE, JSON.stringify(etat));
    } catch {
      // Sans mémoire, le guide marche le temps de la visite.
    }
  },
};
