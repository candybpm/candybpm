/**
 * Lire un document XML, sans dépendance : le cœur n'en a aucune (directive, règle 6), et l'analyseur du navigateur
 * n'existe pas sous Node, où tournent les tests. On ne garde que ce qu'il faut pour relire un fichier BPMN : les
 * éléments, leurs attributs et leur texte. Les préfixes d'espace de noms sont retirés (`bpmn:task`, `bpmn2:task` et
 * `task` sont un même élément) : chaque outil écrit les siens, et un fichier BPMN ne mêle pas deux vocabulaires sous
 * un même nom local.
 */

export interface ElementXml {
  /** Le nom local, sans préfixe : `task`, `sequenceFlow`. */
  readonly nom: string;
  readonly attributs: Readonly<Record<string, string>>;
  readonly enfants: readonly ElementXml[];
  /** Le texte qu'il contient directement, entités décodées, CDATA compris. */
  readonly texte: string;
}

const ENTITES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

/** Un caractère qu'XML 1.0 admet : ni caractère de contrôle, ni code hors d'Unicode. */
const admis = (point: number): boolean =>
  point === 0x9 || point === 0xa || point === 0xd || (point >= 0x20 && point <= 0xd7ff) || (point >= 0xe000 && point <= 0xfffd) || (point >= 0x10000 && point <= 0x10ffff);

/**
 * Seules les cinq entités d'XML et les codes de caractère sont décodés : un fichier ne déclare pas les siennes (il est
 * refusé, voir `<!`), ce qui écarte la lecture d'un fichier local et l'expansion sans fin. Une entité inconnue reste
 * telle quelle ; `&constructor;` ne va pas chercher dans le prototype d'un objet.
 */
const decoder = (texte: string): string =>
  texte.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (tout, code: string) => {
    const point = code.startsWith('#x') ? Number.parseInt(code.slice(2), 16) : code.startsWith('#') ? Number.parseInt(code.slice(1), 10) : null;
    if (point === null) return Object.hasOwn(ENTITES, code) ? (ENTITES[code] as string) : tout;
    return admis(point) ? String.fromCodePoint(point) : '';
  });

/** Au-delà, un fichier n'est pas un schéma qu'on dessine : il est refusé, plutôt que d'épuiser la pile du navigateur. */
export const PROFONDEUR_MAX = 200;

const local = (nom: string): string => nom.slice(nom.indexOf(':') + 1);

/** Une balise ouvrante, lue là où l'on est : son nom, puis ses attributs, entre guillemets simples ou doubles. */
const BALISE = /<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;

interface EnCours {
  nom: string;
  attributs: Record<string, string>;
  enfants: ElementXml[];
  texte: string;
}

/** L'élément racine du document, ou `null` si ce n'est pas du XML bien formé. */
export const lireXml = (source: string): ElementXml | null => {
  const pile: EnCours[] = [];
  let racine: ElementXml | null = null;
  let i = 0;
  const fermer = (): void => {
    const fini = pile.pop() as EnCours;
    const element: ElementXml = { nom: fini.nom, attributs: fini.attributs, enfants: fini.enfants, texte: fini.texte };
    const parent = pile.at(-1);
    if (parent) parent.enfants.push(element);
    else racine = element;
  };
  while (i < source.length) {
    const debut = source.indexOf('<', i);
    const texte = source.slice(i, debut < 0 ? source.length : debut);
    if (pile.length) (pile.at(-1) as EnCours).texte += decoder(texte);
    else if (texte.trim()) return null;
    if (debut < 0) break;
    if (source.startsWith('<!--', debut)) {
      const fin = source.indexOf('-->', debut + 4);
      if (fin < 0) return null;
      i = fin + 3;
    } else if (source.startsWith('<![CDATA[', debut)) {
      const fin = source.indexOf(']]>', debut + 9);
      if (fin < 0 || !pile.length) return null;
      (pile.at(-1) as EnCours).texte += source.slice(debut + 9, fin);
      i = fin + 3;
    } else if (source.startsWith('<?', debut)) {
      const fin = source.indexOf('?>', debut + 2);
      if (fin < 0) return null;
      i = fin + 2;
    } else if (source.startsWith('<!', debut)) {
      // Une déclaration de type de document sans sous-ensemble interne : rien à en tirer. Avec des entités déclarées
      // (`[`), le `>` de la première ferme mal la balise et le fichier est refusé plus loin.
      const fin = source.indexOf('>', debut + 2);
      if (fin < 0) return null;
      i = fin + 1;
    } else if (source.startsWith('</', debut)) {
      const fin = source.indexOf('>', debut + 2);
      if (fin < 0 || !pile.length || local(source.slice(debut + 2, fin).trim()) !== (pile.at(-1) as EnCours).nom) return null;
      fermer();
      i = fin + 1;
    } else {
      BALISE.lastIndex = debut;
      const balise = BALISE.exec(source);
      if (!balise) return null;
      const attributs: Record<string, string> = {};
      for (const a of (balise[2] ?? '').matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attributs[local(a[1] as string)] = decoder(a[2] ?? a[3] ?? '');
      if ((racine && !pile.length) || pile.length >= PROFONDEUR_MAX) return null;
      pile.push({ nom: local(balise[1] as string), attributs, enfants: [], texte: '' });
      if (balise[3]) fermer();
      i = debut + balise[0].length;
    }
  }
  return pile.length ? null : racine;
};

/** Les enfants d'un élément qui portent ce nom local. */
export const enfantsNommes = (element: ElementXml, nom: string): ElementXml[] => element.enfants.filter((e) => e.nom === nom);

/** Tous les descendants qui portent ce nom local, dans l'ordre où le fichier les écrit. */
export const descendants = (element: ElementXml, nom: string): ElementXml[] => {
  const trouves: ElementXml[] = [];
  const pile = [...element.enfants].reverse();
  while (pile.length) {
    const e = pile.pop() as ElementXml;
    if (e.nom === nom) trouves.push(e);
    for (let i = e.enfants.length - 1; i >= 0; i--) pile.push(e.enfants[i] as ElementXml);
  }
  return trouves;
};
