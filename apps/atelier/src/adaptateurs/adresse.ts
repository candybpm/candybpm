/**
 * Ce que l'adresse de la page demande. Le site anglais ouvre l'atelier en `…/atelier/?lang=en` : la page doit
 * alors parler anglais, quelle que soit la langue du navigateur ou celle de la dernière visite.
 */

/** La langue demandée par `?lang=` (`fr` ou `en`, sans égard à la casse) ; `null` si l'adresse n'en demande aucune. */
export const langueDeLAdresse = (recherche: string): 'fr' | 'en' | null => {
  const demandee = new URLSearchParams(recherche).get('lang')?.trim().toLowerCase();
  return demandee === 'fr' || demandee === 'en' ? demandee : null;
};
