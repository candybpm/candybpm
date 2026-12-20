/**
 * Adaptateur : fichier BPMN 2.0 → récits (ADR « import BPMN de reprise »).
 *
 * Un fichier BPMN est un graphe ; le récit est fait de blocs emboîtés. On relit le graphe en partant du début, et l'on
 * suit chaque flèche. Une passerelle qui divise ouvre un bloc, dont chaque chemin court jusqu'à la jonction où ils se
 * retrouvent, ou jusqu'à une fin. Une flèche qui revient en arrière dessine une reprise, si elle part d'un contrôle qui
 * choisit entre refaire et poursuivre, et peut avoir d'autres réponses. Un schéma « bien rangé » se relit ainsi en entier.
 *
 * Quand les chemins d'un choix se retrouvent en des points différents, l'étape où ils arrivent n'est écrite qu'une fois :
 * un chemin y mène, les autres la rejoignent (« on rejoint »). Une fin où arrivent plusieurs chemins se recopie au bout de
 * chacun. Ce qui reste emmêlé (des branches menées en même temps, un secours ou une boucle qui se croisent) n'a pas
 * d'équivalent en récit : le processus est refusé, avec la raison.
 *
 * Ce que le récit ne sait pas dire (un signal, une compensation, un stock de données) n'est jamais perdu sans le dire :
 * un élément qu'on ne sait pas traduire devient l'étape la plus proche, marquée d'une note « à revoir », ou il est laissé
 * de côté ; chaque écart est noté dans les remarques rendues avec les récits. La mise en page du fichier est ignorée :
 * le schéma est recalculé. Un fichier exporté par l'atelier se relit sans aucune remarque, et le récit relu s'exporte
 * à l'identique : les tests le vérifient sur des récits tirés au hasard.
 *
 * Pur calcul : les identifiants viennent de l'appelant, comme partout dans le cœur.
 */

import { accepteLImprevu, aDesBords, arreteOuPas, avecCheminsChanges, dansLOrdreDuCadre, estATOutMoment, estUnRenvoi, examinerLesRenvois, interrompt, profondeurDuRecit, PROFONDEUR_MAX_DU_RECIT } from '@atelier/domaine';
import type {
  Activite,
  Appel,
  Attente,
  CheminDeCourse,
  CheminDeDecision,
  DocumentDEtape,
  NatureDuDeclencheur,
  Envoi,
  Escalade,
  Jalon,
  Etape,
  Fin,
  GenerateurId,
  Id,
  Imprevu,
  Issue,
  NatureDImprevu,
  NoteDEtape,
  Processus,
  SousProcessus,
  Repetition,
  ATOutMoment,
} from '@atelier/domaine';
import type { Langue } from './lecture';
import { reglagesDExecution, type ReglagesDExecution } from './reglages-d-execution';
import { descendants, enfantsNommes, lireXml, type ElementXml } from './xml';

/* ---------- Ce que l'import rend ---------- */

/** Pourquoi un processus du fichier n'a pas pu se relire en récit. */
export type RaisonDuRefus =
  /** Des chemins se retrouvent en des points différents, là où le récit ne peut pas dire « on rejoint ». */
  | 'jonctions-croisees'
  /** Une flèche revient en arrière sans partir d'un contrôle qui choisit entre refaire et poursuivre. */
  | 'boucle-libre'
  /** Un chemin parti à côté d'un travail, sans l'interrompre, rejoint la suite au lieu de s'achever. */
  | 'chemin-a-cote-qui-rejoint'
  /** Aucun événement de début, ni élément par lequel entrer. */
  | 'sans-debut'
  /** Des blocs emboîtés plus profond qu'un récit qu'on lit : l'atelier ne saurait plus le relire. */
  | 'trop-imbrique';

export type Remarque =
  /** Des réglages posés pour un moteur d'exécution, ou propres à un outil : l'atelier ne les garde pas. */
  | ReglagesDExecution
  /** Un élément traduit par le plus proche que le récit sache dire. */
  | { readonly code: 'approche'; readonly processus: string; readonly element: string; readonly nom: string }
  /** Un élément laissé de côté : le récit n'a rien pour le dire. */
  | { readonly code: 'ignore'; readonly processus: string; readonly element: string; readonly nom: string }
  /** Un processus refusé : son schéma ne se range pas en blocs. */
  | { readonly code: 'refuse'; readonly processus: string; readonly raison: RaisonDuRefus }
  /** Un appel vers un processus absent du fichier : il reste à choisir. */
  | { readonly code: 'appel-a-choisir'; readonly processus: string; readonly nom: string }
  /** Un appel qui fermerait une boucle d'appels, que l'atelier interdit : il reste à choisir. */
  | { readonly code: 'appel-circulaire'; readonly processus: string; readonly nom: string };

export type ImportBpmn =
  | {
      readonly ok: true;
      /** Les récits, dans l'ordre du fichier ; les appels entre eux sont reliés. */
      readonly processus: readonly Processus[];
      /** Celui qu'on ouvre : le premier que personne n'appelle. */
      readonly principal: Id;
      readonly remarques: readonly Remarque[];
      /**
       * De quel élément du fichier vient chaque élément du récit, par leurs identifiants : un processus, une étape, un
       * document, un imprévu ; pour le chemin d'un choix, la flèche qui l'ouvre ; pour celui d'une course, l'événement attendu.
       */
      readonly origines: ReadonlyMap<Id, string>;
    }
  | { readonly ok: false; readonly pourquoi: 'pas-du-bpmn' | 'aucun-processus' | 'trop-gros'; readonly remarques: readonly Remarque[] };

/** Au-delà de ces caractères, un fichier n'est pas un schéma qu'on raconte : il est refusé sans être lu. */
export const TAILLE_MAX_BPMN = 10_000_000;

/* ---------- Les mots ---------- */

const MOTS: Record<Langue, { aRevoir: (element: string) => string; foisAuPlus: (n: string) => string; verifieAvant: string }> = {
  fr: { aRevoir: (e) => `À revoir : importé d’un élément « ${e} », que le récit ne sait pas dire tel quel.`, foisAuPlus: (n) => `À refaire ${n} fois au plus.`, verifieAvant: 'La condition se vérifie avant de commencer : ce travail peut ne pas être fait du tout.' },
  en: { aRevoir: (e) => `To review: imported from a “${e}” element, which the story cannot say as it is.`, foisAuPlus: (n) => `To be done again ${n} times at most.`, verifieAvant: 'The condition is checked before starting: this work may not be done at all.' },
};

/** Ce que l'export de l'atelier écrit faute de mieux, dans ses deux langues : relu, c'est un blanc. */
const SANS_NOM = new Set(['Processus sans nom', 'Untitled process']);
const ACTEUR_A_PRECISER = new Set(['Acteur à préciser', 'Actor to be named']);
const A_CHOISIR = new Set(['Processus à choisir', 'Process to be chosen']);
const A_PRECISER = new Set(['élément à préciser', 'item to be specified']);
const POUR_CHAQUE = /^(?:Pour chaque :|For each:)\s*(.*)$/s;
const SERVICE = /^(?:Service|Department)\s*:\s*(.*)$/;
const BENEFICIAIRE = /^(?:Bénéficiaire|Beneficiary)\s*:\s*(.*)$/;

/* ---------- Le graphe d'un niveau ---------- */

const TACHES = new Set(['task', 'userTask', 'manualTask', 'serviceTask', 'scriptTask', 'businessRuleTask', 'sendTask', 'receiveTask']);
const PASSERELLES = new Set(['exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'eventBasedGateway', 'complexGateway']);
const NOEUDS_DE_FLUX = new Set([
  ...TACHES,
  ...PASSERELLES,
  'callActivity', 'subProcess', 'transaction', 'adHocSubProcess',
  'startEvent', 'endEvent', 'intermediateCatchEvent', 'intermediateThrowEvent', 'boundaryEvent',
]);
/** Ce qui accompagne le flux sans en être un nœud : on le lit à part, ou il n'a rien à dire au récit. */
const A_PART = new Set([
  'sequenceFlow', 'laneSet', 'documentation', 'extensionElements', 'dataObject', 'dataObjectReference', 'textAnnotation',
  'association', 'property', 'ioSpecification', 'incoming', 'outgoing', 'multiInstanceLoopCharacteristics',
  'standardLoopCharacteristics', 'dataInputAssociation', 'dataOutputAssociation',
]);
const DEFINITIONS = [
  'timerEventDefinition', 'messageEventDefinition', 'errorEventDefinition', 'escalationEventDefinition', 'terminateEventDefinition',
  'signalEventDefinition', 'conditionalEventDefinition', 'compensateEventDefinition', 'cancelEventDefinition', 'linkEventDefinition',
];

interface Flux {
  readonly id: string;
  readonly de: string;
  readonly vers: string;
  readonly nom: string;
}

interface Noeud {
  readonly id: string;
  readonly balise: string;
  readonly nom: string;
  readonly element: ElementXml;
  readonly entrants: Flux[];
  readonly sortants: Flux[];
  /** Les événements posés sur son bord. */
  readonly bords: Noeud[];
}

/** Ce que porte un événement : `timer`, `message`… ; `null` s'il n'en dit rien ; `multiple` s'il en dit plusieurs. */
const definitionDe = (element: ElementXml): string | null => {
  const defs = element.enfants.filter((e) => DEFINITIONS.includes(e.nom));
  if (defs.length > 1) return 'multiple';
  return defs[0] ? defs[0].nom.replace('EventDefinition', '') : null;
};

/** La condition écrite dans la définition d'un événement conditionnel : sans nom, l'événement la dit encore. */
const conditionEcrite = (element: ElementXml): string =>
  element.enfants.find((e) => e.nom === 'conditionalEventDefinition')?.enfants.find((e) => e.nom === 'condition')?.texte.trim() ?? '';

/** Le nom technique d'un élément, pour les remarques : sa balise, et ce qu'il porte. */
const genreLisible = (element: ElementXml): string => {
  const def = definitionDe(element);
  return def ? `${element.nom} · ${def}` : element.nom;
};

const texteDe = (element: ElementXml | undefined): string => (element?.texte ?? '').trim();
const nomDe = (element: ElementXml): string => (element.attributs.name ?? '').trim();

/** Le graphe d'un processus ou d'un sous-processus : ses nœuds, ses entrées, et quelles flèches reviennent en arrière. */
interface Niveau {
  readonly noeuds: Map<string, Noeud>;
  readonly entrees: readonly Noeud[];
  /** Les flèches qui reviennent vers un nœud encore ouvert quand on parcourt le graphe depuis son entrée. */
  readonly retours: ReadonlySet<string>;
  /** Les éléments que le niveau contient sans savoir les dire. */
  readonly etrangers: readonly ElementXml[];
  /** Les bouts de chemin qui rejoignent un nœud écrit ailleurs : le nœud ajouté au bout, et celui qu'il vise. */
  readonly renvois: Map<string, Noeud>;
  /** Les fins recopiées au bout des chemins, et ce qui y menait : on les a dites, même sans plus y passer. */
  readonly recopies: Set<string>;
}

const ajouter = (niveau: Niveau, balise: string, element: ElementXml = { nom: balise, attributs: {}, enfants: [], texte: '', vocabulaire: { prefixe: '', espace: '' }, etrangers: [] }): Noeud => {
  const n: Noeud = { id: `${AJOUTE}${niveau.noeuds.size}`, balise, nom: nomDe(element), element, entrants: [], sortants: [], bords: [] };
  niveau.noeuds.set(n.id, n);
  return n;
};

/** Mène une flèche ailleurs, en gardant son rang parmi celles qui sortent du même nœud. */
const detourner = (niveau: Niveau, f: Flux, cible: Noeud): Flux => {
  const neuf: Flux = { ...f, vers: cible.id };
  const sortants = niveau.noeuds.get(f.de)?.sortants;
  sortants?.splice(sortants.indexOf(f), 1, neuf);
  const entrants = niveau.noeuds.get(f.vers)?.entrants;
  entrants?.splice(entrants.indexOf(f), 1);
  cible.entrants.push(neuf);
  return neuf;
};

/** Réunit des flèches qui vont au même nœud en une jonction posée juste avant lui ; rend cette jonction. */
const regrouper = (niveau: Niveau, fleches: readonly Flux[], cible: Noeud): Noeud => {
  const jonction = ajouter(niveau, 'exclusiveGateway');
  for (const f of fleches) detourner(niveau, f, jonction);
  const suite: Flux = { id: jonction.id, de: jonction.id, vers: cible.id, nom: '' };
  jonction.sortants.push(suite);
  cible.entrants.push(suite);
  return jonction;
};

/** Les nœuds que la lecture ajoute portent un identifiant qu'aucun fichier ne peut écrire. */
const AJOUTE = '\u0000';
/** Un renvoi vise d'abord un nœud du fichier ; il trouve son étape une fois tout le niveau écrit. */
const VERS_LE_NOEUD = '\u0000>';

/** Le nom d'un lien : celui de sa définition, ou à défaut celui de l'événement. */
const nomDuLien = (e: ElementXml): string => (enfantsNommes(e, 'linkEventDefinition')[0]?.attributs.name ?? '').trim() || nomDe(e);

/**
 * Les liens d'un niveau : le rond d'où l'on part mène à celui du même nom, plus loin sur la page. C'est une flèche qu'on
 * n'a pas tracée ; on la suit. Un lien sans son pareil, ou dont deux ronds se disputent l'arrivée, reste ce qu'il est.
 */
const liensDe = (conteneur: ElementXml): ReadonlyMap<string, string> => {
  const desLiens = (balise: string): ElementXml[] => enfantsNommes(conteneur, balise).filter((e) => definitionDe(e) === 'link' && nomDuLien(e) !== '');
  const arrivees = desLiens('intermediateCatchEvent');
  return new Map(
    desLiens('intermediateThrowEvent').flatMap((depart): [string, string][] => {
      const [arrivee, autre] = arrivees.filter((a) => nomDuLien(a) === nomDuLien(depart));
      return arrivee && !autre ? [[depart.attributs.id ?? '', arrivee.attributs.id ?? '']] : [];
    }),
  );
};

const lireNiveau = (conteneur: ElementXml): Niveau => {
  const noeuds = new Map<string, Noeud>();
  const etrangers: ElementXml[] = [];
  // Un élément inconnu que des flèches relient est un nœud du flux : il deviendra l'étape la plus proche.
  const relies = new Set(enfantsNommes(conteneur, 'sequenceFlow').flatMap((f) => [f.attributs.sourceRef, f.attributs.targetRef]));
  const liens = liensDe(conteneur);
  // Un rond de lien suivi ne fait rien de lui-même : il se traverse, comme un losange où rien ne se choisit.
  const traverses = new Set([...liens].flat());
  for (const e of conteneur.enfants) {
    const id = e.attributs.id;
    if (id && (NOEUDS_DE_FLUX.has(e.nom) || (relies.has(id) && !A_PART.has(e.nom)))) noeuds.set(id, { id, balise: traverses.has(id) ? 'exclusiveGateway' : e.nom, nom: nomDe(e), element: e, entrants: [], sortants: [], bords: [] });
    else if (!A_PART.has(e.nom) && !DEFINITIONS.includes(e.nom)) etrangers.push(e);
  }
  for (const f of enfantsNommes(conteneur, 'sequenceFlow')) {
    const nom = nomDe(f) || texteDe(enfantsNommes(f, 'conditionExpression')[0]);
    const flux: Flux = { id: f.attributs.id ?? '', de: f.attributs.sourceRef ?? '', vers: f.attributs.targetRef ?? '', nom };
    noeuds.get(flux.de)?.sortants.push(flux);
    noeuds.get(flux.vers)?.entrants.push(flux);
  }
  for (const [de, vers] of liens) {
    const flux: Flux = { id: `${AJOUTE}${de}`, de, vers, nom: '' };
    noeuds.get(de)?.sortants.push(flux);
    noeuds.get(vers)?.entrants.push(flux);
  }
  // Les chemins d'une ouverture, dans l'ordre où l'élément liste ses flèches sortantes ; à défaut, celui du fichier.
  for (const n of noeuds.values()) {
    const ordre = enfantsNommes(n.element, 'outgoing').map(texteDe);
    const rang = (f: Flux): number => (ordre.includes(f.id) ? ordre.indexOf(f.id) : ordre.length);
    n.sortants.sort((a, b) => rang(a) - rang(b));
  }
  for (const n of noeuds.values()) if (n.balise === 'boundaryEvent') noeuds.get(n.element.attributs.attachedToRef ?? '')?.bords.push(n);
  const debuts = [...noeuds.values()].filter((n) => n.balise === 'startEvent');
  // Sans événement de début, on entre par ce que rien ne précède (hors bords et sous-processus d'événement).
  const entrees = debuts.length
    ? debuts
    : [...noeuds.values()].filter((n) => !n.entrants.length && n.balise !== 'boundaryEvent' && n.element.attributs.triggeredByEvent !== 'true');
  // Parcours en profondeur depuis l'entrée : une flèche vers un nœud encore sur la pile revient en arrière.
  const retours = new Set<string>();
  // Sans récursion : un long fil ne doit pas épuiser la pile.
  const etat = new Map<string, 'ouvert' | 'ferme'>();
  const suivantsDe = (n: Noeud) => [...n.sortants.map((f) => ({ flux: f as Flux | null, vers: f.vers })), ...n.bords.map((b) => ({ flux: null, vers: b.id }))];
  const [entree] = entrees;
  const pile = entree ? [{ noeud: entree, suivants: suivantsDe(entree), i: 0 }] : [];
  if (entree) etat.set(entree.id, 'ouvert');
  while (pile.length) {
    const haut = pile[pile.length - 1] as (typeof pile)[number];
    const suivant = haut.suivants[haut.i++];
    if (!suivant) {
      etat.set(haut.noeud.id, 'ferme');
      pile.pop();
      continue;
    }
    const cible = noeuds.get(suivant.vers);
    if (!cible) continue;
    const vu = etat.get(cible.id);
    if (vu === 'ouvert' && suivant.flux) retours.add(suivant.flux.id);
    else if (vu === undefined) {
      etat.set(cible.id, 'ouvert');
      pile.push({ noeud: cible, suivants: suivantsDe(cible), i: 0 });
    }
  }
  return { noeuds, entrees, retours, etrangers, renvois: new Map(), recopies: new Set() };
};

/* ---------- La traduction ---------- */

class Emmele extends Error {
  constructor(readonly raison: RaisonDuRefus) {
    super(raison);
  }
}

/** Le graphe vient d'être retouché en amont de ce qu'on a déjà suivi : on reprend la lecture du niveau. */
class ARelire extends Error {}
/** Un schéma si emmêlé qu'il faudrait le reprendre plus souvent ne donnerait pas un récit qu'on lit. */
const RELECTURES_MAX = 200;

/** Comment s'arrête un chemin qu'on suit. */
type Arret =
  /** Il arrive à un événement de fin. */
  | { readonly sorte: 'fin'; readonly noeud: Noeud }
  /** Il arrive là où d'autres chemins le rejoignent, sans y entrer : c'est au bloc ouvert de le franchir. */
  | { readonly sorte: 'jonction'; readonly noeud: Noeud; readonly flux: Flux }
  /** Il rejoint une étape écrite ailleurs. */
  | { readonly sorte: 'renvoi'; readonly noeud: Noeud }
  /** Il revient en arrière, vers l'entrée d'une reprise. */
  | { readonly sorte: 'retour'; readonly noeud: Noeud }
  /** Il a trouvé le contrôle de la reprise qu'on parcourt : de quoi la bâtir, puis la suite déjà suivie. */
  | { readonly sorte: 'controle'; readonly controle: Noeud; readonly corrections: Etape[]; readonly sortie: Flux; readonly retour: Flux; readonly autres: readonly CheminDeDecision[]; readonly apres: Parcours }
  /** Tous ses chemins se sont arrêtés plus tôt : il ne va nulle part. */
  | { readonly sorte: 'termine' };

interface Parcours {
  readonly etapes: Etape[];
  readonly arret: Arret;
}

/** Ce qu'une étape ou un bloc rend : ses étapes, puis où reprendre ; ou, s'il ne rend pas la main, comment il s'arrête. */
type Bloc = { readonly etapes: Etape[]; readonly suite: { readonly flux: Flux } | { readonly noeud: Noeud } } | (Parcours & { readonly suite?: undefined });

const continue_ = (p: Parcours): boolean => p.arret.sorte !== 'fin' && p.arret.sorte !== 'termine' && p.arret.sorte !== 'renvoi';

interface Contexte {
  readonly niveau: Niveau;
  /** L'acteur de chaque nœud, d'après les couloirs ; dans un sous-processus, celui du sous-processus. */
  readonly acteurDe: (id: string) => string;
  /** L'entrée de la reprise qu'on parcourt, s'il y en a une, et le contexte d'où l'on y est entré. */
  readonly boucle: { readonly entree: Noeud; readonly dehors: Contexte; /** Le contrôle est trouvé : on suit ses corrections. */ readonly enCorrection?: true } | null;
  /**
   * La fin du fil qu'on suit : la dernière du fichier qu'il peut atteindre, comme l'atelier écrit la fin d'un fil après
   * celles de ses chemins. Un chemin qui y arrive va où va le fil : il n'a pas de fin à lui.
   */
  readonly finDuFil: Noeud | null;
  /** Le fil est mené à côté d'un travail : il s'achève sur une fin sans nom. */
  readonly aCote: boolean;
}

/** Les débuts que le récit sait dire ; un autre est repris comme un événement quelconque, et signalé. */
const NATURES_DU_DEBUT: Readonly<Record<string, NatureDuDeclencheur | undefined>> = { timer: 'echeance', message: 'message', conditional: 'condition' };

/** Ce qu'on a lu du fichier autour d'un processus, et ce qu'on en note. */
interface Lecteur {
  readonly gen: GenerateurId;
  readonly langue: Langue;
  readonly processus: string;
  readonly remarques: Remarque[];
  /** Les notes posées sur chaque élément par une annotation. */
  readonly notesDe: ReadonlyMap<string, readonly string[]>;
  /** Le partenaire relié à chaque élément par un flux de message. */
  readonly partenaireDe: ReadonlyMap<string, string>;
  /** Chaque objet de données et chaque entrepôt, par l'identifiant de sa référence ou de lui-même, dans l'ordre du fichier. */
  readonly donnees: ReadonlyMap<string, Pick<DocumentDEtape, 'nom' | 'nature'>>;
  /** Les entrepôts qu'une tâche consulte ou met à jour ; les autres, le récit n'a pas d'étape où les dire. */
  readonly basesReliees: ReadonlySet<string>;
  /** Les sous-processus repliés dans le diagramme. */
  readonly replies: ReadonlySet<string>;
  /** Les appels à relier une fois tous les processus lus : étape → identifiant du processus appelé dans le fichier. */
  readonly appels: Map<Id, string>;
  /** L'élément du fichier d'où vient chaque élément du récit. */
  readonly origines: Map<Id, string>;
  /** Le graphe de chaque sous-processus déjà lu, avec ses retouches : une relecture de ce qui l'entoure le retrouve. */
  readonly niveaux: Map<ElementXml, Niveau>;
}

const niveauDe = (l: Lecteur, conteneur: ElementXml): Niveau => {
  const niveau = l.niveaux.get(conteneur) ?? lireNiveau(conteneur);
  l.niveaux.set(conteneur, niveau);
  return niveau;
};

/** Un identifiant neuf, dont on retient de quel élément du fichier il vient. */
const tirer = (l: Lecteur, prefixe: string, dOu: string): Id => {
  const id = l.gen(prefixe);
  if (dOu) l.origines.set(id, dOu);
  return id;
};

const noter = (l: Lecteur, code: 'approche' | 'ignore', element: ElementXml | string, nom = ''): void => {
  l.remarques.push({ code, processus: l.processus, element: typeof element === 'string' ? element : genreLisible(element), nom: typeof element === 'string' ? nom : nomDe(element) });
};

/** Ce que le récit n'a pas su dire d'un niveau. Un entrepôt relié à une tâche, lui, est dit sous son étape. */
const laisser = (l: Lecteur, etrangers: readonly ElementXml[]): void => {
  for (const e of etrangers) if (!l.basesReliees.has(e.attributs.id ?? '')) noter(l, 'ignore', e);
};

/** Ce qu'une boucle standard précise et que le récit ne dit pas, un nombre de tours, une vérification avant : gardé en note. */
const precisionsDeLaBoucle = (l: Lecteur, e: ElementXml): string[] => {
  const { loopMaximum, testBefore } = enfantsNommes(e, 'standardLoopCharacteristics')[0]?.attributs ?? {};
  return [...(loopMaximum ? [MOTS[l.langue].foisAuPlus(loopMaximum)] : []), ...(testBefore === 'true' ? [MOTS[l.langue].verifieAvant] : [])];
};

/** Les notes d'un élément, et une note « à revoir » s'il a fallu l'approcher. */
const notesPour = (l: Lecteur, id: string, aRevoir: ElementXml | null = null, plus: readonly string[] = []): { notes?: NoteDEtape[] } => {
  const textes = [...(l.notesDe.get(id) ?? []), ...plus, ...(aRevoir === null ? [] : [MOTS[l.langue].aRevoir(genreLisible(aRevoir))])];
  return textes.length ? { notes: textes.map((texte) => ({ id: l.gen('note'), texte })) } : {};
};

/**
 * La boucle d'une activité, d'un sous-processus ou d'un appel. Multi-instance, la documentation dit sur quoi elle porte, si
 * l'atelier l'a écrite ; standard, elle porte sa condition.
 */
const repetitionDe = (e: ElementXml): { repetition?: Repetition } => {
  const boucle = enfantsNommes(e, 'standardLoopCharacteristics')[0];
  if (boucle) return { repetition: { quoi: texteDe(enfantsNommes(boucle, 'loopCondition')[0]), mode: 'tant-que' } };
  const multi = enfantsNommes(e, 'multiInstanceLoopCharacteristics')[0];
  if (!multi) return {};
  const quoi = enfantsNommes(e, 'documentation').map((d) => POUR_CHAQUE.exec(texteDe(d))?.[1]?.trim()).find((q) => q !== undefined) ?? '';
  return { repetition: { quoi: A_PRECISER.has(quoi) ? '' : quoi, mode: multi.attributs.isSequential === 'true' ? 'a-la-suite' : 'en-meme-temps' } };
};

const partenaireDe = (l: Lecteur, id: string): { partenaire?: string } => {
  const p = l.partenaireDe.get(id);
  return p ? { partenaire: p } : {};
};


/** Le contenu d'un sous-processus ; `escaladeFinit` : le bord qui rattrape ses escalades l'arrête. */
interface CadreLu {
  readonly escaladeFinit: boolean;
}
const annuleLeTravail = (bord: Noeud): boolean => bord.element.attributs.cancelActivity !== 'false';
const cadreDe = (n: Noeud): CadreLu => {
  const bord = n.bords.find((b) => definitionDe(b.element) === 'escalation');
  return { escaladeFinit: bord !== undefined && annuleLeTravail(bord) };
};

/** La nature d'un imprévu selon ce que porte l'événement de bord, et s'il interrompt. */
const NATURE_DU_BORD: Readonly<Record<string, { readonly interrompt: NatureDImprevu; readonly aCote: NatureDImprevu }>> = {
  timer: { interrompt: 'delai', aCote: 'relance' },
  error: { interrompt: 'echec', aCote: 'relance' },
  message: { interrompt: 'message', aCote: 'message' },
  conditional: { interrompt: 'condition', aCote: 'condition' },
  escalation: { interrompt: 'escalade', aCote: 'escalade' },
};

interface NiveauTraduit {
  readonly etapes: Etape[];
  readonly moments: ATOutMoment[];
  readonly debut: Noeud | null;
  readonly fin: Noeud | null;
}

/** Traduit un niveau, en reprenant la lecture chaque fois que le graphe a dû être retouché en amont. */
const traduireNiveau = (l: Lecteur, niveau: Niveau, acteurDe: (id: string) => string, cadre: CadreLu | null = null, racine = false): NiveauTraduit => {
  const [remarques, origines, appels] = [l.remarques.length, new Map(l.origines), new Map(l.appels)];
  for (let relectures = 0; relectures < RELECTURES_MAX; relectures += 1)
    try {
      return traduireUneFois(l, niveau, acteurDe, cadre, racine);
    } catch (e) {
      if (!(e instanceof ARelire)) throw e;
      // Rien de la lecture abandonnée ne reste.
      l.remarques.length = remarques;
      for (const [memoire, avant] of [[l.origines, origines], [l.appels, appels]] as const) {
        memoire.clear();
        for (const [id, dOu] of avant) memoire.set(id, dOu);
      }
    }
  throw new Emmele('jonctions-croisees');
};

/**
 * `cadre` : le niveau est le contenu d'un sous-processus. Une fin erreur y fait échouer le sous-processus, une fin escalade y
 * fait remonter un problème ; ailleurs, rien ne les rattrape, et elles deviennent des fins ordinaires, approchées.
 */
const traduireUneFois = (l: Lecteur, niveau: Niveau, acteurDe: (id: string) => string, cadre: CadreLu | null, racine: boolean): NiveauTraduit => {
  const finDe = (n: Noeud): Fin => {
    const def = definitionDe(n.element);
    if (def === 'terminate') return { libelle: n.nom, arreteTout: true };
    if (def === 'error' && cadre) return { libelle: n.nom, echec: true };
    if (!cadre && (def === 'error' || def === 'escalation')) noter(l, 'approche', n.element);
    return { libelle: n.nom };
  };
  /** Une fin qui fait remonter un problème : l'étape le dit, et le chemin s'achève après elle. */
  const faitRemonter = (n: Noeud): boolean => cadre !== null && definitionDe(n.element) === 'escalation';
  /** Une fin qui arrête le sous-processus n'achève jamais son fil : l'échec, ou le problème qui remonte, si son bord dit qu'il l'arrête. */
  const arreteLeCadre = (n: Noeud): boolean => (cadre !== null && definitionDe(n.element) === 'error') || (faitRemonter(n) && cadre?.escaladeFinit === true);
  /** Les nœuds dont on a tiré quelque chose : les autres seront signalés, rien ne se perd sans le dire. */
  const vus = new Set<string>();
  /** Où le récit en est quand on entre dans chaque nœud : l'étape qui s'y écrit est celle qu'un renvoi rejoint. */
  const places = new Map<string, { readonly etapes: readonly Etape[]; readonly rang: number }>();

  /** Une flèche qui, en ne suivant que des flèches vers l'avant, revient vers cette entrée de reprise. */
  const revientA = (depart: Flux, entree: Noeud): boolean => {
    const deja = new Set<string>();
    const file: Flux[] = [depart];
    while (file.length) {
      const f = file.pop() as Flux;
      if (niveau.retours.has(f.id)) {
        if (f.vers === entree.id) return true;
        continue;
      }
      const n = niveau.noeuds.get(f.vers);
      if (!n || deja.has(n.id)) continue;
      deja.add(n.id);
      file.push(...n.sortants, ...n.bords.flatMap((b) => b.sortants));
    }
    return false;
  };

  /**
   * La dernière fin, dans l'ordre du fichier, qu'on atteint depuis ce nœud en allant vers l'avant ; aucune si le fil
   * revient vers une reprise qui l'entoure : il s'achève en y revenant. Celle d'un chemin mené à côté n'est jamais la sienne.
   */
  const ordre = new Map([...niveau.noeuds.keys()].map((id, i) => [id, i]));
  const derniereFinDepuis = (depart: Noeud): Noeud | null => {
    const vus = new Set<string>([depart.id]);
    const file = [depart];
    let derniere: Noeud | null = null;
    while (file.length) {
      const n = file.pop() as Noeud;
      if (n.balise === 'endEvent' && !arreteLeCadre(n) && (!derniere || (ordre.get(n.id) ?? 0) > (ordre.get(derniere.id) ?? 0))) derniere = n;
      for (const suivant of [...n.sortants.filter((f) => !niveau.retours.has(f.id)).map((f) => niveau.noeuds.get(f.vers)), ...n.bords.filter(annuleLeTravail)])
        if (suivant && !vus.has(suivant.id)) {
          vus.add(suivant.id);
          file.push(suivant);
        }
    }
    const revient = [...vus].some((id) => niveau.noeuds.get(id)?.sortants.some((f) => niveau.retours.has(f.id) && !vus.has(f.vers)));
    return revient ? null : derniere;
  };

  /** Les nœuds qu'on atteint depuis une flèche en allant vers l'avant. */
  const portee = (depart: Flux): Set<string> => {
    const vus = new Set<string>();
    const file = [depart.vers];
    while (file.length) {
      const id = file.pop() as string;
      const n = niveau.noeuds.get(id);
      if (!n || vus.has(id)) continue;
      vus.add(id);
      file.push(...n.sortants.filter((f) => !niveau.retours.has(f.id)).map((f) => f.vers), ...n.bords.map((b) => b.id));
    }
    return vus;
  };

  /**
   * Une flèche sort-elle de la boucle vers la suite du fil qui l'entoure : sa fin, ou une reprise plus large ? Si ce fil
   * n'a pas de fin à lui, c'est le chemin qui revient qui tranche : celui du contrôle revient sans croiser d'autre choix
   * qui sorte de la boucle, celui d'une décision du corps passe par le contrôle.
   */
  const sortDeLaBoucle = (f: Flux, retour: Flux, boucle: NonNullable<Contexte['boucle']>): boolean => {
    // Revenir tout de suite vers une reprise plus large, c'est en sortir.
    if (niveau.retours.has(f.id)) return f.vers !== boucle.entree.id;
    const loin = portee(f);
    // Rejoindre une étape écrite ailleurs, c'est en sortir aussi : on ne le fait jamais depuis le corps d'une reprise.
    if ([...loin].some((id) => niveau.renvois.has(id))) return true;
    const finDehors = boucle.dehors.finDuFil;
    // Un chemin qui rejoint une étape d'ailleurs peut finir avant cette fin-là : si aucune sortie n'y mène, elle ne dit rien.
    const yMene = (n: Noeud): boolean => {
      const sorties = n.sortants.filter((x) => !revientA(x, boucle.entree));
      return n.balise === 'exclusiveGateway' && sorties.length > 0 && n.sortants.length - sorties.length === 1 && sorties.some((x) => finDehors !== null && portee(x).has(finDehors.id));
    };
    if (finDehors && [...portee({ id: '', de: '', vers: boucle.entree.id, nom: '' })].some((id) => yMene(niveau.noeuds.get(id) as Noeud))) return loin.has(finDehors.id);
    const versPlusLarge = [...loin].some((id) => niveau.noeuds.get(id)?.sortants.some((x) => niveau.retours.has(x.id) && x.vers !== boucle.entree.id && !loin.has(x.vers)));
    if (versPlusLarge) return true;
    const traverse = niveau.retours.has(retour.id) ? new Set<string>() : portee(retour);
    return ![...traverse].some((id) => {
      const g = niveau.noeuds.get(id);
      // Revenir vers une reprise intérieure, ce n'est pas sortir ; vers une reprise plus large, qu'on n'a pas croisée, si.
      const sort = (x: Flux): boolean => (niveau.retours.has(x.id) ? x.vers !== boucle.entree.id && !traverse.has(x.vers) : !revientA(x, boucle.entree));
      return g?.balise === 'exclusiveGateway' && g.sortants.length > 1 && g.sortants.some((x) => revientA(x, boucle.entree)) && g.sortants.some(sort);
    });
  };

  const arrivees = (n: Noeud): number => n.entrants.filter((f) => !niveau.retours.has(f.id)).length;

  /** Une passerelle qui divise ; celle qui n'a qu'un chemin le dit elle-même. */
  const ouvreUnBloc = (n: Noeud): boolean => PASSERELLES.has(n.balise) && (n.sortants.length > 1 || n.balise === 'eventBasedGateway' || n.element.attributs.gatewayDirection === 'Diverging');

  /** Là où des chemins se retrouvent : une passerelle qui rassemble, ou une étape où arrivent plusieurs flèches. */
  const estUneJonction = (n: Noeud): boolean => {
    // Une jonction exclusive où n'arrive qu'une flèche ne rassemble rien : elle se traverse.
    // Une passerelle qui rassemble et divise à la fois rassemble d'abord : on ne la lit qu'une fois.
    return arrivees(n) > 1 || (PASSERELLES.has(n.balise) && n.sortants.length <= 1 && n.element.attributs.gatewayDirection === 'Converging' && n.balise !== 'exclusiveGateway');
  };

  /** La fin où ce nœud mène sans rien faire d'autre, et les nœuds traversés pour y aller. */
  const finDirecte = (depart: Noeud): { readonly fin: Noeud; readonly par: readonly string[] } | null => {
    const par: string[] = [];
    let n: Noeud | undefined = depart;
    while (n && !par.includes(n.id)) {
      par.push(n.id);
      if (n.balise === 'endEvent') return faitRemonter(n) ? null : { fin: n, par };
      const [sortie]: Flux[] = n.sortants;
      if (n.balise !== 'exclusiveGateway' || n.sortants.length !== 1 || !sortie || niveau.retours.has(sortie.id)) return null;
      n = niveau.noeuds.get(sortie.vers);
    }
    return null;
  };

  /** Un chemin arrêté là où d'autres arrivent aussi, et qui n'y trouve qu'une fin : il a la sienne, la même. */
  const avecSaFin = <P extends Parcours>(p: P): P => {
    const directe = p.arret.sorte === 'jonction' ? finDirecte(p.arret.noeud) : null;
    if (p.arret.sorte !== 'jonction' || !directe) return p;
    const copie = ajouter(niveau, 'endEvent', directe.fin.element);
    detourner(niveau, p.arret.flux, copie);
    for (const id of directe.par) niveau.recopies.add(id);
    return { ...p, arret: { sorte: 'fin', noeud: copie } };
  };

  /** Suit un chemin depuis une flèche, ou depuis un nœud où l'on entre sans s'arrêter à sa jonction. */
  const suivre = (dehors: Contexte, depart: { flux: Flux } | { noeud: Noeud }, aCote = false): Parcours => {
    const premier = 'noeud' in depart ? depart.noeud : niveau.noeuds.get(depart.flux.vers);
    const derniere = premier ? derniereFinDepuis(premier) : null;
    // Un fil mené à côté s'achève sur une fin sans nom ni signe : une fin nommée y est celle d'un de ses chemins.
    const finDuFil = aCote && derniere && (derniere.nom || definitionDe(derniere.element)) ? null : derniere;
    const ctx: Contexte = { ...dehors, finDuFil, aCote };
    const etapes: Etape[] = [];
    let ici: { flux: Flux } | { noeud: Noeud } = depart;
    for (;;) {
      let n: Noeud;
      if ('noeud' in ici) n = ici.noeud;
      else {
        const f = ici.flux;
        const cible = niveau.noeuds.get(f.vers);
        if (!cible) return { etapes, arret: { sorte: 'termine' } };
        if (niveau.retours.has(f.id)) return { etapes, arret: { sorte: 'retour', noeud: cible } };
        const vise = niveau.renvois.get(cible.id);
        if (vise) return { etapes, arret: { sorte: 'renvoi', noeud: vise } };
        // L'entrée d'une reprise : une seule flèche y arrive par l'avant, une autre y revient d'un contrôle plus loin.
        const entreeDeReprise = cible.entrants.some((x) => niveau.retours.has(x.id));
        if (!entreeDeReprise && estUneJonction(cible)) return { etapes, arret: { sorte: 'jonction', noeud: cible, flux: f } };
        if (entreeDeReprise && arrivees(cible) > 1) {
          // Plusieurs chemins mènent à la reprise : ils se retrouvent juste avant elle.
          if (PASSERELLES.has(cible.balise) && cible.balise !== 'exclusiveGateway') throw new Emmele('boucle-libre');
          const avant = regrouper(niveau, cible.entrants.filter((x) => !niveau.retours.has(x.id)), cible);
          return { etapes, arret: { sorte: 'jonction', noeud: avant, flux: avant.entrants.find((x) => x.id === f.id && x.de === f.de) as Flux } };
        }
        n = cible;
      }
      vus.add(n.id);
      places.set(n.id, { etapes, rang: etapes.length });
      const bloc: Bloc =
        'flux' in ici && n.entrants.some((x) => niveau.retours.has(x.id))
          ? repriser(ctx, n)
          : n.balise === 'endEvent'
            ? faitRemonter(n)
              ? { etapes: [escaladeDe(n, acteurDe(n.id))], arret: arreteLeCadre(n) ? { sorte: 'termine' } : { sorte: 'fin', noeud: n } }
              : { etapes: [], arret: { sorte: 'fin', noeud: n } }
            : ouvreUnBloc(n)
              ? ouvrir(ctx, n)
              : PASSERELLES.has(n.balise)
                ? n.sortants[0]
                  ? { etapes: [], suite: { flux: n.sortants[0] } }
                  : { etapes: [], arret: { sorte: 'termine' } }
                : etape(ctx, n);
      etapes.push(...bloc.etapes);
      if (!bloc.suite) return { etapes, arret: bloc.arret };
      ici = bloc.suite;
    }
  };

  /**
   * Après les chemins d'un bloc : si aucun ne continue, le bloc s'arrête là ; sinon ils doivent tous arriver à une même
   * jonction, et l'on reprend en y entrant. S'il y arrive aussi d'autres chemins, ceux du bloc se retrouvent juste avant :
   * un seul d'entre eux est suivi (`unSeul`), ou la jonction ne mène qu'à une fin.
   */
  const rejoindre = (vivants: readonly Parcours[], tete: Etape[], unSeul = false): Bloc => {
    if (!vivants.length) return { etapes: tete, arret: { sorte: 'termine' } };
    const fleches = vivants.flatMap((v) => (v.arret.sorte === 'jonction' ? [v.arret] : []));
    const jonction = fleches[0]?.noeud;
    if (!jonction || fleches.length !== vivants.length || fleches.some((a) => a.noeud !== jonction)) throw new Emmele('jonctions-croisees');
    if (arrivees(jonction) === vivants.length) return { etapes: tete, suite: { noeud: jonction } };
    if (jonction.balise === 'parallelGateway' || !(unSeul || finDirecte(jonction))) throw new Emmele('jonctions-croisees');
    return { etapes: tete, suite: { noeud: regrouper(niveau, fleches.map((a) => a.flux), jonction) } };
  };

  /** Cette flèche s'arrête là, et rejoint le nœud où elle allait. */
  const renvoyer = (f: Flux, noeud: Noeud): void => {
    const bout = ajouter(niveau, 'renvoi');
    detourner(niveau, f, bout);
    niveau.renvois.set(bout.id, noeud);
  };

  /** Les nœuds d'où l'on arrive à celui-ci en allant vers l'avant ; un événement de bord vient de son étape. */
  const avant = (n: Noeud): Noeud[] => [...n.entrants.filter((f) => !niveau.retours.has(f.id)).map((f) => f.de), ...(n.balise === 'boundaryEvent' ? [n.element.attributs.attachedToRef ?? ''] : [])].flatMap((id) => niveau.noeuds.get(id) ?? []);

  /** Le dernier nœud par où passent tous les chemins qui mènent à celui-ci : ce qui a ouvert le bloc qu'il referme. */
  const passageOblige = (cible: Noeud): Noeud | undefined => {
    const enArriere = new Set<Noeud>();
    const pile = avant(cible);
    while (pile.length) {
      const n = pile.pop() as Noeud;
      if (enArriere.has(n)) continue;
      enArriere.add(n);
      pile.push(...avant(n));
    }
    // Un nœud est obligé si, sans lui, on ne remonte plus à aucune entrée. Le dernier est celui que tous les autres précèdent.
    const oblige = (n: Noeud): boolean => {
      const vu = new Set<Noeud>([n]);
      const file = avant(cible);
      while (file.length) {
        const x = file.pop() as Noeud;
        if (vu.has(x)) continue;
        vu.add(x);
        const amont = avant(x);
        if (!amont.length) return false;
        file.push(...amont);
      }
      return true;
    };
    const obliges = [...enArriere].filter(oblige);
    return obliges.find((n) => {
      const devant = new Set<Noeud>();
      const file = avant(n);
      while (file.length) {
        const x = file.pop() as Noeud;
        if (devant.has(x)) continue;
        devant.add(x);
        file.push(...avant(x));
      }
      return obliges.every((o) => o === n || devant.has(o));
    });
  };

  const estUnChoix = (n: Noeud): boolean => ouvreUnBloc(n) && (n.balise === 'exclusiveGateway' || n.balise === 'eventBasedGateway');

  /**
   * En remontant cette flèche, ce qu'on trouve d'abord : un choix, ou la jonction de plusieurs de ses chemins. Un bloc
   * refermé (une étape et ses secours, des branches menées en même temps, une reprise) se franchit d'un pas.
   */
  const choixEnAmont = (f: Flux): Noeud | null => {
    let fleche: Flux | undefined = f;
    let suivant: Noeud | undefined = niveau.noeuds.get(f.de);
    let franchi: Noeud | undefined;
    // Les blocs d'une seule branche dont on a passé la fermeture : leur ouverture se franchit aussi.
    let aOuvrir = 0;
    while (suivant) {
      let ici: Noeud = suivant;
      if (arrivees(ici) === 1 && !ouvreUnBloc(ici) && PASSERELLES.has(ici.balise) && estUneJonction(ici)) aOuvrir += 1;
      if (ici !== franchi && ouvreUnBloc(ici) && !estUnChoix(ici)) {
        if (!aOuvrir) return null;
        aOuvrir -= 1;
      } else if (ici !== franchi && ouvreUnBloc(ici)) {
        const [controle, sortie] = [ici, fleche];
        const entree = [...niveau.noeuds.values()].find((e) => e.entrants.some((x) => niveau.retours.has(x.id)) && controle.sortants.some((x) => x !== sortie && revientA(x, e)) && !(sortie && revientA(sortie, e)) && portee({ id: '', de: '', vers: e.id, nom: '' }).has(controle.id));
        // Un contrôle d'où l'on sort par plusieurs réponses est un choix comme un autre.
        if (!entree || controle.sortants.filter((x) => !revientA(x, entree)).length > 1) return controle;
        franchi = entree;
        ici = entree;
      }
      if (arrivees(ici) > 1) {
        const ouverture = passageOblige(ici);
        if (!ouverture) return null;
        if (estUnChoix(ouverture)) return ici;
        franchi = ouverture;
        suivant = ouverture;
        fleche = undefined;
      } else {
        fleche = ici.entrants.find((x) => !niveau.retours.has(x.id));
        suivant = fleche ? niveau.noeuds.get(fleche.de) : undefined;
      }
    }
    return null;
  };

  /**
   * Fait rejoindre ce nœud par une flèche venue d'un choix. Si des chemins s'y étaient retrouvés avant, ce qu'ils ont en
   * commun s'écrit dans le premier, et les autres le rejoignent : la relecture trouvera la flèche au bout d'un seul chemin.
   */
  const couper = (f: Flux, noeud: Noeud): void => {
    const n = choixEnAmont(f);
    if (!n || arrivees(n) < 2 || (f.de === n.id && estUnChoix(n))) renvoyer(f, noeud);
    else if (f.de === n.id && n.id.startsWith(AJOUTE)) for (const x of [...n.entrants]) couper(x, noeud);
    else for (const x of n.entrants.filter((e) => !niveau.retours.has(e.id)).slice(1)) renvoyer(x, n);
  };

  /**
   * Les chemins d'un choix se retrouvent en des points différents : l'un de ces points devient la suite du bloc, et les
   * chemins qui y vont continuent. Les autres chemins s'achèvent sur leur fin, ou rejoignent l'étape où ils arrivent ; si
   * elle n'est écrite nulle part ailleurs, le premier la garde, et la lecture est à reprendre.
   */
  const departager = (vivants: readonly Parcours[], finDuFil: Noeud | null): { readonly suivis: readonly Parcours[]; readonly autres: ReadonlyMap<Parcours, Arret> } => {
    const groupes = new Map<Noeud, Parcours[]>();
    for (const p of vivants) if (p.arret.sorte === 'jonction' || p.arret.sorte === 'fin') groupes.set(p.arret.noeud, [...(groupes.get(p.arret.noeud) ?? []), p]);
    const estUneFin = (n: Noeud): boolean => finDirecte(n) !== null;
    const enAvant = new Map([...groupes.keys()].map((n) => [n, portee({ id: '', de: '', vers: n.id, nom: '' })]));
    const precede = (n: Noeud): number => [...groupes.keys()].filter((autre) => autre !== n && enAvant.get(n)?.has(autre.id)).length;
    const meneALaFin = (n: Noeud): boolean => finDuFil !== null && (n === finDuFil || enAvant.get(n)?.has(finDuFil.id) === true);
    // La suite : celle qui mène à la fin du fil, plutôt une étape qu'une fin, celle qui mène aux autres, puis celle où arrivent le plus de chemins.
    const [suite] = [...groupes.keys()].sort((a, b) => Number(meneALaFin(b)) - Number(meneALaFin(a)) || Number(estUneFin(a)) - Number(estUneFin(b)) || precede(b) - precede(a) || (groupes.get(b)?.length ?? 0) - (groupes.get(a)?.length ?? 0));
    const autres = new Map<Parcours, Arret>();
    let aRelire = false;
    for (const [noeud, siens] of groupes) {
      if (noeud === suite) continue;
      if (estUneFin(noeud)) {
        for (const p of siens) autres.set(p, avecSaFin(p).arret);
        continue;
      }
      if (PASSERELLES.has(noeud.balise) && noeud.balise !== 'exclusiveGateway') throw new Emmele('jonctions-croisees');
      const ecritAilleurs = arrivees(noeud) > siens.length;
      aRelire ||= !ecritAilleurs;
      for (const p of ecritAilleurs ? siens : siens.slice(1)) {
        if (p.arret.sorte !== 'jonction') continue;
        renvoyer(p.arret.flux, noeud);
        autres.set(p, { sorte: 'renvoi', noeud });
      }
    }
    if (aRelire) throw new ARelire();
    return { suivis: vivants.filter((p) => !autres.has(p)), autres };
  };

  /**
   * Après un choix (décision, course, imprévu) : un seul chemin qui continue n'a pas de jonction, la suite s'y raccorde
   * directement ; on sort ses étapes du bloc, la suite les suit. Plusieurs se retrouvent à une jonction.
   */
  const apresUnChoix = (ctx: Contexte, parcours: readonly Parcours[], bloc: (chemin: (p: Parcours) => { etapes: Etape[]; fin: Issue | null }) => Etape): Bloc => {
    // Un chemin qui arrive à la fin du fil va où va la suite : il n'a pas de fin à lui.
    const verLaFin = (p: Parcours): boolean => p.arret.sorte === 'fin' && p.arret.noeud === ctx.finDuFil;
    let vivants: readonly Parcours[] = parcours.filter((p) => continue_(p) || verLaFin(p));
    let autres: ReadonlyMap<Parcours, Arret> = new Map();
    if (vivants.length > 1 && !vivants.every(verLaFin)) {
      if (vivants.some((v) => v.arret.sorte !== 'jonction' && !verLaFin(v))) throw new Emmele(vivants.some((v) => v.arret.sorte === 'jonction' || verLaFin(v)) ? 'jonctions-croisees' : 'boucle-libre');
      if (new Set(vivants.map((v) => ('noeud' in v.arret ? v.arret.noeud : null))).size > 1) ({ suivis: vivants, autres } = departager(vivants, ctx.finDuFil));
    }
    const issue = (p: Parcours): Issue | null => {
      const arret = autres.get(p) ?? p.arret;
      if (arret.sorte === 'renvoi') return { rejoint: `${VERS_LE_NOEUD}${arret.noeud.id}` };
      return arret.sorte === 'fin' && !vivants.includes(p) ? finDe(arret.noeud) : null;
    };
    if (vivants.length === 1) {
      const seul = vivants[0] as Parcours;
      return { etapes: [bloc((p) => ({ etapes: p === seul ? [] : p.etapes, fin: issue(p) })), ...seul.etapes], arret: seul.arret };
    }
    const tete = [bloc((p) => ({ etapes: p.etapes, fin: issue(p) }))];
    if (vivants.length && vivants.every(verLaFin)) return { etapes: tete, arret: vivants[0]?.arret ?? { sorte: 'termine' } };
    return rejoindre(vivants, tete, true);
  };

  /**
   * Un fil qui ne peut pas dire sa fin (mené à côté, ou arrêtant son sous-processus) et qui y arrive après un choix : ce
   * que les chemins ont en commun s'écrit dans l'un d'eux, qui garde la fin. Sinon elle se perdrait sans le dire.
   */
  const garderSaFin = (arret: Arret): void => {
    if (arret.sorte !== 'fin') return;
    const derniere = arret.noeud.entrants.find((f) => !niveau.retours.has(f.id));
    const n = derniere && arrivees(arret.noeud) === 1 ? choixEnAmont(derniere) : null;
    if (!n || arrivees(n) < 2 || estUnChoix(n)) return;
    const directe = finDirecte(n);
    for (const f of n.entrants.filter((x) => !niveau.retours.has(x.id)).slice(1))
      if (directe) detourner(niveau, f, ajouter(niveau, 'endEvent', directe.fin.element));
      else renvoyer(f, n);
    throw new ARelire();
  };

  /** Ce que seul un chemin de choix peut faire : rejoindre une étape écrite ailleurs. */
  const sansRenvoi = <P extends Parcours>(p: P): P => {
    if (p.arret.sorte === 'renvoi') throw new Emmele('jonctions-croisees');
    return p;
  };

  /** Un flux par défaut que le récit ne peut pas dire ici : on le note, plutôt que de le perdre en silence. */
  const defautIgnore = (n: Noeud): void => {
    if (n.element.attributs.default) noter(l, 'ignore', 'default', n.nom);
  };

  /**
   * Les réponses qui sortent d'une boucle se lisent comme les chemins d'une question. L'une poursuit : rien n'y est écrit,
   * ses étapes sont la suite. Les autres gardent les leurs, puis reprennent la suite, s'arrêtent ou rejoignent une étape.
   */
  const sortir = (dehors: Contexte, sorties: readonly Flux[]): { readonly sortie: Flux; readonly autres: readonly CheminDeDecision[]; readonly apres: Parcours } => {
    const lus = sorties.map((flux) => ({ flux, parcours: suivre(dehors, { flux }, dehors.aCote) }));
    const [premier] = lus as [(typeof lus)[number], ...typeof lus];
    if (lus.length === 1) return { sortie: premier.flux, autres: [], apres: premier.parcours };
    let dits: CheminDeDecision[] = [];
    const bloc = apresUnChoix(dehors, lus.map((x) => x.parcours), (chemin) => {
      dits = lus.map(({ flux, parcours }) => ({ id: '', reponse: flux.nom, ...chemin(parcours) }));
      return { id: '', type: 'parallele', chemins: [] };
    });
    const rendre = (i: number, apres: Parcours) => ({
      sortie: (lus[i] as (typeof lus)[number]).flux,
      autres: dits.flatMap((c, j) => (j === i ? [] : [{ ...c, id: tirer(l, 'ch', (lus[j] as (typeof lus)[number]).flux.id) }])),
      apres,
    });
    const continuent = lus.flatMap(({ parcours: { arret } }, i) => (dits[i]?.fin === null && arret.sorte !== 'termine' ? [i] : []));
    // Toutes s'arrêtent ou vont ailleurs : la première qui s'arrête tient lieu de suite.
    if (!continuent.length) {
      const i = Math.max(0, lus.findIndex((x) => x.parcours.arret.sorte !== 'renvoi'));
      return rendre(i, (lus[i] as (typeof lus)[number]).parcours);
    }
    const direct = continuent.find((i) => !dits[i]?.etapes.length);
    if (direct !== undefined) {
      const [, ...dabord] = bloc.etapes;
      const reste = bloc.suite ? suivre(dehors, bloc.suite, dehors.aCote) : { etapes: [], arret: bloc.arret };
      return rendre(direct, { etapes: [...dabord, ...reste.etapes], arret: reste.arret });
    }
    // Chacune fait quelque chose avant de retrouver les autres : la première garde la suite, les autres l'y rejoignent.
    const fleches = continuent.map((i) => {
      const { arret } = (lus[i] as (typeof lus)[number]).parcours;
      const f = arret.sorte === 'jonction' ? niveau.noeuds.get(arret.flux.de)?.sortants.find((x) => x.id === arret.flux.id) : undefined;
      const la = f && niveau.noeuds.get(f.vers);
      if (!f || !la || (PASSERELLES.has(la.balise) && la.balise !== 'exclusiveGateway')) throw new Emmele('jonctions-croisees');
      return { f, la };
    });
    for (const { f, la } of [...fleches.slice(1), ...fleches.slice(0, 1)]) {
      const directe = finDirecte(la);
      if (directe) {
        for (const id of directe.par) niveau.recopies.add(id);
        detourner(niveau, f, ajouter(niveau, 'endEvent', directe.fin.element));
      } else if (f !== fleches[0]?.f) renvoyer(f, la);
    }
    throw new ARelire();
  };

  /** Une passerelle qui divise : décision, parallèle, selon le cas ou course ; ou le contrôle d'une reprise. */
  const ouvrir = (ctx: Contexte, n: Noeud): Bloc => {
    const acteur = acteurDe(n.id);
    // Le contrôle de la reprise qu'on parcourt : un de ses chemins y revient, les autres en sortent.
    const boucle = ctx.boucle;
    if (boucle && !boucle.enCorrection && n.balise === 'exclusiveGateway') {
      const [retours, sorties] = [n.sortants.filter((f) => revientA(f, boucle.entree)), n.sortants.filter((f) => !revientA(f, boucle.entree))];
      const [retour] = retours;
      // Un autre chemin doit sortir de la boucle vers la suite du fil : ceux d'une décision du corps finissent à part.
      if (retours.length === 1 && retour && sorties.some((f) => sortDeLaBoucle(f, retour, boucle))) {
        defautIgnore(n);
        const corrections = suivre({ ...ctx, boucle: { ...boucle, enCorrection: true } }, { flux: retour });
        if (corrections.arret.sorte !== 'retour' || corrections.arret.noeud !== boucle.entree) throw new Emmele('boucle-libre');
        // Après la sortie, c'est le fil d'avant la boucle qui continue.
        return { etapes: [], arret: { sorte: 'controle', controle: n, corrections: corrections.etapes, retour, ...sortir(boucle.dehors, sorties) } };
      }
    }
    const approche = n.balise === 'complexGateway' ? n.element : null;
    if (approche) noter(l, 'approche', approche);
    const notes = notesPour(l, n.id, approche);
    // La flèche barrée d'un trait : la passerelle la nomme. Un parallèle ou une course n'en ont pas.
    const choisit = n.balise !== 'parallelGateway' && n.balise !== 'eventBasedGateway';
    const defaut = choisit ? n.sortants.find((f) => f.id === n.element.attributs.default)?.id : undefined;
    if (defaut === undefined) defautIgnore(n);
    const parDefaut = (f: Flux): { parDefaut?: true } => (defaut !== undefined && f.id === defaut ? { parDefaut: true } : {});
    const chemins = n.sortants.map((f) => ({ flux: f, parcours: suivre(ctx, { flux: f }) }));
    // Un chemin qui revient en arrière ne peut que refaire la reprise qu'on parcourt, et seul : il en est la correction.
    const revient = chemins.filter((c) => c.parcours.arret.sorte === 'retour');
    if (revient.some(({ parcours: { arret } }) => arret.sorte === 'retour' && arret.noeud !== ctx.boucle?.entree)) throw new Emmele('boucle-libre');

    if (n.balise === 'parallelGateway' || n.balise === 'inclusiveGateway' || n.balise === 'complexGateway') {
      chemins.forEach((c) => sansRenvoi(c.parcours));
      // Des branches qui ne se retrouvent pas toutes : celles qui n'ont plus devant elles qu'une fin partagée y vont.
      const enVie = chemins.filter((c) => continue_(c.parcours));
      if (new Set(enVie.map((c) => ('noeud' in c.parcours.arret ? c.parcours.arret.noeud : null))).size > 1) for (const c of enVie) c.parcours = avecSaFin(c.parcours);
      // Une branche menée en même temps n'a pas de fin à elle : celle qui en a une rejoint les autres, à revoir.
      for (const c of chemins) if (c.parcours.arret.sorte === 'fin') noter(l, 'approche', c.parcours.arret.noeud.element);
      if (revient.length || chemins.some((c) => c.parcours.arret.sorte === 'controle')) throw new Emmele('boucle-libre');
      const etape: Etape =
        n.balise === 'parallelGateway'
          ? { id: tirer(l, 'par', n.id), ...notes, type: 'parallele', chemins: chemins.map((c) => ({ id: tirer(l, 'ch', c.flux.id), etapes: c.parcours.etapes })) }
          : { id: tirer(l, 'inc', n.id), ...notes, type: 'inclusive', libelle: n.nom, acteur, chemins: chemins.map((c) => ({ id: tirer(l, 'ch', c.flux.id), condition: c.flux.nom, etapes: c.parcours.etapes, ...parDefaut(c.flux) })) };
      return rejoindre(chemins.map((c) => c.parcours).filter(continue_), [etape]);
    }

    if (n.balise === 'eventBasedGateway') {
      // Chaque chemin commence par l'événement attendu : il nomme le chemin, il n'en est pas une étape.
      const attendus = chemins.map(({ flux, parcours }) => {
        const [premier, ...reste] = parcours.etapes;
        // Derrière un losange d'événements, une tâche de réception attend comme une enveloppe : elle nomme le chemin.
        const recue = premier?.type === 'activite' && premier.executant === 'reception' ? premier : null;
        const attendu = premier?.type === 'attente' ? premier : recue ? { nature: 'message' as const, libelle: recue.libelle, ...(recue.partenaire ? { partenaire: recue.partenaire } : {}) } : null;
        if (recue && (recue.documents || recue.imprevus || recue.repetition)) noter(l, 'approche', niveau.noeuds.get(flux.vers)?.element ?? 'receiveTask');
        if (!attendu) noter(l, 'approche', niveau.noeuds.get(flux.vers)?.element ?? 'eventBasedGateway');
        // L'étape lue derrière la passerelle s'efface devant le chemin qu'elle nomme.
        if (attendu && premier) l.origines.delete(premier.id);
        return { attendu, dOu: attendu ? flux.vers : '', parcours: { ...parcours, etapes: attendu ? reste : parcours.etapes } };
      });
      return apresUnChoix(
        ctx,
        attendus.map((a) => a.parcours),
        (chemin) => ({
          id: tirer(l, 'crs', n.id),
          ...notes,
          type: 'course',
          acteur,
          chemins: attendus.map(({ attendu, dOu, parcours }): CheminDeCourse => ({
            id: tirer(l, 'ch', dOu),
            nature: attendu?.nature ?? 'echeance',
            libelle: attendu?.libelle ?? '',
            ...chemin(parcours),
            ...(attendu?.partenaire ? { partenaire: attendu.partenaire } : {}),
          })),
        }),
      );
    }

    return apresUnChoix(
      ctx,
      chemins.map((c) => c.parcours),
      (chemin) => ({
        id: tirer(l, 'dec', n.id),
        ...notes,
        type: 'decision',
        libelle: n.nom,
        acteur,
        chemins: chemins.map(({ flux, parcours }): CheminDeDecision => ({
          id: tirer(l, 'ch', flux.id),
          reponse: flux.nom,
          ...chemin(parcours),
          ...parDefaut(flux),
        })),
      }),
    );
  };

  /** L'entrée d'une reprise : on suit le corps jusqu'au contrôle, qui revient ici ou poursuit. */
  const repriser = (ctx: Contexte, entree: Noeud): Bloc => {
    const dedans: Contexte = { ...ctx, boucle: { entree, dehors: ctx } };
    // Une passerelle d'entrée se traverse ; une étape d'entrée se fait, puis le corps continue.
    let corps: Parcours;
    if (PASSERELLES.has(entree.balise)) {
      const sortie = entree.sortants[0];
      if (entree.sortants.length !== 1 || !sortie) throw new Emmele('boucle-libre');
      corps = suivre(dedans, { flux: sortie });
    } else {
      const premier = etape(dedans, entree);
      const reste = premier.suite ? suivre(dedans, premier.suite) : premier;
      corps = { etapes: [...premier.etapes, ...(premier.suite ? reste.etapes : [])], arret: reste.arret };
    }
    if (corps.arret.sorte !== 'controle') throw new Emmele('boucle-libre');
    const { controle, corrections, sortie, retour, autres, apres } = corps.arret;
    const reprise: Etape = {
      id: tirer(l, 'rep', controle.id),
      ...notesPour(l, controle.id),
      type: 'reprise',
      libelle: controle.nom,
      acteur: acteurDe(controle.id),
      sortie: sortie.nom,
      retour: retour.nom,
      chemins: [
        { id: tirer(l, 'ch', sortie.id), etapes: corps.etapes },
        { id: tirer(l, 'ch', retour.id), etapes: corrections },
        ...autres,
      ],
    };
    // La suite, après la sortie du contrôle, a déjà été suivie : elle vient derrière la reprise.
    return { etapes: [reprise, ...apres.etapes], arret: apres.arret };
  };

  /** Le chemin d'un imprévu posé sur le bord, s'il est à garder : sa nature, son parcours. */
  const imprevuDe = (ctx: Contexte, b: Noeud, porteur: Etape, deja: readonly Imprevu[]): { imprevu: Imprevu; parcours: Parcours } | null => {
    vus.add(b.id);
    const def = definitionDe(b.element);
    const annule = annuleLeTravail(b);
    const connue = NATURE_DU_BORD[def ?? ''];
    let nature: NatureDImprevu = connue ? (annule ? connue.interrompt : connue.aCote) : annule ? 'echec' : 'relance';
    if (nature === 'escalade' && porteur.type !== 'sous-processus') nature = annule ? 'echec' : 'relance';
    if (!accepteLImprevu(porteur, nature) || deja.some((i) => i.nature === nature)) {
      noter(l, 'ignore', b.element);
      return null;
    }
    const exact = (def === 'timer' && (nature === 'delai' || nature === 'relance')) || (def === 'error' && nature === 'echec') || def === 'message' || nature === 'condition' || (def === 'escalation' && nature === 'escalade');
    if (!exact) noter(l, 'approche', b.element);
    const sortie = b.sortants[0];
    const aCote = nature === 'relance' || ((nature === 'escalade' || arreteOuPas(nature)) && !annule);
    const suivi: Parcours = sortie ? sansRenvoi(suivre(ctx, { flux: sortie }, aCote)) : { etapes: [], arret: { sorte: 'termine' } };
    const parcours = aCote ? avecSaFin(suivi) : suivi;
    if (aCote && parcours.arret.sorte === 'fin' && (parcours.arret.noeud.nom || definitionDe(parcours.arret.noeud.element))) garderSaFin(parcours.arret);
    const cycle = descendants(b.element, 'timeCycle')[0];
    const imprevu: Imprevu = {
      id: tirer(l, 'ch', b.id),
      nature,
      libelle: b.nom || texteDe(cycle) || conditionEcrite(b.element),
      etapes: parcours.etapes,
      fin: !aCote && parcours.arret.sorte === 'fin' ? finDe(parcours.arret.noeud) : null,
      ...(nature === 'relance' && cycle ? { repete: true as const } : {}),
      ...(arreteOuPas(nature) && !annule ? { sansInterrompre: true as const } : {}),
      ...(nature === 'escalade' && annule ? { arrete: true as const } : {}),
      ...(nature === 'message' ? partenaireDe(l, b.id) : {}),
    };
    if (aCote && continue_(parcours)) throw new Emmele('chemin-a-cote-qui-rejoint');
    return { imprevu, parcours };
  };

  /** L'étape que dit un nœud, ses imprévus, puis la suite. */
  const etape = (ctx: Contexte, n: Noeud): Bloc => {
    const faite = etapeSeule(n, acteurDe(n.id));
    const imprevus: Imprevu[] = [];
    let secours: (Parcours & { readonly imprevuId: Id })[] = [];
    for (const b of n.bords) {
      const lu = faite ? imprevuDe(ctx, b, faite, imprevus) : (vus.add(b.id), noter(l, 'ignore', b.element), null);
      if (!lu) continue;
      imprevus.push(lu.imprevu);
      if (interrompt(lu.imprevu) && continue_(lu.parcours)) secours.push({ ...lu.parcours, imprevuId: lu.imprevu.id });
    }
    const avecImprevus = (siens: Imprevu[]): Etape[] => {
      // Le bord d'un sous-processus se dit dans l'ordre du récit, quel que soit celui du fichier.
      const ranges = faite?.type === 'sous-processus' ? dansLOrdreDuCadre(siens) : siens;
      return faite ? [ranges.length && aDesBords(faite) ? { ...faite, imprevus: ranges } : faite] : [];
    };
    /** Les secours arrêtés devant une fin que d'autres partagent s'y achèvent ; restent ceux qui continuent. */
    const acheverLesSecours = (): Etape[] => {
      const finis = new Map<Id, Fin>();
      secours = secours.filter((s) => {
        const { arret } = avecSaFin(s);
        if (arret.sorte === 'fin') finis.set(s.imprevuId, finDe(arret.noeud));
        return arret.sorte !== 'fin';
      });
      return avecImprevus(imprevus.map((i) => (finis.has(i.id) ? { ...i, fin: finis.get(i.id) as Fin } : i)));
    };
    const tete = avecImprevus(imprevus);
    // Plusieurs flèches qui sortent d'une étape partent toutes : un parallèle qui ne dit pas son nom.
    if (n.sortants.length > 1) {
      noter(l, 'approche', `${n.balise} · sorties-multiples`, n.nom);
      defautIgnore(n);
      const debut = acheverLesSecours();
      if (secours.length) throw new Emmele('jonctions-croisees');
      const branches = n.sortants.map((f) => sansRenvoi(suivre(ctx, { flux: f })));
      const parallele: Etape = { id: l.gen('par'), type: 'parallele', chemins: branches.map((p, i) => ({ id: tirer(l, 'ch', n.sortants[i]?.id ?? ''), etapes: p.etapes })) };
      const bloc = rejoindre(branches.filter(continue_), [parallele]);
      return { ...bloc, etapes: [...debut, ...bloc.etapes] };
    }
    const sortie = n.sortants[0];
    if (!secours.length) return sortie ? { etapes: tete, suite: { flux: sortie } } : { etapes: tete, arret: { sorte: 'termine' } };
    // Le travail n'aboutit jamais de lui-même (tous ses chemins échouent) : la suite est celle de ses secours.
    if (!sortie) return secours.length === 1 ? { etapes: tete, arret: secours[0]!.arret } : rejoindre(secours, tete, true);
    // Un secours qui reprend la suite rejoint le travail juste après lui, à une jonction qu'ils partagent.
    const normal: Parcours = suivre(ctx, { flux: sortie });
    const jonction = normal.arret.sorte === 'jonction' && !normal.etapes.length ? normal.arret.noeud : null;
    const reprendLaSuite = (s: Parcours): boolean => jonction !== null && s.arret.sorte === 'jonction' && s.arret.noeud === jonction;
    if (secours.every(reprendLaSuite)) return rejoindre([normal, ...secours], tete, true);
    const reste = acheverLesSecours();
    if (!secours.length) return { etapes: [...reste, ...normal.etapes], arret: normal.arret };
    const ailleurs = secours.find((s) => !reprendLaSuite(s));
    if (ailleurs) {
      // Un secours ne rejoint pas une étape de lui-même. Un choix qu'il contient le peut ; sinon c'est lui qui la garde, et
      // ce sont les autres qui l'y rejoignent. Le graphe retouché, on relit : un renvoi posé hors d'un choix sera refusé.
      const { arret } = ailleurs;
      if (arret.sorte !== 'jonction') throw new Emmele('jonctions-croisees');
      if (choixEnAmont(arret.flux)) couper(arret.flux, arret.noeud);
      else for (const f of arret.noeud.entrants.filter((x) => x !== arret.flux && !niveau.retours.has(x.id))) couper(f, arret.noeud);
      throw new ARelire();
    }
    return rejoindre([normal, ...secours], reste, true);
  };

  const escaladeDe = (n: Noeud, acteur: string): Escalade => ({ id: tirer(l, 'esc', n.id), ...notesPour(l, n.id), type: 'escalade', libelle: n.nom, acteur });

  /** L'étape que dit un nœud, sans ses imprévus ; `null` si le récit n'a rien pour la dire. */
  const etapeSeule = (n: Noeud, acteur: string): Etape | null => {
    const def = definitionDe(n.element);
    switch (n.balise) {
      case 'task':
        return activite(n, acteur, 'personne');
      case 'userTask':
        return activite(n, acteur, 'ecran');
      case 'manualTask':
        return activite(n, acteur, 'main');
      case 'serviceTask':
      case 'scriptTask':
        return activite(n, acteur, 'logiciel');
      case 'businessRuleTask':
        return activite(n, acteur, 'regle');
      case 'sendTask':
        return { ...activite(n, acteur, 'envoi'), ...partenaireDe(l, n.id) };
      case 'receiveTask':
        return { ...activite(n, acteur, 'reception'), ...partenaireDe(l, n.id) };
      case 'intermediateCatchEvent': {
        const exact = def === 'timer' || def === 'message' || def === 'conditional';
        if (!exact) noter(l, 'approche', n.element);
        const nature = def === 'message' ? 'message' : def === 'conditional' ? 'condition' : 'echeance';
        const libelle = n.nom.trim() ? n.nom : conditionEcrite(n.element);
        return { id: tirer(l, 'att', n.id), ...notesPour(l, n.id, exact ? null : n.element), type: 'attente', nature, libelle, acteur, ...(nature === 'message' ? partenaireDe(l, n.id) : {}) } satisfies Attente;
      }
      case 'intermediateThrowEvent':
        if (def === 'message') return { id: tirer(l, 'env', n.id), ...notesPour(l, n.id), type: 'envoi', libelle: n.nom, acteur, ...partenaireDe(l, n.id) } satisfies Envoi;
        if (def === 'escalation') return escaladeDe(n, acteur);
        if (def === null) return { id: tirer(l, 'jal', n.id), ...notesPour(l, n.id), type: 'jalon', libelle: n.nom, acteur } satisfies Jalon;
        // Un signal, un lien : rien ne se fait, le fil passe.
        noter(l, 'ignore', n.element);
        return null;
      case 'callActivity': {
        const appel: Appel = { id: tirer(l, 'app', n.id), ...notesPour(l, n.id, null, precisionsDeLaBoucle(l, n.element)), type: 'appel', processusId: null, acteur, ...repetitionDe(n.element) };
        const cible = n.element.attributs.calledElement;
        if (cible) l.appels.set(appel.id, cible);
        else if (n.nom && !A_CHOISIR.has(n.nom)) l.remarques.push({ code: 'appel-a-choisir', processus: l.processus, nom: n.nom });
        return appel;
      }
      case 'subProcess':
      case 'transaction':
      case 'adHocSubProcess': {
        if (n.element.attributs.triggeredByEvent === 'true') {
          noter(l, 'ignore', `${n.balise} · triggeredByEvent`, n.nom);
          return null;
        }
        const approche = n.balise === 'subProcess' ? null : n.element;
        if (approche) noter(l, 'approche', approche);
        const dedans = niveauDe(l, n.element);
        laisser(l, dedans.etrangers);
        const contenu = traduireNiveau(l, dedans, () => acteur, cadreDe(n)).etapes;
        return {
          id: tirer(l, 'sp', n.id),
          ...notesPour(l, n.id, approche, precisionsDeLaBoucle(l, n.element)),
          type: 'sous-processus',
          libelle: n.nom,
          acteur,
          chemins: [{ id: l.gen('ch'), etapes: contenu }],
          ...(l.replies.has(n.id) ? { replie: true as const } : {}),
          ...repetitionDe(n.element),
        } satisfies SousProcessus;
      }
      default:
        // Un élément de flux que le récit ne connaît pas : une activité, à revoir.
        noter(l, 'approche', n.element);
        return { ...activite(n, acteur, 'personne'), ...notesPour(l, n.id, n.element) };
    }
  };

  /** Une activité : ses documents, ce sur quoi elle est refaite, ses notes. */
  const activite = (n: Noeud, acteur: string, executant: Activite['executant']): Activite => {
    const e = n.element;
    // La documentation dit sur quoi porte la répétition, si l'atelier l'a écrite ; toute autre devient une note.
    const docs = enfantsNommes(e, 'documentation').map(texteDe).filter(Boolean);
    // BPMN range les documents lus avant les produits ; le fichier les mentionne dans l'ordre du récit.
    const mentions: { ref: string; sens: DocumentDEtape['sens'] }[] = [
      ...enfantsNommes(e, 'dataInputAssociation').flatMap((a) => enfantsNommes(a, 'sourceRef').map((s) => ({ ref: texteDe(s), sens: 'lu' as const }))),
      ...enfantsNommes(e, 'dataOutputAssociation').flatMap((a) => enfantsNommes(a, 'targetRef').map((c) => ({ ref: texteDe(c), sens: 'produit' as const }))),
    ];
    const rang = [...l.donnees.keys()];
    mentions.sort((a, b) => rang.indexOf(a.ref) - rang.indexOf(b.ref));
    const documents: DocumentDEtape[] = mentions.flatMap(({ ref, sens }) => {
      const donnee = l.donnees.get(ref);
      return donnee ? [{ id: tirer(l, 'doc', ref), ...donnee, sens }] : [];
    });
    return {
      id: tirer(l, 'act', n.id),
      ...notesPour(l, n.id, null, [...docs.filter((d) => !POUR_CHAQUE.test(d)), ...precisionsDeLaBoucle(l, e)]),
      type: 'activite',
      libelle: n.nom,
      acteur,
      executant,
      ...repetitionDe(e),
      ...(documents.length ? { documents } : {}),
    };
  };

  /**
   * Un sous-processus d'événement : ce qui le lance, dit par son début, puis ses étapes. `null` s'il n'a pas un seul
   * début, ou si celui-ci attend autre chose qu'un message, le temps ou une condition : le récit ne saurait pas le dire.
   */
  const aToutMoment = (n: Noeud, acteur: string): ATOutMoment | null => {
    const dedans = niveauDe(l, n.element);
    const [debut, second] = dedans.entrees;
    const def = debut?.balise === 'startEvent' ? definitionDe(debut.element) : null;
    const nature = def ? NATURES_DU_DEBUT[def] : undefined;
    if (!debut || second || !nature) return null;
    laisser(l, dedans.etrangers);
    const contenu = traduireNiveau(l, dedans, () => acteur).etapes;
    // L'événement donne son nom au cadre ; un cadre nommé autrement garde le sien en précision, rien ne se perd.
    const libelle = debut.nom || conditionEcrite(debut.element) || n.nom;
    const id = tirer(l, 'sp', n.id);
    const notes = notesPour(l, n.id, null, [...(n.nom && n.nom !== libelle ? [n.nom] : []), ...(l.notesDe.get(debut.id) ?? []), ...precisionsDeLaBoucle(l, n.element)]);
    const evenement = { nature, ...(debut.element.attributs.isInterrupting === 'false' ? { sansInterrompre: true as const } : {}), ...(nature === 'message' ? partenaireDe(l, debut.id) : {}) };
    return { id, ...notes, type: 'sous-processus', libelle, acteur, chemins: [{ id: l.gen('ch'), etapes: contenu }], evenement };
  };

  const [entree] = niveau.entrees;
  if (!entree) throw new Emmele('sans-debut');
  const ctx: Contexte = { niveau, acteurDe, boucle: null, finDuFil: null, aCote: false };
  const debut = entree.balise === 'startEvent' ? entree : null;
  if (debut) vus.add(debut.id);
  const depart = debut?.sortants[0];
  const parcours: Parcours = debut ? (depart ? suivre(ctx, { flux: depart }) : { etapes: [], arret: { sorte: 'termine' } }) : suivre(ctx, { noeud: entree });
  sansRenvoi(parcours);
  if (cadre && parcours.arret.sorte === 'fin' && (arreteLeCadre(parcours.arret.noeud) || definitionDe(parcours.arret.noeud.element) === 'terminate')) garderSaFin(parcours.arret);
  if (continue_(parcours)) throw new Emmele(parcours.arret.sorte === 'jonction' ? 'jonctions-croisees' : 'boucle-libre');
  // Le graphe a été retouché : tout ce qu'on atteint depuis l'entrée doit être écrit, sinon on refuse plutôt que d'en perdre.
  const atteints = new Set<string>();
  const aVoir = [...niveau.noeuds.keys()].some((id) => id.startsWith(AJOUTE)) ? [entree] : [];
  while (aVoir.length) {
    const n = aVoir.pop() as Noeud;
    if (atteints.has(n.id)) continue;
    atteints.add(n.id);
    if (!vus.has(n.id) && !n.id.startsWith(AJOUTE) && !niveau.recopies.has(n.id)) throw new Emmele('jonctions-croisees');
    const rejoint = niveau.renvois.get(n.id);
    aVoir.push(...n.sortants.flatMap((f) => niveau.noeuds.get(f.vers) ?? []), ...(rejoint ? [rejoint] : []));
  }
  // Les sous-processus d'événement du processus : ce qui peut y arriver à tout moment. Dans un sous-processus, le récit dit
  // la même chose sur son bord, « et si… ? » : ils y sont signalés, comme ailleurs ce que le récit ne sait pas dire.
  const moments = racine
    ? [...niveau.noeuds.values()].flatMap((n) => {
        const moment = n.balise === 'subProcess' && n.element.attributs.triggeredByEvent === 'true' ? aToutMoment(n, acteurDe(n.id)) : null;
        if (moment) vus.add(n.id);
        return moment ? [moment] : [];
      })
    : [];
  // Ce que le parcours n'a jamais atteint : un second début, une île à part.
  for (const n of niveau.noeuds.values()) if (!vus.has(n.id) && !n.id.startsWith(AJOUTE) && !niveau.recopies.has(n.id)) noter(l, 'ignore', n.element.attributs.triggeredByEvent === 'true' ? `${n.balise} · triggeredByEvent` : n.element, n.nom);

  /** L'étape qui s'écrit là où arrive un chemin : celle du nœud, ou la première qui le suit. */
  const etapeEn = (depart: Noeud): Id => {
    const deja = new Set<Noeud>();
    let n: Noeud | undefined = depart;
    while (n && !deja.has(n)) {
      deja.add(n);
      const place = places.get(n.id);
      const etape = place?.etapes[place.rang];
      if (etape) return etape.id;
      // Rien ne s'y écrit : c'est plus loin, là où le chemin va, ou bien là où il renvoie lui-même.
      n = niveau.renvois.get(n.id) ?? (n.sortants.length === 1 ? niveau.noeuds.get(n.sortants[0]?.vers ?? '') : undefined);
    }
    throw new Emmele('jonctions-croisees');
  };
  /** Chaque renvoi trouve son étape ; celui qui vise ce qui vient de toute façon après lui est la suite, et se tait. */
  const relier = (etapes: readonly Etape[], apres: Id | null): Etape[] =>
    etapes.map((e, i) => {
      const suite = etapes[i + 1]?.id ?? apres;
      return avecCheminsChanges(e, (c) => {
        // Dans une boucle, seules les autres réponses disent où elles mènent : le travail et les corrections y restent.
        const choix = e.type === 'decision' || e.type === 'course' || (e.type === 'reprise' && 'fin' in c);
        const vise = choix && 'fin' in c && estUnRenvoi(c.fin) && c.fin.rejoint.startsWith(VERS_LE_NOEUD) ? niveau.noeuds.get(c.fin.rejoint.slice(VERS_LE_NOEUD.length)) : undefined;
        const rejoint = vise ? etapeEn(vise) : null;
        const tu = rejoint !== null && rejoint === suite;
        return { ...c, etapes: relier(c.etapes, choix && (tu || !('fin' in c) || c.fin === null) ? suite : null), ...(rejoint === null ? {} : { fin: tu ? null : { rejoint } }) };
      });
    });
  return { etapes: niveau.renvois.size ? relier(parcours.etapes, null) : parcours.etapes, moments, debut, fin: parcours.arret.sorte === 'fin' ? parcours.arret.noeud : null };
};

/* ---------- Le fichier ---------- */

/** Le nom du couloir le plus intérieur de chaque élément ; un couloir « à préciser » est un blanc. */
const couloirsDe = (processus: ElementXml): Map<string, string> => {
  const acteurs = new Map<string, string>();
  const visiter = (lane: ElementXml): void => {
    const nom = ACTEUR_A_PRECISER.has(nomDe(lane)) ? '' : nomDe(lane);
    for (const ref of enfantsNommes(lane, 'flowNodeRef')) acteurs.set(texteDe(ref), nom);
    for (const set of enfantsNommes(lane, 'childLaneSet')) for (const sous of enfantsNommes(set, 'lane')) visiter(sous);
  };
  for (const set of enfantsNommes(processus, 'laneSet')) for (const lane of enfantsNommes(set, 'lane')) visiter(lane);
  return acteurs;
};

/** Les notes de chaque élément : chaque annotation se pose sur ce que son association relie, une note par ligne. */
const notesDuProcessus = (processus: ElementXml): Map<string, string[]> => {
  const textes = new Map(descendants(processus, 'textAnnotation').map((a) => [a.attributs.id ?? '', texteDe(enfantsNommes(a, 'text')[0])]));
  const notes = new Map<string, string[]>();
  for (const a of descendants(processus, 'association')) {
    const [source, cible] = [a.attributs.sourceRef ?? '', a.attributs.targetRef ?? ''];
    const annotation = textes.has(cible) ? cible : textes.has(source) ? source : null;
    if (annotation === null) continue;
    const lignes = (textes.get(annotation) ?? '').split('\n').map((x) => x.trim());
    const gardees = lignes.filter(Boolean);
    notes.set(annotation === cible ? source : cible, gardees.length ? gardees : ['']);
  }
  return notes;
};

/** Relit un fichier BPMN 2.0 en récits. Les identifiants viennent de `gen`. */
export const importerBpmn = (source: string, gen: GenerateurId, langue: Langue = 'fr'): ImportBpmn => {
  if (source.length > TAILLE_MAX_BPMN) return { ok: false, pourquoi: 'trop-gros', remarques: [] };
  try {
    return importer(source, gen, langue);
  } catch (e) {
    // Un schéma si vaste qu'il épuise la pile : refusé, jamais une page qui plante en silence.
    if (e instanceof RangeError) return { ok: false, pourquoi: 'trop-gros', remarques: [] };
    throw e;
  }
};

const importer = (source: string, gen: GenerateurId, langue: Langue): ImportBpmn => {
  const racine = lireXml(source);
  if (!racine || racine.nom !== 'definitions') return { ok: false, pourquoi: 'pas-du-bpmn', remarques: [] };
  const remarques: Remarque[] = [];
  const processusXml = enfantsNommes(racine, 'process');
  const participants = descendants(racine, 'participant');
  // Une piscine sans processus, ou dont le processus n'a rien, est un partenaire : on n'en raconte pas le travail.
  const avecDuFlux = (p: ElementXml): boolean => p.enfants.some((e) => NOEUDS_DE_FLUX.has(e.nom));
  const internes = processusXml.filter(avecDuFlux);
  const participantDe = new Map(participants.map((p) => [p.attributs.processRef ?? '', p]));

  // Les flux de message : chaque enveloppe apprend qui est de l'autre côté, une piscine ou l'élément d'un autre processus.
  const nomDeLaPiscine = new Map(participants.map((p) => [p.attributs.id ?? '', nomDe(p)]));
  const piscineDeLElement = new Map<string, string>();
  for (const proc of processusXml) {
    const nom = nomDe(participantDe.get(proc.attributs.id ?? '') ?? proc) || nomDe(proc);
    const ranger = (el: ElementXml): void => {
      for (const e of el.enfants) {
        if (e.attributs.id) piscineDeLElement.set(e.attributs.id, nom);
        ranger(e);
      }
    };
    ranger(proc);
  }
  const partenaires = new Map<string, string>();
  for (const m of descendants(racine, 'messageFlow')) {
    const [de, vers] = [m.attributs.sourceRef ?? '', m.attributs.targetRef ?? ''];
    for (const [moi, lui] of [[de, vers], [vers, de]] as const) {
      const nom = nomDeLaPiscine.get(lui) ?? piscineDeLElement.get(lui);
      if (nom && !nomDeLaPiscine.has(moi)) partenaires.set(moi, nom);
    }
  }
  // Les sous-processus repliés : le diagramme les dit `isExpanded="false"`.
  const replies = new Set(descendants(racine, 'BPMNShape').filter((s) => s.attributs.isExpanded === 'false').map((s) => s.attributs.bpmnElement ?? ''));

  // Les données, lues sur tout le fichier : un entrepôt se déclare hors des processus, et un outil peut ranger sa
  // référence dans la piscine voisine.
  const donnees = new Map<string, Pick<DocumentDEtape, 'nom' | 'nature'>>();
  const objets = new Map(descendants(racine, 'dataObject', 'dataStore').map((o) => [o.attributs.id ?? '', nomDe(o)]));
  for (const o of descendants(racine, 'dataObject')) donnees.set(o.attributs.id ?? '', { nom: nomDe(o) });
  for (const r of descendants(racine, 'dataObjectReference', 'dataStoreReference')) {
    const base = r.nom === 'dataStoreReference';
    donnees.set(r.attributs.id ?? '', { nom: nomDe(r) || objets.get(r.attributs[base ? 'dataStoreRef' : 'dataObjectRef'] ?? '') || '', ...(base ? { nature: 'base' as const } : {}) });
  }
  const basesReliees = new Set(
    descendants(racine, ...TACHES).flatMap((tache) => [
      ...enfantsNommes(tache, 'dataInputAssociation').flatMap((a) => enfantsNommes(a, 'sourceRef').map(texteDe)),
      ...enfantsNommes(tache, 'dataOutputAssociation').flatMap((a) => enfantsNommes(a, 'targetRef').map(texteDe)),
    ]),
  );

  const origines = new Map<Id, string>();
  const traduits: { xmlId: string; processus: Processus; appels: Map<Id, string> }[] = [];
  for (const proc of internes) {
    const intitule = nomDe(participantDe.get(proc.attributs.id ?? '') ?? proc) || nomDe(proc);
    const nom = SANS_NOM.has(intitule) ? '' : intitule;
    const l: Lecteur = { gen, langue, processus: nom, remarques: [], notesDe: notesDuProcessus(proc), partenaireDe: partenaires, donnees, basesReliees, replies, appels: new Map(), origines: new Map(), niveaux: new Map() };
    const acteurs = couloirsDe(proc);
    const haut = lireNiveau(proc);
    laisser(l, haut.etrangers);
    try {
      const { etapes, moments, debut, fin } = traduireNiveau(l, haut, (id) => acteurs.get(id) ?? '', null, true);
      if (profondeurDuRecit([...etapes, ...moments]) > PROFONDEUR_MAX_DU_RECIT) throw new Emmele('trop-imbrique');
      if (examinerLesRenvois({ etapes, aToutMoment: moments }).impossibles.length) throw new Emmele('jonctions-croisees');
      const doc = enfantsNommes(proc, 'documentation').flatMap((d) => texteDe(d).split('\n'));
      const ligne = (motif: RegExp): string => doc.map((d) => motif.exec(d.trim())?.[1]?.trim()).find((x) => x !== undefined) ?? '';
      const defDebut = debut ? definitionDe(debut.element) : null;
      const natureDuDebut = defDebut ? NATURES_DU_DEBUT[defDebut] : undefined;
      const defFin = fin ? definitionDe(fin.element) : null;
      if (debut && defDebut && !NATURES_DU_DEBUT[defDebut]) noter(l, 'approche', debut.element);
      if (fin && defFin && defFin !== 'message' && defFin !== 'terminate') noter(l, 'approche', fin.element);
      const deQui = debut && defDebut === 'message' ? partenaires.get(debut.id) : undefined;
      const versQui = fin && defFin === 'message' ? partenaires.get(fin.element.attributs.id ?? '') : undefined;
      const processus: Processus = {
        id: tirer(l, 'proc', proc.attributs.id ?? ''),
        nom,
        service: ligne(SERVICE),
        declencheur: debut ? debut.nom || conditionEcrite(debut.element) : '',
        ...(natureDuDebut ? { natureDuDeclencheur: natureDuDebut } : {}),
        ...(deQui ? { partenaireDuDeclencheur: deQui } : {}),
        resultat: fin?.nom ?? '',
        ...(defFin === 'message' ? { natureDuResultat: 'message' as const } : defFin === 'terminate' ? { natureDuResultat: 'arret' as const } : {}),
        ...(versQui ? { partenaireDuResultat: versQui } : {}),
        beneficiaire: ligne(BENEFICIAIRE),
        etapes,
        ...(moments.length ? { aToutMoment: moments } : {}),
        rejeux: [],
      };
      remarques.push(...l.remarques);
      for (const [id, dOu] of l.origines) origines.set(id, dOu);
      traduits.push({ xmlId: proc.attributs.id ?? '', processus, appels: l.appels });
    } catch (e) {
      if (!(e instanceof Emmele)) throw e;
      remarques.push({ code: 'refuse', processus: nom, raison: e.raison });
    }
  }
  if (!traduits.length) return { ok: false, pourquoi: 'aucun-processus', remarques };

  // Les appels se relient aux processus du même fichier ; un appel vers un absent reste à choisir.
  const idDe = new Map(traduits.map((t) => [t.xmlId, t.processus.id]));
  const nomDuXml = new Map(processusXml.map((p) => [p.attributs.id ?? '', nomDe(participantDe.get(p.attributs.id ?? '') ?? p) || nomDe(p)]));
  const appeles = new Set<Id>();
  // Les appels déjà reliés : un appel qui reviendrait à son processus par eux ne finirait jamais, il reste à choisir.
  const lance = new Map<Id, Set<Id>>();
  const revientA = (de: Id, cible: Id): boolean => {
    const vus = new Set<Id>();
    const pile = [de];
    while (pile.length) {
      const id = pile.pop() as Id;
      if (id === cible) return true;
      if (!vus.has(id)) pile.push(...(lance.get(id) ?? []));
      vus.add(id);
    }
    return false;
  };
  const relies = traduits.map((t): Processus => {
    const relier = (etapes: readonly Etape[]): Etape[] =>
      etapes.map((brute): Etape => {
        // Ses chemins d'abord, l'échec d'un appel compris : ils peuvent en lancer d'autres.
        const e = avecCheminsChanges(brute, (c) => ({ ...c, etapes: relier(c.etapes) }));
        const cible = e.type === 'appel' ? t.appels.get(e.id) : undefined;
        if (e.type !== 'appel' || cible === undefined) return e;
        const trouve = idDe.get(cible);
        const nom = nomDuXml.get(cible) || cible;
        if (!trouve) remarques.push({ code: 'appel-a-choisir', processus: t.processus.nom, nom });
        else if (revientA(trouve, t.processus.id)) remarques.push({ code: 'appel-circulaire', processus: t.processus.nom, nom });
        else {
          appeles.add(trouve);
          lance.set(t.processus.id, new Set([...(lance.get(t.processus.id) ?? []), trouve]));
          return { ...e, processusId: trouve };
        }
        return { ...e, processusId: null };
      });
    const { aToutMoment } = t.processus;
    return { ...t.processus, etapes: relier(t.processus.etapes), ...(aToutMoment ? { aToutMoment: relier(aToutMoment).filter(estATOutMoment) } : {}) };
  });
  const principal = relies.find((p) => !appeles.has(p.id)) ?? (relies[0] as Processus);
  // Le travail de qui a rendu le schéma exécutable passe en premier : c'est ce qu'un nouvel export ferait perdre.
  return { ok: true, processus: relies, principal: principal.id, remarques: [...reglagesDExecution(racine), ...remarques], origines };
};
