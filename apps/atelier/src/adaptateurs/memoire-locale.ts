/**
 * Garde l'atelier dans la mémoire du navigateur, pour ne rien perdre en fermant l'onglet.
 * Provisoire : le stockage en fichiers partagés fait l'objet d'une ADR encore en brouillon.
 */

import { reconnaitreAtelier, type Atelier } from '@atelier/domaine';

const CLE = 'atelier-de-processus:v4';
/**
 * Là où écrivait la 1.0. On la relit au premier lancement, sans jamais y écrire : une page 1.0 rouverte sur le même poste ne
 * reconnaît pas les mots nouveaux de la 1.1, et remplacerait tout par son exemple.
 */
const CLE_DE_LA_1_0 = 'atelier-de-processus:v3';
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
      const ancien = localStorage.getItem(CLE_DE_LA_1_0);
      return ancien === null ? null : reconnaitre(ancien);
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
    return garderSansLaCopieDeLa10(brut);
  }
};

/** Mémoire pleine : la copie de la 1.0 cède sa place au travail en cours, et revient si cela n'a pas suffi. */
const garderSansLaCopieDeLa10 = (brut: string): boolean => {
  try {
    const ancien = localStorage.getItem(CLE_DE_LA_1_0);
    if (ancien === null) return false;
    localStorage.removeItem(CLE_DE_LA_1_0);
    try {
      localStorage.setItem(CLE, brut);
      return true;
    } catch {
      localStorage.setItem(CLE_DE_LA_1_0, ancien);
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
