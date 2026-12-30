/**
 * Projection : graphe de flux → géométrie.
 * Place chaque nœud dans une colonne (l'ordre du récit, de gauche à droite), sur
 * une piste (un chemin par piste) et dans le couloir de son acteur, puis trace
 * les arcs à angles droits. Pur calcul : ni écran, ni SVG.
 */

import { estUnDebut, estUnGenreDeBord, estUnMessageDeBord, estUnMessageEmis, estUnMoment, GENRES_DE_MOMENT, partenairesDe, pourChaqueMoment, type AnnotationDuGraphe, type Arc, type GenreDeNoeud, type GrapheDeFlux, type Noeud } from './graphe-de-flux';
import { couper, couperEnLargeur, couperSansDeborder, largeurDuTexte } from './texte';

export const MESURES = { colonne: 176, rangee: 116, margeGauche: 132, marge: 28 } as const;

/** Demi-largeur et demi-hauteur de chaque symbole. */
const TAILLES: Record<GenreDeNoeud, readonly [number, number]> = {
  debut: [18, 18],
  'debut-echeance': [18, 18],
  'debut-message': [18, 18],
  'debut-condition': [18, 18],
  fin: [18, 18],
  'fin-message': [18, 18],
  'fin-arret': [18, 18],
  'fin-erreur': [18, 18],
  'fin-escalade': [18, 18],
  activite: [70, 34],
  'activite-ecran': [70, 34],
  'activite-manuelle': [70, 34],
  'activite-logicielle': [70, 34],
  'activite-reglee': [70, 34],
  'activite-envoi': [70, 34],
  'activite-reception': [70, 34],
  appel: [70, 34],
  'attente-echeance': [18, 18],
  'attente-message': [18, 18],
  'attente-condition': [18, 18],
  'envoi-message': [18, 18],
  escalade: [18, 18],
  jalon: [18, 18],
  aiguillage: [24, 24],
  'jonction-aiguillage': [24, 24],
  'ouverture-parallele': [24, 24],
  'ouverture-evenements': [24, 24],
  'jonction-parallele': [24, 24],
  'ouverture-inclusive': [24, 24],
  'jonction-inclusive': [24, 24],
  'fusion-reprise': [24, 24],
  'controle-reprise': [24, 24],
  'bordure-delai': [15, 15],
  'bordure-erreur': [15, 15],
  'bordure-relance': [15, 15],
  'bordure-escalade': [15, 15],
  'bordure-escalade-arret': [15, 15],
  'bordure-message': [15, 15],
  'bordure-message-a-cote': [15, 15],
  'bordure-condition': [15, 15],
  'bordure-condition-a-cote': [15, 15],
  'sous-processus': [70, 34],
  'debut-du-sous-processus': [18, 18],
  'fin-du-sous-processus': [18, 18],
  ...pourChaqueMoment((): readonly [number, number] => [18, 18]),
};

export type Point = readonly [number, number];

export interface NoeudPlace {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly demiLargeur: number;
  readonly demiHauteur: number;
  readonly couloir: number;
}

export interface ArcTrace {
  readonly id: string;
  readonly points: readonly Point[];
  /** Où écrire le libellé de l'arc (la réponse d'une décision). */
  readonly ancre: Point;
  /** Combien de signes de ce libellé tiennent sur son tronçon, sans mordre sur le symbole où il arrive. */
  readonly signes: number;
  /** Le libellé s'achève à l'ancre, au lieu d'y commencer : il s'écrit à gauche de la verticale qu'il accompagne. */
  readonly avant?: true;
  /** Pour le chemin par défaut : le petit trait qui barre sa flèche, d'un bout à l'autre. */
  readonly barre?: readonly [Point, Point];
}

/** Au plus vingt signes au libellé d'un arc, et ce que son tronçon laisse de place. */
const SIGNES_DU_LIBELLE = 20;

/** Le libellé d'un retour écrit sous son trait s'arrête avant l'activité qui précède le losange. */
const SIGNES_SOUS_LE_RETOUR = 13;

/** La ligne écrite pour le libellé d'un arc : le schéma et la mesure des places la coupent de la même façon. */
export const ligneDuLibelle = (libelle: string, signes: number): string => couperSansDeborder(libelle, signes, 1)[0] ?? '';

export interface Couloir {
  readonly acteur: string;
  readonly y: number;
  readonly hauteur: number;
}

/** La piscine fermée d'un partenaire, sous les couloirs du processus : on n'y voit pas comment il travaille. */
export interface Piscine {
  readonly partenaire: string;
  readonly y: number;
  readonly hauteur: number;
}

/**
 * Un flux de message, en pointillés, entre une enveloppe du processus et la piscine d'un partenaire.
 * Ses points vont toujours de l'émetteur au destinataire : de l'enveloppe à la piscine pour un message émis,
 * de la piscine à l'enveloppe pour un message reçu.
 */
export interface FluxDeMessage {
  readonly id: string;
  readonly noeud: string;
  readonly partenaire: string;
  readonly emis: boolean;
  readonly points: readonly Point[];
}

/**
 * Le cadre d'un sous-processus déplié : un rectangle aux coins arrondis, dans le couloir de son acteur, autour de
 * tout ce qu'il contient. `x` et `y` sont son coin en haut à gauche ; son nom s'écrit dedans, en haut à gauche.
 */
export interface CadreDeSousProcessus {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
  readonly hauteur: number;
  /** Le centre des trois barres, en bas du cadre, s'il est refait pour chaque élément d'une liste. */
  readonly barres?: Point;
}

/**
 * Un document posé au-dessus de son activité : la feuille, son nom écrit à sa droite sur `largeurDuNom` au plus, et
 * l'association en pointillés, de l'activité vers la feuille si elle le produit, de la feuille vers l'activité si elle le lit.
 */
export interface DocumentPlace {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly demiLargeur: number;
  readonly demiHauteur: number;
  readonly largeurDuNom: number;
  readonly association: readonly Point[];
}

/**
 * Les notes d'une étape, posées au-dessus de son symbole, ou du cadre d'un sous-processus déplié : le crochet ouvert
 * de l'annotation, une note par paragraphe, et l'association en pointillés jusqu'au symbole. `x` et `y` sont le coin
 * en haut à gauche ; chaque ligne est déjà coupée, le schéma l'écrit telle quelle.
 */
export interface NotePlace {
  readonly id: string;
  readonly cible: string;
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
  readonly hauteur: number;
  /** Une liste de lignes par note ; une note vide n'a aucune ligne, le schéma y écrit ce qui manque. */
  readonly paragraphes: readonly (readonly string[])[];
  readonly association: readonly Point[];
}

/** Une boîte, bords compris : ce qu'un libellé, un symbole ou une note occupe sur le schéma. */
export interface Boite {
  readonly gauche: number;
  readonly haut: number;
  readonly droite: number;
  readonly bas: number;
}

export interface Disposition {
  readonly noeuds: readonly NoeudPlace[];
  /** Les notes, une par étape qui en porte ; aucune si le récit n'en écrit pas. */
  readonly notes: readonly NotePlace[];
  /** Les documents, chacun au-dessus de l'activité qui le lit ou le produit ; aucun si le récit n'en dit rien. */
  readonly documents: readonly DocumentPlace[];
  /** Les cadres des sous-processus dépliés, les plus extérieurs d'abord : chacun se dessine sous ce qu'il contient. */
  readonly cadres: readonly CadreDeSousProcessus[];
  readonly arcs: readonly ArcTrace[];
  readonly couloirs: readonly Couloir[];
  /** Une piscine par partenaire nommé, dans l'ordre du récit ; aucune si le processus n'échange avec personne. */
  readonly piscines: readonly Piscine[];
  readonly flux: readonly FluxDeMessage[];
  readonly largeur: number;
  readonly hauteur: number;
}

const estOuverture = (n: Noeud): boolean => n.genre === 'aiguillage' || n.genre === 'ouverture-parallele' || n.genre === 'ouverture-inclusive' || n.genre === 'ouverture-evenements';
const estJonction = (n: Noeud): boolean => n.genre === 'jonction-aiguillage' || n.genre === 'jonction-parallele' || n.genre === 'jonction-inclusive';
const estReprise = (n: Noeud): boolean => n.genre === 'fusion-reprise' || n.genre === 'controle-reprise';
const estLosange = (n: Noeud): boolean => estOuverture(n) || estJonction(n) || estReprise(n);
const estUnBord = (n: Noeud): boolean => estUnGenreDeBord(n.genre);

/**
 * Place ajoutée au bas d'un couloir dont la dernière rangée porte une activité à événement de bordure : le libellé
 * s'écrit sous l'événement, plus bas que la demi-rangée. Sans elle, il déborderait sur le couloir suivant, ou sous
 * le schéma, quand le chemin du bord part vers un autre couloir au lieu de descendre d'une rangée.
 */
const PLACE_DU_LIBELLE_DE_BORD = 44;

/** La feuille d'un document : demi-largeur et demi-hauteur, l'écart qui laisse voir l'association, et la place en plus de sa rangée. */
const DOCUMENT = { demiLargeur: 11, demiHauteur: 16, ecart: 24, marge: 8 } as const;

/**
 * Une note : sa largeur, et celle, plus étroite, qu'elle prend en dernier recours à côté d'un losange quand des flèches
 * l'enserrent ; l'écart qui
 * laisse voir l'association ; l'interligne et la marge du texte ; au plus `lignes` lignes par note.
 */
const NOTE = { largeur: 140, etroite: 86, ecart: 14, interligne: 14, marge: 7, entreNotes: 5, lignes: 6, taille: 11 } as const;

/** Ce que le haut d'une rangée garde de libre au-dessus de ce qui s'y empile : rien ne touche le bord du couloir. */
const MARGE_DU_HAUT = 12;

/** Place, au-dessus d'un losange, de sa question sur deux lignes : une note se pose plus haut. */
const PLACE_DE_LA_QUESTION = 40;

/**
 * Place du nom d'un sous-processus déplié, en haut de son cadre : à gauche dans l'atelier, au milieu dans les outils qui
 * ouvrent l'export. Toute la largeur reste donc libre au-dessus de ce que le cadre contient.
 */
const TITRE_DU_CADRE = 22;

/**
 * L'étiquette d'un symbole dans les outils qui ouvrent l'export : Camunda Modeler la coupe à 90 de large, en corps 11,
 * quelle que soit la largeur du fichier, et l'écrit en entier. `ecart` la détache de son symbole.
 */
export const ETIQUETTE = { largeur: 90, taille: 11, interligne: 13.2, ecart: 6 } as const;

/** Hauteur de cette étiquette. Au-delà de cinq lignes, aucune place ne suffirait : le nom déborde. */
export const hauteurDeLEtiquette = (libelle: string): number =>
  Math.min(5, couperEnLargeur(libelle, ETIQUETTE.largeur, ETIQUETTE.taille).length) * ETIQUETTE.interligne;

/** Demi-hauteur, dans l'export, d'une tâche marquée : les outils centrent le texte, la marque du coin doit rester libre. */
export const DEMI_HAUTEUR_MARQUEE = 42;
export const MARQUEES: ReadonlySet<GenreDeNoeud> = new Set<GenreDeNoeud>(['activite-ecran', 'activite-manuelle', 'activite-logicielle', 'activite-reglee', 'activite-envoi', 'activite-reception']);

/** Ce qu'une rangée garde entre le texte d'une question, ou d'un nom d'événement, et la rangée voisine. */
const BORD_DE_LA_RANGEE = 2;

/** Les lignes de chaque note d'une étape, coupées à la largeur de son crochet. */
const paragraphesDeNote = (annotation: AnnotationDuGraphe, largeur: number): string[][] =>
  annotation.notes.map((n) => couperSansDeborder(n.texte, Math.floor((largeur - 2 * NOTE.marge) / (NOTE.taille * 0.56)), NOTE.lignes));

const hauteurDeNote = (paragraphes: readonly (readonly string[])[]): number =>
  2 * NOTE.marge + paragraphes.reduce((s, p) => s + Math.max(1, p.length), 0) * NOTE.interligne + (paragraphes.length - 1) * NOTE.entreNotes;

const elargirBoite = (b: Boite, m: number): Boite => ({ gauche: b.gauche - m, haut: b.haut - m, droite: b.droite + m, bas: b.bas + m });

const seCoupent = (a: Boite, b: Boite): boolean => a.gauche < b.droite && b.gauche < a.droite && a.haut < b.bas && b.haut < a.bas;

/** Un segment, droit ou oblique, entre-t-il dans la boîte (bords exclus) ? */
export const segmentDansBoite = ([x1, y1]: Point, [x2, y2]: Point, b: Boite): boolean => {
  // Presque tous les traits du schéma sont droits : on y répond sans calculer d'intersection.
  if (x1 === x2 || y1 === y2) return Math.max(x1, x2) > b.gauche && Math.min(x1, x2) < b.droite && Math.max(y1, y2) > b.haut && Math.min(y1, y2) < b.bas;
  let [t0, t1] = [0, 1];
  const [dx, dy] = [x2 - x1, y2 - y1];
  for (const [p, q] of [[-dx, x1 - b.gauche], [dx, b.droite - x1], [-dy, y1 - b.haut], [dy, b.bas - y1]] as const) {
    if (p === 0) {
      if (q <= 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 >= t1) return false;
  }
  return true;
};

/**
 * Un trait passe-t-il à moins de deux points du segment de p vers q, ses trois derniers points exceptés (là où le segment
 * touche son symbole, qu'une flèche peut aussi toucher) ? Le segment est suivi pas à pas : il peut être oblique.
 */
export const traitLeLong = (p: Point, q: Point, traits: readonly (readonly [Point, Point])[]): boolean => {
  const longueur = Math.hypot(q[0] - p[0], q[1] - p[1]);
  for (let s = 0; s <= longueur - 3; s += 2) {
    const [x, y] = [p[0] + ((q[0] - p[0]) * s) / longueur, p[1] + ((q[1] - p[1]) * s) / longueur];
    const autour: Boite = { gauche: x - 2, haut: y - 2, droite: x + 2, bas: y + 2 };
    if (traits.some(([a, b]) => segmentDansBoite(a, b, autour))) return true;
  }
  return false;
};

/** La piscine d'un partenaire : assez haute pour son nom, et assez loin des couloirs pour que le flux se voie. */
const PISCINE = { ecart: 40, hauteur: 64 } as const;

/**
 * Décalage d'un flux de message qui contourne un symbole : il descend entre deux colonnes, là où rien ne se pose,
 * mais à côté de la verticale des flèches de séquence, qui passent au milieu exact.
 */
const DECALAGE_DU_FLUX = 14;

/** Au plus près, l'écart entre le chemin d'un événement de bordure et son libellé, quand la place manque à droite. */
const PRES_DU_CHEMIN = 4;

/** Où le flux d'un message de bordure touche son cercle : en bas à gauche, à cette distance du centre sur chaque axe. */
const FLUX_DU_BORD = 11;

/** Où le flux d'un travail d'envoi ou de réception touche le flanc de sa boîte : sous l'arrivée de la flèche, au-dessus de l'arrondi. */
const PLUS_BAS_DU_FLANC = 22;
const PLUS_HAUT_DU_FLANC = 12;

/** Entre deux verticales voisines du même entre-deux colonnes, quand chacune mène ailleurs. */
const ECART_DES_VERTICALES = 12;

/** En deçà de cet écart, deux traits parallèles se liraient comme un seul. */
const PROCHES = 6;

/** Deux segments droits se suivent-ils de si près, sur la même verticale ou la même horizontale, qu'on les lirait comme un seul ? */
const seLongent = (p: Point, q: Point, a: Point, b: Point): boolean =>
  [0, 1].some((axe) => {
    const long = 1 - axe;
    if (p[axe] !== q[axe] || a[axe] !== b[axe] || Math.abs(p[axe]! - a[axe]!) >= PROCHES) return false;
    return Math.min(Math.max(p[long]!, q[long]!), Math.max(a[long]!, b[long]!)) > Math.max(Math.min(p[long]!, q[long]!), Math.min(a[long]!, b[long]!));
  });

/** Place du nom d'une enveloppe reliée, écrit à sa droite : la dernière colonne s'élargit pour qu'il ne déborde pas. */
const LIBELLE_DU_MESSAGE = 136;

/**
 * Signes par ligne du nom d'une enveloppe reliée, écrit à droite de son flux : il s'arrête avant la colonne suivante,
 * dont l'activité descend jusqu'au bas de la rangée.
 */
export const SIGNES_DU_MESSAGE = 14;

/**
 * Retrait du cadre d'un sous-processus dans ses colonnes et ses rangées : il laisse entre deux cadres voisins, et
 * entre le cadre et le bord du couloir, de quoi voir où l'un finit et où l'autre commence. Sur les côtés, seuls ses
 * cercles de début et de fin occupent les colonnes du bord : le cadre rentre assez pour que la flèche qui y entre,
 * descendue entre deux colonnes, garde un trait horizontal bien visible avant sa pointe.
 */
const RETRAIT_DU_CADRE = { cote: 30, haut: 4, bas: 4, parNiveau: 12 } as const;

/** Place, sous un événement de bordure, de son libellé sur trois lignes : le cadre qui le contient descend jusque-là. */
const SOUS_LE_BORD = 58;

/** Place, sous un chemin vide qui file entre deux symboles : le cadre qui le contient descend jusque-là, emboîté compris. */
const SOUS_UN_CHEMIN_VIDE = 40;

/** Ce que descend de plus un cadre refait pour chaque élément d'une liste : la place des trois barres, sous ses étapes. */
const PLACE_DES_BARRES = 18;

/** Écart, sur le bord bas d'une activité, entre deux événements posés côte à côte. */
const ECART_DES_BORDS = 40;

/** Jusqu'où, de part et d'autre du centre d'une activité, se posent les centres de ses bords. */
const ETENDUE_DES_BORDS = 50;

/**
 * À cinq, les bords se posent cercle contre cercle, un peu plus à gauche qu'à droite : là descend, entre deux colonnes, le
 * flux d'un message d'une rangée plus haute, qui ne doit en toucher aucun.
 */
const CINQ_BORDS = { premier: 58, ecart: 30 } as const;

/**
 * À six, seul un sous-processus replié le peut : des cercles un peu plus petits, pour qu'aucun ne déborde dans l'entre-deux
 * colonnes où descendent les flèches et les flux.
 */
const SIX_BORDS = { premier: 60, ecart: 24, rayon: 12 } as const;

/** Écart entre le coin droit du cadre d'un sous-processus et l'escalade posée sur son bas. */
const MARGE_DU_BORD_DE_CADRE = 34;

/**
 * Sur le bas d'un cadre, deux événements s'écartent assez pour que le libellé du premier, écrit à sa gauche, ne touche
 * pas le second. Le chemin du second passe sous ce libellé, plus bas d'autant, et monte ou descend un peu avant celui du
 * premier : ils ne se suivent jamais sur le même trait.
 */
const ECART_DES_BORDS_DU_CADRE = 110;

/** Le moins qu'on puisse laisser entre eux, sur un cadre presque vide : leurs cercles se touchent sans se couvrir. */
const ECART_SERRE_DU_CADRE = 30;
/**
 * Ce qu'un bord de cadre laisse libre, de chaque côté de l'entre-deux colonnes où descendent les flèches qui changent
 * de couloir, et juste à côté, les flux de message qui contournent un symbole.
 */
const LIBRE_ENTRE_DEUX_COLONNES = DECALAGE_DU_FLUX + 8;
const PLUS_BAS_SOUS_LE_CADRE = 46;
const PLUS_TOT_SOUS_LE_CADRE = 14;
const PLUS_TOT_VERS_LE_HAUT = 8;
/** Au-delà de cet écart au milieu de l'entre-deux colonnes, une verticale toucherait une boîte : trois ou quatre chemins s'y serrent. */
const ENTRE_DEUX_BOITES = 16;

/**
 * Sur le bas d'un sous-processus replié, où se posent ses bords, de droite à gauche, par rapport à son milieu : de part et
 * d'autre de son « + », et des trois barres qu'il porte à gauche s'il est refait pour chaque élément d'une liste. À cinq ou six, ils
 * prennent tout le bas, comme ceux d'une activité : le « + » et les barres passent au-dessus d'eux, voir `bordsSerres`.
 */
const BORDS_DU_REPLIE: Readonly<Record<number, readonly number[]>> = { 1: [42], 2: [42, -42], 3: [57, 26, -42], 4: [57, 26, -41, -71] };

interface Case {
  readonly colonne: number;
  readonly piste: number;
}

/** Jusqu'où descend, sous le centre d'un événement, son nom dans l'export. Nul si rien ne s'écrit sous lui. */
const piedDuNom = (n: Noeud): number =>
  n.accroche !== undefined || !nommeDessous(n) ? 0 : TAILLES[n.genre][1] + ETIQUETTE.ecart + hauteurDeLEtiquette(n.libelle);

type Rangement = { cases: Map<string, Case>; pisteDesArcs: Map<string, number>; boucles: Map<string, ReadonlySet<string>>; tardifs: ReadonlySet<string>; arretesDe: ReadonlyMap<string, ReadonlySet<string>> };

/** Au-delà, les étapes rejointes ne se poussent plus : le schéma reste lisible, une flèche y revient en arrière. */
const PASSES_DU_RANGEMENT = 20;

/**
 * Colonnes et pistes : la partie logique de la mise en page. Une étape que d'autres chemins rejoignent se pose à droite
 * de tous ceux qui y mènent, écrits avant ou après elle : on range, on regarde où sont ces chemins, et l'on recommence
 * en la poussant, jusqu'à ce que plus rien ne bouge. Sans renvoi, on range une fois.
 */
const ranger = (graphe: GrapheDeFlux, contourner: boolean, remises: ReadonlySet<string> = new Set()): Rangement => {
  // Dès qu'un chemin en rejoint un autre, tout symbole peut avoir à attendre ceux qui le précèdent : une jonction dont
  // une branche passe par l'étape rejointe, aussi bien qu'elle.
  const aPousser = graphe.noeuds.some((n) => n.rencontre) ? graphe.noeuds.filter((n) => n.genre !== 'fusion-reprise') : [];
  const auPlusTot = new Map<string, number>();
  let rangement = rangerUneFois(graphe, contourner, auPlusTot, remises);
  for (let passe = 0; aPousser.length && passe < PASSES_DU_RANGEMENT; passe += 1) {
    let bouge = false;
    for (const r of aPousser) {
      const apres = Math.max(0, ...graphe.arcs.filter((a) => a.vers === r.id).map((a) => (rangement.cases.get(a.de)?.colonne ?? 0) + 1));
      if (apres <= (rangement.cases.get(r.id)?.colonne ?? 0)) continue;
      auPlusTot.set(r.id, apres);
      bouge = true;
    }
    if (!bouge) break;
    rangement = rangerUneFois(graphe, contourner, auPlusTot, remises);
  }
  return rangement;
};

/** Qui mène à qui, en suivant les flèches et les bords : `atteint(a, b)` dit si l'on peut aller de `a` à `b`. */
const quiMeneOu = (graphe: GrapheDeFlux): ((de: string, vers: string) => boolean) => {
  const suivants = new Map<string, string[]>();
  const lier = (de: string, vers: string): void => void suivants.set(de, [...(suivants.get(de) ?? []), vers]);
  // Le retour d'une boucle ne compte pas : ce qu'on refait n'est pas ce qui vient après. La première flèche d'une fusion y entre.
  const fusions = new Set(graphe.noeuds.filter((n) => n.genre === 'fusion-reprise').map((n) => n.id));
  for (const a of graphe.arcs) {
    if (fusions.has(a.vers) && graphe.arcs.find((x) => x.vers === a.vers) !== a) continue;
    lier(a.de, a.vers);
  }
  for (const n of graphe.noeuds) if (n.accroche !== undefined) lier(graphe.noeuds.some((m) => m.id === n.accroche) ? n.accroche : `${n.accroche}:debut`, n.id);
  const connus = new Map<string, ReadonlySet<string>>();
  return (de, vers) => {
    let vus = connus.get(de);
    if (!vus) {
      const trouves = new Set<string>();
      const pile = [de];
      while (pile.length) for (const s of suivants.get(pile.pop() as string) ?? []) if (!trouves.has(s)) trouves.add(s), pile.push(s);
      connus.set(de, (vus = trouves));
    }
    return vus.has(vers);
  };
};

/**
 * Les questions dont les réponses qui s'arrêtent gagnent à descendre sous la suite : posées juste sous la question,
 * une flèche venue de plus loin les traverserait pour atteindre une rangée plus basse.
 */
const aRemettre = (graphe: GrapheDeFlux, simple: Rangement): ReadonlySet<string> => {
  const remises = new Set<string>();
  const parId = new Map(graphe.noeuds.map((n) => [n.id, n]));
  for (let passe = 0; passe < PASSES_DU_RANGEMENT; passe += 1) {
    const { cases, arretesDe } = passe === 0 ? simple : ranger(graphe, false, remises);
    const nouvelles = [...arretesDe].filter(([question, siens]) => {
      const depart = cases.get(question);
      if (!depart || remises.has(question)) return false;
      const rangees = new Map<number, number>();
      for (const id of siens) {
        const c = cases.get(id);
        // Celle qui rejoint une étape plus loin garde sa rangée jusqu'à elle.
        const jusqua = graphe.arcs.filter((arc) => arc.de === id).map((arc) => (cases.get(arc.vers)?.colonne ?? 1) - 1);
        if (c) rangees.set(c.piste, Math.max(rangees.get(c.piste) ?? 0, c.colonne, ...jusqua));
      }
      return graphe.arcs.some((arc) => {
        const [de, vers, nb] = [cases.get(arc.de), cases.get(arc.vers), parId.get(arc.vers)];
        if (!de || !vers || !nb || arc.de === question || siens.has(arc.de) || de.piste === vers.piste) return false;
        const verticale = estJonction(nb) ? vers.colonne : de.colonne;
        return verticale > depart.colonne && [...rangees].some(([p, loin]) => verticale <= loin && p > Math.min(de.piste, vers.piste) && p < Math.max(de.piste, vers.piste));
      });
    });
    if (!nouvelles.length) break;
    for (const [question] of nouvelles) remises.add(question);
  }
  return remises;
};

const rangerUneFois = (graphe: GrapheDeFlux, contourner: boolean, auPlusTot: ReadonlyMap<string, number>, remises: ReadonlySet<string>): Rangement => {
  const rencontres = graphe.noeuds.filter((n) => n.rencontre);
  const atteint = rencontres.length ? quiMeneOu(graphe) : () => false;
  // Une étape rejointe n'est posée que par une de ses flèches, celle de la suite où elle est écrite ; les autres y
  // mènent sans la déplacer. Si la suite s'était arrêtée avant elle, c'est le premier chemin qui la rejoint.
  const parRenvoi = new Set<string>();
  for (const r of rencontres) {
    const entrantes = graphe.arcs.filter((a) => a.vers === r.id);
    const porteuse = entrantes.find((a) => !a.renvoi) ?? entrantes[0];
    for (const a of entrantes) if (a !== porteuse) parRenvoi.add(a.id);
  }
  const parId = new Map(graphe.noeuds.map((n) => [n.id, n]));
  const sortants = new Map<string, Arc[]>();
  for (const arc of graphe.arcs) sortants.set(arc.de, [...(sortants.get(arc.de) ?? []), arc]);
  const cases = new Map<string, Case>();
  const pisteDesArcs = new Map<string, number>();
  /** Ce que portent les réponses qui s'arrêtent, par question. */
  const arretesDe = new Map<string, ReadonlySet<string>>();
  /** Les symboles posés dans chaque boucle, par fusion : le retour passe sous les plus bas. */
  const boucles = new Map<string, ReadonlySet<string>>();
  const quiRejoignent = new Set(graphe.arcs.flatMap((a) => (a.renvoi === undefined ? [] : [a.renvoi])));
  /** Ce chemin ne reprend pas la suite : il a sa fin, ou rejoint une étape écrite ailleurs. */
  const seTermine = (arc: Arc): boolean => arc.origine?.sorte === 'chemin' && (parId.has(`${arc.origine.cheminId}:fin`) || quiRejoignent.has(arc.origine.cheminId));
  /**
   * Le chemin mène-t-il au résultat du processus ? Un chemin peut s'arrêter loin de son départ, sans fin à lui :
   * au bout d'un bloc dont tous les chemins s'arrêtent. Il ne doit pas garder la piste, sinon la réponse qui
   * continue la traverserait.
   */
  const menantAuResultat = new Map<string, boolean>();
  const meneAuResultat = (depart: string): boolean => {
    const connu = menantAuResultat.get(depart);
    if (connu !== undefined) return connu;
    const vus = new Set<string>([depart]);
    const pile = [depart];
    let trouve = false;
    while (pile.length && !trouve) {
      const id = pile.pop() as string;
      if (parId.get(id)?.origine.sorte === 'resultat') trouve = true;
      for (const a of sortants.get(id) ?? []) if (!vus.has(a.vers)) vus.add(a.vers), pile.push(a.vers);
    }
    menantAuResultat.set(depart, trouve);
    return trouve;
  };
  const bordsDe = new Map<string, Noeud[]>();
  for (const n of graphe.noeuds) if (n.accroche !== undefined) bordsDe.set(n.accroche, [...(bordsDe.get(n.accroche) ?? []), n]);
  /** Le nœud est-il dans ce sous-processus, directement ou par un sous-processus emboîté ? */
  const contenuDans = (id: string, spId: string): boolean => {
    for (let dans = parId.get(id)?.dans; dans !== undefined; dans = graphe.sousProcessus.find((sp) => sp.id === dans)?.dans) if (dans === spId) return true;
    return false;
  };
  /** L'acteur du couloir d'un nœud : un événement de bordure est dans celui de son activité, ou de son sous-processus. */
  const couloirDe = (id: string): string | undefined => {
    const n = parId.get(id);
    return n?.accroche === undefined ? n?.acteur : (parId.get(n.accroche)?.acteur ?? n.acteur);
  };

  const rangDuCouloir = new Map([...new Set(graphe.noeuds.map((n) => n.acteur))].map((acteur, i) => [acteur, i]));
  /** Les nœuds posés plus loin que leur tour : la flèche qui y mène ne change de rangée qu'au dernier moment. */
  const tardifs = new Set<string>();
  /**
   * La colonne où poser `id` pour que la flèche venue de `source` ne croise aucun des chemins `arretes` : s'ils sont
   * entre leurs deux rangées, elle passe après leur fin. Un losange n'est pas concerné : ses flèches partent ensemble.
   */
  const apresLesArretes = (source: string, id: string, piste: number, arretes: ReadonlySet<string>): number => {
    const [na, depart] = [parId.get(source), cases.get(source)];
    if (!na || !depart || estOuverture(na) || na.genre === 'controle-reprise') return 0;
    const hauteur = (noeud: string, p: number): number => (rangDuCouloir.get(couloirDe(noeud) ?? '') ?? 0) * (graphe.noeuds.length + graphe.arcs.length + 1) + p;
    const [a, b] = [hauteur(source, depart.piste), hauteur(id, piste)];
    const genants = [...arretes].flatMap((x) => {
      const c = atteint(id, x) ? undefined : cases.get(x);
      const h = c ? hauteur(x, c.piste) : a;
      return c && c.colonne > depart.colonne && h > Math.min(a, b) && h < Math.max(a, b) ? [c.colonne] : [];
    });
    return genants.length ? Math.max(...genants) + 1 : 0;
  };

  /** Où mène cette flèche, si c'est à elle de poser ce qui suit. */
  const suivre = (arc: Arc | undefined): string | undefined => (arc && !parRenvoi.has(arc.id) ? arc.vers : undefined);

  /** Suit une suite de nœuds sur une piste. Rend la colonne la plus lointaine et la piste la plus basse employées. */
  const chaine = (depart: string, colonne0: number, piste: number, plancher0: number): { loin: number; sommet: number } => {
    let courant: string | undefined = depart;
    let colonne = colonne0;
    let plancher = plancher0;
    let loin = colonne0;
    let sommet = piste;
    let precedent: string | undefined;
    /** Ce que portent les chemins de cette suite qui se sont arrêtés en route. */
    const arretes = new Set<string>();
    /** Les réponses qui s'arrêtent, à poser sous toute la suite : la première question tout en bas. */
    const remisesIci: { readonly question: string; readonly arcs: readonly Arc[]; readonly colonne: number }[] = [];
    while (courant !== undefined) {
      const noeud = parId.get(courant);
      // Une jonction est posée par son ouverture, un contrôle de reprise par sa fusion.
      if (!noeud || (estJonction(noeud) && !noeud.rencontre) || noeud.genre === 'controle-reprise' || cases.has(courant)) break;
      const ici: string = courant;
      colonne = Math.max(colonne, auPlusTot.get(courant) ?? 0);
      // Le bord d'un sous-processus déplié est son cadre, qui n'a pas de nœud : ses événements partent avec sa fin.
      let porteur = noeud.genre === 'fin-du-sous-processus' && noeud.dans !== undefined && !parId.has(noeud.dans) ? noeud.dans : courant;
      // Les chemins de secours descendent du bord de l'activité, dans sa colonne : si un symbole y est déjà posé
      // plus bas (le secours d'une activité précédente), l'activité se décale d'une colonne pour les laisser passer.
      if (bordsDe.has(porteur)) while ([...cases].some(([id, c]) => c.colonne === colonne && c.piste > piste && !atteint(ici, id))) colonne += 1;
      // Le cadre d'un sous-processus déplié occupe toutes ses rangées sur toutes ses colonnes : il commence après ce
      // qui est déjà posé plus bas dans son couloir, sinon ce symbole étranger se trouverait pris dans le cadre.
      if (noeud.genre === 'debut-du-sous-processus') {
        const dessous = [...cases].filter(([id, c]) => c.colonne >= colonne && c.piste > piste && couloirDe(id) === noeud.acteur && !atteint(ici, id));
        if (dessous.length) colonne = Math.max(...dessous.map(([, c]) => c.colonne)) + 1;
      }
      // Sa fin se pose après tout ce qu'il contient : un chemin qui s'achève de lui-même (une relance) va plus loin.
      if (noeud.genre === 'fin-du-sous-processus' && noeud.dans !== undefined) {
        const spId = noeud.dans;
        const dedans = [...cases].filter(([id]) => contenuDans(id, spId)).map(([, c]) => c.colonne);
        colonne = Math.max(colonne, ...dedans.map((c) => c + 1));
      }
      const apres = precedent === undefined || !contourner ? 0 : apresLesArretes(precedent, courant, piste, arretes);
      if (apres > colonne) {
        colonne = apres;
        tardifs.add(courant);
      }
      cases.set(courant, { colonne, piste });
      loin = Math.max(loin, colonne);
      // Un sous-processus déplié dont aucun chemin ne rend la main n'a pas de fin : seul son bord mène plus loin (un
      // échec rattrapé). On pose son contenu, puis ses événements de bord comme s'ils partaient de cette fin absente.
      const sansFin =
        noeud.genre === 'debut-du-sous-processus' && noeud.dans !== undefined && !parId.has(`${noeud.dans}:fin`) && bordsDe.has(noeud.dans) ? noeud.dans : undefined;
      if (sansFin !== undefined) {
        const premier = (sortants.get(courant) ?? [])[0]?.vers;
        if (premier !== undefined) {
          const r = chaine(premier, colonne + 1, piste, plancher);
          loin = Math.max(loin, r.loin);
          sommet = Math.max(sommet, r.sommet);
        }
        const dedans = [...cases].filter(([id]) => contenuDans(id, sansFin)).map(([, c]) => c);
        colonne = Math.max(colonne, ...dedans.map((c) => c.colonne)) + 1;
        plancher = Math.max(plancher, ...dedans.map((c) => c.piste));
        loin = Math.max(loin, colonne);
      }
      if (sansFin !== undefined) porteur = sansFin;
      const bords = bordsDe.get(porteur) ?? [];
      // Le chemin d'une escalade part du bas du cadre : il passe sous tout ce que le cadre contient.
      if (porteur !== courant && bords.length) {
        const dedans = [...cases].filter(([id]) => contenuDans(id, porteur)).map(([, c]) => c.piste);
        plancher = Math.max(plancher, ...dedans);
      }
      // Une activité qui porte des imprévus s'ouvre comme une décision : son travail garde la piste,
      // chaque chemin de secours part de son bord et descend sur la sienne.
      for (const bord of bords) cases.set(bord.id, { colonne, piste });
      let sorties: Arc[] = bords.length
        ? [...(sansFin === undefined ? (sortants.get(courant) ?? []).slice(0, 1) : []), ...bords.flatMap((b) => (sortants.get(b.id) ?? []).slice(0, 1))]
        : (sortants.get(courant) ?? []);
      /** La flèche du travail lui-même, quand des bords en partagent la place. */
      const duTravail = bords.length ? sorties[0] : undefined;
      let sOuvre = estOuverture(noeud) || bords.length > 0;
      // La jonction d'un sous-processus déplié porte son identifiant, et non celui de sa fin, d'où part la suite.
      let jonction: string = `${porteur}:jonction`;
      const controle = noeud.genre === 'fusion-reprise' && noeud.origine.sorte === 'etape' ? noeud.origine.etapeId : '';
      /** Les autres réponses d'un contrôle : d'elles à la suite, on fait comme après une question. */
      let autres = false;
      /** La première colonne libre après ce qui vient d'être posé. */
      let suivante = 0;
      if (parId.has(controle)) {
        const dejaPoses = new Set(cases.keys());
        // Reprise : le corps garde la piste jusqu'au contrôle ; les corrections passent dessous,
        // à droite du contrôle, et le retour file sous elles jusqu'à la fusion.
        let bas = piste;
        let fond = colonne;
        const premier = sorties[0]?.vers;
        if (premier !== undefined && premier !== controle) {
          const r = chaine(premier, colonne + 1, piste, plancher);
          bas = Math.max(bas, r.sommet);
          fond = Math.max(fond, r.loin);
        }
        colonne = fond + 1;
        cases.set(controle, { colonne, piste });
        const issues = sortants.get(controle) ?? [];
        const rang = (a: Arc): number => (a.origine?.sorte === 'chemin' ? a.origine.rang : 0);
        const retour = issues.find((a) => rang(a) === 1);
        // La suite se pose après la correction, pas au-dessus : sinon ses liens, et le retour d'une boucle qui
        // suivrait, traverseraient les boîtes de la correction.
        let suite = colonne + 1;
        if (retour && retour.vers !== courant) {
          const p = Math.max(bas, plancher) + 1;
          const r = chaine(retour.vers, colonne + 1, p, p);
          bas = Math.max(bas, r.sommet);
          loin = Math.max(loin, r.loin);
          plancher = Math.max(plancher, bas);
          suite = Math.max(suite, r.loin + 1);
        }
        loin = Math.max(loin, colonne);
        sommet = Math.max(sommet, bas);
        boucles.set(courant, new Set([...cases.keys()].filter((id) => !dejaPoses.has(id))));
        precedent = controle;
        autres = issues.length > 2;
        if (!autres) {
          courant = suivre(issues.find((a) => rang(a) === 0));
          colonne = suite;
        } else {
          suivante = suite;
          courant = controle;
          sOuvre = true;
          jonction = `${controle}:jonction`;
          // La réponse qui poursuit garde la piste ; les autres descendent sous la correction, dans l'ordre du récit.
          sorties = issues.filter((a) => rang(a) !== 1).sort((x, y) => rang(x) - rang(y));
          plancher = Math.max(plancher, bas);
        }
      }
      if (parId.has(controle) && !autres) {
        // Une boucle à deux réponses : tout est posé.
      } else if (sOuvre && parId.has(jonction)) {
        // Bloc refermé : le premier chemin reste sur la piste, les autres descendent. Une réponse qui ne fait rien
        // (droit à la jonction) passe la première : elle file tout droit, et le travail des autres descend, au lieu
        // d'une flèche vide qui descendrait d'une rangée pour longer ce travail. Le travail d'une activité à
        // imprévus garde, lui, toujours la piste.
        const vide = bords.length ? -1 : sorties.findIndex((arc) => arc.vers === jonction);
        const dabord = vide > 0 ? [sorties[vide] as Arc, ...sorties.filter((_, i) => i !== vide)] : sorties;
        // Une étape rejointe qui ne mène pas à la jonction peut attendre, de plus loin, la jonction elle-même. Ni elle,
        // ni ce qui vient après la jonction, ne la retiennent donc : les deux se pousseraient sans fin.
        const aPart = rencontres.filter((r) => !atteint(r.id, jonction));
        const passeAPart = (id: string): boolean => id !== jonction && !atteint(id, jonction) && aPart.some((r) => r.id === id || atteint(r.id, id));
        const sansLaRetenir = (id: string): boolean => atteint(jonction, id) || passeAPart(id);
        // Un chemin qui y mène peut finir plus loin que la jonction : il ne garde pas la piste, il y barrerait la suite.
        const poussee = (arc: Arc): boolean =>
          arc.vers !== jonction && !atteint(arc.vers, jonction) && aPart.some((r) => arc.vers === r.id || atteint(arc.vers, r.id));
        const ordre = rencontres.length ? [...dabord.filter((a) => !parRenvoi.has(a.id) && !poussee(a)), ...dabord.filter((a) => !parRenvoi.has(a.id) && poussee(a))] : dabord;
        const avant = new Set(cases.keys());
        let bas = piste;
        let fond = colonne;
        ordre.forEach((arc, i) => {
          const p = i === 0 ? piste : Math.max(bas, plancher) + 1;
          if (arc.vers === jonction) {
            pisteDesArcs.set(arc.id, p);
            bas = Math.max(bas, p);
            return;
          }
          const r = chaine(arc.vers, colonne + 1, p, i === 0 ? plancher : p);
          bas = Math.max(bas, r.sommet);
          fond = Math.max(fond, r.loin);
        });
        // Ce qui ne la retient pas garde seulement sa rangée.
        const poses = [...cases].filter(([id]) => !avant.has(id));
        if (poses.some(([id]) => sansLaRetenir(id))) {
          fond = Math.max(colonne, ...poses.filter(([id]) => !sansLaRetenir(id)).map(([, c]) => c.colonne));
          loin = Math.max(loin, ...poses.map(([, c]) => c.colonne));
          plancher = Math.max(plancher, bas);
        }
        colonne = Math.max(fond + 1, suivante, auPlusTot.get(jonction) ?? 0);
        cases.set(jonction, { colonne, piste });
        loin = Math.max(loin, colonne);
        sommet = Math.max(sommet, bas);
        precedent = jonction;
        courant = suivre((sortants.get(jonction) ?? [])[0]);
        colonne += 1;
      } else if (sOuvre) {
        // Décision sans jonction : les chemins qui s'arrêtent descendent, celui qui continue garde la piste.
        let bas = Math.max(piste, plancher);
        // Le chemin qui continue garde la piste : le travail de l'activité, ou la seule réponse qui ne s'arrête pas.
        // Tous les autres descendent, même ceux qui s'arrêtent plus loin sans fin à eux (une question dont toutes
        // les réponses mènent à une fin).
        const siennes = sorties.filter((arc) => !parRenvoi.has(arc.id));
        const continue_ = bords.length
          ? duTravail
          : autres
          ? sorties[0]
          : // Si toutes s'arrêtent, la première reste en face de la question.
            (siennes.find((arc) => !seTermine(arc) && meneAuResultat(arc.vers)) ?? siennes.find((arc) => !seTermine(arc)) ?? siennes[0]);
        const autresReponses = siennes.filter((a) => a !== continue_);
        if (remises.has(ici)) remisesIci.push({ question: ici, arcs: autresReponses, colonne: colonne + 1 });
        else {
          const dejaPoses = new Set(cases.keys());
          for (const arc of autresReponses) {
            const r = chaine(arc.vers, colonne + 1, bas + 1, bas + 1);
            bas = Math.max(bas, r.sommet);
            loin = Math.max(loin, r.loin);
          }
          sommet = Math.max(sommet, bas);
          plancher = bas;
          const poses = [...cases.keys()].filter((id) => !dejaPoses.has(id));
          for (const id of poses) arretes.add(id);
          if (!bords.length && !autres && poses.length) arretesDe.set(ici, new Set(poses));
        }
        precedent = courant;
        courant = suivre(continue_);
        colonne = Math.max(colonne + 1, suivante);
      } else {
        precedent = courant;
        courant = suivre(sorties[0]);
        colonne += 1;
      }
    }
    for (const { question, arcs, colonne: c } of remisesIci.reverse()) {
      const dejaPoses = new Set(cases.keys());
      for (const arc of arcs) {
        const p = Math.max(sommet, plancher) + 1;
        const r = chaine(arc.vers, c, p, p);
        sommet = Math.max(sommet, r.sommet);
        loin = Math.max(loin, r.loin);
      }
      arretesDe.set(question, new Set([...cases.keys()].filter((id) => !dejaPoses.has(id))));
    }
    return { loin, sommet };
  };

  for (const noeud of graphe.noeuds) if (estUnDebut(noeud.genre)) chaine(noeud.id, 0, 0, 0);
  // Ce qui peut arriver à tout moment se pose à droite du processus, chacun après le précédent, sur la première rangée de
  // son couloir : aucune flèche ne l'y relie, aucune n'a donc à contourner son cadre.
  let apres = Math.max(0, ...[...cases.values()].map((c) => c.colonne)) + 1;
  for (const noeud of graphe.noeuds.filter((n) => estUnMoment(n.genre))) {
    const rangees = [...cases].filter(([id]) => couloirDe(id) === noeud.acteur).map(([, c]) => c.piste);
    apres = chaine(noeud.id, apres, rangees.length ? Math.min(...rangees) : 0, 0).loin + 1;
  }
  // Ce que personne n'atteint (récit mal formé) est posé à la suite, pour rester visible.
  for (const noeud of graphe.noeuds)
    if (!cases.has(noeud.id)) apres = chaine(noeud.id, apres, 0, 0).loin + 1;
  for (const noeud of graphe.noeuds) if (!cases.has(noeud.id)) cases.set(noeud.id, { colonne: apres++, piste: 0 });
  return { cases, pisteDesArcs, boucles, tardifs, arretesDe };
};

const signe = (v: number): number => (v > 0 ? 1 : -1);

/** Où barrer la flèche par défaut : à cette distance du losange, ou de l'endroit où elle quitte les autres. */
const ECART_DE_LA_BARRE = 10;

/**
 * Le petit trait du flux par défaut, en travers de sa flèche, juste après son départ. Plusieurs flèches descendent
 * parfois du losange sur la même verticale : le trait se pose là où la sienne est seule, sans quoi il les barrerait toutes.
 */
const barrer = (points: readonly Point[], voisines: readonly (readonly Point[])[]): readonly [Point, Point] | undefined => {
  const troncons = points.slice(1).map((q, i) => [points[i] as Point, q] as const);
  const longueur = ([p, q]: readonly [Point, Point]): number => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]);
  const sens = ([p, q]: readonly [Point, Point]): Point => [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])];
  const premier = troncons[0];
  if (!premier) return undefined;
  const partage = Math.max(
    0,
    ...voisines.map((v) => {
      const [p, q] = v;
      if (!p || !q || p[0] !== premier[0][0] || p[1] !== premier[0][1]) return 0;
      const [s, t] = [sens([p, q]), sens(premier)];
      return s[0] === t[0] && s[1] === t[1] ? Math.min(longueur([p, q]), longueur(premier)) : 0;
    }),
  );
  const second = troncons[1];
  const surLeSecond = second !== undefined && partage + ECART_DE_LA_BARRE > longueur(premier);
  const troncon = surLeSecond ? second : premier;
  const [dx, dy] = sens(troncon);
  const la = Math.min((surLeSecond ? 0 : partage) + ECART_DE_LA_BARRE, longueur(troncon) / 2 + (surLeSecond ? 0 : partage / 2));
  const [x, y] = [troncon[0][0] + dx * la, troncon[0][1] + dy * la];
  // Penché d'un peu dans le sens de la flèche, comme le dessine la notation.
  return [
    [x - dx * 3 - dy * 6, y - dy * 3 - dx * 6],
    [x + dx * 3 + dy * 6, y + dy * 3 + dx * 6],
  ];
};

/** Le retour d'une reprise file sous sa rangée, vers la gauche, et remonte dans la fusion. */
const ECART_DU_RETOUR = MESURES.rangee / 2 - 12;

/** Un symbole barre-t-il la verticale `x` entre `y1` et `y2` ? */
type Occupe = (x: number, y1: number, y2: number) => boolean;

/** Ce que descend un chemin de secours sous son cercle avant de filer entre deux colonnes, quand sa verticale est prise. */
const ECART_SOUS_LE_BORD = 8;

/** Le dernier tronçon d'un retour contourné : assez long pour porter la flèche sous la fusion. */
const ENTREE_DU_RETOUR = 22;

/**
 * La hauteur où file le retour d'une boucle, qui descend à l'abscisse `x` depuis `y` puis repart vers la gauche
 * jusqu'à `xFusion` : la plus haute où ce trajet ne touche aucun symbole ni aucun chemin de secours.
 */
type HauteurDuRetour = (x: number, y: number, xFusion: number) => number | null;

const tracer = (
  a: NoeudPlace,
  b: NoeudPlace,
  na: Noeud,
  nb: Noeud,
  yDePiste: number | undefined,
  occupe: Occupe = () => false,
  hauteurDuRetour: HauteurDuRetour = () => null,
  /** La source porte des événements sur son bord bas : aucune flèche n'en part par-dessous. */
  bordsDessous = false,
  /** La cible est posée après des chemins arrêtés : on ne change de rangée que juste avant elle, sans les croiser. */
  tardif = false,
): Point[] => {
  const versJonction = estJonction(nb) && !nb.rencontre;
  if (nb.genre === 'fusion-reprise' && b.x <= a.x) {
    // Le retour sort à droite, comme toute flèche, et descend entre deux colonnes, là où rien ne se pose ; il ne part
    // de dessous que si la droite est prise. Le losange du contrôle, lui, garde sa droite pour la réponse qui poursuit :
    // son retour part de dessous, et de la droite en dernier recours.
    const aDroite = a.x + MESURES.colonne / 2;
    const dabordDessous = na.genre === 'controle-reprise';
    const dessous = (): number | null => (bordsDessous ? null : hauteurDuRetour(a.x, a.y + a.demiHauteur, b.x));
    const droite = (): number | null => hauteurDuRetour(aDroite, a.y, b.x);
    const parDessous = dabordDessous ? dessous() : null;
    const parLaDroite = parDessous === null ? droite() : null;
    const enSecours = parDessous ?? (parLaDroite === null && !dabordDessous ? dessous() : null);
    const aDroiteToutDeMeme = enSecours === null && (bordsDessous || parLaDroite !== null);
    const y = (aDroiteToutDeMeme ? parLaDroite : enSecours) ?? a.y + ECART_DU_RETOUR;
    const depart: Point[] = aDroiteToutDeMeme
      ? [[a.x + a.demiLargeur, a.y], [aDroite, a.y], [aDroite, y]]
      : [[a.x, a.y + a.demiHauteur], [a.x, y]];
    const sous = b.y + signe(y - b.y) * b.demiHauteur;
    if (!occupe(b.x, sous, y)) return [...depart, [b.x, y], [b.x, sous]];
    // Un symbole est posé sous la fusion : le retour remonte entre deux colonnes, là où rien ne se pose,
    // et ne rejoint la verticale de la fusion qu'au dernier moment.
    const x = b.x - MESURES.colonne / 2;
    const juste = sous + signe(y - b.y) * ENTREE_DU_RETOUR;
    return [...depart, [x, y], [x, juste], [b.x, juste], [b.x, sous]];
  }
  if (yDePiste !== undefined) {
    // Chemin vide : l'arc suit sa propre piste entre l'ouverture et la jonction.
    const sommet = a.y + signe(yDePiste - a.y) * a.demiHauteur;
    const contour = Math.min(a.x + MESURES.colonne / 2, b.x - b.demiLargeur);
    const debut: Point[] =
      yDePiste === a.y
        ? [[a.x + a.demiLargeur, a.y]]
        : occupe(a.x, sommet, yDePiste)
          ? [[a.x + a.demiLargeur, a.y], [contour, a.y], [contour, yDePiste]]
          : [[a.x, sommet], [a.x, yDePiste]];
    if (yDePiste === b.y) return [...debut, [b.x - b.demiLargeur, b.y]];
    const arrivee = b.y - signe(b.y - yDePiste) * b.demiHauteur;
    if (!occupe(b.x, yDePiste, arrivee)) return [...debut, [b.x, yDePiste], [b.x, arrivee]];
    // Un symbole barre la remontée vers la jonction : on remonte entre deux colonnes et l'on entre par la gauche.
    const retour = b.x - MESURES.colonne / 2;
    return [...debut, [retour, yDePiste], [retour, b.y], [b.x - b.demiLargeur, b.y]];
  }
  if (a.y === b.y) return [[a.x + a.demiLargeur, a.y], [b.x - b.demiLargeur, b.y]];
  // Ce qui termine une branche, même un losange, rejoint la jonction comme toute fin de branche : par sa propre rangée.
  if (!versJonction && (estOuverture(na) || na.genre === 'controle-reprise' || estUnBord(na))) {
    // Une branche qui change de rangée part du sommet du losange, sauf si un symbole est posé dessous dans la même
    // colonne : elle sort alors par la droite et descend entre deux colonnes, là où rien ne se pose.
    const depart = a.y + signe(b.y - a.y) * a.demiHauteur;
    if (!occupe(a.x, depart, b.y)) return [[a.x, depart], [a.x, b.y], [b.x - b.demiLargeur, b.y]];
    const x = Math.min(a.x + MESURES.colonne / 2, b.x - b.demiLargeur);
    // Un événement de bordure a ses voisins à sa hauteur, sur le même bord : il passe d'abord sous eux, puis file
    // entre deux colonnes, après le bord droit de son activité (il est posé à gauche ou à droite de son milieu).
    if (estUnBord(na)) {
      const dessous = a.y + a.demiHauteur + ECART_SOUS_LE_BORD;
      const colonne = Math.floor((a.x - MESURES.margeGauche) / MESURES.colonne);
      const entre = Math.min(MESURES.margeGauche + (colonne + 1) * MESURES.colonne, b.x - b.demiLargeur);
      return [[a.x, a.y + a.demiHauteur], [a.x, dessous], [entre, dessous], [entre, b.y], [b.x - b.demiLargeur, b.y]];
    }
    return [[a.x + a.demiLargeur, a.y], [x, a.y], [x, b.y], [b.x - b.demiLargeur, b.y]];
  }
  if (versJonction) {
    const arrivee = b.y - signe(b.y - a.y) * b.demiHauteur;
    if (!occupe(b.x, a.y, arrivee)) return [[a.x + a.demiLargeur, a.y], [b.x, a.y], [b.x, arrivee]];
    // Un symbole barre la remontée vers la jonction : on remonte entre deux colonnes et l'on entre par la gauche.
    const x = Math.max(a.x + a.demiLargeur, b.x - MESURES.colonne / 2);
    return [[a.x + a.demiLargeur, a.y], [x, a.y], [x, b.y], [b.x - b.demiLargeur, b.y]];
  }
  // On change de rangée entre deux colonnes, là où aucun symbole ne se pose : à mi-chemin des deux symboles, on
  // traverserait une boîte plus large que la source posée dans sa colonne (une attente au-dessus d'une activité).
  const entreColonnes = tardif ? b.x - MESURES.colonne / 2 : Math.min(a.x + MESURES.colonne / 2, b.x - b.demiLargeur);
  return [[a.x + a.demiLargeur, a.y], [entreColonnes, a.y], [entreColonnes, b.y], [b.x - b.demiLargeur, b.y]];
};

/**
 * Le libellé d'un arc se pose au début de son premier tronçon horizontal. Une branche qui sort d'un losange par la
 * droite, faute de place dessous, puis change de rangée, le pose sur la rangée où elle arrive : sur sa courte sortie,
 * il recouvrirait celui de la branche qui file tout droit.
 */
const ancrer = (points: readonly Point[], libelle = ''): { ancre: Point; signes: number; avant?: true } => {
  const troncons = points.slice(1).map((q, i) => [points[i] as Point, q] as const);
  const horizontal = ([p, q]: readonly [Point, Point]): boolean => p[1] === q[1];
  const premier = troncons.findIndex(horizontal);
  if (premier < 0) return { ancre: points[0] ?? [0, 0], signes: SIGNES_DU_LIBELLE };
  const [p, q] = troncons[premier] as readonly [Point, Point];
  // Un tronçon qui va vers la gauche (le retour d'une reprise) porte son libellé près de son départ.
  if (q[0] < p[0]) {
    // Celui qui file au-dessus de son losange l'écrit sous lui, à gauche de sa montée : au-dessus, il sortirait du couloir.
    if (premier > 0 && p[1] < (points[0]?.[1] ?? p[1])) return { ancre: [p[0] - 6, p[1] + 14], signes: SIGNES_SOUS_LE_RETOUR, avant: true };
    return { ancre: [p[0] - 40, p[1] - 8], signes: SIGNES_DU_LIBELLE };
  }
  const plusLoin = troncons.slice(premier + 1).find((t) => horizontal(t) && t[1][0] > t[0][0] && t[0][1] !== p[1]);
  const [debut, fin] = plusLoin ?? [p, q];
  // Le libellé s'arrête avant le bout de son tronçon : là où la flèche entre dans son symbole, ou tourne.
  const place = Math.floor((fin[0] - debut[0] - 10 - 6) / (11.5 * 0.62));
  const ligne = libelle.trim().length;
  // Arrivée trop courte pour le libellé entier (la branche est descendue entre deux colonnes) : il s'écrit sous la
  // sortie, à gauche de la verticale qui descend, dans le coin que laisse le losange.
  if (plusLoin && place < Math.min(ligne, SIGNES_DU_LIBELLE)) {
    const x = q[0] - 6;
    const ici = Math.floor((x - (p[0] - 4)) / (11.5 * 0.62));
    if (ici > place) return { ancre: [x, q[1] + 18], signes: Math.max(4, Math.min(SIGNES_DU_LIBELLE, ici)), avant: true };
  }
  return { ancre: [debut[0] + 10, debut[1] - 8], signes: Math.max(4, Math.min(SIGNES_DU_LIBELLE, place)) };
};

/** Ce qu'il faut savoir pour mener une flèche de `a` jusqu'à la jonction `b` posée devant une étape rejointe. */
interface TrajetAChercher {
  readonly a: NoeudPlace;
  readonly b: NoeudPlace;
  /** La source est un losange : la flèche peut partir de son sommet. */
  readonly parLeBas: boolean;
  readonly libelle: string;
  readonly actuelle: readonly Point[];
  readonly symboles: readonly Boite[];
  readonly textes: readonly Boite[];
  readonly cadres: readonly Boite[];
  readonly arcs: readonly { readonly points: readonly Point[]; readonly vaAuMeme: boolean }[];
  readonly haut: number;
  readonly bas: number;
}

/** Ce que coûte, dans un trajet, chaque défaut : un symbole ou un cadre traversé n'est jamais retenu s'il existe un autre passage. */
const COUT = { symbole: 1e6, cadre: 1e5, texte: 4000, colle: 2500, croise: 200, coude: 40 } as const;

/** Entre deux hauteurs essayées pour le long tronçon d'un trajet. */
const PAS_DES_HAUTEURS = 12;

/** Les verticales essayées entre deux colonnes : au milieu, ou un peu avant quand des événements de bord y débordent. */
const DECALAGES_ENTRE_COLONNES = [0, 8] as const;

/** Sans point répété, ni point au milieu d'un tronçon droit. */
const epurer = (points: readonly Point[]): Point[] =>
  points.reduce<Point[]>((s, p) => {
    const [avant, dernier] = [s.at(-2), s.at(-1)];
    if (dernier && dernier[0] === p[0] && dernier[1] === p[1]) return s;
    if (avant && dernier && ((avant[0] === dernier[0] && dernier[0] === p[0]) || (avant[1] === dernier[1] && dernier[1] === p[1]))) return [...s.slice(0, -1), p];
    return [...s, p];
  }, []);

/**
 * Le meilleur trajet de `a` à `b`, parmi ceux qui quittent `a` par la droite ou par un sommet, filent à une hauteur, et
 * entrent dans `b` par la gauche, par le haut ou par le bas. Les verticales passent entre deux colonnes, où rien ne se pose.
 */
const versLaRencontre = (t: TrajetAChercher): Point[] => {
  const { a, b } = t;
  const demi = MESURES.colonne / 2;
  const droite: Point = [a.x + a.demiLargeur, a.y];
  const sorties: { readonly points: readonly Point[]; readonly x: number; readonly y: number }[] = [
    ...DECALAGES_ENTRE_COLONNES.map((d) => ({ points: [droite], x: Math.max(Math.min(a.x, b.x - MESURES.colonne) + demi - d, droite[0]), y: a.y })),
    ...(t.parLeBas ? [{ points: [[a.x, a.y]] as Point[], x: a.x, y: a.y }] : []),
  ];
  const hauteurs = new Set([a.y, b.y]);
  for (let y = t.haut; y <= t.bas; y += PAS_DES_HAUTEURS) hauteurs.add(y);
  const candidats: Point[][] = [];
  for (const s of sorties)
    for (const y of hauteurs) {
      const sommet = s.x === a.x;
      if (sommet && Math.abs(y - a.y) <= a.demiHauteur) continue;
      const debut: Point[] = sommet ? [[a.x, a.y + signe(y - a.y) * a.demiHauteur], [a.x, y]] : [...s.points, [s.x, a.y], [s.x, y]];
      for (const d of DECALAGES_ENTRE_COLONNES) candidats.push([...debut, [b.x - demi - d, y], [b.x - demi - d, b.y], [b.x - b.demiLargeur, b.y]]);
      if (Math.abs(y - b.y) > b.demiHauteur) candidats.push([...debut, [b.x, y], [b.x, b.y + signe(y - b.y) * b.demiHauteur]]);
    }
  return leMeilleur(t, candidats);
};

/** Le trajet le moins coûteux parmi l'actuel et ces candidats ; à égalité, le premier. `retour` : la flèche revient vers la gauche. */
const leMeilleur = (
  t: Pick<TrajetAChercher, 'libelle' | 'actuelle' | 'symboles' | 'textes' | 'cadres' | 'arcs'> & { readonly bandes?: readonly Boite[] },
  candidats: readonly (readonly Point[])[],
  retour?: { readonly croise: number; readonly enPlus: (points: readonly Point[]) => number },
): Point[] => {
  const aLEcart = t.symboles.map((o) => elargirBoite(o, 5));
  const troncons = (points: readonly Point[]): (readonly [Point, Point])[] => points.slice(1).map((q, i) => [points[i] as Point, q] as const);
  const autres = t.arcs.flatMap((x) => troncons(x.points).map(([r, s]) => ({ r, s, vaAuMeme: x.vaAuMeme })));
  const etrangers = autres.filter((x) => !x.vaAuMeme);
  // Un trait droit ne touche que ce qui se trouve sur sa ligne. On le cherche une fois par ligne : des centaines de
  // trajets essayés passent par les mêmes, et un grand schéma porte des centaines de symboles et de flèches.
  type SurLaLigne = { readonly symboles: readonly Boite[]; readonly textes: readonly Boite[]; readonly cadres: readonly Boite[]; readonly etrangers: typeof etrangers };
  const lignes = new Map<string, SurLaLigne>();
  const surLaLigne = (p: Point, q: Point): SurLaLigne => {
    const axe = p[0] === q[0] ? 0 : 1;
    const v = p[axe];
    const cle = `${axe}:${v}`;
    const connue = lignes.get(cle);
    if (connue) return connue;
    const boite = (o: Boite): boolean => (axe === 0 ? o.gauche <= v && v <= o.droite : o.haut <= v && v <= o.bas);
    const ici: SurLaLigne = {
      symboles: aLEcart.filter(boite),
      textes: [...t.textes, ...(axe === 1 ? (t.bandes ?? []) : [])].filter(boite),
      cadres: t.cadres.filter(boite),
      etrangers: etrangers.filter(({ r, s }) => Math.min(r[axe], s[axe]) < v + PROCHES && Math.max(r[axe], s[axe]) > v - PROCHES),
    };
    lignes.set(cle, ici);
    return ici;
  };
  // Les trajets essayés partagent leurs premiers et leurs derniers tronçons : ce que chacun rencontre n'est compté qu'une fois.
  const connus = new Map<string, number>();
  /** Ce que coûte un tronçon par ce qu'il traverse, longe ou coupe. */
  const rencontres = (p: Point, q: Point): number => {
    const cle = `${p[0]},${p[1]},${q[0]},${q[1]}`;
    const connu = connus.get(cle);
    if (connu !== undefined) return connu;
    let total = 0;
    const ligne = surLaLigne(p, q);
    for (const o of ligne.symboles) if (segmentDansBoite(p, q, o)) total += COUT.symbole;
    for (const o of ligne.textes) if (segmentDansBoite(p, q, o)) total += COUT.texte;
    for (const c of ligne.cadres) {
      const dedans = [p, q].every(([x, y]) => x > c.gauche && x < c.droite && y > c.haut && y < c.bas);
      if (!dedans && segmentDansBoite(p, q, c)) total += COUT.cadre;
    }
    for (const { r, s } of ligne.etrangers) {
      if (seLongent(p, q, r, s)) total += COUT.colle;
      if (seCroisent(p, q, r, s)) total += retour?.croise ?? COUT.croise;
    }
    connus.set(cle, total);
    return total;
  };
  /** Le coût d'un trajet. Il ne fait que monter : dès qu'il atteint `plafond`, ce trajet a perdu, et l'on n'en compte pas la suite. */
  const cout = (points: readonly Point[], aVide: number, plafond: number): number => {
    let total = aVide;
    for (let i = 1; i < points.length; i += 1) {
      total += rencontres(points[i - 1] as Point, points[i] as Point);
      if (total >= plafond) return total;
    }
    if (total < plafond && retour) total += retour.enPlus(points);
    if (total >= plafond || !t.libelle.trim()) return total;
    const { ancre, signes, avant } = ancrer(points, t.libelle);
    const largeur = ligneDuLibelle(t.libelle, signes).length * 11.5 * 0.62;
    const boite: Boite = { gauche: avant ? ancre[0] - largeur : ancre[0], droite: avant ? ancre[0] : ancre[0] + largeur, haut: ancre[1] - 11, bas: ancre[1] + 3 };
    for (const o of [...t.symboles, ...t.textes]) if (seCoupent(boite, o)) total += COUT.texte;
    for (const { r, s } of autres) if (segmentDansBoite(r, s, boite)) total += COUT.texte / 4;
    return total;
  };
  /** Ce que coûte un trajet s'il ne rencontre rien : sa longueur et ses coudes. Une flèche ne revient pas sur ses pas. */
  const coutAVide = (points: readonly Point[]): number => {
    let total = (points.length - 2) * COUT.coude;
    for (let i = 1; i < points.length; i += 1) {
      const [p, q] = [points[i - 1] as Point, points[i] as Point];
      total += Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + (!retour && q[0] < p[0] ? COUT.colle : 0);
    }
    return total;
  };
  // Du plus court au plus long : dès qu'un trajet perd à vide, tous les suivants perdent aussi.
  const essais = candidats
    .map((c, i) => {
      const points = epurer(c);
      return { points, rang: i + 1, aVide: coutAVide(points) };
    })
    .sort((a, b) => a.aVide - b.aVide || a.rang - b.rang);
  const actuelle = epurer(t.actuelle);
  let [choisi, moindre, sonRang]: [Point[], number, number] = [actuelle, cout(actuelle, coutAVide(actuelle), Infinity), 0];
  for (const { points, rang, aVide } of essais) {
    if (aVide > moindre) break;
    // Un cheveu au-dessus du moindre : à égalité, c'est le premier candidat qui reste, pas le premier jugé.
    const ici = cout(points, aVide, moindre + 1e-6);
    if (ici < moindre || (ici === moindre && rang < sonRang)) [choisi, moindre, sonRang] = [points, ici, rang];
  }
  return choisi;
};

/** Un retour de boucle fait ce détour, et pas davantage, pour éviter de couper une flèche. */
const DETOUR_POUR_NE_PAS_CROISER = 2000;

/** Jusqu'où un retour file à droite de son étape pour contourner la branche voisine, en colonnes. */
const COLONNES_A_DEPASSER = 4;

/** Ce que gagne le bas d'un couloir pour qu'un retour y passe sous les noms de sa dernière rangée. */
const PLACE_DU_RETOUR = 16;

/** Où se donne de la place aux retours : en bas du couloir de ces acteurs, et en haut de la rangée de ces symboles. */
interface PlaceDesRetours {
  readonly enBas: ReadonlySet<string>;
  readonly enHaut: ReadonlySet<string>;
}
const SANS_PLACE: PlaceDesRetours = { enBas: new Set(), enHaut: new Set() };

/** Un retour ne part de dessous une étape que si sa droite ne vaut rien. */
const COUT_DE_PARTIR_DESSOUS = 1500;

/**
 * Le meilleur trajet du retour d'une boucle, de `a` jusqu'à la fusion `b`, à sa gauche. Il quitte une étape par sa droite,
 * le losange du contrôle par un sommet, file à l'une des `hauteurs`, dessus ou dessous, et rejoint la fusion par son
 * sommet : tout droit, ou en montant d'un côté ou de l'autre de ce qui se trouve entre les deux.
 */
const versLaFusion = (t: Omit<TrajetAChercher, 'haut' | 'bas'> & { readonly bandes: readonly Boite[]; readonly hauteurs: readonly number[]; readonly bordsDessous: boolean; readonly enPlus: (points: readonly Point[]) => number }): Point[] => {
  const { a, b } = t;
  const demi = MESURES.colonne / 2;
  const candidats = t.hauteurs.flatMap((y): Point[][] => {
    const cote = signe(y - b.y);
    if (Math.abs(y - b.y) < b.demiHauteur + ENTREE_DU_RETOUR) return [];
    const sommet = b.y + cote * b.demiHauteur;
    const juste = sommet + cote * ENTREE_DU_RETOUR;
    const departs: Point[][] = [];
    // Une étape peut aussi filer sur sa rangée, au-delà de la branche voisine, avant de la contourner.
    if (!t.parLeBas) for (let n = 0; n <= (y > a.y ? COLONNES_A_DEPASSER : 0); n += 1) departs.push([[a.x + a.demiLargeur, a.y], [a.x + demi + n * MESURES.colonne, a.y], [a.x + demi + n * MESURES.colonne, y]]);
    if (Math.abs(y - a.y) > a.demiHauteur && !(t.bordsDessous && y > a.y)) departs.push([[a.x, a.y + signe(y - a.y) * a.demiHauteur], [a.x, y]]);
    return departs.flatMap((d) => [
      [...d, [b.x, y], [b.x, sommet]] as Point[],
      ...[-demi, demi].map((dx): Point[] => [...d, [b.x + dx, y], [b.x + dx, juste], [b.x, juste], [b.x, sommet]]),
    ]);
  });
  const parDessous = (points: readonly Point[]): number => (!t.parLeBas && points[0]?.[0] === a.x ? COUT_DE_PARTIR_DESSOUS : 0);
  return leMeilleur(t, candidats, { croise: DETOUR_POUR_NE_PAS_CROISER, enPlus: (points) => parDessous(points) + t.enPlus(points) });
};

/** Deux tronçons droits se coupent-ils, l'un couché et l'autre debout ? Se toucher par un bout n'est pas se couper. */
const seCroisent = (p: Point, q: Point, r: Point, s: Point): boolean => {
  const entre = (v: number, a: number, b: number): boolean => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
  const coupe = (a: Point, b: Point, c: Point, d: Point): boolean => a[1] === b[1] && c[0] === d[0] && entre(c[0], a[0], b[0]) && entre(a[1], c[1], d[1]);
  return coupe(p, q, r, s) || coupe(r, s, p, q);
};

/** Combien de fois un lien en coupe un autre. Deux liens qui se touchent au départ ou à l'arrivée ne se coupent pas. */
export const croisements = (arcs: readonly Pick<ArcTrace, 'id' | 'points'>[]): number => {
  const troncons = arcs.flatMap((t) => t.points.slice(1).map((q, i) => ({ id: t.id, p: t.points[i] as Point, q })));
  const entre = (v: number, a: number, b: number): boolean => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
  const verticaux = troncons.filter(({ p, q }) => p[0] === q[0]);
  return troncons
    .filter(({ p, q }) => p[1] === q[1])
    .reduce((n, h) => n + verticaux.filter((v) => v.id !== h.id && entre(v.p[0], h.p[0], h.q[0]) && entre(h.p[1], v.p[1], v.q[1])).length, 0);
};

/** Combien de fois ce trajet coupe ces autres liens : ce que `croisements` y ajoute, sans recompter tout le schéma. */
const croisementsDe = (points: readonly Point[], autres: readonly Pick<ArcTrace, 'points'>[]): number => {
  let n = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [p, q] = [points[i - 1] as Point, points[i] as Point];
    for (const t of autres) for (let j = 1; j < t.points.length; j += 1) if (seCroisent(p, q, t.points[j - 1] as Point, t.points[j] as Point)) n += 1;
  }
  return n;
};

/** Un pont : entre ces deux abscisses, la flèche horizontale passe au-dessus de ce qu'elle croise. */
export interface Pont {
  readonly y: number;
  readonly de: number;
  readonly a: number;
}

/** Un pont s'élève de `hauteur` et déborde de `portee` de chaque côté de la flèche croisée : il reste sous les libellés. */
export const PONT = { portee: 6, hauteur: 5 } as const;

/** Ce qu'un pont laisse de droit à chaque bout de son tronçon : un coin adouci, ou une pointe de flèche. */
const DROIT_AUTOUR_DU_PONT = 10;

/**
 * Les ponts de chaque flèche, par identifiant : là où son trait horizontal coupe la verticale d'une autre. Deux flèches
 * qui se rejoignent se touchent sans se couper : pas de pont, et c'est ce qui distingue les deux. Des croisements trop
 * proches partagent un seul pont, plus large ; trop près d'un coin ou d'une pointe, il n'y a pas la place d'en dessiner un.
 */
export const pontsDe = ({ arcs, flux }: Pick<Disposition, 'arcs' | 'flux'>): ReadonlyMap<string, readonly Pont[]> => {
  const troncons = [...arcs, ...flux].flatMap((t) => t.points.slice(1).map((q, i) => ({ id: t.id, p: t.points[i] as Point, q })));
  const verticaux = troncons.filter(({ p, q }) => p[0] === q[0] && p[1] !== q[1]);
  const ponts = new Map<string, Pont[]>();
  for (const { id, p, q } of troncons) {
    if (p[1] !== q[1] || p[0] === q[0]) continue;
    const y = p[1];
    const bord = DROIT_AUTOUR_DU_PONT + PONT.portee;
    const [gauche, droite] = [Math.min(p[0], q[0]) + bord, Math.max(p[0], q[0]) - bord];
    const croises = verticaux
      .filter((v) => v.id !== id && v.p[0] >= gauche && v.p[0] <= droite && y > Math.min(v.p[1], v.q[1]) + 1 && y < Math.max(v.p[1], v.q[1]) - 1)
      .map((v) => v.p[0])
      .sort((a, b) => a - b);
    const siens: Pont[] = [];
    for (const x of croises) {
      const dernier = siens.at(-1);
      if (dernier && x - PONT.portee <= dernier.a + 2) siens[siens.length - 1] = { ...dernier, a: Math.max(dernier.a, x + PONT.portee) };
      else siens.push({ y, de: x - PONT.portee, a: x + PONT.portee });
    }
    if (siens.length) ponts.set(id, [...(ponts.get(id) ?? []), ...siens]);
  }
  return ponts;
};

/**
 * Place et trace le schéma. Deux rangements peuvent remplacer le plus simple. Les réponses qui s'arrêtent descendent sous
 * la suite, quand une question suivante les traverserait : retenu s'il a moins de croisements ou, à égalité, moins de
 * coudes. Ou la cible d'une flèche se pose après la fin d'un chemin arrêté : le schéma est plus large, et n'est retenu
 * que s'il a vraiment moins de croisements.
 */
export const disposer = (graphe: GrapheDeFlux): Disposition => {
  const simple = ranger(graphe, false);
  let choisi = { rangement: simple, d: placer(graphe, simple) };
  const coudes = (d: Ebauche): number => d.arcs.reduce((n, t) => n + t.points.length, 0);
  const remises = aRemettre(graphe, simple);
  if (remises.size) {
    const rangement = ranger(graphe, false, remises);
    const d = placer(graphe, rangement);
    const ecart = croisements(d.arcs) - croisements(choisi.d.arcs);
    if (ecart < 0 || (ecart === 0 && coudes(d) < coudes(choisi.d))) choisi = { rangement, d };
  }
  const large = ranger(graphe, true);
  if (large.tardifs.size) {
    const d = placer(graphe, large);
    if (croisements(d.arcs) < croisements(choisi.d.arcs)) choisi = { rangement: large, d };
  }
  // Un retour de boucle coupe encore une flèche : avec un peu de place en bas de son couloir, il la contourne peut-être ;
  // sinon en haut de sa rangée, au-dessus des documents et des notes qui lui barraient le passage.
  const { rangement } = choisi;
  let { d } = choisi;
  const parId = new Map(graphe.noeuds.map((n) => [n.id, n]));
  const colonne = (id: string): number => rangement.cases.get(id)?.colonne ?? 0;
  const quiCoupent = (): GrapheDeFlux['arcs'] =>
    graphe.arcs.filter((arc) => parId.get(arc.vers)?.genre === 'fusion-reprise' && colonne(arc.de) > colonne(arc.vers) && croisementsDe(d.arcs.find((t) => t.id === arc.id)?.points ?? [], d.arcs.filter((t) => t.id !== arc.id)) > 0);
  let place = SANS_PLACE;
  const essayer = (autre: PlaceDesRetours): void => {
    const ample = placer(graphe, rangement, autre);
    if (croisements(ample.arcs) < croisements(d.arcs)) [d, place] = [ample, autre];
  };
  const enBas = quiCoupent().flatMap((arc) => parId.get(arc.de)?.acteur ?? []);
  if (enBas.length) essayer({ ...place, enBas: new Set(enBas) });
  const charges = new Set([...graphe.documents.map((x) => x.activite), ...graphe.annotations.map((x) => x.cible)]);
  const surLaRangee = (id: string, bout: string): boolean => parId.get(id)?.acteur === parId.get(bout)?.acteur && rangement.cases.get(id)?.piste === rangement.cases.get(bout)?.piste;
  const enHaut = charges.size
    ? quiCoupent().flatMap((arc) => [arc.de, arc.vers].filter((bout) => [...charges].some((id) => colonne(id) >= colonne(arc.vers) && colonne(id) <= colonne(arc.de) && surLaRangee(id, bout))))
    : [];
  if (enHaut.length) essayer({ ...place, enHaut: new Set(enHaut) });
  return d.finir();
};

/** Un schéma dont les flèches sont tracées, assez pour le comparer à un autre ; `finir` pose le reste. */
interface Ebauche {
  readonly arcs: readonly ArcTrace[];
  readonly finir: () => Disposition;
}

const placer = (graphe: GrapheDeFlux, { cases, pisteDesArcs, boucles, tardifs }: Rangement, placeDesRetours: PlaceDesRetours = SANS_PLACE): Ebauche => {
  const parId = new Map(graphe.noeuds.map((n) => [n.id, n]));
  const caseDe = (id: string): Case => cases.get(id) ?? { colonne: 0, piste: 0 };

  // Couloirs : un par acteur, dans l'ordre d'apparition ; une rangée par piste occupée.
  const rangDuCouloir = new Map<string, number>();
  const pistes: Set<number>[] = [];
  const couloirDe = (acteur: string): number => {
    if (!rangDuCouloir.has(acteur)) {
      rangDuCouloir.set(acteur, pistes.length);
      pistes.push(new Set());
    }
    return rangDuCouloir.get(acteur) as number;
  };
  for (const n of graphe.noeuds) pistes[couloirDe(n.acteur)]?.add(caseDe(n.id).piste);
  for (const arc of graphe.arcs) {
    const p = pisteDesArcs.get(arc.id);
    if (p !== undefined) pistes[couloirDe(parId.get(arc.de)?.acteur ?? '')]?.add(p);
  }
  let y: number = MESURES.marge;
  const rangees = pistes.map((set) => [...set].sort((a, b) => a - b));
  /** La plus basse rangée d'un cadre déplié : celle de ses symboles, ou d'un chemin vide qui file dessous. */
  const fondDuCadre = (spId: string): number | undefined => {
    const dedans = new Set(
      graphe.noeuds.flatMap((m) => {
        for (let d = m.dans; d !== undefined; d = graphe.sousProcessus.find((sp) => sp.id === d)?.dans) if (d === spId) return [m.id];
        return [];
      }),
    );
    if (!dedans.size) return undefined;
    const vides = graphe.arcs.flatMap((arc) => (dedans.has(arc.de) && dedans.has(arc.vers) ? [pisteDesArcs.get(arc.id) ?? 0] : []));
    return Math.max(...[...dedans].map((id) => caseDe(id).piste), ...vides);
  };
  // Sous le cadre d'un sous-processus déplié qui rattrape les escalades, une autre rangée du même couloir s'écarte :
  // l'escalade déborde du bas du cadre, son libellé s'écrit dessous, et son chemin le longe avant d'en sortir.
  // Deux événements sur un même cadre : le chemin du second passe plus bas, sous le libellé du premier.
  const sousUnCadreRattrapant = rangees.map(() => new Map<number, number>());
  const garder = (m: Map<number, number> | undefined, cle: number, place: number): void => void m?.set(cle, Math.max(m.get(cle) ?? 0, place));
  const bordsEnBasDe = new Map<number, number>();
  const bordsEnBas = new Set(
    graphe.noeuds.flatMap((n) => {
      if (n.accroche === undefined) return [];
      const porteur = parId.get(n.accroche);
      if (!porteur) {
        const place = PLACE_DU_LIBELLE_DE_BORD + (graphe.noeuds.filter((m) => m.accroche === n.accroche).length - 1) * PLUS_BAS_SOUS_LE_CADRE;
        // Sur le cadre d'un sous-processus déplié : son libellé s'écrit sous la plus basse rangée du cadre.
        const spId = n.accroche;
        const fond = fondDuCadre(spId);
        if (fond === undefined) return [];
        const couloir = couloirDe(n.acteur);
        const suivante = rangees[couloir]?.find((p) => p > fond);
        if (suivante !== undefined) garder(sousUnCadreRattrapant[couloir], suivante, place);
        if (rangees[couloir]?.at(-1) !== fond) return [];
        garder(bordsEnBasDe, couloir, place);
        return [couloir];
      }
      const couloir = couloirDe(porteur.acteur);
      if (rangees[couloir]?.at(-1) !== caseDe(porteur.id).piste) return [];
      garder(bordsEnBasDe, couloir, PLACE_DU_LIBELLE_DE_BORD);
      return [couloir];
    }),
  );
  // Les trois barres d'un cadre refait pour chaque élément le font descendre un peu : la rangée d'après, ou le bas du
  // couloir, s'écarte d'autant. Un cadre emboîté ajoute sa place à celle du cadre qui l'entoure.
  // Un événement au nom long, sur la plus basse rangée du cadre, le fait descendre aussi : le nom ne touche ni le bord du
  // cadre, ni le cercle qui s'y pose.
  const nomSousLeDernier = (spId: string): number => {
    const fond = fondDuCadre(spId);
    const porteUnBord = graphe.noeuds.some((n) => n.accroche === spId);
    const bas = MESURES.rangee / 2 - RETRAIT_DU_CADRE.bas - (porteUnBord ? TAILLES['bordure-escalade'][1] : 4 * BORD_DE_LA_RANGEE);
    return Math.max(0, ...graphe.noeuds.filter((n) => n.dans === spId && caseDe(n.id).piste === fond).map((n) => piedDuNom(n) - bas));
  };
  const placeEnBasDuCadre = (spId: string): number =>
    (graphe.sousProcessus.find((s) => s.id === spId)?.repetition ? PLACE_DES_BARRES : 0) +
    nomSousLeDernier(spId) +
    Math.max(0, ...graphe.sousProcessus.filter((s) => s.dans === spId).map((s) => placeEnBasDuCadre(s.id)));
  const sousLesBarres = rangees.map(() => new Map<number, number>());
  const barresEnBas = new Map<number, number>();
  for (const sp of graphe.sousProcessus) {
    const place = placeEnBasDuCadre(sp.id);
    const fond = fondDuCadre(sp.id);
    if (!place || fond === undefined) continue;
    const couloir = couloirDe(sp.acteur);
    const suivante = rangees[couloir]?.find((p) => p > fond);
    if (suivante === undefined) garder(barresEnBas, couloir, place);
    else garder(sousLesBarres[couloir], suivante, place);
  }
  for (const acteur of placeDesRetours.enBas) {
    const couloir = couloirDe(acteur);
    barresEnBas.set(couloir, (barresEnBas.get(couloir) ?? 0) + PLACE_DU_RETOUR);
  }
  // Hors d'un cadre, un nom d'événement plus long que sa demi-rangée écarte de même la rangée d'après, ou le bas du couloir.
  for (const n of graphe.noeuds) {
    const deborde = piedDuNom(n) + BORD_DE_LA_RANGEE - MESURES.rangee / 2;
    if (n.dans !== undefined || deborde <= 0) continue;
    const couloir = couloirDe(n.acteur);
    const suivante = rangees[couloir]?.find((p) => p > caseDe(n.id).piste);
    if (suivante === undefined) garder(barresEnBas, couloir, deborde);
    else garder(sousLesBarres[couloir], suivante, deborde);
  }
  // Ce qui s'empile au-dessus d'un symbole, dans sa rangée : ses feuilles, la question d'un losange, une note. La rangée
  // gagne la place de la plus haute pile, et un peu plus : rien ne touche le bord du couloir ni la rangée du dessus.
  const avecDocuments = new Set(graphe.documents.map((d) => d.activite));
  const annotationDe = new Map(graphe.annotations.map((a) => [a.cible, a]));
  const niveauDe = new Map<string, number>();
  for (const sp of graphe.sousProcessus) niveauDe.set(sp.id, sp.dans === undefined ? 0 : (niveauDe.get(sp.dans) ?? 0) + 1);
  const entoure = (n: Noeud, spId: string): boolean => {
    for (let dans = n.dans; dans !== undefined; dans = graphe.sousProcessus.find((s) => s.id === dans)?.dans) if (dans === spId) return true;
    return false;
  };
  // Les formes qu'une note peut prendre, la plus large d'abord. Sur un losange, elle peut se faire étroite pour tenir à
  // côté, entre la flèche qui monte de son sommet et ce qui passe plus loin : sa rangée réserve la hauteur de la plus
  // haute de ses formes, et la note, quelle que soit sa forme, s'appuie en bas de cette place.
  const formeDeNote = new Map(
    graphe.annotations.map((a) => {
      const surLosange = parId.has(a.cible) && estLosange(parId.get(a.cible) as Noeud);
      const formes = (surLosange ? [NOTE.largeur, NOTE.etroite] : [NOTE.largeur]).map((largeur) => {
        const paragraphes = paragraphesDeNote(a, largeur);
        return { largeur, paragraphes, hauteur: hauteurDeNote(paragraphes) };
      });
      return [a.id, { formes, largeur: NOTE.largeur, hauteur: Math.max(...formes.map((x) => x.hauteur)) }] as const;
    }),
  );
  const hauteurDeLaNote = (cible: string): number => {
    const a = annotationDe.get(cible);
    return a ? (formeDeNote.get(a.id)?.hauteur ?? 0) : 0;
  };
  /** Sous la note d'un symbole : sa moitié haute, ses feuilles, la place de sa question. */
  const sousLaNote = (n: Noeud): number =>
    TAILLES[n.genre][1] + (avecDocuments.has(n.id) ? DOCUMENT.ecart + 2 * DOCUMENT.demiHauteur : 0) + (annotationDe.has(n.id) && QUESTION(n) ? Math.max(PLACE_DE_LA_QUESTION, ETIQUETTE.ecart + hauteurDeLEtiquette(n.libelle)) : 0);
  /** Jusqu'où montent, au-dessus de son centre, un symbole et sa question, la plus haute des deux écritures : l'atelier ou l'export. */
  const sommet = (n: Noeud): number => {
    if (!QUESTION(n) || !n.libelle.trim()) return MARQUEES.has(n.genre) ? DEMI_HAUTEUR_MARQUEE : TAILLES[n.genre][1];
    return TAILLES[n.genre][1] + Math.max(21 + 14 * (couper(n.libelle, 24, 2).length - 1), ETIQUETTE.ecart + hauteurDeLEtiquette(n.libelle));
  };
  /** Jusqu'où monte, au-dessus de son centre, ce qui se pose sur un symbole. */
  const etendue = (n: Noeud): number => Math.max(sommet(n), sousLaNote(n) + (annotationDe.has(n.id) ? NOTE.ecart + hauteurDeLaNote(n.id) : 0));
  const charge = (n: Noeud): boolean => avecDocuments.has(n.id) || annotationDe.has(n.id);
  /**
   * Jusqu'où monte un cadre déplié au-dessus du centre de sa première rangée, sa note comprise : il remonte au-dessus des
   * symboles, des questions, des feuilles et des notes de cette rangée, en gardant la place de son nom.
   */
  const etendueDuCadre = (spId: string): number => {
    const debut = parId.get(`${spId}:debut`);
    if (!debut) return 0;
    const rangee = caseDe(debut.id).piste;
    const retrait = (niveauDe.get(spId) ?? 0) * RETRAIT_DU_CADRE.parNiveau;
    const enHaut = graphe.noeuds.filter((n) => n.accroche === undefined && entoure(n, spId) && caseDe(n.id).piste === rangee);
    const emboites = graphe.sousProcessus
      .filter((s) => s.dans === spId && parId.has(`${s.id}:debut`) && caseDe(`${s.id}:debut`).piste === rangee)
      .map((s) => etendueDuCadre(s.id));
    const bord = Math.max(MESURES.rangee / 2 - RETRAIT_DU_CADRE.haut - retrait, Math.max(...enHaut.map(etendue), ...emboites) + DOCUMENT.marge + TITRE_DU_CADRE);
    return bord + (annotationDe.has(spId) ? NOTE.ecart + hauteurDeLaNote(spId) : 0);
  };
  const besoinDesRangees = rangees.map(() => new Map<number, number>());
  const exiger = (couloir: number, piste: number, monte: number, marge: number = MARGE_DU_HAUT): void => {
    const m = besoinDesRangees[couloir];
    if (m) m.set(piste, Math.max(m.get(piste) ?? 0, Math.max(0, monte + marge - MESURES.rangee / 2)));
  };
  /**
   * Ce qui descend d'une rangée dans la suivante : le nom d'un imprévu sur trois lignes, sous le bord de son activité,
   * ou celui d'une enveloppe reliée. Une feuille ou une note de la rangée suivante se pose plus bas que lui.
   */
  const pendSous = (couloir: number, piste: number | undefined): number => {
    if (piste === undefined) return 0;
    let pend = 0;
    for (const n of graphe.noeuds) {
      const porteur = parId.get(n.accroche ?? n.id);
      if (!porteur || !n.libelle.trim() || couloirDe(porteur.acteur) !== couloir || caseDe(porteur.id).piste !== piste) continue;
      const bas =
        n.accroche !== undefined
          ? TAILLES[porteur.genre][1] + TAILLES[n.genre][1] + 13 + 13 * (couper(n.libelle, 12, 3).length - 1) + 4
          : DANS_LA_BOITE.has(n.genre)
            ? 0
            : n.partenaire !== undefined
              ? TAILLES[n.genre][1] + 13 + 13 * (couper(n.libelle, SIGNES_DU_MESSAGE, 3).length - 1) + 4
              : TAILLES[n.genre][1] + 17 + 14 * (couper(n.libelle, QUESTION(n) ? 24 : 20, 2).length - 1) + 4;
      pend = Math.max(pend, bas - MESURES.rangee / 2);
    }
    return pend;
  };
  const precedente = (couloir: number, piste: number): number | undefined => {
    const r = rangees[couloir] ?? [];
    return r[r.indexOf(piste) - 1];
  };
  for (const n of graphe.noeuds) {
    if (n.accroche !== undefined) continue;
    const [couloir, piste] = [couloirDe(n.acteur), caseDe(n.id).piste];
    if (charge(n)) exiger(couloir, piste, etendue(n) + pendSous(couloir, precedente(couloir, piste)));
    else exiger(couloir, piste, sommet(n), BORD_DE_LA_RANGEE);
  }
  for (const sp of graphe.sousProcessus) {
    const debut = parId.get(`${sp.id}:debut`);
    if (!debut) continue;
    const [couloir, piste] = [couloirDe(debut.acteur), caseDe(debut.id).piste];
    exiger(couloir, piste, etendueDuCadre(sp.id) + pendSous(couloir, precedente(couloir, piste)), annotationDe.has(sp.id) ? MARGE_DU_HAUT : 2 * RETRAIT_DU_CADRE.haut);
  }
  // Une rangée gagne en haut la place d'un retour, au-dessus de tout ce qui s'y empile.
  const rangeesDesRetours = new Map(
    graphe.noeuds.filter((n) => placeDesRetours.enHaut.has(n.id)).map((n) => [`${couloirDe(n.acteur)}:${caseDe(n.id).piste}`, { couloir: couloirDe(n.acteur), piste: caseDe(n.id).piste }]),
  );
  for (const { couloir, piste } of rangeesDesRetours.values()) garder(besoinDesRangees[couloir], piste, (besoinDesRangees[couloir]?.get(piste) ?? 0) + PLACE_DU_RETOUR);
  const auDessus = (couloir: number, p: number): number =>
    (besoinDesRangees[couloir]?.get(p) ?? 0) + (sousUnCadreRattrapant[couloir]?.get(p) ?? 0) + (sousLesBarres[couloir]?.get(p) ?? 0);
  /** La place en plus au-dessus de la rangée `rang` d'un couloir, celle des rangées plus hautes comprise. */
  const enPlus = (couloir: number, rang: number): number => (rangees[couloir] ?? []).slice(0, rang + 1).reduce((s, p) => s + auDessus(couloir, p), 0);
  const couloirs: Couloir[] = [...rangDuCouloir.keys()].map((acteur, i) => {
    const hauteur =
      Math.max(1, rangees[i]?.length ?? 1) * MESURES.rangee + enPlus(i, (rangees[i]?.length ?? 1) - 1) + (bordsEnBas.has(i) ? (bordsEnBasDe.get(i) ?? 0) : 0) + (barresEnBas.get(i) ?? 0);
    const couloir = { acteur, y, hauteur };
    y += hauteur;
    return couloir;
  });
  const yDe = (couloir: number, piste: number): number => {
    const rang = Math.max(0, rangees[couloir]?.indexOf(piste) ?? 0);
    return (couloirs[couloir]?.y ?? 0) + rang * MESURES.rangee + enPlus(couloir, rang) + MESURES.rangee / 2;
  };

  const places = new Map<string, NoeudPlace>();
  for (const n of graphe.noeuds) {
    if (n.accroche !== undefined) continue;
    const { colonne, piste } = caseDe(n.id);
    const couloir = couloirDe(n.acteur);
    const [demiLargeur, demiHauteur] = TAILLES[n.genre];
    places.set(n.id, {
      id: n.id,
      x: MESURES.margeGauche + colonne * MESURES.colonne + MESURES.colonne / 2,
      y: yDe(couloir, piste),
      demiLargeur,
      demiHauteur,
      couloir,
    });
  }

  // Les événements de bordure se posent sur le bord bas de leur activité, le premier à droite : son chemin descend
  // le moins bas, et les verticales des suivants, plus à gauche, ne croisent pas son tronçon horizontal. L'ordre du
  // récit le donne d'ordinaire ; un chemin qui part dans un couloir plus bas passe à gauche de ceux qui restent. Un
  // message relié à son partenaire reste le dernier : son flux part de sa gauche.
  const jusquOu = (n: Noeud): number => {
    const arc = graphe.arcs.find((a) => a.de === n.id);
    const porteur = places.get(n.accroche ?? '');
    const piste = arc && pisteDesArcs.get(arc.id);
    if (!arc || !porteur) return 0;
    return piste === undefined ? (places.get(arc.vers)?.y ?? 0) : yDe(porteur.couloir, piste);
  };
  const parDescente = (bords: readonly Noeud[]): Noeud[] => {
    const relie = (n: Noeud): boolean => n.partenaire !== undefined;
    return [...bords.filter((n) => !relie(n)).sort((a, b) => jusquOu(a) - jusquOu(b)), ...bords.filter(relie)];
  };
  const bordsParPorteur = [...graphe.noeuds].reduce((m, n) => (n.accroche === undefined ? m : m.set(n.accroche, [...(m.get(n.accroche) ?? []), n])), new Map<string, Noeud[]>());
  for (const [activiteId, dansLeRecit] of bordsParPorteur) {
    const porteur = places.get(activiteId);
    const bords = parDescente(dansLeRecit);
    // Un sous-processus déplié n'a pas de place à lui : ses événements se posent sur son cadre, une fois calculé.
    if (!porteur && graphe.sousProcessus.some((sp) => sp.id === activiteId)) continue;
    // Quatre bords se resserrent : tous restent sous la boîte, loin de la verticale où descend un flux de message.
    const ecart = Math.min(ECART_DES_BORDS, (2 * ETENDUE_DES_BORDS) / Math.max(1, bords.length - 1));
    // Un sous-processus replié ou un appel porte son « + » au milieu de son bas : ses bords se posent de part et d'autre.
    const genreDuPorteur = parId.get(activiteId)?.genre;
    const avecPlus = genreDuPorteur === 'sous-processus' || genreDuPorteur === 'appel';
    bords.forEach((n, j) => {
      const [demiLargeur, demiHauteur] = bords.length > 5 ? [SIX_BORDS.rayon, SIX_BORDS.rayon] : TAILLES[n.genre];
      const serres = bords.length > 5 ? SIX_BORDS : CINQ_BORDS;
      places.set(n.id, {
        id: n.id,
        x: (porteur?.x ?? 0) + (bords.length > 4 ? serres.premier - j * serres.ecart : avecPlus ? (BORDS_DU_REPLIE[bords.length]?.[j] ?? 0) : ((bords.length - 1) * ecart) / 2 - j * ecart),
        y: (porteur?.y ?? 0) + (porteur?.demiHauteur ?? 0),
        demiLargeur,
        demiHauteur,
        couloir: porteur?.couloir ?? 0,
      });
    });
  }

  // Les documents d'une activité se partagent sa largeur, au-dessus d'elle : chacun sa feuille, son nom à droite.
  const documents: DocumentPlace[] = [...avecDocuments].flatMap((activiteId) => {
    const porteur = places.get(activiteId);
    if (!porteur) return [];
    const siens = graphe.documents.filter((d) => d.activite === activiteId);
    const part = (2 * porteur.demiLargeur) / siens.length;
    const y = porteur.y - porteur.demiHauteur - DOCUMENT.ecart - DOCUMENT.demiHauteur;
    return siens.map((d, j) => {
      const x = porteur.x - porteur.demiLargeur + j * part + DOCUMENT.demiLargeur + 4;
      const [haut, bas]: [Point, Point] = [[x, y + DOCUMENT.demiHauteur], [x, porteur.y - porteur.demiHauteur]];
      return {
        id: d.id,
        x,
        y,
        demiLargeur: DOCUMENT.demiLargeur,
        demiHauteur: DOCUMENT.demiHauteur,
        // Le nom s'arrête avant la feuille suivante ; celui de la dernière va jusqu'au bord de la colonne, en laissant passer
        // un flux de message qui la longerait, ou, si l'activité porte une note, l'association qui descend près de son coin.
        largeurDuNom: Math.max(
          0,
          (j < siens.length - 1
            ? x + part - DOCUMENT.demiLargeur - 3
            : annotationDe.has(activiteId)
              ? porteur.x + porteur.demiLargeur - 16
              : porteur.x + MESURES.colonne / 2 - DECALAGE_DU_FLUX - 6) -
            (x + DOCUMENT.demiLargeur + 4),
        ),
        association: d.sens === 'produit' ? [bas, haut] : [haut, bas],
      };
    });
  });
  const parDocument = new Map(graphe.documents.map((d) => [d.id, d]));

  // Le haut de la note d'un symbole : elle se pose au-dessus de ses feuilles et de sa question. Celle d'un cadre se pose
  // au-dessus du cadre, une fois qu'il est calculé.
  const hautDeLaNote = new Map<string, number>();
  for (const a of graphe.annotations) {
    const n = parId.get(a.cible);
    const place = places.get(a.cible);
    if (n && place) hautDeLaNote.set(a.cible, place.y - sousLaNote(n) - NOTE.ecart - hauteurDeLaNote(a.cible));
  }

  // Le cadre de chaque sous-processus déplié entoure tout ce qu'il contient, emboîté compris, dans ses colonnes et
  // ses rangées ; un cadre emboîté rentre un peu plus que celui qui l'entoure. Les plus emboîtés se calculent d'abord :
  // celui qui les entoure monte au-dessus de leurs notes.
  const calcules = new Map<string, CadreDeSousProcessus>();
  const duPlusEmboite = [...graphe.sousProcessus].sort((a, b) => (niveauDe.get(b.id) ?? 0) - (niveauDe.get(a.id) ?? 0));
  for (const sp of duPlusEmboite) {
    const membres = graphe.noeuds.filter((n) => entoure(n, sp.id)).flatMap((n) => {
      const place = places.get(n.id);
      return place ? [{ n, place }] : [];
    });
    if (!membres.length) continue;
    const retrait = (niveauDe.get(sp.id) ?? 0) * RETRAIT_DU_CADRE.parNiveau;
    const gauche = Math.min(...membres.map(({ place }) => place.x - MESURES.colonne / 2)) + RETRAIT_DU_CADRE.cote + retrait;
    const droite = Math.max(...membres.map(({ place }) => place.x + MESURES.colonne / 2)) - RETRAIT_DU_CADRE.cote - retrait;
    // Les documents et les notes de ses étapes sont dedans, eux aussi, comme ceux des cadres qu'il entoure : le cadre
    // monte au-dessus d'eux, en gardant en haut à gauche la place de son nom.
    const feuilles = documents.filter((doc) => membres.some(({ n }) => n.id === parDocument.get(doc.id)?.activite));
    const emboites = graphe.sousProcessus.filter((s) => s.dans === sp.id && calcules.has(s.id));
    const piles = [
      ...membres.flatMap(({ n, place }) => (n.accroche === undefined ? [place.y - sommet(n)] : [])),
      ...feuilles.map((doc) => doc.y - doc.demiHauteur),
      ...membres.flatMap(({ n }) => (hautDeLaNote.has(n.id) ? [hautDeLaNote.get(n.id) as number] : [])),
      ...emboites.map((s) => hautDeLaNote.get(s.id) ?? calcules.get(s.id)?.y ?? Infinity),
    ];
    const haut = Math.min(
      Math.min(...membres.map(({ n, place }) => (n.accroche === undefined ? place.y : place.y - TAILLES.activite[1]) - MESURES.rangee / 2)) + RETRAIT_DU_CADRE.haut + retrait,
      ...piles.map((h) => h - DOCUMENT.marge - TITRE_DU_CADRE),
    );
    // Un chemin vide file sur sa propre rangée, sans symbole pour la tenir : le cadre descend aussi jusqu'à lui, sinon la
    // flèche en sortirait pour y revenir, ce que BPMN interdit.
    const dedans = new Set(membres.map(({ n }) => n.id));
    const vides = graphe.arcs.flatMap((arc) => {
      const piste = pisteDesArcs.get(arc.id);
      const couloir = places.get(arc.de)?.couloir;
      return piste !== undefined && couloir !== undefined && dedans.has(arc.de) && dedans.has(arc.vers) ? [yDe(couloir, piste) + SOUS_UN_CHEMIN_VIDE] : [];
    });
    const bas =
      Math.max(...membres.map(({ n, place }) => (n.accroche === undefined ? place.y + MESURES.rangee / 2 : place.y + SOUS_LE_BORD)), ...vides) - RETRAIT_DU_CADRE.bas - retrait + placeEnBasDuCadre(sp.id);
    calcules.set(sp.id, { id: sp.id, x: gauche, y: haut, largeur: droite - gauche, hauteur: bas - haut });
    if (annotationDe.has(sp.id)) hautDeLaNote.set(sp.id, haut - NOTE.ecart - hauteurDeLaNote(sp.id));
  }
  const cadres: CadreDeSousProcessus[] = graphe.sousProcessus.flatMap((sp) => {
    const c = calcules.get(sp.id);
    return c ? [c] : [];
  });
  const cadreDe = (id: string | undefined): CadreDeSousProcessus | undefined => cadres.find((c) => c.id === id);

  // L'escalade rattrapée par un sous-processus déplié se pose sur le bas de son cadre, près du coin droit : son chemin
  // sort du cadre par la droite, là où la suite du processus repart.
  for (const [spId, bords] of bordsParPorteur) {
    const cadre = places.has(spId) ? undefined : cadreDe(spId);
    if (!cadre) continue;
    const couloir = places.get(`${spId}:fin`)?.couloir ?? places.get(`${spId}:debut`)?.couloir ?? 0;
    const droite = cadre.x + cadre.largeur - MARGE_DU_BORD_DE_CADRE;
    const gauche = cadre.x + MARGE_DU_BORD_DE_CADRE;
    /** Les milieux des bords, de droite à gauche, à cet écart les uns des autres. */
    const poser = (ecart: number): number[] => {
      let x = droite + ecart;
      return bords.map((n) => {
        const [demiLargeur] = TAILLES[n.genre];
        x -= ecart;
        // Entre deux colonnes descendent les flèches qui changent de couloir et les flux des messages : aucun bord ne s'y pose, il se décale à gauche.
        const entreDeux = MESURES.margeGauche + Math.round((x - MESURES.margeGauche) / MESURES.colonne) * MESURES.colonne;
        if (Math.abs(x - entreDeux) < demiLargeur + LIBRE_ENTRE_DEUX_COLONNES) x = entreDeux - demiLargeur - LIBRE_ENTRE_DEUX_COLONNES;
        return x;
      });
    };
    // Un cadre presque vide est trop étroit pour en porter trois ou plus à cet écart : ils se serrent juste assez pour y tenir.
    let ecart = ECART_DES_BORDS_DU_CADRE;
    while (ecart > ECART_SERRE_DU_CADRE && (poser(ecart).at(-1) ?? droite) < gauche) ecart -= 1;
    const xs = poser(ecart);
    bords.forEach((n, j) => {
      const [demiLargeur, demiHauteur] = TAILLES[n.genre];
      places.set(n.id, { id: n.id, x: xs[j] ?? droite, y: cadre.y + cadre.hauteur, demiLargeur, demiHauteur, couloir });
    });
  }

  // La bande où se posera chaque note, sur toute la largeur de ses places possibles, jusqu'à son symbole : le retour d'une
  // boucle passe au-dessus ou au-dessous, jamais au travers.
  const bandesDesNotes = graphe.annotations.flatMap((a) => {
    const haut = hautDeLaNote.get(a.cible);
    const forme = formeDeNote.get(a.id);
    const place = places.get(a.cible);
    const cadre = place ? undefined : cadreDe(a.cible);
    if (haut === undefined || !forme) return [];
    if (cadre) return [{ gauche: cadre.x, droite: cadre.x + cadre.largeur, haut, bas: cadre.y, coeur: 0, axe: cadre.x }];
    if (!place) return [];
    // Le cœur d'une bande : ce que la note couvre quelle que soit sa place, et son association. Sur une activité, une
    // verticale qui y passe ne laisse aucune place à la note ; sur un losange, la note se pose sur le côté.
    const losange = estLosange(parId.get(a.cible) as Noeud);
    const etendueX = losange ? 10 + forme.largeur : forme.largeur / 2 + 40;
    const coeur = losange ? 0 : forme.largeur / 2 - 40 + 4;
    return [{ gauche: place.x - etendueX, droite: place.x + etendueX, haut, bas: place.y - place.demiHauteur, coeur, axe: place.x }];
  });
  const coeursDesNotes = bandesDesNotes.flatMap((b) => (b.coeur > 0 && b.axe !== undefined ? [{ gauche: b.axe - b.coeur, droite: b.axe + b.coeur, haut: b.haut, bas: b.bas }] : []));
  const poses = [...places.values(), ...documents];
  const arcs: ArcTrace[] = graphe.arcs.flatMap((arc) => {
    const [a, b, na, nb] = [places.get(arc.de), places.get(arc.vers), parId.get(arc.de), parId.get(arc.vers)];
    if (!a || !b || !na || !nb) return [];
    const piste = pisteDesArcs.get(arc.id);
    const occupe: Occupe = (x, y1, y2) =>
      poses.some(
        (n) => Math.abs(n.x - x) < n.demiLargeur && n.id !== a.id && n.id !== b.id && Math.max(y1, y2) > n.y - n.demiHauteur && Math.min(y1, y2) < n.y + n.demiHauteur,
      );
    // Le retour d'une boucle file juste sous sa source ; il ne descend sous une rangée de la boucle que si son trajet
    // toucherait un symbole, ou la verticale d'un chemin de secours, qui descend au moins d'une rangée sous son bord.
    const membres = boucles.get(arc.vers);
    let calcules: Boite[] | undefined;
    // Seuls un retour de boucle et un chemin parti d'un cadre en ont besoin.
    const obstacles = (): Boite[] => (calcules ??= [
      ...[...places.values()]
        .filter((n) => n.id !== a.id && n.id !== b.id)
        .map((n) => {
          const accroche = parId.get(n.id)?.accroche;
          const bas = accroche === undefined ? n.y + n.demiHauteur : (places.get(accroche)?.y ?? n.y) + MESURES.rangee;
          return { gauche: n.x - n.demiLargeur, droite: n.x + n.demiLargeur, haut: n.y - n.demiHauteur, bas };
        }),
      ...documents.map((d) => ({ gauche: d.x - d.demiLargeur, droite: d.x + d.demiLargeur + d.largeurDuNom, haut: d.y - d.demiHauteur, bas: d.y + d.demiHauteur + DOCUMENT.ecart })),
    ]);
    // La bande d'une note barre le trajet horizontal du retour ; une verticale ne barre que son cœur : ailleurs, la note
    // se pose à côté d'elle.
    const touche = (x1: number, y1: number, x2: number, y2: number): boolean =>
      [...obstacles(), ...(y1 === y2 ? bandesDesNotes : coeursDesNotes)].some((o) => Math.max(x1, x2) > o.gauche && Math.min(x1, x2) < o.droite && Math.max(y1, y2) > o.haut && Math.min(y1, y2) < o.bas);
    const hauteurDuRetour: HauteurDuRetour = (x, y, xFusion) => {
      const candidates = [
        a.y + ECART_DU_RETOUR,
        ...[...places.values()]
          .filter((n) => membres?.has(n.id) && n.couloir === a.couloir && n.y > a.y)
          .map((n) => {
            const accroche = parId.get(n.id)?.accroche;
            return (accroche === undefined ? n.y : (places.get(accroche)?.y ?? n.y) + MESURES.rangee) + ECART_DU_RETOUR;
          }),
        // En dernier recours, sous tout ce qui est posé, la boucle comprise : plus rien ne barre le trajet horizontal.
        Math.max(a.y + a.demiHauteur, b.y + b.demiHauteur, ...obstacles().map((o) => o.bas), ...bandesDesNotes.map((o) => o.bas)) + ECART_DU_RETOUR,
      ].sort((p, q) => p - q);
      return candidates.find((h) => !touche(x, y, x, h) && !touche(xFusion, h, x, h)) ?? null;
    };
    // Ce qui barre un segment : les symboles (et la place de leurs libellés), et le bord des cadres qu'il franchirait.
    // Rend le bord droit de chacun ; un cadre qui contient tout le segment ne le barre pas.
    const barrieres = (x1: number, y1: number, x2: number, y2: number): number[] => {
      const [g, d, h, bas] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
      const coupe = (o: { gauche: number; droite: number; haut: number; bas: number }) => d > o.gauche && g < o.droite && bas > o.haut && h < o.bas;
      return [
        ...[...obstacles(), ...(y1 === y2 ? bandesDesNotes : coeursDesNotes)].filter(coupe).map((o) => o.droite),
        ...cadres
          .map((c) => ({ gauche: c.x, droite: c.x + c.largeur, haut: c.y, bas: c.y + c.hauteur }))
          .filter((o) => coupe(o) && !(g > o.gauche && d < o.droite && h > o.haut && bas < o.bas))
          .map((o) => o.droite),
      ];
    };
    const libre = (x1: number, y1: number, x2: number, y2: number): boolean => !barrieres(x1, y1, x2, y2).length;
    const bordsDessous = graphe.noeuds.some((n) => n.accroche === a.id);
    const surLeCadre = na.accroche === undefined || places.has(na.accroche) ? undefined : cadreDe(na.accroche);
    // Le chemin d'une escalade descend un peu sous le cadre, le longe jusqu'à sa droite, puis va entre deux colonnes
    // jusqu'à la rangée de sa première étape : il ne repasse jamais dans le cadre, même vers un couloir plus haut.
    const trace = surLeCadre
      ? ((): Point[] => {
          const surCeCadre = graphe.noeuds.filter((m) => m.accroche === na.accroche);
          const rang = surCeCadre.findIndex((m) => m.id === na.id);
          const dessous = a.y + a.demiHauteur + ECART_SOUS_LE_BORD + rang * PLUS_BAS_SOUS_LE_CADRE;
          // Un échec qui reprend aussitôt la suite entre dans la jonction par-dessous : le long de la flèche qui sort du
          // cadre, il se confondrait avec elle.
          if (estJonction(nb) && !nb.rencontre) return [[a.x, a.y + a.demiHauteur], [a.x, dessous], [b.x, dessous], [b.x, b.y + b.demiHauteur]];
          // Vers le haut, il passe juste à droite de l'entre-deux colonnes, où monte peut-être la sortie du cadre : il ne
          // la suit pas sur le même trait.
          const decalage = b.y < surLeCadre.y + surLeCadre.hauteur ? (rang + 1) * Math.min(PLUS_TOT_VERS_LE_HAUT, ENTRE_DEUX_BOITES / surCeCadre.length) : -rang * Math.min(PLUS_TOT_SOUS_LE_CADRE, ENTRE_DEUX_BOITES / (surCeCadre.length - 1));
          const entre = Math.min(surLeCadre.x + surLeCadre.largeur + RETRAIT_DU_CADRE.cote, b.x - b.demiLargeur) + decalage;
          const droit: Point[] = [[a.x, a.y + a.demiHauteur], [a.x, dessous], [entre, dessous], [entre, b.y], [b.x - b.demiLargeur, b.y]];
          if (libre(entre, dessous, entre, b.y)) return droit;
          // Un autre cadre, ou ses bords, barre la descente (deux sous-processus l'un au-dessus de l'autre, dans les
          // branches d'une passerelle) : le chemin longe le dessous de son cadre jusqu'à droite de ce qui barre, descend
          // jusqu'à la rangée de sa cible, puis revient vers elle par la gauche, ou à défaut entre par sa droite.
          const aDroiteDe = (y2: number): number | null => {
            let x = entre;
            for (let tour = 0; tour < 12; tour++) {
              const barre = barrieres(x, dessous, x, y2);
              if (!barre.length) return libre(a.x, dessous, x, dessous) ? x : null;
              x = Math.max(...barre) + RETRAIT_DU_CADRE.cote;
            }
            return null;
          };
          const auDessus = b.y - MESURES.rangee / 2;
          const x = aDroiteDe(auDessus);
          if (x !== null && libre(x, auDessus, entre, auDessus) && libre(entre, auDessus, entre, b.y))
            return [[a.x, a.y + a.demiHauteur], [a.x, dessous], [x, dessous], [x, auDessus], [entre, auDessus], [entre, b.y], [b.x - b.demiLargeur, b.y]];
          const xBas = aDroiteDe(b.y);
          if (xBas !== null && xBas > b.x && libre(xBas, b.y, b.x + b.demiLargeur, b.y))
            return [[a.x, a.y + a.demiHauteur], [a.x, dessous], [xBas, dessous], [xBas, b.y], [b.x + b.demiLargeur, b.y]];
          return droit;
        })()
      : tracer(a, b, na, nb, piste === undefined ? undefined : yDe(a.couloir, piste), occupe, hauteurDuRetour, bordsDessous, tardifs.has(arc.vers));
    // Ce qui entre dans un sous-processus déplié s'arrête sur le bord de son cadre, et ce qui en sort part du bord
    // opposé : en BPMN, une flèche de séquence ne franchit jamais le bord d'un sous-processus.
    const points = [...trace];
    const entree = nb.genre === 'debut-du-sous-processus' ? cadreDe(nb.dans) : undefined;
    const dernier = points.at(-1);
    if (entree && dernier && dernier[1] === b.y) points[points.length - 1] = [entree.x, dernier[1]];
    const sortie = na.genre === 'fin-du-sous-processus' ? cadreDe(na.dans) : undefined;
    const premier = points[0];
    if (sortie && premier && premier[1] === a.y && premier[0] > a.x) points[0] = [sortie.x + sortie.largeur, premier[1]];
    return [{ id: arc.id, points, ...ancrer(points, arc.libelle) }];
  });
  // Une flèche qui change de rangée descend au milieu exact de l'entre-deux colonnes. Partie d'un petit symbole, elle y
  // serait collée au suivant : elle descend plutôt à mi-distance des deux, là où ni boîte, ni texte, ni autre flèche ne
  // passe. Deux flèches sans départ ni arrivée communs s'écartent : sur le même trait, on ne saurait plus qui va où.
  const boitesDesSymboles = [...places.values()].map((n) => ({ id: n.id, boite: elargirBoite({ gauche: n.x - n.demiLargeur, haut: n.y - n.demiHauteur, droite: n.x + n.demiLargeur, bas: n.y + n.demiHauteur }, 4) }));
  const deLArc = new Map(graphe.arcs.map((arc) => [arc.id, arc]));
  const rangDe = new Map(arcs.map((t, i) => [t.id, i]));
  // Les libellés ne se recalculent que si une flèche a bougé depuis : c'est le plus long de ce tracé.
  let connus: ReturnType<typeof libellesDuSchema> | undefined;
  const libellesActuels = (): ReturnType<typeof libellesDuSchema> => (connus ??= libellesDuSchema(graphe, { noeuds: [...places.values()], arcs, flux: [], cadres }));
  const retracer = (rang: number, trace: ArcTrace): void => {
    arcs[rang] = trace;
    connus = undefined;
  };
  // Deux passes : la place qu'une flèche laisse au milieu peut servir à sa voisine.
  [...graphe.arcs, ...graphe.arcs].forEach((arc) => {
    const [a, b, na, nb] = [places.get(arc.de), places.get(arc.vers), parId.get(arc.de), parId.get(arc.vers)];
    const rang = rangDe.get(arc.id) ?? -1;
    const points = arcs[rang]?.points;
    if (!a || !b || !na || !nb || !points || points.length !== 4 || nb.rencontre || na.accroche !== undefined || na.genre === 'fin-du-sous-processus') return;
    const [p, q, s, t] = points as unknown as readonly [Point, Point, Point, Point];
    const milieu = a.x + MESURES.colonne / 2;
    const pres = Math.round(milieu + (a.demiLargeur - TAILLES.activite[0]) / 2);
    if (pres >= milieu || p[1] !== a.y || q[0] !== milieu || s[0] !== milieu || t[0] <= milieu) return;
    const autres = arcs.filter((x) => x.id !== arc.id);
    const textes = (): Boite[] => [
      ...libellesActuels().filter((l) => l.de !== arc.id).map((l) => l.boite),
      ...documents.map((d) => ({ gauche: d.x - d.demiLargeur, haut: d.y - d.demiHauteur, droite: d.x + d.demiLargeur + d.largeurDuNom, bas: d.y + d.demiHauteur })),
      ...coeursDesNotes,
    ];
    const colle = (h: Point, k: Point): boolean =>
      autres.some((x) => {
        const deLui = deLArc.get(x.id);
        return deLui?.de !== arc.de && deLui?.vers !== arc.vers && x.points.some((v, i) => i > 0 && seLongent(h, k, x.points[i - 1] as Point, v));
      });
    const passe = (x: number): boolean => {
      const [h, k]: [Point, Point] = [[x, q[1]], [x, s[1]]];
      return (
        !boitesDesSymboles.some((o) => o.id !== a.id && o.id !== b.id && segmentDansBoite(h, k, o.boite)) &&
        !cadres.some((c) => {
          const cadre = { gauche: c.x, haut: c.y, droite: c.x + c.largeur, bas: c.y + c.hauteur };
          const dedans = [h, k].every(([, y]) => x > cadre.gauche + 6 && x < cadre.droite - 6 && y > cadre.haut && y < cadre.bas);
          return !dedans && segmentDansBoite(h, k, elargirBoite(cadre, 6));
        }) &&
        !colle(h, k) &&
        !textes().some((o) => segmentDansBoite(h, k, o))
      );
    };
    let avant: number | undefined;
    for (const x of [pres, pres + ECART_DES_VERTICALES]) {
      if (x >= milieu || !passe(x)) continue;
      const deplaces: Point[] = [p, [x, q[1]], [x, s[1]], t];
      const trace = { id: arc.id, points: deplaces, ...ancrer(deplaces, arc.libelle) };
      // Ni un croisement de plus, ni une réponse plus courte.
      if (trace.signes < Math.min(arc.libelle.trim().length, arcs[rang]?.signes ?? 0) || croisementsDe(deplaces, autres) > (avant ??= croisementsDe(points, autres))) continue;
      retracer(rang, trace);
      return;
    }
  });
  // Les flèches qui mènent à une étape rejointe viennent de loin : elles se tracent une fois toutes les autres posées.
  for (const arc of graphe.arcs) {
    const [a, b, na, nb] = [places.get(arc.de), places.get(arc.vers), parId.get(arc.de), parId.get(arc.vers)];
    const rang = rangDe.get(arc.id) ?? -1;
    const actuelle = arcs[rang];
    if (!a || !b || !na || !nb?.rencontre || !actuelle || na.accroche !== undefined) continue;
    const sortie = na.genre === 'fin-du-sous-processus' ? cadreDe(na.dans) : undefined;
    const autres = arcs.filter((t) => t.id !== arc.id);
    const points = versLaRencontre({
      a: sortie ? { ...a, demiLargeur: sortie.x + sortie.largeur - a.x } : a,
      b,
      parLeBas: estOuverture(na) || na.genre === 'controle-reprise',
      libelle: arc.libelle,
      actuelle: actuelle.points,
      symboles: [
        ...[...places.values()].filter((n) => n.id !== a.id && n.id !== b.id).map((n) => ({ gauche: n.x - n.demiLargeur, haut: n.y - n.demiHauteur, droite: n.x + n.demiLargeur, bas: n.y + n.demiHauteur })),
        ...documents.map((d) => ({ gauche: d.x - d.demiLargeur, haut: d.y - d.demiHauteur, droite: d.x + d.demiLargeur + d.largeurDuNom, bas: d.y + d.demiHauteur + DOCUMENT.ecart })),
      ],
      textes: [...libellesDuSchema(graphe, { noeuds: [...places.values()], arcs: autres, flux: [], cadres }).filter((l) => l.de !== a.id).map((l) => l.boite), ...coeursDesNotes],
      cadres: cadres.filter((c) => c.id !== sortie?.id).map((c) => ({ gauche: c.x, haut: c.y, droite: c.x + c.largeur, bas: c.y + c.hauteur })),
      arcs: autres.map((t) => ({ points: t.points, vaAuMeme: deLArc.get(t.id)?.vers === b.id })),
      haut: (couloirs[0]?.y ?? 0) + 8,
      bas: (couloirs.at(-1)?.y ?? 0) + (couloirs.at(-1)?.hauteur ?? 0) - 8,
    });
    retracer(rang, { id: arc.id, points, ...ancrer(points, arc.libelle) });
  }
  // Le retour d'une boucle qui coupe une autre flèche cherche mieux, une fois toutes les flèches tracées.
  for (const arc of graphe.arcs) {
    const [a, b, na, nb] = [places.get(arc.de), places.get(arc.vers), parId.get(arc.de), parId.get(arc.vers)];
    const rang = rangDe.get(arc.id) ?? -1;
    const actuelle = arcs[rang];
    if (!a || !b || !na || nb?.genre !== 'fusion-reprise' || b.x > a.x || !actuelle || na.accroche !== undefined || na.genre === 'fin-du-sous-processus') continue;
    const autres = arcs.filter((t) => t.id !== arc.id);
    if (!croisementsDe(actuelle.points, autres)) continue;
    // Il reste dans les couloirs de la boucle, ou entre eux.
    const siens = [a, b].flatMap((n) => couloirs[n.couloir] ?? []);
    const [haut, bas] = [Math.min(...siens.map((c) => c.y)) + 8, Math.max(...siens.map((c) => c.y + c.hauteur)) - 8];
    const bords = couloirs.flatMap((c) => [c.y, c.y + c.hauteur]);
    const hauteurs = [...new Set([...places.values()].map((n) => n.y))]
      .flatMap((y) => [y - ECART_DU_RETOUR, y + ECART_DU_RETOUR])
      .concat(couloirs.filter((c) => placeDesRetours.enBas.has(c.acteur)).map((c) => c.y + c.hauteur - PLACE_DU_RETOUR / 2))
      .concat([...rangeesDesRetours.values()].map(({ couloir, piste }) => yDe(couloir, piste) - MESURES.rangee / 2 - (besoinDesRangees[couloir]?.get(piste) ?? 0) + PLACE_DU_RETOUR))
      .filter((y) => y >= haut && y <= bas && !bords.some((v) => Math.abs(v - y) < PROCHES));
    const question = na.genre === 'controle-reprise';
    const points = versLaFusion({
      a,
      b,
      parLeBas: question,
      bordsDessous: graphe.noeuds.some((n) => n.accroche === a.id),
      libelle: arc.libelle,
      actuelle: actuelle.points,
      symboles: [
        ...[...places.values()].filter((n) => n.id !== a.id && n.id !== b.id).map((n) => ({ gauche: n.x - n.demiLargeur, haut: n.y - n.demiHauteur, droite: n.x + n.demiLargeur, bas: n.y + n.demiHauteur })),
        ...documents.map((d) => ({ gauche: d.x - d.demiLargeur, haut: d.y - d.demiHauteur, droite: d.x + d.demiLargeur + d.largeurDuNom, bas: d.y + d.demiHauteur + DOCUMENT.ecart })),
      ],
      textes: [...libellesActuels().filter((l) => l.de !== a.id && l.de !== arc.id).map((l) => elargirBoite(l.boite, 2)), ...coeursDesNotes],
      bandes: bandesDesNotes,
      cadres: cadres.map((c) => ({ gauche: c.x, haut: c.y, droite: c.x + c.largeur, bas: c.y + c.hauteur })),
      arcs: autres.map((t) => ({ points: t.points, vaAuMeme: deLArc.get(t.id)?.vers === b.id })),
      hauteurs,
      // La question change de côté selon celui d'où part le retour : elle aussi reste lisible.
      enPlus: (siens) => {
        if (!question) return 0;
        if (!na.libelle.trim()) return 0;
        const avec = [...autres, { id: arc.id, points: siens }];
        const sienne = boiteDeLaQuestion(graphe, na, a, avec);
        const genants = [...places.values()].filter((n) => n.id !== a.id && seCoupent(sienne, { gauche: n.x - n.demiLargeur, haut: n.y - n.demiHauteur, droite: n.x + n.demiLargeur, bas: n.y + n.demiHauteur }));
        const traits = avec.filter((t) => t.points.slice(1).some((q, i) => segmentDansBoite(t.points[i] as Point, q, sienne)));
        return (genants.length + traits.length) * COUT.texte;
      },
    });
    retracer(rang, { id: arc.id, points, ...ancrer(points, arc.libelle) });
  }
  // Les messages, les feuilles et les notes ne changent plus les flèches : on ne les pose que sur le rangement retenu.
  const finir = (): Disposition => {
    const avecBarre = (trace: ArcTrace): ArcTrace => {
      const arc = deLArc.get(trace.id);
      if (!arc?.parDefaut) return trace;
      const barre = barrer(trace.points, arcs.filter((t) => t.id !== trace.id && deLArc.get(t.id)?.de === arc.de).map((t) => t.points));
      return barre ? { ...trace, barre } : trace;
    };

    // Les partenaires, chacun dans sa piscine sous les couloirs ; chaque enveloppe qui en nomme un y est reliée.
    const piscines: Piscine[] = partenairesDe(graphe).map((partenaire) => {
      y += PISCINE.ecart;
      const piscine = { partenaire, y, hauteur: PISCINE.hauteur };
      y += PISCINE.hauteur;
      return piscine;
    });
    // Le flux d'une enveloppe du processus descend tout droit ; si un symbole d'un couloir plus bas barre le passage, il
    // quitte sa rangée par le bas et descend entre deux colonnes. Un travail d'envoi ou de réception fait de même, sauf s'il
    // porte des événements sur son bord : son flux les contourne, il se trace avec les leurs.
    const porteDesBords = (id: string): boolean => graphe.noeuds.some((n) => n.accroche === id);
    const relies = graphe.noeuds.filter((n) => n.partenaire !== undefined && n.accroche === undefined);
    const textesDesMessages = relies.length
      ? libellesDuSchema(graphe, { noeuds: [...places.values()], arcs, flux: relies.map((n) => ({ id: n.id, noeud: n.id, partenaire: n.partenaire ?? '', emis: false, points: [] })), cadres }).map((l) => l.boite)
      : [];
    const fluxSimples: FluxDeMessage[] = graphe.noeuds.flatMap((n) => {
      const place = places.get(n.id);
      const piscine = piscines.find((p) => p.partenaire === n.partenaire);
      if (!place || !piscine || n.accroche !== undefined || porteDesBords(n.id)) return [];
      const bas = place.y + place.demiHauteur;
      const barre = [...places.values()].some(
        (o) => o.id !== n.id && Math.abs(o.x - place.x) < o.demiLargeur + 4 && o.y + o.demiHauteur > bas && o.y - o.demiHauteur < piscine.y,
      );
      const sousLaRangee = place.y + MESURES.rangee / 2 - 6;
      const cote = MESURES.colonne / 2 - DECALAGE_DU_FLUX;
      const parLeCote = (dx: number): Point[] => [[place.x, bas], [place.x, sousLaRangee], [place.x + dx, sousLaRangee], [place.x + dx, piscine.y]];
      // Le nom de l'enveloppe s'écrit à droite de son flux : il tourne donc à gauche s'il le peut, et ne barre aucun texte.
      const passe = (points: readonly Point[]): boolean =>
        points.slice(1).every((q, i) => {
          const p = points[i] as Point;
          return ![...boitesDesSymboles.filter((o) => o.id !== n.id).map((o) => o.boite), ...textesDesMessages].some((o) => segmentDansBoite(p, q, o)) && !arcs.some((t) => t.points.slice(1).some((w, j) => seLongent(p, q, t.points[j] as Point, w)));
        });
      const aller: Point[] = !barre ? [[place.x, bas], [place.x, piscine.y]] : DANS_LA_BOITE.has(n.genre) || !passe(parLeCote(-cote)) ? parLeCote(cote) : parLeCote(-cote);
      const emis = estUnMessageEmis(n.genre);
      return [{ id: `${n.id}:message`, noeud: n.id, partenaire: piscine.partenaire, emis, points: emis ? aller : [...aller].reverse() }];
    });

    const colonnes = Math.max(0, ...[...cases.values()].map((c) => c.colonne)) + 1;
    const largeur = MESURES.margeGauche + colonnes * MESURES.colonne + MESURES.marge;

    // Les notes, une fois tout le reste tracé, hors les flux des messages de bordure, qui les contourneront : chacune prend, parmi quelques places au-dessus de son symbole, la première
    // où rien ne la touche : ni symbole, ni feuille, ni libellé, ni autre note, ni flèche, ni flux, ni bord de cadre ou de
    // couloir. Son association ne traverse rien non plus, pas même le libellé de son propre symbole, et ne longe aucun trait.
    const elargir = elargirBoite;
    const occupees: { readonly boite: Boite; readonly de: string; readonly symbole?: true }[] = [
      ...[...places.values()].map((n) => ({ boite: elargir({ gauche: n.x - n.demiLargeur, haut: n.y - n.demiHauteur, droite: n.x + n.demiLargeur, bas: n.y + n.demiHauteur }, 4), de: n.id, symbole: true as const })),
      ...documents.map((d) => ({
        boite: { gauche: d.x - d.demiLargeur - 2, haut: d.y - d.demiHauteur - 2, droite: d.x + d.demiLargeur + 4 + d.largeurDuNom, bas: d.y + d.demiHauteur + 2 },
        de: d.id,
      })),
      ...libellesDuSchema(graphe, { noeuds: [...places.values()], arcs, flux: fluxSimples, cadres }),
    ];
    const traits: (readonly [Point, Point])[] = [...arcs.map((t) => t.points), ...fluxSimples.map((f) => f.points), ...documents.map((d) => d.association)].flatMap((pts) =>
      pts.slice(1).map((q, i) => [pts[i] as Point, q] as const),
    );
    const ancetres = (spId: string | undefined): string[] => {
      const chaine: string[] = [];
      for (let s = spId; s !== undefined; s = graphe.sousProcessus.find((x) => x.id === s)?.dans) chaine.push(s);
      return chaine;
    };
    const notes: NotePlace[] = [];
    const boiteDeNote = (n: NotePlace): Boite => ({ gauche: n.x, haut: n.y, droite: n.x + n.largeur, bas: n.y + n.hauteur });
    for (const a of graphe.annotations) {
      const forme = formeDeNote.get(a.id);
      const haut = hautDeLaNote.get(a.cible);
      const place = places.get(a.cible);
      const noeud = parId.get(a.cible);
      const cadre = place ? undefined : cadreDe(a.cible);
      const porteur = place ?? places.get(`${a.cible}:debut`);
      const couloir = porteur ? couloirs[porteur.couloir] : undefined;
      if (!forme || haut === undefined || !porteur || !couloir || (!place && !cadre)) continue;
      const bas = haut + forme.hauteur;
      const [large, etroite = large] = forme.formes;
      const l = large?.largeur ?? NOTE.largeur;
      const dedans = ancetres(place ? noeud?.dans : graphe.sousProcessus.find((s) => s.id === a.cible)?.dans);
      type Candidat = { x: number; association: readonly Point[]; forme?: { largeur: number; paragraphes: string[][]; hauteur: number } };
      const candidats: Candidat[] = [];
      if (cadre) {
        // La note d'un cadre se pose au-dessus de lui, le plus à gauche possible, et descend jusqu'à son bord.
        const placesDuCadre: number[] = [];
        for (let x = cadre.x + 8; x + l <= cadre.x + cadre.largeur - 8; x += 24) placesDuCadre.push(x);
        placesDuCadre.push(cadre.x + cadre.largeur - 8 - l);
        for (const x of placesDuCadre) candidats.push({ x, association: [[x + 18, bas], [x + 18, cadre.y]] });
      } else if (place && noeud && estLosange(noeud)) {
        // Sur un losange : au-dessus de lui. Quand sa question s'écrit au-dessus, la note la précise : l'association
        // s'arrête juste au-dessus de la question, qui fait corps avec le losange, sans barrer son texte.
        const question = occupees.find((o) => o.de === a.cible && o.boite.bas <= place.y - place.demiHauteur + 1);
        const arrivee = question ? question.boite.haut - 2 : place.y - place.demiHauteur;
        for (const dx of [0, -20, 20, -40, 40]) {
          const x = place.x - l / 2 + dx;
          candidats.push({ x, association: [[place.x, bas], [place.x, arrivee]] });
        }
        // Si une flèche monte de son sommet, la note se pose à côté, l'association rejoignant son flanc.
        const flanc = (cote: 1 | -1): Point => [place.x + (cote * place.demiLargeur) / 2, place.y - place.demiHauteur / 2];
        for (const f of [large, etroite]) {
          if (!f) continue;
          candidats.push({ x: place.x + 10, association: [[place.x + 16, bas], flanc(1)], forme: f });
          candidats.push({ x: place.x - 10 - f.largeur, association: [[place.x - 16, bas], flanc(-1)], forme: f });
        }
      } else if (place) {
        // Sur une activité à documents, l'association descend près de son coin droit, à côté des feuilles.
        const xa = avecDocuments.has(a.cible) ? place.x + place.demiLargeur - 10 : place.x;
        for (const dx of [0, -20, 20, -40, 40]) {
          const x = place.x - l / 2 + dx;
          if (xa >= x + 8 && xa <= x + l - 8) candidats.push({ x, association: [[xa, bas], [xa, place.y - place.demiHauteur]] });
        }
      }
      const formeDe = (c: Candidat) => c.forme ?? large ?? { largeur: l, paragraphes: [], hauteur: forme.hauteur };
      const libre = (c: Candidat): boolean => {
        const { x, association } = c;
        const { largeur: l, hauteur } = formeDe(c);
        const haut = bas - hauteur;
        const boite: Boite = { gauche: x, haut, droite: x + l, bas };
        if (haut < couloir.y + 4 || bas > couloir.y + couloir.hauteur - 4 || x < MESURES.margeGauche || x + l > largeur - 4) return false;
        for (const c of cadres) {
          const zone: Boite = { gauche: c.x, haut: c.y, droite: c.x + c.largeur, bas: c.y + c.hauteur };
          if (dedans.includes(c.id) ? !(x > c.x + 4 && x + l < c.x + c.largeur - 4 && haut > c.y + 4 && bas < c.y + c.hauteur - 4) : seCoupent(elargir(boite, 4), zone)) return false;
        }
        const autour = elargir(boite, 3);
        if (occupees.some((o) => seCoupent(autour, o.boite)) || notes.some((n) => seCoupent(autour, elargir(boiteDeNote(n), 3)))) return false;
        if (traits.some(([p, q]) => segmentDansBoite(p, q, autour))) return false;
        const [p, q] = association as [Point, Point];
        return !traitLeLong(p, q, traits) && !occupees.some((o) => !(o.symbole && o.de === a.cible) && segmentDansBoite(p, q, o.boite)) && !notes.some((n) => segmentDansBoite(p, q, boiteDeNote(n)));
      };
      const choisi = candidats.find(libre) ?? candidats[0];
      if (choisi) {
        const { largeur: l, hauteur, paragraphes } = formeDe(choisi);
        notes.push({ id: a.id, cible: a.cible, x: choisi.x, y: bas - hauteur, largeur: l, hauteur, paragraphes, association: choisi.association });
      }
    }
    // Un message posé sur le bord d'une activité, ou du cadre d'un sous-processus : son chemin part de sous le cercle et tourne à droite. Le flux le
    // rejoint par le bas gauche du cercle ; il se trace en dernier, une fois les notes posées. Il descend tout droit si rien ne barre le passage ; sinon il file vers la
    // gauche, au-dessus des libellés des bords ou sous eux, et descend entre deux colonnes, la plus proche où il ne
    // traverse ni symbole ni libellé.
    const libellesPoses = graphe.noeuds.some((n) => n.partenaire !== undefined && (n.accroche !== undefined || porteDesBords(n.id)))
      ? libellesDuSchema(graphe, { noeuds: [...places.values()], arcs, flux: fluxSimples, cadres })
      : [];
    const fluxDesBords: FluxDeMessage[] = graphe.noeuds.flatMap((n) => {
      const place = places.get(n.id);
      const piscine = piscines.find((p) => p.partenaire === n.partenaire);
      const porteur = n.accroche === undefined ? undefined : places.get(n.accroche);
      if (!place || !piscine || (!porteur && !cadreDe(n.accroche))) return [];
      const aCote = Math.min(FLUX_DU_BORD, Math.round(0.75 * place.demiLargeur));
      const x = place.x - aCote;
      const depart: Point = [x, place.y + aCote];
      const symboles = [...places.values()].filter((o) => o.id !== n.id).map((o) => elargirBoite({ gauche: o.x - o.demiLargeur, haut: o.y - o.demiHauteur, droite: o.x + o.demiLargeur, bas: o.y + o.demiHauteur }, 3));
      const sousLesNoms = Math.max(depart[1], ...libellesPoses.filter((l) => graphe.noeuds.find((b) => b.id === l.de)?.accroche === n.accroche).map((l) => l.boite.bas)) + 4;
      // Un cadre couvre plusieurs colonnes : on part du premier entre-deux à gauche du cercle.
      const milieu = porteur
        ? porteur.x - MESURES.colonne / 2
        : MESURES.margeGauche + Math.floor((x - DECALAGE_DU_FLUX - MESURES.margeGauche) / MESURES.colonne) * MESURES.colonne;
      // Jusqu'au bord gauche : sur un grand schéma, les entre-deux les plus proches peuvent être tous barrés.
      const aGauche = Math.max(1, Math.floor((milieu - MESURES.margeGauche) / MESURES.colonne) + 1);
      const verticales = Array.from({ length: aGauche }, (_, k) => k).flatMap((k) => [milieu - k * MESURES.colonne + DECALAGE_DU_FLUX, milieu - k * MESURES.colonne - DECALAGE_DU_FLUX]);
      const traces: Point[][] = [
        [depart, [x, piscine.y]],
        ...verticales.map((xv): Point[] => [depart, [xv, depart[1]], [xv, piscine.y]]),
        ...verticales.map((xv): Point[] => [depart, [x, sousLesNoms], [xv, sousLesNoms], [xv, piscine.y]]),
      ];
      const passe = (t: Point[]): boolean =>
        t.slice(1).every((q, i) => {
          const p = t[i] as Point;
          // Les notes sont posées : le flux passe à côté.
          return (
            !symboles.some((b) => segmentDansBoite(p, q, b)) &&
            !libellesPoses.some((l) => segmentDansBoite(p, q, l.boite)) &&
            !notes.some((n) => segmentDansBoite(p, q, elargirBoite(boiteDeNote(n), 4)))
          );
        });
      const aller = traces.find(passe) ?? traces[0] ?? [];
      return [{ id: `${n.id}:message`, noeud: n.id, partenaire: piscine.partenaire, emis: false, points: [...aller].reverse() }];
    });
    // Le travail d'envoi ou de réception qui porte des événements sur son bord : son flux part du bas de la boîte, à gauche
    // d'eux, ou de son flanc, et descend entre deux colonnes. Il ne longe aucun autre flux : le leur est déjà tracé.
    const fluxDesTravaux: FluxDeMessage[] = [];
    for (const n of graphe.noeuds) {
      const place = places.get(n.id);
      const piscine = piscines.find((p) => p.partenaire === n.partenaire);
      if (!place || !piscine || n.accroche !== undefined || !porteDesBords(n.id)) continue;
      const bas = place.y + place.demiHauteur;
      const sousLaRangee = place.y + MESURES.rangee / 2 - 6;
      const x = place.x - place.demiLargeur + 12;
      // Cinq événements débordent de la boîte : en dernier recours, on part plus haut et l'on descend plus loin d'elle.
      // Le nom d'un événement déborde parfois de la boîte : le flux passe alors de l'autre côté du milieu de l'entre-deux.
      const departs = ([[PLUS_BAS_DU_FLANC, -DECALAGE_DU_FLUX], [PLUS_BAS_DU_FLANC, DECALAGE_DU_FLUX], [PLUS_HAUT_DU_FLANC, -DECALAGE_DU_FLUX / 2], [PLUS_HAUT_DU_FLANC, DECALAGE_DU_FLUX]] as const).flatMap(([dy, ecart]) =>
        [-1, 1].map((cote) => ({ dy, ecart, cote })),
      );
      const symboles = [...places.values()].filter((o) => o.id !== n.id).map((o) => elargirBoite({ gauche: o.x - o.demiLargeur, haut: o.y - o.demiHauteur, droite: o.x + o.demiLargeur, bas: o.y + o.demiHauteur }, 3));
      const lesNotes = notes.map((note) => elargirBoite(boiteDeNote(note), 4));
      const autres = [...fluxSimples, ...fluxDesBords, ...fluxDesTravaux].flatMap((f) => f.points.slice(1).map((q, i) => [f.points[i] as Point, q] as const));
      const chercher = (obstacles: readonly Boite[]): Point[] | undefined => {
        const passe = (t: readonly Point[]): boolean =>
          t.slice(1).every((q, i) => {
            const p = t[i] as Point;
            return !obstacles.some((b) => segmentDansBoite(p, q, b)) && !autres.some(([a, b]) => seLongent(p, q, a, b));
          });
        const droit: Point[] = [[x, bas], [x, piscine.y]];
        if (passe(droit)) return droit;
        const debuts = departs.map(({ dy, ecart, cote }) => {
          const pres = place.x + cote * (MESURES.colonne / 2 + ecart);
          return { cote, pres, debut: [[place.x + cote * place.demiLargeur, place.y + dy], [pres, place.y + dy]] as Point[] };
        }).filter(({ debut }) => passe(debut));
        for (const { pres, debut } of debuts) if (passe([[pres, debut[0]![1]], [pres, piscine.y]])) return [...debut, [pres, piscine.y]];
        // Tout est barré sous la boîte : on file au bas de la rangée jusqu'à l'entre-deux libre le plus proche.
        for (const { cote, pres, debut } of debuts) {
          if (!passe([[pres, debut[0]![1]], [pres, sousLaRangee]])) continue;
          for (let milieu = place.x + cote * 1.5 * MESURES.colonne; milieu > MESURES.margeGauche && milieu < largeur; milieu += cote * MESURES.colonne) {
            // Ce qui barre le passage jusqu'ici le barre aussi plus loin.
            if (!passe([[pres, sousLaRangee], [milieu - cote * DECALAGE_DU_FLUX, sousLaRangee]])) break;
            for (const xv of [milieu - cote * DECALAGE_DU_FLUX, milieu + cote * DECALAGE_DU_FLUX])
              if (passe([[pres, sousLaRangee], [xv, sousLaRangee], [xv, piscine.y]])) return [...debut, [pres, sousLaRangee], [xv, sousLaRangee], [xv, piscine.y]];
          }
        }
        return undefined;
      };
      // Cinq événements nommés barrent tout : plutôt passer sur un nom que dans un symbole.
      const aller: Point[] = chercher([...symboles, ...lesNotes, ...libellesPoses.map((l) => l.boite)]) ?? chercher([...symboles, ...lesNotes]) ?? chercher(symboles) ?? [[x, bas], [x, piscine.y]];
      const emis = estUnMessageEmis(n.genre);
      fluxDesTravaux.push({ id: `${n.id}:message`, noeud: n.id, partenaire: piscine.partenaire, emis, points: emis ? aller : [...aller].reverse() });
    }
    const flux = [...fluxSimples, ...fluxDesBords, ...fluxDesTravaux];
    // Les trois barres, au milieu du bas de leur cadre ; un événement posé là les pousse un peu à droite.
    const avecBarres = (c: CadreDeSousProcessus): CadreDeSousProcessus => {
      if (!graphe.sousProcessus.find((s) => s.id === c.id)?.repetition) return c;
      const milieu = c.x + c.largeur / 2;
      const gene = graphe.noeuds.some((n) => n.accroche === c.id && Math.abs((places.get(n.id)?.x ?? -Infinity) - milieu) < 28);
      return { ...c, barres: [gene ? milieu + 32 : milieu, c.y + c.hauteur - PLACE_DES_BARRES / 2 - 1] };
    };
    const debord = Math.max(0, ...flux.filter((f) => !DANS_LA_BOITE.has(parId.get(f.noeud)?.genre ?? 'activite')).map((f) => (places.get(f.noeud)?.x ?? 0) + 8 + LIBELLE_DU_MESSAGE - (largeur - 12)));
    return {
      noeuds: [...places.values()],
      notes,
      documents,
      cadres: cadres.map(avecBarres),
      arcs: arcs.map(avecBarre),
      couloirs,
      piscines,
      flux,
      largeur: largeur + debord,
      hauteur: y + MESURES.marge,
    };
  };
  return { arcs, finir };
};

export const estUnLosange = (noeud: Noeud): boolean => estLosange(noeud);

/** Ce qu'on cherche sans cesse dans un graphe, qui ne change plus une fois projeté : rangé une fois. */
interface Repertoire {
  readonly noeuds: ReadonlySet<string>;
  /** Les flèches qui partent de chaque symbole. */
  readonly departs: ReadonlyMap<string, readonly Arc[]>;
  /** Les événements posés sur le bord de chaque activité ou cadre. */
  readonly bords: ReadonlyMap<string, readonly Noeud[]>;
}
const repertoires = new WeakMap<GrapheDeFlux, Repertoire>();
const repertoireDe = (graphe: GrapheDeFlux): Repertoire => {
  const connu = repertoires.get(graphe);
  if (connu) return connu;
  const departs = new Map<string, Arc[]>();
  for (const a of graphe.arcs) departs.set(a.de, [...(departs.get(a.de) ?? []), a]);
  const bords = new Map<string, Noeud[]>();
  for (const n of graphe.noeuds) if (n.accroche !== undefined) bords.set(n.accroche, [...(bords.get(n.accroche) ?? []), n]);
  const repertoire = { noeuds: new Set(graphe.noeuds.map((n) => n.id)), departs, bords };
  repertoires.set(graphe, repertoire);
  return repertoire;
};

const QUESTION = (n: Noeud): boolean => n.genre === 'aiguillage' || n.genre === 'ouverture-inclusive' || n.genre === 'controle-reprise';
const DANS_LA_BOITE = new Set<GenreDeNoeud>(['activite', 'activite-ecran', 'activite-manuelle', 'activite-logicielle', 'activite-reglee', 'activite-envoi', 'activite-reception', 'appel', 'sous-processus', 'debut-du-sous-processus', 'fin-du-sous-processus', ...GENRES_DE_MOMENT]);

/** Un événement nommé, que l'export écrit sous son cercle ; le début d'un « à tout moment » aussi, que l'atelier laisse au cadre. */
export const nommeDessous = (n: Noeud): boolean =>
  !!n.libelle.trim() && !estLosange(n) && (!DANS_LA_BOITE.has(n.genre) || estUnMoment(n.genre));

/** Signes par ligne, et lignes, de la question écrite à côté de la flèche qui descend : elle s'arrête avant la colonne suivante. */
const QUESTION_A_COTE = { signes: 14, lignes: 3 } as const;

/**
 * Où s'écrit la question d'un losange, par rapport à son centre : du côté, dessus ou dessous, où aucun chemin ne part. Si
 * des chemins partent des deux, elle se met sous lui, à droite de la flèche qui descend, qui ne la traverse pas. `dy` est
 * la ligne de base de sa première ligne ; `aCote`, le texte commence à `dx` au lieu d'y être centré.
 */
export const placeDeLaQuestion = (graphe: GrapheDeFlux, id: string, libelle: string, place: NoeudPlace, arcs: readonly Pick<ArcTrace, 'id' | 'points'>[]): { dx: number; dy: number; pas: number; aCote: boolean; auDessus: boolean; lignes: string[] } => {
  const siens = new Set(repertoireDe(graphe).departs.get(id)?.map((a) => a.id));
  const departs = arcs.filter((t) => siens.has(t.id)).map((t) => t.points[1]?.[1] ?? place.y);
  const monte = departs.some((y) => y < place.y);
  if (monte && departs.some((y) => y > place.y)) return { dx: 8, dy: place.demiHauteur + 6, pas: 13, aCote: true, auDessus: false, lignes: couper(libelle, QUESTION_A_COTE.signes, QUESTION_A_COTE.lignes) };
  const lignes = couper(libelle, 24, 2);
  return { dx: 0, dy: monte ? place.demiHauteur + 14 : -place.demiHauteur - 10 - (lignes.length - 1) * 14, pas: monte ? 13 : 14, aCote: false, auDessus: !monte, lignes };
};

/** La boîte de cette question, là où `placeDeLaQuestion` l'écrit. */
const boiteDeLaQuestion = (graphe: GrapheDeFlux, n: Noeud, place: NoeudPlace, arcs: readonly Pick<ArcTrace, 'id' | 'points'>[]): Boite => {
  const { dx, dy, pas, aCote, lignes } = placeDeLaQuestion(graphe, n.id, n.libelle, place, arcs);
  const l = Math.max(...lignes.map((x) => largeurDuTexte(x, 11.5)));
  const gauche = place.x + dx - (aCote ? 0 : l / 2);
  return { gauche, haut: place.y + dy - 11, droite: gauche + l, bas: place.y + dy + pas * (lignes.length - 1) + 4 };
};

/**
 * La place des libellés que le schéma écrit hors des symboles : la question d'un losange, le nom d'un événement, d'un
 * imprévu, d'une enveloppe, la réponse portée par une flèche, le nom d'un cadre. Même coupe et même côté que le schéma,
 * une largeur par signe prudente : une note qui évite ces boîtes ne recouvre aucun texte. `de` nomme le symbole, la
 * flèche ou le cadre qui porte le libellé.
 */
export const libellesDuSchema = (
  graphe: GrapheDeFlux,
  d: Pick<Disposition, 'noeuds' | 'arcs' | 'flux' | 'cadres'>,
): { readonly boite: Boite; readonly de: string }[] => {
  const arcDe = new Map(graphe.arcs.map((a) => [a.id, a]));
  const placeDe = new Map(d.noeuds.map((p) => [p.id, p]));
  const traceDe = new Map(d.arcs.map((t) => [t.id, t]));
  const { departs, bords } = repertoireDe(graphe);
  const tracesDe = (ids: readonly string[]): ArcTrace[] => ids.flatMap((id) => departs.get(id) ?? []).flatMap((a) => traceDe.get(a.id) ?? []);
  const sortie: { boite: Boite; de: string }[] = [];
  for (const n of graphe.noeuds) {
    const place = placeDe.get(n.id);
    if (!place || DANS_LA_BOITE.has(n.genre) || !n.libelle.trim()) continue;
    const bord = n.accroche !== undefined;
    const relie = n.partenaire !== undefined && d.flux.some((f) => f.noeud === n.id);
    if (bord) {
      const voisins = (bords.get(n.accroche ?? '') ?? []).map((b) => b.id);
      const boite = boiteDuLibelleDuBord(graphe, n, place, { noeuds: voisins.flatMap((id) => placeDe.get(id) ?? []), arcs: tracesDe(voisins) });
      if (boite) sortie.push({ boite, de: n.id });
      continue;
    }
    if (relie) {
      // Sous l'enveloppe, à droite de son flux.
      const lignes = couper(n.libelle, SIGNES_DU_MESSAGE, 3);
      const l = Math.max(...lignes.map((x) => largeurDuTexte(x, 11)));
      const premiere = place.y + place.demiHauteur + 13;
      sortie.push({ boite: { gauche: place.x + 8, haut: premiere - 11, droite: place.x + 8 + l, bas: premiere + 13 * (lignes.length - 1) + 4 }, de: n.id });
      continue;
    }
    if (QUESTION(n)) {
      sortie.push({ boite: boiteDeLaQuestion(graphe, n, place, tracesDe([n.id])), de: n.id });
      continue;
    }
    const lignes = couper(n.libelle, 20, 2);
    const l = Math.max(...lignes.map((x) => largeurDuTexte(x, 11.5)));
    const premiere = place.y + place.demiHauteur + 17;
    sortie.push({ boite: { gauche: place.x - l / 2, haut: premiere - 11, droite: place.x + l / 2, bas: premiere + 14 * (lignes.length - 1) + 4 }, de: n.id });
  }
  for (const t of d.arcs) {
    const libelle = arcDe.get(t.id)?.libelle.trim();
    if (!libelle) continue;
    const ligne = ligneDuLibelle(libelle, t.signes);
    const l = largeurDuTexte(ligne, 11.5, true);
    sortie.push({ boite: { gauche: t.avant ? t.ancre[0] - l : t.ancre[0], haut: t.ancre[1] - 11, droite: t.avant ? t.ancre[0] : t.ancre[0] + l, bas: t.ancre[1] + 4 }, de: t.id });
  }
  for (const c of d.cadres) {
    const sp = graphe.sousProcessus.find((s) => s.id === c.id);
    const nom = `${sp?.aToutMoment ? 'À tout moment : ' : ''}${sp?.libelle.trim() || 'à décrire'}`;
    const ligne = couper(nom, Math.max(8, Math.floor((c.largeur - 24) / 6.5)), 1)[0] ?? '';
    sortie.push({ boite: { gauche: c.x + 12, haut: c.y + 5, droite: c.x + 12 + largeurDuTexte(ligne, 11.5, true), bas: c.y + 21 }, de: c.id });
  }
  return sortie;
};

/**
 * Le côté où s'écrit le libellé d'un événement de bordure, contre la verticale de son chemin : à droite pour le
 * premier, posé le plus à droite ; à gauche pour l'autre, sans quoi il couperait la verticale du premier. Sur le
 * cadre d'un sous-processus déplié, toujours à gauche : son chemin file vers la droite, juste sous lui.
 */
/**
 * Où s'écrit le libellé d'un événement de bordure, par rapport à son centre : `dy` est la ligne de base de sa première
 * ligne. D'ordinaire sous lui, à côté de la verticale de son chemin : à droite pour le premier bord, à gauche pour le
 * dernier. Un bord qui a des voisins des deux côtés l'écrirait sur l'un d'eux : son libellé se pose sur son chemin, à
 * droite de sa verticale, juste au-dessus du tronçon où il tourne, comme celui d'une branche. Là, aucune verticale
 * voisine ne passe : celles de droite ont tourné plus haut, celles de gauche descendent à gauche.
 */
export const placeDuLibelleDuBord = (graphe: GrapheDeFlux, n: Noeud, place: NoeudPlace, d: Pick<Disposition, 'noeuds' | 'arcs'>): { dx: number; dy: number; aGauche: boolean; lignes: string[] } => {
  const lignes = couper(n.libelle, 12, 3);
  const { noeuds, departs: departsDe, bords } = repertoireDe(graphe);
  const surUneBoite = n.accroche !== undefined && noeuds.has(n.accroche);
  const deCetteBoite = bords.get(n.accroche ?? '') ?? [];
  const voisins = deCetteBoite.filter((b) => b.id !== n.id).map((b) => d.noeuds.find((p) => p.id === b.id)?.x ?? place.x);
  const aDroite = voisins.some((x) => x > place.x);
  const auMilieu = surUneBoite && aDroite && voisins.some((x) => x < place.x);
  const sortie = auMilieu ? departsDe.get(n.id)?.[0] : undefined;
  const tournant = sortie ? d.arcs.find((t) => t.id === sortie.id)?.points[1] : undefined;
  if (tournant && tournant[1] > place.y + place.demiHauteur) return { dx: 8, dy: tournant[1] - place.y - 8 - 13 * (lignes.length - 1), aGauche: false, lignes };
  // Sur une boîte, à droite pour le plus à droite, à gauche pour le plus à gauche ; sur un cadre déplié, toujours à gauche.
  const aGauche = !surUneBoite || aDroite;
  // Un message relié à son partenaire écrit le sien plus loin quand il est à gauche : son flux descend entre le cercle et le texte.
  const ecart = aGauche && n.partenaire !== undefined && estUnMessageDeBord(n.genre) ? FLUX_DU_BORD + 6 : 8;
  const dx = aGauche ? -ecart : ecart;
  const dy = place.demiHauteur + 13;
  if (!surUneBoite) return { dx, dy, aGauche, lignes };
  // Un chemin qui ne peut pas descendre tout droit file d'abord juste sous les cercles : le libellé qu'il barrerait se pose sous
  // lui. Quand plusieurs remontent vers un couloir plus haut, empilés, il peut encore en rester un.
  const l = Math.max(...lignes.map((x) => largeurDuTexte(x, 11)));
  const [gauche, droite] = aGauche ? [place.x + dx - l, place.x + dx] : [place.x + dx, place.x + dx + l];
  const [haut, bas] = [place.y + dy - 11, place.y + dy + 13 * (lignes.length - 1) + 4];
  const departs = new Set(deCetteBoite.flatMap((b) => departsDe.get(b.id) ?? []).map((x) => x.id));
  const troncons = d.arcs.filter((t) => departs.has(t.id)).flatMap((t) => t.points.slice(1).map((q, i) => [t.points[i]!, q] as const));
  const barres = troncons
    .filter(([p, q]) => p[1] === q[1] && p[1] > haut && p[1] < bas && Math.min(p[0], q[0]) < droite && Math.max(p[0], q[0]) > gauche)
    .map(([p]) => p[1]);
  const pose = { dx, dy: barres.length ? Math.max(...barres) - place.y + 15 : dy, aGauche, lignes };
  if (aGauche) return pose;
  // Le chemin d'un voisin descend parfois entre deux colonnes, en travers du libellé de droite : il se serre alors contre
  // le sien, sur des lignes plus courtes, pourvu qu'aucun mot ne s'y perde.
  const [debut, fond] = [place.y + pose.dy - 11, place.y + pose.dy + 30];
  const verticales = troncons.filter(([p, q]) => p[0] === q[0] && p[0] > place.x && p[0] < droite && Math.min(p[1], q[1]) < fond && Math.max(p[1], q[1]) > debut).map(([p]) => p[0]);
  if (!verticales.length) return pose;
  const libre = Math.min(...verticales) - (place.x + PRES_DU_CHEMIN);
  const entier = lignes.join('');
  for (let signes = 12; signes >= 4; signes--) {
    const serrees = couper(n.libelle, signes, 3);
    if (Math.max(...serrees.map((x) => largeurDuTexte(x, 11))) <= libre && serrees.join('').replace(/\s/g, '') === entier.replace(/\s/g, '')) return { ...pose, dx: PRES_DU_CHEMIN, lignes: serrees };
  }
  return pose;
};

/** La place du libellé d'un événement de bordure, voir `placeDuLibelleDuBord`. Nulle s'il n'en a pas. */
const boiteDuLibelleDuBord = (graphe: GrapheDeFlux, n: Noeud, place: NoeudPlace, d: Pick<Disposition, 'noeuds' | 'arcs'>): Boite | null => {
  if (!n.libelle.trim()) return null;
  const { dx, dy, aGauche, lignes } = placeDuLibelleDuBord(graphe, n, place, d);
  const l = Math.max(...lignes.map((x) => largeurDuTexte(x, 11)));
  const [x, premiere] = [place.x + dx, place.y + dy];
  return { gauche: aGauche ? x - l : x, haut: premiere - 11, droite: aGauche ? x : x + l, bas: premiere + 13 * (lignes.length - 1) + 4 };
};
