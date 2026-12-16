/** Ce que l'image du schéma demande au navigateur : les couleurs de la feuille de style, et l'écriture du XML. */

/** Les caractères de contrôle que le XML refuse, et qu'un texte collé peut contenir. */
// eslint-disable-next-line no-control-regex
const INTERDITS_EN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;

export const texteXml = (element: Element): string => new XMLSerializer().serializeToString(element).replace(INTERDITS_EN_XML, '');

const VARIABLE = /var\((--[\w-]+)(?:,\s*([^()]*))?\)/g;
/** La seule couleur mêlée du dessin au repos : une teinte rendue transparente, que peu de logiciels de dessin savent lire. */
const TRANSPARENTE = /color-mix\(in srgb, #([0-9a-f]{6}|[0-9a-f]{3}) (\d+)%, transparent\)/gi;

const rvb = (couleur: string): string => {
  const long = couleur.length === 3 ? couleur.replace(/./g, '$&$&') : couleur;
  return [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16)).join(',');
};

/** Remplace dans des attributs chaque variable par sa couleur ; sans valeur connue, par celle de repli. */
export const resoudreLesCouleurs = (source: string, valeurDe: (variable: string) => string): string =>
  source
    // Seulement dans les balises : un libellé qui contiendrait « var(--x) » reste tel qu'il a été écrit.
    .replace(/<[^>]*>/g, (balise) =>
      balise
        .replace(VARIABLE, (_, variable: string, repli?: string) => valeurDe(variable) || repli || '#000')
        .replace(TRANSPARENTE, (_, couleur: string, part: string) => `rgba(${rvb(couleur)},${Number(part) / 100})`),
    );

/** Les couleurs du thème de jour, lues dans la feuille de style, même quand l'écran est en mode nuit. */
export const couleursDuJour = (source: string): string => {
  const temoin = document.createElement('div');
  temoin.dataset['theme'] = 'jour';
  temoin.hidden = true;
  document.body.append(temoin);
  const styles = getComputedStyle(temoin);
  const resolu = resoudreLesCouleurs(source, (variable) => styles.getPropertyValue(variable).trim());
  temoin.remove();
  return resolu;
};
