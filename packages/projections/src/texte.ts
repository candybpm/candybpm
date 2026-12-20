/**
 * Couper un texte en lignes : le schéma et la géométrie s'en servent tous deux, pour que la place réservée à un libellé
 * ou à une note soit exactement celle du texte dessiné.
 */

/**
 * Les mots d'un texte, là où une ligne peut se couper. Une espace insécable ne coupe pas ; un nombre ne se coupe pas
 * entre ses tranches de mille (« 10 000 »), ni de son unité (« 10 000 € », « 5 % ») : on l'écrit souvent avec une
 * espace ordinaire, que la ligne ne doit pas prendre pour une fin de mot.
 */
const mots = (texte: string): string[] =>
  texte
    .trim()
    .split(/[ \t\n\r]+/)
    .filter(Boolean)
    .reduce<string[]>((faits, mot) => {
      const avant = faits.at(-1);
      if (avant !== undefined && /\d$/.test(avant) && /^(\d{3}(?!\d)|[€$£%‰])/u.test(mot)) faits[faits.length - 1] = `${avant}\u00a0${mot}`;
      else faits.push(mot);
      return faits;
    }, []);

/** Coupe un texte en lignes, sans casser les mots ; la dernière ligne se termine par « … » s'il en reste. */
export const couper = (texte: string, parLigne: number, lignes: number): string[] => {
  const sortie: string[] = [];
  let ligne = '';
  for (const mot of mots(texte)) {
    if (ligne && (ligne + ' ' + mot).length > parLigne) {
      sortie.push(ligne);
      ligne = mot;
    } else ligne = ligne ? `${ligne} ${mot}` : mot;
  }
  if (ligne) sortie.push(ligne);
  if (sortie.length <= lignes) return sortie;
  return [...sortie.slice(0, lignes - 1), `${(sortie[lignes - 1] ?? '').slice(0, parLigne - 1)}…`];
};

/** Comme `couper`, mais un mot plus long qu'une ligne (une adresse, une référence) est coupé lui aussi : rien ne dépasse. */
export const couperSansDeborder = (texte: string, parLigne: number, lignes: number): string[] => {
  const morceaux = mots(texte).flatMap((mot) => (mot.length <= parLigne ? [mot] : (mot.match(new RegExp(`.{1,${parLigne}}`, 'gu')) ?? [mot])));
  return couper(morceaux.join(' '), parLigne, lignes);
};

/**
 * Largeur prudente d'une ligne : hors navigateur, aucune police n'est mesurée ; une moyenne par signe un peu large
 * fait que la place réservée contient toujours le texte dessiné.
 */
export const largeurDuTexte = (ligne: string, taille: number, gras = false): number => ligne.length * taille * (gras ? 0.62 : 0.56);

/** Coupe un texte aux mots, à une largeur donnée, sans limite de lignes : ce que font les outils qui ouvrent l'export. */
export const couperEnLargeur = (texte: string, largeur: number, taille: number): string[] =>
  couperSansDeborder(texte, Math.floor(largeur / largeurDuTexte('m', taille)), Infinity);
