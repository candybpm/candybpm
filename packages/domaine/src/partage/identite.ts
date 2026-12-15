/** Identifiant d'un élément du récit ou de l'atelier. */
export type Id = string;

/** Fournit un identifiant neuf. Donné par l'appelant : le domaine n'en fabrique pas. */
export type GenerateurId = (prefixe: string) => Id;
