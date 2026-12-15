/**
 * Garde l'atelier dans la mémoire du navigateur, pour ne rien perdre en fermant l'onglet.
 * Provisoire : le stockage en fichiers partagés fait l'objet d'une ADR encore en brouillon.
 */

import { reconnaitreAtelier, type Atelier } from '@atelier/domaine';

const CLE = 'atelier-de-processus:v3';

export const relire = (): Atelier | null => {
  try {
    const brut = localStorage.getItem(CLE);
    return brut === null ? null : reconnaitreAtelier(JSON.parse(brut));
  } catch {
    return null;
  }
};

/** Vrai si l'atelier est gardé ; faux si la mémoire est pleine ou interdite : l'écran doit alors le dire. */
export const garder = (atelier: Atelier): boolean => {
  try {
    localStorage.setItem(CLE, JSON.stringify(atelier));
    return true;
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
