import { createContext, useContext } from 'react';
import { en } from './en';
import { fr, type Textes } from './fr';

export type Langue = 'fr' | 'en';
export const TEXTES: Record<Langue, Textes> = { fr, en };

const Contexte = createContext<Textes>(fr);
export const FournisseurDeTextes = Contexte.Provider;
/** Les mots de l'écran, dans la langue choisie. */
export const useTextes = (): Textes => useContext(Contexte);
