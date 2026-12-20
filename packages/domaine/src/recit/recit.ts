/**
 * Le récit : un processus raconté en étapes emboîtées.
 * Couche domaine (règle 1) : ce fichier n'importe que le noyau commun, ne lit ni horloge ni
 * hasard (règle 4) et parle le vocabulaire des utilisateurs (règle 5).
 */

import type { GenerateurId, Id } from '../partage/identite';

export type { GenerateurId, Id };

/**
 * Qui exécute une activité, et avec quoi : une personne, sans dire comment ; une personne à l'écran, dans un logiciel ;
 * une personne à la main, sans aucun logiciel ; un logiciel qui la fait seul, sans que personne n'intervienne ;
 * ou une règle écrite, que l'on applique telle quelle : les mêmes données donnent toujours le même résultat.
 */
export const EXECUTANTS = ['personne', 'ecran', 'main', 'logiciel', 'regle'] as const;
/**
 * Deux travaux qui consistent à échanger avec quelqu'un du dehors : envoyer, ou recevoir. Ce sont des activités comme
 * les autres, qui peuvent tarder, échouer, se répéter. On n'y vient pas par « On fait un travail », mais par le message :
 * « On envoie », « On attend une réponse », puis « un vrai travail ».
 */
export const ECHANGES = ['envoi', 'reception'] as const;
export type Executant = (typeof EXECUTANTS)[number] | (typeof ECHANGES)[number];

export interface Activite {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'activite';
  readonly libelle: string;
  /** Le couloir : la personne qui agit, ou le logiciel nommé (« Logiciel de paie »). */
  readonly acteur: string;
  readonly executant: Executant;
  /** Pour un envoi ou une réception : avec qui on l'échange, hors du processus. Absent : personne de nommé. */
  readonly partenaire?: Partenaire;
  /**
   * Ce qui peut interrompre le travail en cours, et ce qu'on fait alors. Absent : rien de prévu.
   * Au plus un imprévu de chaque nature.
   */
  readonly imprevus?: readonly Imprevu[];
  /** Le travail est refait pour chaque élément d'une liste. Absent : il est fait une fois. */
  readonly repetition?: Repetition;
  /** Les documents sur lesquels le travail s'appuie, ou qu'il produit. Absent : aucun. */
  readonly documents?: readonly DocumentDEtape[];
}

/**
 * « Le bon de commande », « la facture » : un document qu'une activité lit (`lu`) ou produit (`produit`). C'est l'objet
 * de données de BPMN, la feuille au coin plié, reliée à l'activité par une association en pointillés. Un document se
 * reconnaît à son nom : celui que produit une étape et que lit une autre est le même document, qui circule.
 * Ce n'est pas un message : rien ne part vers quelqu'un hors du processus, le document reste dedans.
 *
 * De nature `base`, c'est « le fichier clients », « le stock » : une base ou un registre que l'activité consulte (`lu`) ou
 * met à jour (`produit`). C'est l'entrepôt de données de BPMN, le cylindre : il demeure une fois le processus fini.
 */
export interface DocumentDEtape {
  readonly id: Id;
  readonly nom: string;
  readonly sens: SensDuDocument;
  /** Absent : un document, qui vit avec le dossier. */
  readonly nature?: 'base';
}

export type SensDuDocument = 'lu' | 'produit';

/** Cette étape est-elle un travail d'envoi ou de réception ? */
export const estUnEchange = (etape: { readonly type: string; readonly executant?: Executant }): boolean =>
  etape.type === 'activite' && (ECHANGES as readonly (Executant | undefined)[]).includes(etape.executant);

/**
 * « Au-delà de 5 000 €, double signature » : une précision libre sur une étape. C'est l'annotation textuelle de BPMN,
 * le crochet ouvert relié au symbole par des pointillés. Elle ne change rien au déroulement : elle s'adresse au lecteur.
 */
export interface NoteDEtape {
  readonly id: Id;
  readonly texte: string;
}

/** Cette pièce est-elle une base ou un registre, qu'on consulte ou met à jour ? Sinon, c'est un document qui circule. */
export const estUneBase = (d: Pick<DocumentDEtape, 'nature'>): boolean => d.nature === 'base';

/** Deux mentions d'un même document : même nom, aux espaces et à la casse près. */
export const memeDocument = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * « Pour chaque ligne de la commande, on vérifie le stock » : l'activité multi-instance de BPMN. Sur un sous-processus,
 * ce sont toutes ses étapes qu'on refait : « pour chaque établissement, on extrait, on calcule, on contrôle ».
 * `quoi` nomme l'élément ; `mode` dit si on les traite l'un après l'autre ou tous en même temps.
 * Le processus ne continue qu'une fois tous les éléments traités.
 *
 * « On relance le client tant que le dossier est incomplet » : la boucle standard de BPMN. `quoi` dit alors la condition ;
 * le travail est fait une première fois, puis recommence tant qu'elle est vraie.
 */
export interface Repetition {
  readonly quoi: string;
  readonly mode: ModeDeRepetition;
}

export const MODES_DE_REPETITION = ['a-la-suite', 'en-meme-temps', 'tant-que'] as const;
export type ModeDeRepetition = (typeof MODES_DE_REPETITION)[number];

/**
 * Ce qui peut arriver pendant une activité : le temps qui passe sans qu'elle soit faite (`delai`),
 * un échec (`echec`), ou un délai au bout duquel on relance sans rien abandonner (`relance`).
 * C'est l'événement de bordure de BPMN, minuterie ou erreur.
 *
 * Un sous-processus, lui, peut rattraper un problème qu'une de ses étapes fait remonter (`escalade`) : c'est
 * l'escalade de bordure de BPMN. Le plus souvent, comme une relance, son chemin part à côté pendant que le
 * sous-processus continue, et s'achève sur sa propre fin. Elle peut aussi l'arrêter (`arrete`) : l'étape qui fait remonter
 * le problème est alors la dernière de son chemin, tout ce qui était en cours s'arrête, et l'on suit le chemin du bord.
 *
 * Il peut aussi rattraper son propre échec (`echec`) : un de ses chemins s'est achevé sur « le sous-processus échoue »
 * (voir `Fin`). C'est l'erreur de bordure de BPMN posée sur un sous-processus : comme celle d'une activité, elle
 * l'interrompt, tout ce qui y était en cours s'arrête, et l'on suit son chemin de secours.
 *
 * Un délai et une relance se posent aussi sur le bord d'un sous-processus : le temps compte alors pour toutes ses étapes
 * ensemble. Le délai arrête tout ce qui y était en cours ; la relance laisse le sous-processus continuer.
 *
 * Un appel, enfin, peut rattraper l'échec du processus qu'il lance (`echec`), ou compter le temps qu'il prend : le délai
 * l'arrête (`delai`), la relance le laisse continuer (`relance`). Un message peut aussi arriver pendant qu'il se déroule
 * (`message`) : il l'arrête, ou se traite à côté. Ce sont l'erreur, la minuterie et le message de bordure de BPMN, posés sur
 * une activité d'appel. Ce qu'on fait alors se raconte ici, chez celui qui appelle, et non dans le processus appelé. Son bord
 * n'accepte rien d'autre : voir `accepteLImprevu`.
 *
 * Un délai ou un échec interrompt : on abandonne l'activité et l'on suit ce chemin de secours ;
 * au bout, on reprend la suite du processus (`fin` nul) ou le processus s'arrête sur l'issue nommée.
 *
 * Une relance n'interrompt pas : son chemin part à côté, pendant que l'activité continue, et
 * s'achève sur sa propre fin. Il ne rejoint jamais la suite, qui serait sinon parcourue deux fois :
 * `fin` y est toujours nul, et le schéma lui pose une fin sans nom.
 *
 * Une relance peut se répéter (`repete`) : tant que le travail n'est pas fini, elle repart à chaque fois
 * que le délai repasse. C'est la minuterie à cycle de BPMN ; le symbole ne change pas, le libellé dit le rythme.
 *
 * Un message peut arriver pendant le travail (`message`) : « le client annule sa commande ». Par défaut il
 * interrompt, comme un délai : on abandonne le travail et l'on suit son chemin. S'il se traite sans arrêter le
 * travail (`sansInterrompre`), son chemin part à côté, comme celui d'une relance, et s'achève sur sa propre fin.
 * C'est l'événement de bordure message de BPMN, interrompant ou non ; `partenaire` dit qui l'envoie.
 *
 * Un message se pose aussi sur le bord d'un sous-processus : il peut arriver pendant n'importe laquelle de ses étapes. Il
 * arrête alors tout ce qui y était en cours, ou se traite à côté pendant que le sous-processus continue.
 *
 * Une condition peut devenir vraie pendant le travail (`condition`) : « le stock passe sous 10 ». Personne ne l'annonce :
 * on la surveille, et elle n'a donc pas de partenaire. Pour le reste elle fait comme un message : elle arrête le travail,
 * ou se traite à côté. C'est l'événement de bordure conditionnel de BPMN, interrompant ou non. Sur le bord d'un
 * sous-processus, on la surveille pendant toutes ses étapes.
 */
export interface Imprevu {
  readonly id: Id;
  readonly nature: NatureDImprevu;
  /** Ce qui arrive, dit en clair : « 15 jours sans réponse », « virement rejeté par la banque ». */
  readonly libelle: string;
  readonly etapes: readonly Etape[];
  readonly fin: Fin | null;
  /** Pour une relance seulement : elle repart à chaque délai tant que le travail n'est pas fini. Absent : une fois. */
  readonly repete?: true;
  /** Pour un message ou une condition seulement : on s'en occupe à côté, sans arrêter le travail. Absent : il l'interrompt. */
  readonly sansInterrompre?: true;
  /** Pour une escalade seulement : le problème qui remonte arrête le sous-processus. Absent : on le traite à côté. */
  readonly arrete?: true;
  /** Pour un message seulement : qui l'envoie, hors du processus. Voir `Partenaire`. */
  readonly partenaire?: Partenaire;
}

export type NatureDImprevu = 'delai' | 'echec' | 'relance' | 'escalade' | 'message' | 'condition';

/** Un message ou une condition arrête le travail, ou se traite à côté : c'est `sansInterrompre` qui le dit. */
export const arreteOuPas = (nature: NatureDImprevu): nature is 'message' | 'condition' => nature === 'message' || nature === 'condition';

/**
 * Un délai, un échec, ou un message ou une condition qui arrête le travail, interrompt l'activité ; une relance, un
 * message ou une condition traités à côté la laissent continuer. Une escalade laisse continuer le sous-processus, sauf si
 * elle dit qu'elle l'arrête.
 */
export const interrompt = (imprevu: Pick<Imprevu, 'nature' | 'sansInterrompre' | 'arrete'>): boolean =>
  imprevu.nature === 'delai' || imprevu.nature === 'echec' || (arreteOuPas(imprevu.nature) && !imprevu.sansInterrompre) || (imprevu.nature === 'escalade' && imprevu.arrete === true);

/**
 * « Le montant dépasse ma délégation » : dans un sous-processus, on fait remonter un problème à qui en répond, sans
 * tout arrêter. C'est l'événement intermédiaire d'escalade émis de BPMN. Le sous-processus continue ; son bord,
 * s'il prévoit une escalade, la rattrape et lance à côté ce qu'on fait alors. Le libellé dit le problème.
 *
 * Si ce bord dit que le problème arrête le sous-processus (`Imprevu.arrete`), l'étape est la dernière de son chemin : c'est
 * l'événement de fin escalade de BPMN. Rien ne le dit sur l'étape : c'est le sous-processus qui l'entoure qui en décide.
 */
export interface Escalade {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'escalade';
  readonly libelle: string;
  readonly acteur: string;
}

/**
 * « Commande validée » : une étape clé est franchie. Rien ne se fait et personne n'est prévenu : le lecteur sait où l'on
 * en est. C'est l'événement intermédiaire simple de BPMN, le double cercle vide. Le libellé dit l'état atteint.
 */
export interface Jalon {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'jalon';
  readonly libelle: string;
  /** Le couloir où l'on place l'étape clé. */
  readonly acteur: string;
}

/**
 * « On envoie la facture au client » : un message part vers quelqu'un hors du processus, et l'on continue
 * sans attendre de réponse. C'est l'événement intermédiaire de message émis de BPMN, l'enveloppe pleine,
 * pendant de l'attente d'un message, l'enveloppe vide. Le libellé dit le message ; l'acteur, qui l'envoie.
 */
export interface Envoi {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'envoi';
  readonly libelle: string;
  readonly acteur: string;
  /** À qui part le message, hors du processus : « Le fournisseur ». Voir `Partenaire`. */
  readonly partenaire?: Partenaire;
}

/**
 * Ce qu'on attend : une date ou un délai, une réponse venue d'ailleurs, ou qu'une condition soit vraie (« le stock passe
 * sous 10 »). Une réponse, quelqu'un l'envoie ; une condition, personne ne l'annonce : on la surveille.
 */
export type NatureDAttente = 'echeance' | 'message' | 'condition';

export interface Attente {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'attente';
  readonly nature: NatureDAttente;
  readonly libelle: string;
  readonly acteur: string;
  /** Pour un message : qui l'envoie, hors du processus. Ignoré pour une date, un délai ou une condition. */
  readonly partenaire?: Partenaire;
}

/**
 * Quelqu'un hors du processus, avec qui l'on échange des messages : un client, un fournisseur, la banque.
 * On ne raconte pas comment il travaille, seulement ce qu'on lui envoie et ce qu'on reçoit de lui.
 * C'est la piscine de BPMN, fermée, que relient au processus des flux de message en pointillés.
 * Toujours nommé : un partenaire sans nom est simplement absent du récit.
 */
export type Partenaire = string;

/**
 * Le processus s'arrête au bout d'un chemin, sur une issue nommée : « Commande refusée ». C'est l'événement de fin de
 * BPMN. Par défaut, il n'arrête que son propre fil : ce qui tourne encore ailleurs, une autre branche « en même temps »,
 * une relance partie à côté, va à son terme, et le processus ne s'achève qu'avec le dernier.
 *
 * `arreteTout` : cette fin arrête aussi tout ce qui est encore en cours. C'est la fin « terminate » de BPMN, le cercle
 * épais à disque plein. Elle seule peut se poser dans une branche « en même temps » ou un « selon le cas » : la jonction
 * n'attend plus personne, puisque tout s'arrête. Dans un sous-processus, elle n'arrêterait que lui : elle y reste exclue.
 *
 * `echec` : dans un sous-processus, ce chemin le fait échouer, sur l'issue nommée (« Pièces manquantes »). C'est la fin
 * erreur de BPMN, le cercle épais marqué d'un éclair. Tout ce qui est encore en cours dans le sous-processus s'arrête, et
 * son bord rattrape l'échec, s'il le prévoit (voir `Imprevu`) : le processus suit alors le chemin de secours. Comme une fin
 * qui arrête tout, elle peut se poser dans une branche « en même temps » du sous-processus. Hors d'un sous-processus,
 * rien ne la rattraperait : la bonne formation le dit. `arreteTout` et `echec` ne vont jamais ensemble.
 */
export interface Fin {
  readonly libelle: string;
  readonly arreteTout?: true;
  readonly echec?: true;
}

/**
 * Au bout d'un chemin, on rejoint une étape écrite ailleurs dans le récit, au lieu de l'écrire une seconde fois : « on
 * rejoint : Prévenir le client ». En BPMN, la flèche mène à une jonction exclusive posée devant cette étape.
 *
 * Le renvoi se loge à la place d'une fin, et non à côté : une version de l'outil qui ne le connaît pas rejette le fichier,
 * au lieu de croire que le chemin reprend la suite. Ce qui rend un renvoi possible est dit dans `renvois.ts`.
 */
export interface Renvoi {
  readonly rejoint: Id;
}

/** Ce qui attend au bout d'un chemin qui ne reprend pas la suite : le processus s'arrête, ou l'on rejoint une étape. */
export type Issue = Fin | Renvoi;

export const estUnRenvoi = (issue: Issue | null): issue is Renvoi => issue !== null && 'rejoint' in issue;

/** La fin nommée d'une issue ; nulle si l'on reprend la suite ou si l'on rejoint une étape. */
export const finNommee = (issue: Issue | null): Fin | null => (issue === null || estUnRenvoi(issue) ? null : issue);

/** Chemin d'une décision. `fin` nul : on reprend la suite. Sinon, le processus s'arrête au bout, ou l'on rejoint une étape. */
export interface CheminDeDecision {
  readonly id: Id;
  readonly reponse: string;
  readonly etapes: readonly Etape[];
  readonly fin: Issue | null;
  /**
   * Le chemin suivi quand aucune autre réponse ne convient : le flux par défaut de BPMN, la flèche barrée d'un trait.
   * Un seul par décision. Absent : aucun chemin n'est désigné.
   */
  readonly parDefaut?: true;
}

/**
 * Chemin d'une course : un événement attendu, et ce qu'on fait s'il arrive le premier.
 * « Si la réponse du client arrive en premier… », « Si 8 jours passent en premier… ».
 * `fin` non nul : le processus s'arrête au bout de ce chemin, ou l'on rejoint une étape.
 */
export interface CheminDeCourse {
  readonly id: Id;
  readonly nature: NatureDAttente;
  /** Ce qu'on attend, dit en clair : « réponse du client », « 8 jours », « le stock remonte ». */
  readonly libelle: string;
  readonly etapes: readonly Etape[];
  readonly fin: Issue | null;
  /** Pour un message : qui l'envoie, hors du processus. Ignoré pour une date, un délai ou une condition. */
  readonly partenaire?: Partenaire;
}

/** Chemin d'un parallèle. Il n'a pas de fin propre : tous les chemins se rejoignent. */
export interface CheminParallele {
  readonly id: Id;
  readonly etapes: readonly Etape[];
}

/**
 * Chemin d'une passerelle inclusive : une condition, et ce qu'on fait quand elle est vraie. « S'il faut du matériel ».
 * Il n'a pas de fin propre : tous les chemins pris se rejoignent.
 */
export interface CheminInclusif {
  readonly id: Id;
  readonly condition: string;
  readonly etapes: readonly Etape[];
  /** Le chemin suivi, seul, quand aucune des autres conditions n'est vraie. Un seul par étape. Absent : aucun. */
  readonly parDefaut?: true;
}

export interface Decision {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'decision';
  readonly libelle: string;
  readonly acteur: string;
  readonly chemins: readonly CheminDeDecision[];
}

/**
 * Course : on attend plusieurs événements à la fois, et le premier arrivé l'emporte. Les autres
 * ne sont plus attendus. C'est la passerelle basée sur les événements de BPMN.
 */
export interface Course {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'course';
  readonly acteur: string;
  readonly chemins: readonly CheminDeCourse[];
}

export interface Parallele {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'parallele';
  readonly chemins: readonly CheminParallele[];
}

/**
 * « Selon le dossier, on fait l'une, l'autre ou les deux » : la passerelle inclusive de BPMN, le losange marqué d'un rond.
 * Chaque chemin dont la condition est vraie est suivi, en même temps que les autres. Un au moins l'est
 * toujours : si aucune condition n'est vraie, c'est le chemin par défaut, quand il y en a un, qui est suivi, et lui seul.
 * La jonction n'attend que les chemins pris. Entre la décision (un seul chemin) et le parallèle (tous).
 */
export interface Inclusive {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'inclusive';
  /** Ce qu'on regarde pour savoir quels chemins suivre : « Qu'implique l'arrivée ? ». */
  readonly libelle: string;
  readonly acteur: string;
  readonly chemins: readonly CheminInclusif[];
}

/** Chemin d'une reprise : le corps refait à chaque tour, ou les corrections avant de refaire. */
export interface CheminDeReprise {
  readonly id: Id;
  readonly etapes: readonly Etape[];
}

/**
 * Reprise : on fait, on contrôle, et tant que le contrôle échoue on corrige puis on refait.
 * `chemins[0]` est le corps, refait à chaque tour ; `chemins[1]` les corrections, facultatives,
 * faites avant de recommencer. `libelle` est la question de contrôle ; `sortie` la réponse
 * qui poursuit, `retour` celle qui fait recommencer.
 *
 * Le contrôle peut avoir d'autres réponses (« Non : on rend le vélo en l'état ») : ce sont les chemins suivants, faits
 * comme ceux d'une question. On y sort de la boucle : le chemin reprend la suite, s'arrête, ou rejoint une étape. Une
 * version de l'outil qui ne les connaît pas rejette le fichier, au lieu de perdre une réponse.
 */
export interface Reprise {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'reprise';
  readonly libelle: string;
  readonly acteur: string;
  readonly sortie: string;
  readonly retour: string;
  readonly chemins: readonly (CheminDeReprise | CheminDeDecision)[];
}

/** Les autres réponses du contrôle d'une reprise, après celle qui poursuit et celle qui fait recommencer. */
export const autresReponses = (reprise: Reprise): readonly CheminDeDecision[] => reprise.chemins.slice(2).filter((c): c is CheminDeDecision => 'reponse' in c);

/** Appel d'un autre processus de l'atelier. `processusId` nul : pas encore choisi. */
export interface Appel {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'appel';
  readonly processusId: Id | null;
  readonly acteur: string;
  /** L'autre processus se déroule une fois pour chaque élément d'une liste. Absent : une seule fois. */
  readonly repetition?: Repetition;
  /** Ce qu'on fait si le processus appelé échoue, ou tarde. Absent : rien de prévu. */
  readonly imprevus?: readonly Imprevu[];
}

/** Le contenu d'un sous-processus : les étapes regroupées, dans l'ordre. */
export interface CheminDeSousProcessus {
  readonly id: Id;
  readonly etapes: readonly Etape[];
}

/**
 * « Préparer l'arrivée » : des étapes regroupées sous un nom. C'est le sous-processus de BPMN, celui qu'on décrit
 * sur place (le sous-processus intégré), à la différence de l'appel, qui réutilise un processus décrit ailleurs.
 *
 * Il est confié à un acteur, qui en répond : en BPMN, un sous-processus tient dans un seul couloir, avec tout ce
 * qu'il contient. Ses étapes n'ont donc pas de « Qui ? » propre : le schéma les dessine toutes dans ce couloir.
 *
 * Le schéma le montre déplié, un cadre avec son début, ses étapes et sa fin, ou replié (`replie`), une seule boîte
 * marquée d'un « + », pour alléger un schéma chargé. Un chemin n'y arrête pas le processus : la bonne formation le dit.
 * `chemins` en compte toujours un seul, le contenu.
 */
export interface SousProcessus {
  readonly id: Id;
  /** Les précisions écrites sur l'étape : une règle de gestion, un détail. Absent : aucune. */
  readonly notes?: readonly NoteDEtape[];
  readonly type: 'sous-processus';
  readonly libelle: string;
  readonly acteur: string;
  readonly chemins: readonly CheminDeSousProcessus[];
  /** Replié dans le schéma : une boîte marquée « + ». Absent : déplié. */
  readonly replie?: true;
  /** Toutes ses étapes sont refaites pour chaque élément d'une liste : « pour chaque établissement ». Absent : une fois. */
  readonly repetition?: Repetition;
  /**
   * Ce qu'on prévoit sur son bord : un problème qu'une de ses étapes fait remonter (`escalade`), une relance s'il traîne
   * (`relance`), un message qui arrive pendant une de ses étapes (`message`), une condition qui devient vraie
   * (`condition`), un délai au bout duquel on l'arrête (`delai`), son propre échec (`echec`). Au plus un de chaque, dans
   * cet ordre (voir `dansLOrdreDuCadre`). Absent : rien de prévu.
   */
  readonly imprevus?: readonly Imprevu[];
  /**
   * Ce qui le lance, quand ce n'est pas la suite du récit : un événement qui peut arriver à tout moment du processus.
   * Seuls ceux de `Processus.aToutMoment` en ont un ; toujours dépliés, faits une fois, sans rien de prévu sur leur bord.
   */
  readonly evenement?: EvenementATOutMoment;
}

/**
 * Ce qui peut arriver n'importe quand pendant le processus : un message, une date ou un délai, une condition qui devient
 * vraie. Le libellé du sous-processus le dit en clair (« le client annule »).
 */
export interface EvenementATOutMoment {
  readonly nature: NatureDAttente;
  /** On traite à côté, le processus continue. Absent : tout ce qui est en cours s'arrête, et le processus finit là. */
  readonly sansInterrompre?: true;
  /** Pour un message : qui l'envoie, hors du processus. */
  readonly partenaire?: Partenaire;
}

/** Ce qu'on fait si un événement arrive, à tout moment du processus. Le sous-processus d'événement de BPMN. */
export type ATOutMoment = SousProcessus & { readonly evenement: EvenementATOutMoment };

export const estATOutMoment = (etape: Etape): etape is ATOutMoment => etape.type === 'sous-processus' && etape.evenement !== undefined;

export type Etape = Activite | Attente | Envoi | Escalade | Jalon | Decision | Course | Parallele | Inclusive | Reprise | Appel | SousProcessus;
/** Les étapes sur le bord desquelles un imprévu peut se poser. */
export type EtapeABords = Activite | SousProcessus | Appel;
export const aDesBords = (etape: Etape): etape is EtapeABords => etape.type === 'activite' || etape.type === 'sous-processus' || etape.type === 'appel';

/** Cet imprévu peut-il se poser sur le bord de cette étape ? Une activité ne fait rien remonter ; un appel ne prévoit que l'échec, le temps qui passe et un message. */
export const accepteLImprevu = (etape: Etape, nature: NatureDImprevu): boolean =>
  etape.type === 'sous-processus' || (etape.type === 'activite' && nature !== 'escalade') || (etape.type === 'appel' && nature !== 'escalade' && nature !== 'condition');

export type Chemin = CheminDeDecision | CheminDeCourse | CheminParallele | CheminInclusif | CheminDeReprise | CheminDeSousProcessus | Imprevu;

/** Un cas réel suivi pas à pas sur le schéma, et ce qu'on en a conclu. */
export interface Rejeu {
  readonly id: Id;
  /** Le cas, nommé pour qu'on le retrouve : « facture Dupont du 2 décembre ». */
  readonly cas: string;
  /** Le jour du rejeu, AAAA-MM-JJ, donné par l'appelant ; vide s'il ne l'a pas donné. */
  readonly date: string;
  /** Les pas franchis, dans l'ordre, tels qu'ils étaient intitulés. */
  readonly parcours: readonly string[];
  /** Le récit a suivi le cas jusqu'au bout, ou s'en est écarté. */
  readonly verdict: 'conforme' | 'ecart';
  readonly remarque: string;
  /** L'empreinte du récit rejoué : le rejeu ne vaut que pour lui. */
  readonly empreinte: string;
}

/** Où porte un conseil du coach : un champ du cadre, une étape du récit, ou le processus entier. */
export type CibleDeConseil =
  | { readonly sorte: 'cadre'; readonly champ: 'nom' | 'service' | 'declencheur' | 'resultat' | 'beneficiaire' }
  | { readonly sorte: 'etape'; readonly etapeId: Id }
  | { readonly sorte: 'processus' };

/** Un conseil que la personne a écarté, parce qu'il ne s'applique pas ici, et pourquoi. */
export interface ConseilEcarte {
  /** La règle du coach, par son nom. Le domaine ne la connaît pas : une version plus récente peut en avoir d'autres. */
  readonly regle: string;
  /** Le mot ou le nombre que le conseil relevait (« gérer », « 5 ») ; vide s'il n'en relevait aucun. */
  readonly objet: string;
  readonly cible: CibleDeConseil;
  readonly motif: string;
  /** Le jour, AAAA-MM-JJ, donné par l'appelant ; vide s'il ne l'a pas donné. */
  readonly date: string;
  /** L'empreinte de ce que visait le conseil : dès que cela change, l'écart ne vaut plus et le conseil revient. */
  readonly empreinte: string;
}

export interface Processus {
  readonly id: Id;
  readonly nom: string;
  readonly service: string;
  readonly declencheur: string;
  /**
   * Ce qui déclenche le processus, quand c'est le temps (`echeance` : une date, un rythme, « chaque 1er du mois »),
   * un message reçu (`message` : une demande, un formulaire) ou une condition qui devient vraie (`condition` : « le stock
   * passe sous 10 »). Absent : un événement quelconque, sans précision.
   * C'est l'événement de début minuterie, message ou conditionnel de BPMN.
   */
  readonly natureDuDeclencheur?: NatureDuDeclencheur;
  /** Pour un déclencheur message : qui l'envoie, hors du processus (« Le client »). */
  readonly partenaireDuDeclencheur?: Partenaire;
  readonly resultat: string;
  /**
   * Le processus s'achève en envoyant un message (`message` : on prévient le demandeur, on transmet le dossier).
   * Absent : il s'achève sans rien envoyer. C'est l'événement de fin message de BPMN.
   * Ou il s'achève en arrêtant tout ce qui est encore en cours (`arret`) : une relance partie à côté, un message
   * qu'on traitait encore. C'est la fin « terminate » de BPMN ; voir `Fin`.
   */
  readonly natureDuResultat?: NatureDuResultat;
  /** Pour une fin message : à qui elle part, hors du processus (« Le fournisseur »). */
  readonly partenaireDuResultat?: Partenaire;
  readonly beneficiaire: string;
  readonly etapes: readonly Etape[];
  /** Ce qu'on fait si tel événement arrive, à n'importe quel moment : hors de la suite des étapes. Absent : rien de prévu. */
  readonly aToutMoment?: readonly ATOutMoment[];
  /** Les cas réels rejoués sur ce processus, du plus ancien au plus récent. */
  readonly rejeux: readonly Rejeu[];
  /** Les conseils du coach écartés avec un motif ; absent : aucun. */
  readonly conseilsEcartes?: readonly ConseilEcarte[];
  /** Où en est la description ; absent, elle est en cours. */
  readonly avancement?: Exclude<Avancement, 'en-cours'>;
  /** Le dernier enregistrement qui a changé quelque chose ; absent tant qu'il n'y en a pas eu. */
  readonly modification?: Modification;
}

export type NatureDuDeclencheur = 'echeance' | 'message' | 'condition';
export type NatureDuResultat = 'message' | 'arret';

/** Où en est la description d'un processus. */
export type Avancement = 'en-cours' | 'a-relire' | 'valide';

/** Qui a enregistré, et quand : AAAA-MM-JJTHH:MM à l'heure de son poste. Un nom déclaré, pas une identité vérifiée. */
export interface Modification {
  readonly par: string;
  readonly le: string;
}

/** L'atelier : la bibliothèque des processus, tous services confondus. */
export interface Atelier {
  readonly processus: Readonly<Record<Id, Processus>>;
}

export const creerProcessus = (gen: GenerateurId, service = ''): Processus => ({
  id: gen('proc'),
  nom: '',
  service,
  declencheur: '',
  resultat: '',
  beneficiaire: '',
  etapes: [],
  rejeux: [],
});

export const creerActivite = (gen: GenerateurId, acteur = '', libelle = '', executant: Executant = 'personne'): Activite => ({
  id: gen('act'),
  type: 'activite',
  libelle,
  acteur,
  executant,
});

export const creerImprevu = (
  gen: GenerateurId,
  nature: NatureDImprevu,
  libelle = '',
  etapes: readonly Etape[] = [],
  fin: Imprevu['fin'] = null,
): Imprevu => ({ id: gen('ch'), nature, libelle, etapes, fin: interrompt({ nature }) ? fin : null });

export const creerDocument = (gen: GenerateurId, sens: SensDuDocument, nom = ''): DocumentDEtape => ({ id: gen('doc'), nom, sens });

export const creerBase = (gen: GenerateurId, sens: SensDuDocument, nom = ''): DocumentDEtape => ({ ...creerDocument(gen, sens, nom), nature: 'base' });

export const creerNote = (gen: GenerateurId, texte = ''): NoteDEtape => ({ id: gen('note'), texte });

export const creerEnvoi = (gen: GenerateurId, acteur = '', libelle = ''): Envoi => ({ id: gen('env'), type: 'envoi', libelle, acteur });

export const creerJalon = (gen: GenerateurId, acteur = '', libelle = ''): Jalon => ({ id: gen('jal'), type: 'jalon', libelle, acteur });

export const creerEscalade = (gen: GenerateurId, acteur = '', libelle = ''): Escalade => ({ id: gen('esc'), type: 'escalade', libelle, acteur });

export const creerAttente = (
  gen: GenerateurId,
  acteur = '',
  libelle = '',
  nature: Attente['nature'] = 'echeance',
): Attente => ({ id: gen('att'), type: 'attente', nature, libelle, acteur });

export const creerCheminDeDecision = (
  gen: GenerateurId,
  reponse = '',
  etapes: readonly Etape[] = [],
  fin: CheminDeDecision['fin'] = null,
): CheminDeDecision => ({ id: gen('ch'), reponse, etapes, fin });

export const creerCheminParallele = (
  gen: GenerateurId,
  etapes: readonly Etape[] = [],
): CheminParallele => ({ id: gen('ch'), etapes });

export const creerDecision = (gen: GenerateurId, acteur = '', libelle = ''): Decision => ({
  id: gen('dec'),
  type: 'decision',
  libelle,
  acteur,
  chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non')],
});

export const creerCheminDeCourse = (
  gen: GenerateurId,
  nature: CheminDeCourse['nature'],
  libelle = '',
  etapes: readonly Etape[] = [],
  fin: CheminDeCourse['fin'] = null,
): CheminDeCourse => ({ id: gen('ch'), nature, libelle, etapes, fin });

/** Une course neuve : une réponse attendue, ou un délai, le premier des deux. */
export const creerCourse = (gen: GenerateurId, acteur = ''): Course => ({
  id: gen('crs'),
  type: 'course',
  acteur,
  chemins: [creerCheminDeCourse(gen, 'message'), creerCheminDeCourse(gen, 'echeance')],
});

export const creerParallele = (gen: GenerateurId): Parallele => ({
  id: gen('par'),
  type: 'parallele',
  chemins: [creerCheminParallele(gen), creerCheminParallele(gen)],
});

export const creerCheminInclusif = (gen: GenerateurId, condition = '', etapes: readonly Etape[] = []): CheminInclusif => ({ id: gen('ch'), condition, etapes });

/** Une passerelle inclusive neuve : deux chemins, conditions à écrire. */
export const creerInclusive = (gen: GenerateurId, acteur = '', libelle = ''): Inclusive => ({
  id: gen('inc'),
  type: 'inclusive',
  libelle,
  acteur,
  chemins: [creerCheminInclusif(gen), creerCheminInclusif(gen)],
});

/** Une reprise neuve : `corps` devient ce qu'on refait ; la correction est vide. */
export const creerReprise = (gen: GenerateurId, acteur = '', libelle = '', corps: readonly Etape[] = []): Reprise => ({
  id: gen('rep'),
  type: 'reprise',
  libelle,
  acteur,
  sortie: 'Oui',
  retour: 'Non',
  chemins: [{ id: gen('ch'), etapes: corps }, { id: gen('ch'), etapes: [] }],
});

/** Un sous-processus neuf, déplié : `etapes` devient son contenu. */
export const creerSousProcessus = (gen: GenerateurId, acteur = '', libelle = '', etapes: readonly Etape[] = []): SousProcessus => ({
  id: gen('sp'),
  type: 'sous-processus',
  libelle,
  acteur,
  chemins: [{ id: gen('ch'), etapes }],
});

/** Ce qui peut arriver à tout moment, neuf : un message, qui arrête tout, le cas le plus courant (« le client annule »). */
export const creerATOutMoment = (gen: GenerateurId, acteur = '', libelle = '', evenement: EvenementATOutMoment = { nature: 'message' }, etapes: readonly Etape[] = []): ATOutMoment => ({
  ...creerSousProcessus(gen, acteur, libelle, etapes),
  evenement,
});

export const creerAppel = (gen: GenerateurId, acteur = '', processusId: Id | null = null): Appel => ({
  id: gen('app'),
  type: 'appel',
  processusId,
  acteur,
});

/**
 * Les chemins d'une étape, vide pour une étape simple ; ceux d'une activité ou d'un appel sont ses imprévus. Ceux d'un
 * sous-processus : son contenu d'abord, puis ce que rattrape son bord, escalade ou échec, s'il en prévoit.
 */
export const cheminsDe = (etape: Etape): readonly Chemin[] =>
  etape.type === 'sous-processus'
    ? [...etape.chemins, ...(etape.imprevus ?? [])]
    : etape.type === 'decision' || etape.type === 'course' || etape.type === 'parallele' || etape.type === 'inclusive' || etape.type === 'reprise'
      ? etape.chemins
      : aDesBords(etape)
        ? (etape.imprevus ?? [])
        : [];

/**
 * Au-delà, un récit n'est plus un processus qu'on lit : on ne l'écrit pas à la main, mais un fichier importé le peut.
 * La relecture d'un fichier ou de la mémoire du navigateur rejette ce qui est bien plus profond (`reconnaitre`) : tout
 * ce qui entre par l'import doit pouvoir se relire.
 */
export const PROFONDEUR_MAX_DU_RECIT = 50;

/** Combien de blocs s'emboîtent au plus dans ces étapes ; 0 pour une suite d'étapes simples. Sans récursion. */
export const profondeurDuRecit = (etapes: readonly Etape[]): number => {
  let max = 0;
  const pile: [readonly Etape[], number][] = [[etapes, 0]];
  while (pile.length) {
    const [suite, n] = pile.pop() as [readonly Etape[], number];
    for (const e of suite)
      for (const c of cheminsDe(e)) {
        max = Math.max(max, n + 1);
        pile.push([c.etapes, n + 1]);
      }
  }
  return max;
};

/**
 * La même étape avec chacun de ses chemins transformé, à sa place : les chemins d'une décision,
 * d'un parallèle ou d'une reprise, les imprévus d'une activité ou d'un appel. Une étape simple est rendue telle quelle.
 */
export const avecCheminsChanges = (etape: Etape, change: <C extends Chemin>(chemin: C) => C): Etape => {
  switch (etape.type) {
    case 'decision':
      return { ...etape, chemins: etape.chemins.map(change) };
    case 'course':
      return { ...etape, chemins: etape.chemins.map(change) };
    case 'parallele':
      return { ...etape, chemins: etape.chemins.map(change) };
    case 'inclusive':
      return { ...etape, chemins: etape.chemins.map(change) };
    case 'reprise':
      return { ...etape, chemins: etape.chemins.map(change) };
    case 'sous-processus':
      return { ...etape, chemins: etape.chemins.map(change), ...(etape.imprevus ? { imprevus: etape.imprevus.map(change) } : {}) };
    case 'activite':
    case 'appel':
      return etape.imprevus ? { ...etape, imprevus: etape.imprevus.map(change) } : etape;
    default:
      return etape;
  }
};

/** Ce que porte le bord d'un sous-processus, dans l'ordre où le récit le dit : ce qui le laisse continuer, le message et la condition, qui font l'un ou l'autre, puis ce qui l'arrête. */
const NATURES_DU_CADRE: readonly NatureDImprevu[] = ['escalade', 'relance', 'message', 'condition', 'delai', 'echec'];

/** Les imprévus d'un sous-processus, rangés : ainsi le récit se relit à l'identique d'un export, quel que soit l'ordre de saisie. */
export const dansLOrdreDuCadre = (imprevus: readonly Imprevu[]): Imprevu[] =>
  [...imprevus].sort((a, b) => NATURES_DU_CADRE.indexOf(a.nature) - NATURES_DU_CADRE.indexOf(b.nature));

/**
 * Les chemins qui font échouer ce sous-processus : ceux de son contenu qui s'achèvent sur un échec, à toute profondeur,
 * sauf dans un sous-processus emboîté, qui rattrape les siens. Le chemin de secours d'un sous-processus emboîté, lui,
 * est dans celui-ci : un échec qu'on y pose le fait échouer.
 */
export const echecsDuCadre = (sousProcessus: SousProcessus): Chemin[] => {
  const trouves: Chemin[] = [];
  const pile: (readonly Etape[])[] = [sousProcessus.chemins[0]?.etapes ?? []];
  while (pile.length) {
    for (const etape of pile.pop() as readonly Etape[])
      for (const chemin of etape.type === 'sous-processus' ? (etape.imprevus ?? []) : cheminsDe(etape)) {
        if ('fin' in chemin && finNommee(chemin.fin)?.echec) trouves.push(chemin);
        pile.push(chemin.etapes);
      }
  }
  return trouves;
};

/** Un problème que fait remonter une étape de ce sous-processus l'arrête-t-il ? C'est l'escalade de son bord qui le dit. */
export const escaladeArrete = (sousProcessus: Pick<SousProcessus, 'imprevus'>): boolean => (sousProcessus.imprevus ?? []).some((i) => i.nature === 'escalade' && interrompt(i));

/**
 * Les étapes qui font remonter un problème au bord de ce sous-processus. Comme un échec, une escalade ne remonte que
 * jusqu'au cadre qui l'entoure : celles d'un sous-processus emboîté n'en sont pas, celles des chemins de son bord, si.
 */
export const escaladesDuCadre = (sousProcessus: SousProcessus): Escalade[] => {
  const trouvees: Escalade[] = [];
  const pile: (readonly Etape[])[] = [sousProcessus.chemins[0]?.etapes ?? []];
  while (pile.length)
    for (const etape of pile.pop() as readonly Etape[]) {
      if (etape.type === 'escalade') trouvees.push(etape);
      for (const chemin of etape.type === 'sous-processus' ? (etape.imprevus ?? []) : cheminsDe(etape)) pile.push(chemin.etapes);
    }
  return trouvees;
};

/** Tout ce que raconte le processus : la suite de ses étapes, puis ce qui peut arriver à tout moment. */
export const toutesLesEtapes = (processus: Pick<Processus, 'etapes' | 'aToutMoment'>): readonly Etape[] =>
  processus.aToutMoment ? [...processus.etapes, ...processus.aToutMoment] : processus.etapes;

/** Visite chaque étape, à toute profondeur, dans l'ordre du récit. */
export const parcourir = (
  etapes: readonly Etape[],
  visite: (etape: Etape, profondeur: number) => void,
  profondeur = 0,
): void => {
  for (const etape of etapes) {
    visite(etape, profondeur);
    for (const chemin of cheminsDe(etape)) parcourir(chemin.etapes, visite, profondeur + 1);
  }
};

/**
 * Les acteurs nommés dans le récit, dans l'ordre de première apparition. Le contenu d'un sous-processus n'en nomme
 * pas : il est tout entier chez l'acteur du sous-processus, quoi qu'en dise un fichier. Le chemin de son escalade,
 * lui, est hors du cadre : ses étapes ont chacune leur acteur.
 */
export const acteurs = (processus: Processus): string[] => {
  const vus: string[] = [];
  const visiter = (etapes: readonly Etape[]): void => {
    for (const etape of etapes) {
      const nom = etape.type === 'parallele' ? '' : etape.acteur.trim();
      if (nom && !vus.includes(nom)) vus.push(nom);
      for (const chemin of etape.type === 'sous-processus' ? (etape.imprevus ?? []) : cheminsDe(etape)) visiter(chemin.etapes);
    }
  };
  visiter(toutesLesEtapes(processus));
  return vus;
};

/** Les partenaires nommés dans le récit, hors du processus, dans l'ordre de première apparition. */
export const partenaires = (processus: Processus): string[] => {
  const noms: (string | undefined)[] = [processus.partenaireDuDeclencheur];
  parcourir(toutesLesEtapes(processus), (etape) => {
    if (etape.type === 'envoi' || etape.type === 'attente' || etape.type === 'activite') noms.push(etape.partenaire);
    if (etape.type === 'course') noms.push(...etape.chemins.map((c) => c.partenaire));
    if (aDesBords(etape)) noms.push(...(etape.imprevus ?? []).map((i) => i.partenaire));
    if (estATOutMoment(etape)) noms.push(etape.evenement.partenaire);
  });
  noms.push(processus.partenaireDuResultat);
  return [...new Set(noms.flatMap((nom) => (nom?.trim() ? [nom.trim()] : [])))];
};

/** Les documents nommés du processus, une fois chacun, à la casse et aux espaces près : les proposer évite d'en nommer deux pour un. */
export const nomsDeDocuments = (processus: Processus): string[] => nomsDesPieces(processus, (d) => !estUneBase(d));

/** Les bases et les registres nommés du processus, de même. */
export const nomsDeBases = (processus: Processus): string[] => nomsDesPieces(processus, estUneBase);

const nomsDesPieces = (processus: Processus, garder: (d: DocumentDEtape) => boolean): string[] => {
  const noms: string[] = [];
  parcourir(toutesLesEtapes(processus), (etape) => {
    if (etape.type !== 'activite') return;
    for (const d of etape.documents ?? []) if (garder(d) && d.nom.trim() && !noms.some((n) => memeDocument(n, d.nom))) noms.push(d.nom.trim());
  });
  return noms;
};

/** Les processus appelés par ce récit, avec répétitions, dans l'ordre du récit. */
export const appels = (processus: Processus): Id[] => {
  const cibles: Id[] = [];
  parcourir(toutesLesEtapes(processus), (etape) => {
    if (etape.type === 'appel' && etape.processusId !== null) cibles.push(etape.processusId);
  });
  return cibles;
};
