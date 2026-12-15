import { acteurs, type Processus } from '@atelier/domaine';

/** Autant de teintes que styles.css en définit (--acteur-0 à --acteur-7) ; au-delà, elles reviennent. */
const NOMBRE = 8;

/**
 * Une couleur par acteur, la même dans le récit et sur son couloir du schéma : on voit qui fait quoi
 * sans lire, et l'on retrouve le couloir d'une étape d'un coup d'œil. L'ordre est celui où le récit
 * fait entrer les acteurs, donc stable tant qu'on ne réordonne pas les premières étapes.
 */
export type Teintes = ReadonlyMap<string, string>;

export const teintesDuProcessus = (processus: Processus): Teintes =>
  new Map(acteurs(processus).map((nom, i) => [nom, `var(--acteur-${i % NOMBRE})`]));

/** Un acteur pas encore nommé n'a pas de couleur : il garde le trait neutre. */
export const teinteDe = (teintes: Teintes, acteur: string): string => teintes.get(acteur.trim()) ?? 'var(--trait-fort)';
