/** Vite range les feuilles de style importées : TypeScript n'a besoin que de savoir qu'elles existent. */
declare module '*.css';

/** Le logo, posé par la construction s'il est sur le poste (vite.config.ts) ; absent des tests. */
/** La version et le jour de la construction, posés par vite.config.ts ; absents des tests. */
declare const __VERSION__: { readonly numero: string; readonly construite: string } | undefined;

declare const __LOGO__: { readonly jour: string; readonly nuit: string } | null | undefined;

/** Les conditions d'usage à dire dans « À propos », quand la page construite n'est pas sous la licence de l'atelier. */
declare const __CONDITIONS__: Readonly<Record<'fr' | 'en', { readonly titre: string; readonly texte: string; readonly lien?: { readonly lire: string; readonly adresse: string } }>> | undefined;
