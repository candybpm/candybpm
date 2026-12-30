/**
 * Couper un texte en lignes : le schéma et la géométrie s'en servent tous deux, pour que la place réservée à un libellé
 * ou à une note soit exactement celle du texte dessiné.
 */

/**
 * Les mots d'un texte, là où une ligne peut se couper. Une espace insécable ne coupe pas ; un nombre ne se coupe pas
 * entre ses tranches de mille (« 10 000 »), ni de son unité (« 10 000 € », « 5 % ») : on l'écrit souvent avec une
 * espace ordinaire, que la ligne ne doit pas prendre pour une fin de mot. Un guillemet reste avec le mot qu'il ouvre ou
 * ferme, et la ponctuation double avec le mot qu'elle suit : jamais « ? » seul sur sa ligne.
 */
const mots = (texte: string): string[] =>
  texte
    .trim()
    .split(/[ \t\n\r]+/)
    .filter(Boolean)
    .reduce<string[]>((faits, mot) => {
      const avant = faits.at(-1);
      if (avant !== undefined && ((/\d$/.test(avant) && /^(\d{3}(?!\d)|[€$£%‰])/u.test(mot)) || /^«$/.test(avant) || /^[»?!:;][»?!:;.,)…]*$/.test(mot))) faits[faits.length - 1] = `${avant}\u00a0${mot}`;
      else faits.push(mot);
      return faits;
    }, []);

/** Range des mots en lignes ; la dernière se termine par « … » s'il en reste. */
const ranger = (lesMots: readonly string[], parLigne: number, lignes: number): string[] => {
  const sortie: string[] = [];
  let ligne = '';
  for (const mot of lesMots) {
    if (ligne && (ligne + ' ' + mot).length > parLigne) {
      sortie.push(ligne);
      ligne = mot;
    } else ligne = ligne ? `${ligne} ${mot}` : mot;
  }
  if (ligne) sortie.push(ligne);
  if (sortie.length <= lignes) return sortie;
  return [...sortie.slice(0, lignes - 1), `${(sortie[lignes - 1] ?? '').slice(0, parLigne - 1).trimEnd()}…`];
};

/** Au-delà, on oublie tout et l'on recommence : la mémoire ne grandit pas sans fin pendant qu'on écrit. */
const COUPES_RETENUES = 5000;

type Coupe = (texte: string, parLigne: number, lignes: number) => string[];

/** Un tracé coupe des dizaines de fois les mêmes textes : la coupe déjà faite est rendue telle quelle, en copie. */
const retenir = (coupe: Coupe): Coupe => {
  const faites = new Map<string, readonly string[]>();
  return (texte, parLigne, lignes) => {
    const cle = `${parLigne}/${lignes}/${texte}`;
    const connue = faites.get(cle);
    if (connue) return [...connue];
    if (faites.size >= COUPES_RETENUES) faites.clear();
    const faite = coupe(texte, parLigne, lignes);
    faites.set(cle, faite);
    return [...faite];
  };
};

/** Coupe un texte en lignes, sans casser les mots ; la dernière ligne se termine par « … » s'il en reste. */
export const couper = retenir((texte, parLigne, lignes) => ranger(mots(texte), parLigne, lignes));

/** Un mot ordinaire, sa ponctuation comprise : ni une adresse, ni une référence, ni un sigle, qu'un trait d'union fausserait. */
const MOT_ORDINAIRE = /^[«"“(]?\p{L}?\p{Ll}*(?:['’\-]\p{L}?\p{Ll}+)*[»"”).,;:!?…]*$/u;

/**
 * Où finit une syllabe : après une voyelle, devant une consonne suivie d'une voyelle (« bi-li-té ») ; ou entre deux
 * consonnes (« con-trat »), sauf celles qui se disent ensemble (« bl », « tr », « ch », « gn »).
 */
const VOYELLE = 'aeiouyàâäéèêëîïôöùûüœæ';
const CONSONNE = `(?:[bcdfgpt]r|[bcfgp]l|vr|[cpt]h|gn|qu|[^\\P{L}${VOYELLE}])`;
const FIN_DE_SYLLABE = new RegExp(`(?<=[${VOYELLE}]\\p{L}*)(?=${CONSONNE}[${VOYELLE}])`, 'giu');

/** Une fin qu'on ne laisse pas seule à la ligne : une lettre, ou une syllabe muette (« -te », « -tes », « -tent »). */
const FIN_TROP_COURTE = new RegExp(`^(?:\\p{L}|[^${VOYELLE}]+e(?:s|nt)?)[^\\p{L}]*$`, 'iu');

/** Les morceaux d'un mot plus long qu'une ligne : coupé entre deux syllabes, avec un trait d'union ; sinon, au signe près. */
const cesurer = (mot: string, parLigne: number): string[] => {
  const morceaux: string[] = [];
  let reste = mot;
  while (reste.length > parLigne) {
    const places = MOT_ORDINAIRE.test(mot) ? [...reste.matchAll(FIN_DE_SYLLABE)].map((m) => m.index) : [];
    const ou = places.filter((i) => i >= 2 && i < parLigne && !/['’-]$/.test(reste.slice(0, i)) && !FIN_TROP_COURTE.test(reste.slice(i))).at(-1);
    morceaux.push(ou === undefined ? reste.slice(0, parLigne) : `${reste.slice(0, ou)}-`);
    reste = reste.slice(ou ?? parLigne);
  }
  return [...morceaux, reste];
};

/**
 * Comme `couper`, mais un mot plus long qu'une ligne est coupé lui aussi : rien ne dépasse. Un mot ordinaire l'est par une
 * césure (« incompatibili- / té ») ; une adresse ou une référence, au signe près, sans trait d'union qui la fausserait.
 */
export const couperSansDeborder = retenir((texte, parLigne, lignes) => {
  const auSigne = (mot: string): string[] => mot.match(new RegExp(`.{1,${parLigne}}`, 'gu')) ?? [mot];
  // Sur une seule ligne, le mot n'a pas de suite : il finit par « … », pas par un trait d'union.
  const morceaux = mots(texte).flatMap((mot) => (mot.length <= parLigne ? [mot] : lignes > 1 ? cesurer(mot, parLigne) : auSigne(mot)));
  return ranger(morceaux, parLigne, lignes).map((ligne) => ligne.replace(/-…$/, '…'));
});

/**
 * Largeur prudente d'une ligne : hors navigateur, aucune police n'est mesurée ; une moyenne par signe un peu large
 * fait que la place réservée contient toujours le texte dessiné.
 */
export const largeurDuTexte = (ligne: string, taille: number, gras = false): number => ligne.length * taille * (gras ? 0.62 : 0.56);

/** Coupe un texte aux mots, à une largeur donnée, sans limite de lignes : ce que font les outils qui ouvrent l'export. */
export const couperEnLargeur = (texte: string, largeur: number, taille: number): string[] =>
  couperSansDeborder(texte, Math.floor(largeur / largeurDuTexte('m', taille)), Infinity);
