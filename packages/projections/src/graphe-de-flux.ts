/**
 * Projection : récit → graphe de flux.
 * Le graphe dit quels éléments existent et dans quel ordre on les traverse.
 * Il ne dit rien de leur position : la géométrie est une autre projection.
 *
 * Chaque nœud et chaque arc garde son `origine`, l'élément du récit dont il
 * vient. C'est ce lien qui permet d'expliquer le diagramme à son lecteur.
 */

import { autresReponses, estUnRenvoi, examinerLesRenvois, toutesLesEtapes, type ATOutMoment, type EvenementATOutMoment, type NatureDAttente, arreteOuPas, dansLOrdreDuCadre, escaladeArrete, type Escalade, estUnEchange, interrompt, rendLaMain, type Activite, type Appel, type Imprevu, type CheminDeDecision, type Course, type Inclusive, type Etape, type Executant, type Fin, type Id, type Issue, type NatureDImprevu, type Processus, type Repetition, type Reprise, type SensDuDocument, type SousProcessus } from '@atelier/domaine';
import { couperSansDeborder } from './texte';

export type GenreDeNoeud =
  | 'debut'
  /** Le processus commence à une date, ou selon un rythme. L'événement de début minuterie de BPMN. */
  | 'debut-echeance'
  /** Le processus commence quand un message arrive. L'événement de début message de BPMN. */
  | 'debut-message'
  /** Le processus commence dès qu'une condition devient vraie. L'événement de début conditionnel de BPMN. */
  | 'debut-condition'
  | 'fin'
  /** Le processus s'achève en envoyant un message. L'événement de fin message de BPMN, enveloppe pleine. */
  | 'fin-message'
  /**
   * Le processus s'arrête, et tout ce qui est encore en cours s'arrête avec lui : les autres branches, ce qui se
   * traitait à côté. L'événement de fin « terminate » de BPMN, cercle épais à disque plein.
   */
  | 'fin-arret'
  /**
   * Dans un sous-processus : ce chemin le fait échouer. Tout ce qui y est en cours s'arrête, et le bord du sous-processus
   * rattrape l'échec. L'événement de fin erreur de BPMN, cercle épais marqué d'un éclair.
   */
  | 'fin-erreur'
  /**
   * Dans un sous-processus que son bord dit d'arrêter quand un problème remonte : une étape le fait remonter, et son chemin
   * s'achève là. Tout ce qui y est en cours s'arrête. L'événement de fin escalade de BPMN, cercle épais, pointe pleine.
   */
  | 'fin-escalade'
  | 'activite'
  /** Une personne la fait dans un logiciel : la tâche utilisateur de BPMN. */
  | 'activite-ecran'
  /** Une personne la fait sans aucun logiciel : la tâche manuelle de BPMN. */
  | 'activite-manuelle'
  /** Une activité qu'un logiciel fait seul : la tâche de service de BPMN. */
  | 'activite-logicielle'
  /** Une règle écrite donne le résultat : la tâche de règle métier de BPMN. */
  | 'activite-reglee'
  | 'activite-envoi'
  | 'activite-reception'
  | 'appel'
  | 'attente-echeance'
  | 'attente-message'
  /** On attend qu'une condition soit vraie, sans que personne ne l'annonce. L'événement conditionnel intermédiaire de BPMN. */
  | 'attente-condition'
  /** Un message part vers l'extérieur, sans attendre de réponse. L'événement intermédiaire de message émis de BPMN. */
  | 'envoi-message'
  /** Une étape clé est franchie : rien ne se fait, l'état atteint est nommé. L'événement intermédiaire simple de BPMN. */
  | 'jalon'
  /**
   * Dans un sous-processus : on fait remonter un problème à qui en répond, et l'on continue.
   * L'événement intermédiaire d'escalade émis de BPMN.
   */
  | 'escalade'
  | 'aiguillage'
  | 'jonction-aiguillage'
  /** On attend plusieurs événements ; le premier arrivé choisit le chemin. La passerelle basée sur les événements de BPMN. */
  | 'ouverture-evenements'
  | 'ouverture-parallele'
  | 'jonction-parallele'
  /**
   * Selon le cas, on suit un chemin, plusieurs ou tous, chacun sous sa condition. La passerelle inclusive de BPMN,
   * losange marqué d'un rond. Sa jonction n'attend que les chemins pris.
   */
  | 'ouverture-inclusive'
  | 'jonction-inclusive'
  /** Entrée d'une reprise : on y passe la première fois, on y revient après chaque correction. */
  | 'fusion-reprise'
  /** Contrôle d'une reprise : la question qui fait sortir ou recommencer. */
  | 'controle-reprise'
  /** Posée sur le bord d'une activité : le temps a passé sans qu'elle soit faite. La minuterie de bordure de BPMN. */
  | 'bordure-delai'
  /** Posée sur le bord d'une activité, ou d'un sous-processus : elle a échoué. L'erreur de bordure de BPMN. */
  | 'bordure-erreur'
  /**
   * Posée sur le bord d'une activité, en pointillés : le temps a passé, on relance sans rien abandonner.
   * La minuterie de bordure non interruptive de BPMN. Son chemin part à côté et s'achève sur sa propre fin.
   */
  | 'bordure-relance'
  /**
   * Posée sur le bord d'un sous-processus, en pointillés : une de ses étapes a fait remonter un problème. L'escalade
   * de bordure non interruptive de BPMN. Son chemin part à côté, hors du cadre, et s'achève sur sa propre fin.
   */
  | 'bordure-escalade'
  /**
   * La même, en trait plein : le problème qui remonte arrête le sous-processus. L'escalade de bordure interruptive de BPMN.
   * Son chemin reprend la suite, ou s'arrête sur une issue.
   */
  | 'bordure-escalade-arret'
  /**
   * Posée sur le bord d'une activité : un message arrive pendant le travail, qui l'arrête. Le message de bordure
   * interruptif de BPMN, l'enveloppe vide dans un double cercle plein.
   */
  | 'bordure-message'
  /**
   * Posée sur le bord d'une activité, en pointillés : un message arrive, qu'on traite sans arrêter le travail. Le
   * message de bordure non interruptif de BPMN. Son chemin part à côté et s'achève sur sa propre fin.
   */
  | 'bordure-message-a-cote'
  /**
   * Posée sur le bord d'une activité : une condition devient vraie pendant le travail, et l'arrête. L'événement
   * conditionnel de bordure de BPMN, la feuille lignée dans un double cercle plein.
   */
  | 'bordure-condition'
  /** La même en pointillés : on s'en occupe à côté, le travail continue. Non interruptive, son chemin a sa propre fin. */
  | 'bordure-condition-a-cote'
  /** Un sous-processus replié : une seule boîte marquée « + », son contenu caché. */
  | 'sous-processus'
  /** Dans le cadre d'un sous-processus déplié : là où son contenu commence. Un événement de début sans déclencheur. */
  | 'debut-du-sous-processus'
  /** Dans le cadre d'un sous-processus déplié : là où son contenu s'achève, avant que le processus reprenne. */
  | 'fin-du-sous-processus'
  | GenreDeMoment;

/**
 * Dans un cadre pointé, hors de la suite : ce qui peut arriver à tout moment du processus. L'événement de début d'un
 * sous-processus d'événement de BPMN. Cercle plein, il arrête tout ; en pointillés (`-a-cote`), on traite à côté.
 */
export type GenreDeMoment = `moment-${NatureDAttente}` | `moment-${NatureDAttente}-a-cote`;

/** Une valeur pour chacun des six symboles de ce qui peut arriver à tout moment. */
export const pourChaqueMoment = <T>(valeur: (nature: NatureDAttente, aCote: boolean) => T): Record<GenreDeMoment, T> => ({
  'moment-message': valeur('message', false),
  'moment-echeance': valeur('echeance', false),
  'moment-condition': valeur('condition', false),
  'moment-message-a-cote': valeur('message', true),
  'moment-echeance-a-cote': valeur('echeance', true),
  'moment-condition-a-cote': valeur('condition', true),
});

export const GENRES_DE_MOMENT = Object.keys(pourChaqueMoment(() => null)) as readonly GenreDeMoment[];
export const estUnMoment = (genre: GenreDeNoeud): genre is GenreDeMoment => genre.startsWith('moment-');
/** Ce moment laisse le processus continuer : son cercle est en pointillés. */
export const estUnMomentACote = (genre: GenreDeNoeud): boolean => estUnMoment(genre) && genre.endsWith('-a-cote');
export const genreDuMoment = ({ nature, sansInterrompre }: Pick<EvenementATOutMoment, 'nature' | 'sansInterrompre'>): GenreDeMoment => (sansInterrompre ? `moment-${nature}-a-cote` : `moment-${nature}`);
/** Le cercle par où commence le contenu d'un cadre : il porte le nom du cadre, et le représente pour qui le choisit. */
export const ouvreUnCadre = (genre: GenreDeNoeud): boolean => genre === 'debut-du-sous-processus' || estUnMoment(genre);

/** Le symbole posé sur le bord d'une activité, selon ce qui peut lui arriver. */
const GENRE_DU_BORD: Record<NatureDImprevu, GenreDeNoeud> = {
  delai: 'bordure-delai',
  echec: 'bordure-erreur',
  relance: 'bordure-relance',
  escalade: 'bordure-escalade',
  message: 'bordure-message',
  condition: 'bordure-condition',
};
export const genreDuBord = (imprevu: Pick<Imprevu, 'nature' | 'sansInterrompre' | 'arrete'>): GenreDeNoeud =>
  arreteOuPas(imprevu.nature) && imprevu.sansInterrompre
    ? `bordure-${imprevu.nature}-a-cote`
    : imprevu.nature === 'escalade' && interrompt(imprevu)
      ? 'bordure-escalade-arret'
      : GENRE_DU_BORD[imprevu.nature];
/** L'étape qui fait remonter un problème : la dernière de son chemin, si le sous-processus qui l'entoure s'arrête alors. */
export const genreDeLEscalade = (finit: boolean): 'escalade' | 'fin-escalade' => (finit ? 'fin-escalade' : 'escalade');

/**
 * Le message qu'envoie un partenaire se pose en dernier, le plus à gauche des bords : son flux descend sur sa gauche, là où
 * aucun autre chemin de secours ne passe sous lui.
 */
const reliesEnDernier = (imprevus: readonly Imprevu[]): Imprevu[] => {
  const relie = (i: Imprevu): number => Number(i.nature === 'message' && Boolean(i.partenaire?.trim()));
  return [...imprevus].sort((a, b) => relie(a) - relie(b));
};

/** Ce que dit la fin d'un chemin parti à côté : elle n'arrête que lui. */
const marqueDeSaFin = (nature: NatureDImprevu): Pick<Noeud, 'finDeRelance' | 'finDEscalade' | 'finDuMessage' | 'finDeCondition'> =>
  nature === 'escalade' ? { finDEscalade: true } : nature === 'message' ? { finDuMessage: true } : nature === 'condition' ? { finDeCondition: true } : { finDeRelance: true };

/** Un cercle de fin, qu'il envoie un message ou non. */
/** Un message qui part vers un partenaire (enveloppe pleine), et non qui en arrive (enveloppe vide). */
export const estUnMessageEmis = (genre: GenreDeNoeud): boolean => genre === 'envoi-message' || genre === 'fin-message' || genre === 'activite-envoi';

/** Les partenaires du schéma, chacun une fois, dans l'ordre où le récit les rencontre : une piscine chacun. */
export const partenairesDe = (graphe: GrapheDeFlux): string[] => [
  ...new Set(graphe.noeuds.flatMap((n) => (n.partenaire === undefined ? [] : [n.partenaire]))),
];

/** Le partenaire d'un nœud de message : seulement s'il est nommé et que le nœud est bien un message. */
const partenaireSi = (message: boolean, partenaire: string | undefined): { partenaire?: string } =>
  message && partenaire?.trim() ? { partenaire: partenaire.trim() } : {};

export const estUneFin = (genre: GenreDeNoeud): boolean => genre === 'fin' || genre === 'fin-message' || genre === 'fin-arret' || genre === 'fin-erreur' || genre === 'fin-escalade';

/** Le cercle d'une issue nommée : une fin ordinaire, une fin qui arrête tout, ou l'échec du sous-processus. */
const genreDeLaFin = (fin: Fin): GenreDeNoeud => (fin.arreteTout ? 'fin-arret' : fin.echec ? 'fin-erreur' : 'fin');

/** Un cercle de début, quel que soit ce qui le déclenche. */
export const estUnDebut = (genre: GenreDeNoeud): boolean => genre === 'debut' || genre === 'debut-echeance' || genre === 'debut-message' || genre === 'debut-condition';

/** Un symbole de bord en pointillés : il n'interrompt rien, son chemin part à côté et s'achève sur sa propre fin. */
export const estUnBordACote = (genre: GenreDeNoeud): boolean =>
  genre === 'bordure-relance' || genre === 'bordure-escalade' || genre === 'bordure-message-a-cote' || genre === 'bordure-condition-a-cote';

/** Un symbole posé sur le bord d'une activité. */
export const estUnGenreDeBord = (genre: GenreDeNoeud): boolean =>
  genre === 'bordure-delai' || genre === 'bordure-erreur' || genre === 'bordure-message' || genre === 'bordure-condition' || genre === 'bordure-escalade-arret' || estUnBordACote(genre);

/** Un message posé sur le bord d'une activité, qu'il arrête le travail ou non. */
export const estUnMessageDeBord = (genre: GenreDeNoeud): boolean => genre === 'bordure-message' || genre === 'bordure-message-a-cote';

/**
 * Un événement de bordure qui part à côté de la boîte qui le porte, pendant qu'elle attend son jeton : une relance, un
 * message ou une condition traités sans arrêter le travail, ou
 * l'escalade d'un sous-processus replié, dont on ne voit pas les étapes. Celle d'un sous-processus déplié, elle, part
 * quand une de ses étapes fait remonter le problème : voir `rattrapageDe`. Sa relance, un message ou une condition traités à côté, tant
 * qu'il est en cours : voir `cadreGuette`.
 */
export const partACote = (graphe: GrapheDeFlux, noeud: Noeud): boolean =>
  estUnBordACote(noeud.genre) && graphe.noeuds.some((n) => n.id === noeud.accroche);

/** Le nœud est-il dessiné dans ce cadre, directement ou dans un cadre emboîté ? */
export const dansLeCadre = (graphe: GrapheDeFlux, noeud: Noeud, cadre: Id): boolean => {
  for (let d = noeud.dans; d !== undefined; d = graphe.sousProcessus.find((sp) => sp.id === d)?.dans) if (d === cadre) return true;
  return false;
};

/** Les flèches de l'intérieur d'un sous-processus déplié, et ce qui y retient un jeton. */
export interface InterieurDuCadre {
  /** Tout ce qui est dessiné dedans, cadres emboîtés compris. */
  readonly dedans: ReadonlySet<Id>;
  readonly fleches: readonly Arc[];
  /**
   * Les flèches et les gardes où un jeton dit que le sous-processus est encore en cours. N'en sont pas les chemins partis
   * à côté, d'une relance posée sur une de ses étapes : ils peuvent durer plus que lui.
   */
  readonly enCours: ReadonlySet<Id>;
}

export const interieurDuCadre = (graphe: GrapheDeFlux, cadre: Id): InterieurDuCadre => {
  const membres = graphe.noeuds.filter((n) => dansLeCadre(graphe, n, cadre));
  const dedans = new Set(membres.map((n) => n.id));
  const fleches = graphe.arcs.filter((a) => dedans.has(a.de) && dedans.has(a.vers));
  // Tout ce qu'on atteint depuis un bord qui n'interrompt pas est à côté, les bords des étapes de ce chemin compris.
  const aCote = new Set(membres.filter((n) => estUnBordACote(n.genre)).map((n) => n.id));
  const bords = new Set(aCote);
  for (const id of aCote) {
    for (const a of fleches) if (a.de === id) aCote.add(a.vers);
    const entre = membres.find((n) => n.id === id);
    const porteur = entre?.genre === 'debut-du-sous-processus' ? entre.dans : id;
    for (const n of membres) if (n.accroche === porteur) aCote.add(n.id);
  }
  // Une relance partie garde le jeton de son activité : celui-là est bien en cours, si l'activité n'est pas à côté.
  const gardes = membres.filter((n) => bords.has(n.id) && n.accroche !== undefined && dedans.has(n.accroche) && !aCote.has(n.accroche));
  return { dedans, fleches, enCours: new Set([...fleches.filter((a) => !aCote.has(a.de)).map((a) => a.id), ...gardes.map((n) => n.id)]) };
};

/** Les bords d'un cadre qu'une de ses étapes lance, et qui ne guettent donc rien. */
const SE_FAIT_LANCER: ReadonlySet<GenreDeNoeud> = new Set(['bordure-escalade', 'bordure-escalade-arret', 'bordure-erreur']);

/**
 * Le sous-processus déplié que guette cet événement : une minuterie, un message ou une condition posé sur son cadre, et non sur une boîte.
 * Il peut survenir tant qu'un jeton est en cours dedans, quand celui d'une activité ne guette que le jeton qui attend devant
 * elle. L'escalade et l'erreur, elles, ne guettent rien : une étape du cadre les lance, voir `rattrapageDe`.
 */
export const cadreGuette = (graphe: GrapheDeFlux, noeud: Noeud): Id | undefined =>
  estUnGenreDeBord(noeud.genre) && !SE_FAIT_LANCER.has(noeud.genre) && graphe.sousProcessus.some((sp) => sp.id === noeud.accroche) ? noeud.accroche : undefined;

/**
 * Le bord qui rattrape ce que lance cette étape : l'escalade de bordure du cadre qui l'entoure, pour un problème qu'elle
 * fait remonter, qu'il arrête le cadre ou non ; l'erreur de bordure de ce cadre, pour une fin qui le fait échouer. Aucun, si le cadre ne le prévoit pas.
 */
export const rattrapageDe = (graphe: GrapheDeFlux, noeud: Noeud): Noeud | undefined => {
  const attendu = noeud.genre === 'escalade' ? 'bordure-escalade' : noeud.genre === 'fin-escalade' ? 'bordure-escalade-arret' : noeud.genre === 'fin-erreur' ? 'bordure-erreur' : undefined;
  return attendu && noeud.dans !== undefined ? graphe.noeuds.find((n) => n.genre === attendu && n.accroche === noeud.dans) : undefined;
};

/**
 * Ce qu'une passerelle inclusive peut prendre : tout ensemble non vide de ses chemins. Les plus petits d'abord, chacun
 * dans l'ordre du récit : un seul chemin, puis deux, jusqu'à tous. Le chemin par défaut fait exception : il n'est suivi
 * que seul, quand aucune des autres conditions n'est vraie. Il vient en dernier.
 */
export const choixInclusifs = <T>(chemins: readonly T[], estParDefaut: (chemin: T) => boolean = () => false): T[][] => {
  const aCondition = chemins.filter((c) => !estParDefaut(c));
  const tous: T[][] = [];
  for (let masque = 1; masque < 1 << aCondition.length; masque += 1) tous.push(aCondition.filter((_, i) => masque & (1 << i)));
  return [...tous.sort((a, b) => a.length - b.length), ...chemins.filter(estParDefaut).map((c) => [c])];
};

/** Ce que retient l'ouverture inclusive pour sa jonction : elle a pris ce chemin. Une clé du marquage, après les flèches. */
export const marqueDuBrin = (cheminId: Id): string => `${cheminId}:pris`;

/** L'appel sur le bord duquel est posé cet événement : c'est l'échec du processus appelé qu'il rattrape, ou le temps qu'il prend. Aucun ailleurs. */
export const appelPorteur = (graphe: GrapheDeFlux, noeud: Noeud): Noeud | undefined =>
  noeud.accroche === undefined ? undefined : graphe.noeuds.find((n) => n.id === noeud.accroche && n.genre === 'appel');

/** D'où vient un élément du graphe dans le récit. */
export type Origine =
  | { readonly sorte: 'declencheur' }
  | { readonly sorte: 'resultat' }
  | { readonly sorte: 'etape'; readonly etapeId: Id }
  | { readonly sorte: 'chemin'; readonly cheminId: Id; readonly etapeId: Id; /** Rang du chemin dans son étape, dans l'ordre du récit. */ readonly rang: number };

export interface Noeud {
  readonly id: string;
  readonly genre: GenreDeNoeud;
  readonly libelle: string;
  /** L'acteur qui porte l'élément ; hérité de l'étape précédente si le récit ne le dit pas. */
  readonly acteur: string;
  readonly origine: Origine;
  /** Pour un appel : le processus appelé, nul s'il n'est pas choisi. */
  readonly processusId?: Id | null;
  /**
   * Pour un événement de bordure : l'activité sur le bord de laquelle il est posé, ou le sous-processus. Aucune flèche
   * n'y mène. Un sous-processus déplié n'a pas de nœud à son identifiant : l'événement se pose alors sur son cadre.
   */
  readonly accroche?: string;
  /**
   * Pour une activité, un appel, ou un sous-processus replié, refait pour chaque élément d'une liste : le marqueur multi-instance
   * de BPMN. Déplié, le sous-processus le porte sur son cadre.
   */
  readonly repetition?: Repetition;
  /** Pour la fin d'un chemin de relance : elle n'arrête que la relance, le reste du processus continue. */
  readonly finDeRelance?: true;
  /** Pour la fin du chemin d'une escalade : elle n'arrête que ce chemin, le sous-processus et le processus continuent. */
  readonly finDEscalade?: true;
  /** Pour la fin du chemin d'un message traité sans arrêter le travail : elle n'arrête que ce chemin. */
  readonly finDuMessage?: true;
  /** Pour la fin du chemin d'une condition dont on s'occupe sans arrêter le travail : elle n'arrête que ce chemin. */
  readonly finDeCondition?: true;
  /** Pour la fin de ce qui pouvait arriver à tout moment : le processus est fini avec elle (`arret`), ou continue sans elle (`a-cote`). */
  readonly finDuMoment?: 'arret' | 'a-cote';
  /** Pour une relance qui se répète : la minuterie à cycle, qui repart à chaque délai tant que le travail dure. */
  readonly cyclique?: true;
  /**
   * Pour un message : avec qui on l'échange, hors du processus. Le schéma dessine ce partenaire dans sa propre
   * piscine, et relie l'enveloppe à elle par un flux de message. Toujours nommé ; absent, le message n'a pas de piscine.
   */
  readonly partenaire?: string;
  /** Pour une jonction exclusive posée devant une étape que d'autres chemins rejoignent : son origine est cette étape. */
  readonly rencontre?: true;
  /** Pour ce qui est dessiné dans le cadre d'un sous-processus déplié : ce sous-processus, le plus proche s'ils s'emboîtent. */
  readonly dans?: Id;
}

/**
 * Un sous-processus déplié : un cadre, dans le couloir de son acteur, autour de tout ce qui le dit `dans`.
 * Les flèches du dehors arrivent sur son bord et en repartent ; dedans, tout va de son début à sa fin.
 */
export interface SousProcessusDeplie {
  readonly id: Id;
  readonly libelle: string;
  readonly acteur: string;
  /** Le sous-processus qui l'entoure, s'ils s'emboîtent. */
  readonly dans?: Id;
  /** Toutes ses étapes sont refaites pour chaque élément d'une liste : les trois barres, en bas de son cadre. */
  readonly repetition?: Repetition;
  /** Il attend un événement, hors de la suite des étapes : son cadre est en pointillés, et son libellé dit l'événement. */
  readonly aToutMoment?: true;
}

/** Pour le début ou la fin d'un sous-processus déplié : ce sur quoi son cadre est refait, s'il l'est. */
export const repetitionDuCadre = (graphe: Pick<GrapheDeFlux, 'sousProcessus'>, noeud: Pick<Noeud, 'genre' | 'dans'>): Repetition | undefined =>
  noeud.genre === 'debut-du-sous-processus' || noeud.genre === 'fin-du-sous-processus' ? graphe.sousProcessus.find((s) => s.id === noeud.dans)?.repetition : undefined;

/**
 * Un document qu'une activité lit ou produit : l'objet de données de BPMN. Ce n'est pas un nœud du flux : aucun jeton
 * n'y passe. Le schéma le pose au-dessus de son activité, relié par une association en pointillés.
 * De nature `base`, c'est l'entrepôt de données : le cylindre d'une base ou d'un registre.
 */
export interface DocumentDuGraphe {
  readonly id: Id;
  readonly nom: string;
  readonly sens: SensDuDocument;
  readonly nature?: 'base';
  /** Le nœud de l'activité qui le lit ou le produit. */
  readonly activite: string;
}

export interface Arc {
  readonly id: string;
  readonly de: string;
  readonly vers: string;
  readonly libelle: string;
  /** Renseignée quand l'arc est la réponse d'une décision. */
  readonly origine: Origine | null;
  /**
   * Pour une flèche qui arrive à une jonction inclusive : le chemin qu'elle referme. La jonction n'attend son jeton que
   * si l'ouverture a pris ce chemin.
   */
  readonly brin?: Id;
  /** La flèche du chemin par défaut, barrée d'un petit trait : on la suit quand aucune autre réponse ne convient. */
  readonly parDefaut?: true;
  /** Pour la dernière flèche d'un chemin qui rejoint une étape écrite ailleurs : ce chemin. Elle arrive à la jonction posée devant cette étape. */
  readonly renvoi?: Id;
}

export interface GrapheDeFlux {
  readonly noeuds: readonly Noeud[];
  readonly arcs: readonly Arc[];
  /** Les sous-processus dépliés, dans l'ordre du récit ; aucun si le récit n'en a pas. */
  readonly sousProcessus: readonly SousProcessusDeplie[];
  /** Les documents lus ou produits, activité par activité, dans l'ordre du récit. */
  readonly documents: readonly DocumentDuGraphe[];
  /** Les notes écrites sur les étapes, une annotation par étape qui en porte, dans l'ordre du récit. */
  readonly annotations: readonly AnnotationDuGraphe[];
}

/**
 * Les notes d'une étape : un seul crochet sur le schéma, une note par paragraphe. `cible` est l'identifiant de l'étape,
 * qui est celui de son symbole, ou celui du cadre d'un sous-processus déplié.
 */
export interface AnnotationDuGraphe {
  readonly id: string;
  readonly cible: Id;
  readonly notes: readonly { readonly id: Id; readonly texte: string }[];
}

/** Une sortie en attente : le prochain nœud s'y raccordera. */
/** La marque du chemin par défaut, portée de son chemin à la flèche qui l'ouvre. Absente : rien ne s'écrit. */
const parDefautSi = (de: { readonly parDefaut?: true }): { parDefaut?: true } => (de.parDefaut ? { parDefaut: true } : {});

interface Sortie {
  readonly de: string;
  readonly libelle: string;
  readonly origine: Origine | null;
  readonly brin?: Id;
  readonly parDefaut?: true;
}

interface Parcours {
  readonly sorties: readonly Sortie[];
  readonly acteur: string;
}

/** Le rectangle de chaque façon de faire : nu, marqué d'un personnage, d'une main, d'un engrenage ou d'une petite table. */
export const GENRE_DE_L_ACTIVITE = {
  personne: 'activite',
  ecran: 'activite-ecran',
  main: 'activite-manuelle',
  logiciel: 'activite-logicielle',
  regle: 'activite-reglee',
  envoi: 'activite-envoi',
  reception: 'activite-reception',
} as const satisfies Record<Executant, GenreDeNoeud>;

/** La jonction posée devant une étape que d'autres chemins rejoignent. */
const rencontreDe = (etapeId: Id): string => `${etapeId}:rencontre`;

class Constructeur {
  private readonly rejointes: ReadonlySet<Id>;
  /** `renvois` : par chemin, l'étape qu'il rejoint. Ceux que la bonne formation refuse n'y sont pas. */
  constructor(private readonly renvois: ReadonlyMap<Id, Id>) {
    this.rejointes = new Set(renvois.values());
  }

  readonly noeuds: Noeud[] = [];
  readonly arcs: Arc[] = [];
  readonly sousProcessus: SousProcessusDeplie[] = [];
  readonly documents: DocumentDuGraphe[] = [];
  readonly annotations: AnnotationDuGraphe[] = [];
  /** Les sous-processus dépliés en cours de construction, du plus extérieur au plus proche. */
  private readonly cadres: { readonly id: Id; readonly acteur: string; readonly escaladeFinit: boolean }[] = [];

  ajouter(noeud: Noeud, entrees: readonly Sortie[]): Sortie[] {
    const cadre = this.cadres.at(-1);
    this.noeuds.push(cadre && noeud.dans === undefined ? { ...noeud, dans: cadre.id } : noeud);
    this.relier(entrees, noeud.id);
    return [{ de: noeud.id, libelle: '', origine: null }];
  }

  /** Ce qui attend au bout d'un chemin qui ne reprend pas la suite : sa fin, ou l'étape qu'il rejoint. Un renvoi impossible s'arrête là, sans nom. */
  private auBout(chemin: { readonly id: Id }, issue: Issue, bout: Parcours, origine: Origine): void {
    if (!bout.sorties.length) return;
    const cible = this.renvois.get(chemin.id);
    if (estUnRenvoi(issue) && cible !== undefined) return this.relier(bout.sorties, rencontreDe(cible), chemin.id);
    const fin: Fin = estUnRenvoi(issue) ? { libelle: '' } : issue;
    this.ajouter({ id: `${chemin.id}:fin`, genre: genreDeLaFin(fin), libelle: fin.libelle, acteur: bout.acteur, origine }, bout.sorties);
  }

  /** Raccorde des sorties à un nœud déjà posé : c'est ainsi qu'une reprise revient en arrière. */
  relier(entrees: readonly Sortie[], vers: string, renvoi?: Id): void {
    for (const s of entrees)
      this.arcs.push({ id: `arc-${this.arcs.length}`, de: s.de, vers, libelle: s.libelle, origine: s.origine, ...(s.brin === undefined ? {} : { brin: s.brin }), ...parDefautSi(s), ...(renvoi === undefined ? {} : { renvoi }) });
  }

  private annoter(etape: Etape): void {
    if (etape.notes?.length) this.annotations.push({ id: `${etape.id}:note`, cible: etape.id, notes: etape.notes.map((n) => ({ id: n.id, texte: n.texte })) });
  }

  suite(etapes: readonly Etape[], depart: Parcours): Parcours {
    let { sorties, acteur } = depart;
    for (const etape of etapes) {
      this.annoter(etape);
      // Dans un sous-processus, tout est chez son acteur : les étapes n'y ont pas de « Qui ? » propre.
      const porteur = this.cadres.at(-1)?.acteur ?? ((etape.type === 'parallele' ? '' : etape.acteur.trim()) || acteur);
      if (this.rejointes.has(etape.id))
        sorties = this.ajouter({ id: rencontreDe(etape.id), genre: 'jonction-aiguillage', libelle: '', acteur: porteur, origine: { sorte: 'etape', etapeId: etape.id }, rencontre: true }, sorties);
      sorties = this.etape(etape, sorties, porteur);
      acteur = porteur;
    }
    return { sorties, acteur };
  }

  private etape(etape: Etape, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    switch (etape.type) {
      case 'activite':
        return this.activite(etape, entrees, acteur);
      case 'appel':
        return this.bordsDeLaBoite(
          etape,
          this.ajouter(
            { id: etape.id, genre: 'appel', libelle: '', acteur, origine, processusId: etape.processusId, ...(etape.repetition ? { repetition: etape.repetition } : {}) },
            entrees,
          ),
          acteur,
        );
      case 'attente':
        return this.ajouter(
          { id: etape.id, genre: `attente-${etape.nature}`, libelle: etape.libelle, acteur, origine, ...partenaireSi(etape.nature === 'message', etape.partenaire) },
          entrees,
        );
      case 'envoi':
        return this.ajouter({ id: etape.id, genre: 'envoi-message', libelle: etape.libelle, acteur, origine, ...partenaireSi(true, etape.partenaire) }, entrees);
      case 'jalon':
        return this.ajouter({ id: etape.id, genre: 'jalon', libelle: etape.libelle, acteur, origine }, entrees);
      case 'escalade':
        return this.escalade(etape, entrees, acteur);
      case 'decision':
        return this.decision(etape.id, etape.libelle, etape.chemins, entrees, acteur);
      case 'course':
        return this.course(etape, entrees, acteur);
      case 'parallele':
        return this.parallele(etape.id, etape.chemins, entrees, acteur);
      case 'inclusive':
        return this.inclusive(etape, entrees, acteur);
      case 'reprise':
        return this.reprise(etape, entrees, acteur);
      case 'sous-processus':
        return this.sousProcessusDe(etape, entrees, acteur);
    }
  }

  /** Un problème qui remonte : on continue, ou, si le sous-processus s'arrête alors, le chemin s'achève sur cette étape. */
  private escalade(etape: Escalade, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const finit = this.cadres.at(-1)?.escaladeFinit ?? false;
    const suite = this.ajouter({ id: etape.id, genre: genreDeLEscalade(finit), libelle: etape.libelle, acteur, origine: { sorte: 'etape', etapeId: etape.id } }, entrees);
    return finit ? [] : suite;
  }

  /**
   * Replié : une seule boîte, comme une activité. Déplié : un cadre, avec dedans un début, le contenu et une fin.
   * La flèche d'avant arrive au début, celle d'après part de la fin : la géométrie les arrête au bord du cadre,
   * et l'export BPMN les rattache au sous-processus lui-même.
   */
  private sousProcessusDe(etape: SousProcessus, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    const repetition = etape.repetition ? { repetition: etape.repetition } : {};
    if (etape.replie) {
      const fait = this.ajouter({ id: etape.id, genre: 'sous-processus', libelle: etape.libelle, acteur, origine, ...repetition }, entrees);
      // Replié, on ne voit pas son contenu ; s'il s'arrête toujours, la boîte n'a pas de sortie, comme le cadre déplié.
      return this.bordsDuCadre(etape, rendLaMain(etape) ? fait : [], acteur);
    }
    const contenu = etape.chemins[0];
    const duContenu: Origine = { sorte: 'chemin', cheminId: contenu?.id ?? '', etapeId: etape.id, rang: 0 };
    const entoure = this.cadres.at(-1)?.id;
    this.sousProcessus.push({ id: etape.id, libelle: etape.libelle, acteur, ...(entoure === undefined ? {} : { dans: entoure }), ...repetition });
    this.cadres.push({ id: etape.id, acteur, escaladeFinit: escaladeArrete(etape) });
    // Le début et la fin portent le nom du sous-processus, pour le dire ; le schéma l'écrit une fois, en titre du cadre.
    const debut = this.ajouter({ id: `${etape.id}:debut`, genre: 'debut-du-sous-processus', libelle: etape.libelle, acteur, origine }, entrees);
    const bout = this.suite(contenu?.etapes ?? [], { sorties: debut.map((s) => ({ ...s, origine: duContenu })), acteur });
    const fin = bout.sorties.length ? this.ajouter({ id: `${etape.id}:fin`, genre: 'fin-du-sous-processus', libelle: etape.libelle, acteur, origine }, bout.sorties) : [];
    this.cadres.pop();
    return this.bordsDuCadre(etape, fin, acteur);
  }

  /**
   * Ce qui peut arriver à tout moment : un cadre à part, qu'aucune flèche ne relie au reste. Son cercle de début dit ce
   * qu'on attend, et sa fin, sans nom, n'ouvre sur rien.
   */
  moment(moment: ATOutMoment, acteurHerite: string): void {
    const { nature, partenaire } = moment.evenement;
    const contenu = moment.chemins[0];
    const acteur = moment.acteur.trim() || acteurHerite;
    const origine: Origine = { sorte: 'etape', etapeId: moment.id };
    const duContenu: Origine = { sorte: 'chemin', cheminId: contenu?.id ?? '', etapeId: moment.id, rang: 0 };
    this.annoter(moment);
    this.sousProcessus.push({ id: moment.id, libelle: moment.libelle, acteur, aToutMoment: true });
    this.cadres.push({ id: moment.id, acteur, escaladeFinit: false });
    const debut = this.ajouter({ id: `${moment.id}:debut`, genre: genreDuMoment(moment.evenement), libelle: moment.libelle, acteur, origine, ...partenaireSi(nature === 'message', partenaire) }, []);
    const bout = this.suite(contenu?.etapes ?? [], { sorties: debut.map((s) => ({ ...s, origine: duContenu })), acteur });
    if (bout.sorties.length)
      this.ajouter({ id: `${moment.id}:fin`, genre: 'fin', libelle: '', acteur, origine, finDuMoment: moment.evenement.sansInterrompre ? 'a-cote' : 'arret' }, bout.sorties);
    this.cadres.pop();
  }

  /**
   * Ce que porte le bord d'un sous-processus, hors du cadre, dans l'ordre inverse du récit. Son échec et son délai
   * d'abord, posés le plus à droite : comme ceux d'une activité, ils l'interrompent, et leur chemin reprend la suite par une
   * jonction exclusive, ou s'arrête sur son issue. Puis la relance et l'escalade : elles n'interrompent rien, et leur chemin
   * part à côté et s'achève sur sa propre fin. Un message, une condition ou une escalade fait l'un ou l'autre. Les étapes de ces chemins ont leur propre « Qui ? », souvent celui à qui le
   * problème remonte.
   */
  private bordsDuCadre(etape: SousProcessus, sorties: readonly Sortie[], acteur: string): readonly Sortie[] {
    const ouvertes: Sortie[] = [...sorties];
    const ranges = reliesEnDernier(dansLOrdreDuCadre(etape.imprevus ?? []).reverse());
    const imprevus = ranges.map((imprevu) => [(etape.imprevus ?? []).indexOf(imprevu), imprevu] as const);
    for (const [i, imprevu] of imprevus) {
      const rang = etape.chemins.length + i;
      if (!interrompt(imprevu)) {
        this.aCote(etape.id, imprevu, rang, acteur, marqueDeSaFin(imprevu.nature));
        continue;
      }
      const { duChemin, bout } = this.bord(etape.id, imprevu, rang, acteur);
      if (imprevu.fin === null) ouvertes.push(...bout.sorties);
      else if (bout.sorties.length)
        this.ajouter({ id: `${imprevu.id}:fin`, genre: genreDeLaFin(imprevu.fin), libelle: imprevu.fin.libelle, acteur: bout.acteur, origine: duChemin }, bout.sorties);
    }
    if (ouvertes.length <= 1) return ouvertes;
    return this.ajouter({ id: `${etape.id}:jonction`, genre: 'jonction-aiguillage', libelle: '', acteur, origine: { sorte: 'etape', etapeId: etape.id } }, ouvertes);
  }

  /** Un événement posé sur le bord de `porteur`, et le chemin qui en part. Rend les sorties de ce chemin. */
  private bord(porteur: Id, imprevu: Imprevu, rang: number, acteur: string): { duChemin: Origine; bout: Parcours } {
    const duChemin: Origine = { sorte: 'chemin', cheminId: imprevu.id, etapeId: porteur, rang };
    // Le bord n'a pas de flèche entrante : il est porté par son activité, il en interrompt le travail, ou le double.
    const cyclique = imprevu.nature === 'relance' && imprevu.repete ? { cyclique: true as const } : {};
    const partenaire = partenaireSi(imprevu.nature === 'message', imprevu.partenaire);
    const bord = this.ajouter({ id: imprevu.id, genre: genreDuBord(imprevu), libelle: imprevu.libelle, acteur, origine: duChemin, accroche: porteur, ...cyclique, ...partenaire }, []);
    return { duChemin, bout: this.suite(imprevu.etapes, { sorties: bord.map((s) => ({ ...s, origine: duChemin })), acteur }) };
  }

  /** Un chemin qui part à côté, sans rien interrompre, et s'achève sur sa propre fin, sans nom. */
  private aCote(porteur: Id, imprevu: Imprevu, rang: number, acteur: string, marque: Pick<Noeud, 'finDeRelance' | 'finDEscalade' | 'finDuMessage' | 'finDeCondition'>): void {
    const { duChemin, bout } = this.bord(porteur, imprevu, rang, acteur);
    if (bout.sorties.length) this.ajouter({ id: `${imprevu.id}:fin`, genre: 'fin', libelle: '', acteur: bout.acteur, origine: duChemin, ...marque }, bout.sorties);
  }

  /** Une activité, les documents qu'elle manie, puis ce que prévoit son bord. */
  private activite(etape: Activite, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    const genre = GENRE_DE_L_ACTIVITE[etape.executant];
    const repetition = etape.repetition ? { repetition: etape.repetition } : {};
    const fait = this.ajouter({ id: etape.id, genre, libelle: etape.libelle, acteur, origine, ...repetition, ...partenaireSi(estUnEchange(etape), etape.partenaire) }, entrees);
    for (const d of etape.documents ?? []) this.documents.push({ id: d.id, nom: d.nom, sens: d.sens, ...(d.nature ? { nature: d.nature } : {}), activite: etape.id });
    return this.bordsDeLaBoite(etape, fait, acteur);
  }

  /**
   * Les imprévus d'une activité, ou ceux d'un appel, quand le processus qu'il lance échoue ou tarde : chacun est un événement
   * posé sur son bord, d'où part un chemin de secours. Ceux qui reprennent la suite la rejoignent après l'activité, par une jonction
   * exclusive : un seul des chemins est parcouru, l'activité ou le secours qui l'a interrompue.
   * Une relance n'interrompt rien : l'activité continue, et son chemin s'achève sur sa propre fin,
   * sans nom tant que le récit n'en dit pas plus. Le rejoindre ferait passer deux jetons dans la suite.
   */
  private bordsDeLaBoite(etape: Activite | Appel, fait: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    const imprevus = etape.imprevus ?? [];
    if (!imprevus.length) return fait;
    const ouvertes: Sortie[] = [...fait];
    for (const imprevu of reliesEnDernier(imprevus)) {
      const rang = imprevus.indexOf(imprevu);
      if (!interrompt(imprevu)) {
        this.aCote(etape.id, imprevu, rang, acteur, marqueDeSaFin(imprevu.nature));
        continue;
      }
      const { duChemin, bout } = this.bord(etape.id, imprevu, rang, acteur);
      if (imprevu.fin === null) ouvertes.push(...bout.sorties);
      else if (bout.sorties.length)
        this.ajouter({ id: `${imprevu.id}:fin`, genre: genreDeLaFin(imprevu.fin), libelle: imprevu.fin.libelle, acteur: bout.acteur, origine: duChemin }, bout.sorties);
    }
    if (ouvertes.length <= 1) return ouvertes;
    return this.ajouter({ id: `${etape.id}:jonction`, genre: 'jonction-aiguillage', libelle: '', acteur, origine }, ouvertes);
  }

  /**
   * Fusion, corps, contrôle. La réponse de sortie poursuit ; l'autre passe par les
   * corrections puis revient à la fusion, d'où l'on refait le corps. Les autres réponses sortent aussi de la boucle :
   * celles qui reprennent la suite y retrouvent la réponse de sortie par une jonction exclusive, comme après une décision.
   */
  private reprise(etape: Reprise, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    const [corps, correction] = etape.chemins;
    const fusion = `${etape.id}:fusion`;
    const entree = this.ajouter({ id: fusion, genre: 'fusion-reprise', libelle: '', acteur, origine }, entrees);
    const fait = this.suite(corps?.etapes ?? [], { sorties: entree, acteur });
    const controle = this.ajouter({ id: etape.id, genre: 'controle-reprise', libelle: etape.libelle, acteur, origine }, fait.sorties);
    const de = controle[0]?.de ?? etape.id;
    const retour: Origine = { sorte: 'chemin', cheminId: correction?.id ?? '', etapeId: etape.id, rang: 1 };
    const corrige = this.suite(correction?.etapes ?? [], { sorties: [{ de, libelle: etape.retour, origine: retour }], acteur });
    this.relier(corrige.sorties, fusion);
    // Un contrôle placé après un corps qui s'arrête toujours n'est jamais atteint : la bonne formation le dit.
    const ouvertes: Sortie[] = [{ de, libelle: etape.sortie, origine: { sorte: 'chemin', cheminId: corps?.id ?? '', etapeId: etape.id, rang: 0 } }];
    for (const [i, chemin] of autresReponses(etape).entries()) {
      const duChemin: Origine = { sorte: 'chemin', cheminId: chemin.id, etapeId: etape.id, rang: 2 + i };
      const bout = this.suite(chemin.etapes, { sorties: [{ de, libelle: chemin.reponse, origine: duChemin }], acteur });
      if (chemin.fin === null) ouvertes.push(...bout.sorties);
      else this.auBout(chemin, chemin.fin, bout, duChemin);
    }
    if (ouvertes.length <= 1) return ouvertes;
    return this.ajouter({ id: `${etape.id}:jonction`, genre: 'jonction-aiguillage', libelle: '', acteur, origine }, ouvertes);
  }

  private decision(
    id: Id,
    libelle: string,
    chemins: readonly CheminDeDecision[],
    entrees: readonly Sortie[],
    acteur: string,
  ): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: id };
    this.ajouter({ id, genre: 'aiguillage', libelle, acteur, origine }, entrees);
    const ouvertes: Sortie[] = [];
    let vivants = 0;
    for (const [rang, chemin] of chemins.entries()) {
      const duChemin: Origine = { sorte: 'chemin', cheminId: chemin.id, etapeId: id, rang };
      const bout = this.suite(chemin.etapes, { sorties: [{ de: id, libelle: chemin.reponse, origine: duChemin, ...parDefautSi(chemin) }], acteur });
      if (chemin.fin === null) {
        // Un chemin qui ne rend pas la main ne va nulle part : il ne compte pas pour se rejoindre.
        ouvertes.push(...bout.sorties);
        if (bout.sorties.length) vivants++;
      } else this.auBout(chemin, chemin.fin, bout, duChemin);
    }
    // Un seul chemin continue : rien à rejoindre, la suite s'y raccorde directement.
    if (vivants <= 1 || !ouvertes.length) return ouvertes;
    return this.ajouter({ id: `${id}:jonction`, genre: 'jonction-aiguillage', libelle: '', acteur, origine }, ouvertes);
  }

  /**
   * La passerelle, puis sur chaque chemin l'événement attendu, puis la suite de ce chemin. Un seul
   * événement l'emporte : les chemins qui reprennent la suite se rejoignent par une jonction exclusive.
   */
  private course(etape: Course, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    this.ajouter({ id: etape.id, genre: 'ouverture-evenements', libelle: '', acteur, origine }, entrees);
    const ouvertes: Sortie[] = [];
    let vivants = 0;
    for (const [rang, chemin] of etape.chemins.entries()) {
      const duChemin: Origine = { sorte: 'chemin', cheminId: chemin.id, etapeId: etape.id, rang };
      const evenement = this.ajouter(
        { id: chemin.id, genre: `attente-${chemin.nature}`, libelle: chemin.libelle, acteur, origine: duChemin, ...partenaireSi(chemin.nature === 'message', chemin.partenaire) },
        [{ de: etape.id, libelle: '', origine: duChemin }],
      );
      const bout = this.suite(chemin.etapes, { sorties: evenement, acteur });
      if (chemin.fin === null) {
        // Un chemin qui ne rend pas la main ne va nulle part : il ne compte pas pour se rejoindre.
        ouvertes.push(...bout.sorties);
        if (bout.sorties.length) vivants++;
      } else this.auBout(chemin, chemin.fin, bout, duChemin);
    }
    if (vivants <= 1 || !ouvertes.length) return ouvertes;
    return this.ajouter({ id: `${etape.id}:jonction`, genre: 'jonction-aiguillage', libelle: '', acteur, origine }, ouvertes);
  }

  private parallele(
    id: Id,
    chemins: readonly { readonly id: Id; readonly etapes: readonly Etape[] }[],
    entrees: readonly Sortie[],
    acteur: string,
  ): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: id };
    this.ajouter({ id, genre: 'ouverture-parallele', libelle: '', acteur, origine }, entrees);
    const ouvertes: Sortie[] = [];
    for (const [rang, chemin] of chemins.entries()) {
      const duChemin: Origine = { sorte: 'chemin', cheminId: chemin.id, etapeId: id, rang };
      ouvertes.push(...this.suite(chemin.etapes, { sorties: [{ de: id, libelle: '', origine: duChemin }], acteur }).sorties);
    }
    // Chaque chemin finit sur une fin qui arrête tout : la jonction ne serait jamais franchie.
    if (!ouvertes.length) return [];
    return this.ajouter({ id: `${id}:jonction`, genre: 'jonction-parallele', libelle: '', acteur, origine }, ouvertes);
  }

  /**
   * La passerelle inclusive : chaque chemin part sous sa condition, écrite sur sa flèche. Chaque flèche qui arrive à la
   * jonction dit quel chemin elle referme : la jonction n'attend que ceux que l'ouverture a pris.
   */
  private inclusive(etape: Inclusive, entrees: readonly Sortie[], acteur: string): readonly Sortie[] {
    const origine: Origine = { sorte: 'etape', etapeId: etape.id };
    this.ajouter({ id: etape.id, genre: 'ouverture-inclusive', libelle: etape.libelle, acteur, origine }, entrees);
    const ouvertes: Sortie[] = [];
    for (const [rang, chemin] of etape.chemins.entries()) {
      const duChemin: Origine = { sorte: 'chemin', cheminId: chemin.id, etapeId: etape.id, rang };
      const bout = this.suite(chemin.etapes, { sorties: [{ de: etape.id, libelle: chemin.condition, origine: duChemin, ...parDefautSi(chemin) }], acteur });
      ouvertes.push(...bout.sorties.map((s) => ({ ...s, brin: chemin.id })));
    }
    if (!ouvertes.length) return [];
    return this.ajouter({ id: `${etape.id}:jonction`, genre: 'jonction-inclusive', libelle: '', acteur, origine }, ouvertes);
  }
}

/**
 * Projette un processus en graphe de flux. Fonction pure et totale : un récit mal
 * formé donne un graphe mal formé, c'est `verifierBonneFormation` qui le dit.
 * Les appels restent des nœuds : déplier un appel est une affaire de vue.
 */
export const projeterEnGrapheDeFlux = (processus: Processus): GrapheDeFlux => {
  const c = new Constructeur(examinerLesRenvois(processus).suivis);
  const premier = premierActeur(toutesLesEtapes(processus));
  const debut = c.ajouter(
    {
      id: 'debut',
      genre: processus.natureDuDeclencheur ? `debut-${processus.natureDuDeclencheur}` : 'debut',
      libelle: processus.declencheur,
      acteur: premier,
      origine: { sorte: 'declencheur' },
      ...partenaireSi(processus.natureDuDeclencheur === 'message', processus.partenaireDuDeclencheur),
    },
    [],
  );
  const bout = c.suite(processus.etapes, { sorties: debut, acteur: premier });
  if (bout.sorties.length)
    c.ajouter(
      {
        id: 'fin',
        genre: processus.natureDuResultat === 'message' ? 'fin-message' : processus.natureDuResultat === 'arret' ? 'fin-arret' : 'fin',
        libelle: processus.resultat,
        acteur: bout.acteur,
        origine: { sorte: 'resultat' },
        ...partenaireSi(processus.natureDuResultat === 'message', processus.partenaireDuResultat),
      },
      bout.sorties,
    );
  for (const moment of processus.aToutMoment ?? []) c.moment(moment, premier);
  return { noeuds: c.noeuds, arcs: c.arcs, sousProcessus: c.sousProcessus, documents: c.documents, annotations: c.annotations };
};

const premierActeur = (etapes: readonly Etape[]): string => {
  for (const etape of etapes) {
    if (etape.type !== 'parallele' && etape.acteur.trim()) return etape.acteur.trim();
    if (etape.type === 'decision' || etape.type === 'course' || etape.type === 'parallele' || etape.type === 'inclusive' || etape.type === 'reprise')
      for (const chemin of etape.chemins) {
        const trouve = premierActeur(chemin.etapes);
        if (trouve) return trouve;
      }
  }
  return '';
};

/** Les flèches qui sortent d'un nœud ; celles d'une décision dans l'ordre de ses réponses dans le récit. */
export const sortiesDans = (graphe: GrapheDeFlux, noeudId: string): Arc[] => {
  const rang = (a: Arc): number => (a.origine?.sorte === 'chemin' ? a.origine.rang : 0);
  return graphe.arcs.filter((a) => a.de === noeudId).sort((a, b) => rang(a) - rang(b));
};

/* ---------- Ce qui s'écrit dans une boîte, où qu'elle soit posée ---------- */

/** Ce sous-processus replié porte-t-il tant d'événements sur son bord que son « + » doit passer au-dessus d'eux ? */
export const bordsSerres = (graphe: GrapheDeFlux, noeud: Noeud): boolean =>
  noeud.genre === 'sous-processus' && graphe.noeuds.filter((n) => n.accroche === noeud.id).length > 4;

/** Les boîtes marquées au coin (personnage, main, engrenage, petite table) : le texte s'y resserre, à droite de la marque. */
const BOITES_MARQUEES = new Set<GenreDeNoeud>(['activite-ecran', 'activite-manuelle', 'activite-logicielle', 'activite-reglee', 'activite-envoi', 'activite-reception']);
export const estUneBoiteMarquee = (genre: GenreDeNoeud): boolean => BOITES_MARQUEES.has(genre);

/** Combien de signes tiennent sur une ligne d'une boîte, nue ou marquée, et combien de lignes, « + » serré ou non. */
const PLACE_DANS_LA_BOITE = { nue: 19, marquee: 16, lignes: 3, lignesSerrees: 2 } as const;

/**
 * Le texte écrit dans une boîte, ligne par ligne, et s'il y tient en entier. Toutes les boîtes ont la même taille : un
 * texte trop long s'y termine par « … », et ne déborde jamais. Le schéma le dessine, le coach s'en sert pour prévenir.
 */
export const texteDansLaBoite = (graphe: GrapheDeFlux, noeud: Noeud, texte: string): { readonly lignes: string[]; readonly tient: boolean } => {
  const parLigne = estUneBoiteMarquee(noeud.genre) ? PLACE_DANS_LA_BOITE.marquee : PLACE_DANS_LA_BOITE.nue;
  const max = bordsSerres(graphe, noeud) ? PLACE_DANS_LA_BOITE.lignesSerrees : PLACE_DANS_LA_BOITE.lignes;
  const entier = couperSansDeborder(texte, parLigne, Infinity);
  return { lignes: couperSansDeborder(texte, parLigne, max), tient: entier.length <= max };
};
