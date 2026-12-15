/**
 * Lire le schéma : pour chaque symbole, son nom dans la notation BPMN, ce qu'il
 * dit ici avec les mots du récit, et la règle de lecture à retenir.
 * C'est la partie didactique de l'outil : elle ne juge pas le récit, elle
 * apprend à lire le dessin.
 */

import type { ModeDeRepetition } from '@atelier/domaine';
import { memeDocument } from '@atelier/domaine';
import { estUnMessageEmis, rattrapageDe, sortiesDans, type GenreDeNoeud, type GrapheDeFlux, type Noeud } from './graphe-de-flux';

const fr = (texte: string): string => texte.replace(/ ([:;])/g, '\u00a0$1');

export interface Lecture {
  /** Le nom du symbole dans la notation BPMN. */
  readonly symbole: string;
  /** À quoi on le reconnaît sur le dessin. */
  readonly forme: string;
  /** Ce qu'il dit dans ce processus, avec les mots du récit. */
  readonly ici: string;
  /** La règle de lecture, valable pour tous les schémas. */
  readonly regle: string;
}

export type Langue = 'fr' | 'en';

type Notation = Record<GenreDeNoeud, { symbole: string; forme: string; regle: string }>;

/**
 * Un marqueur ne fait pas un symbole de plus : il se pose sur un rectangle et change sa lecture.
 * Les trois barres disent qu'un travail est refait pour chaque élément d'une liste.
 */
type NotationDesMarqueurs = Record<ModeDeRepetition, { symbole: string; forme: string; regle: string }>;

const MARQUEURS: Record<Langue, NotationDesMarqueurs> = {
  fr: {
    'en-meme-temps': {
      symbole: 'Activité multi-instance, en parallèle',
      forme: 'Un rectangle marqué de trois barres verticales',
      regle: 'Les trois barres debout disent que ce travail est fait pour chaque élément d’une liste, tous en même temps. On ne poursuit qu’une fois tous les éléments traités.',
    },
    'a-la-suite': {
      symbole: 'Activité multi-instance, séquentielle',
      forme: 'Un rectangle marqué de trois barres horizontales',
      regle: 'Les trois barres couchées disent que ce travail est fait pour chaque élément d’une liste, l’un après l’autre, comme une pile que l’on dépile. On ne poursuit qu’une fois le dernier traité.',
    },
  },
  en: {
    'en-meme-temps': {
      symbole: 'Parallel multi-instance task',
      forme: 'A rectangle marked with three vertical bars',
      regle: 'Three upright bars say this work is done for each item of a list, all at the same time. The flow goes on only once every item is done.',
    },
    'a-la-suite': {
      symbole: 'Sequential multi-instance task',
      forme: 'A rectangle marked with three horizontal bars',
      regle: 'Three lying bars say this work is done for each item of a list, one after the other, like working down a stack. The flow goes on only once the last one is done.',
    },
  },
};

const NOTATION: Record<Langue, Notation> = {
  fr: {
    debut: {
      symbole: 'Événement de début',
      forme: 'Un cercle au trait fin',
      regle: 'Un cercle est quelque chose qui arrive, pas un travail que l’on fait. Trait fin : le processus commence.',
    },
    'debut-echeance': {
      symbole: 'Événement de début minuterie',
      forme: 'Un cercle au trait fin, avec une horloge',
      regle: 'Trait fin : le processus commence. L’horloge dit que c’est le temps qui le déclenche, une date ou un rythme, et non une demande : personne n’a à le lancer, le calendrier s’en charge.',
    },
    'debut-message': {
      symbole: 'Événement de début message',
      forme: 'Un cercle au trait fin, avec une enveloppe',
      regle: 'Trait fin : le processus commence. L’enveloppe dit qu’il démarre à la réception d’un message venu d’ailleurs : une demande, un formulaire, un courrier. Sans ce message, rien ne se passe.',
    },
    'fin-message': {
      symbole: 'Événement de fin message',
      forme: 'Un cercle au trait épais, avec une enveloppe pleine',
      regle: 'Trait épais : le processus s’arrête ici. L’enveloppe pleine dit qu’en s’arrêtant, il envoie un message : on prévient quelqu’un hors du processus. Pleine, elle part ; vide, elle arrive.',
    },
    'envoi-message': {
      symbole: 'Événement intermédiaire de message émis',
      forme: 'Un double cercle avec une enveloppe pleine',
      regle: 'Un double cercle se passe en cours de route. Son enveloppe pleine dit qu’un message part, sans que l’on attende de réponse : le processus continue aussitôt. L’enveloppe vide, elle, attend un message qui arrive.',
    },
    escalade: {
      symbole: 'Événement intermédiaire d’escalade émis',
      forme: 'Un double cercle avec une pointe de flèche pleine, tournée vers le haut, dans un sous-processus',
      regle: fr('La pointe tournée vers le haut dit qu’on fait remonter un problème à qui en répond, plus haut dans l’organisation : un dépassement de délégation, un cas qu’on ne sait pas trancher. Pleine, elle part. Une escalade n’arrête rien : le sous-processus continue après elle. C’est son bord qui la rattrape, s’il prévoit une escalade, et lance à côté ce qu’on fait alors.'),
    },
    fin: {
      symbole: 'Événement de fin',
      forme: 'Un cercle au trait épais',
      regle: 'Trait épais : le processus s’arrête ici. Un schéma peut avoir plusieurs fins, une par issue possible.',
    },
    'fin-erreur': {
      symbole: 'Événement de fin erreur',
      forme: 'Un cercle au trait épais, avec un éclair plein, dans le cadre d’un sous-processus',
      regle: fr('Trait épais : le chemin s’arrête ici. L’éclair dit que le sous-processus échoue : tout ce qui y est encore en cours s’arrête, et l’erreur posée sur le bord du cadre rattrape l’échec. Le processus suit alors la flèche qui part de ce bord. Une fin ordinaire, dans un sous-processus, le laisserait au contraire finir normalement.'),
    },
    'fin-arret': {
      symbole: 'Événement de fin terminal',
      forme: 'Un cercle au trait épais, avec un disque plein',
      regle: fr('Trait épais : le processus s’arrête ici. Le disque plein dit qu’il arrête aussi tout ce qui est encore en cours : les autres branches menées en même temps, ce qui se traitait à côté. Une fin ordinaire, elle, n’arrête que son propre chemin : le processus ne s’achève qu’avec le dernier chemin encore en cours.'),
    },
    activite: {
      symbole: 'Activité',
      forme: 'Un rectangle aux coins arrondis',
      regle: 'Un rectangle est un travail fait par quelqu’un. Il se lit « verbe à l’infinitif + objet ».',
    },
    'activite-logicielle': {
      symbole: 'Tâche de service',
      forme: 'Un rectangle aux coins arrondis, marqué d’un engrenage',
      regle: 'L’engrenage dit qu’un logiciel fait ce travail seul, sans que personne n’intervienne. Son couloir porte le nom du logiciel.',
    },
    appel: {
      symbole: 'Appel d’un processus',
      forme: 'Un rectangle au bord épais, marqué d’un « + »',
      regle: 'Le bord épais et le « + » disent qu’un processus entier, décrit ailleurs, se déroule ici comme une seule étape.',
    },
    'sous-processus': {
      symbole: 'Sous-processus replié',
      forme: 'Un rectangle aux coins arrondis, au bord fin, marqué d’un « + »',
      regle: fr('Le « + » sur un bord fin dit que plusieurs étapes, décrites ici même, sont rangées dans cette boîte : on la lit comme une seule étape, et l’on peut la déplier pour voir dedans. Ne la confondez pas avec l’appel, au bord épais, qui fait se dérouler un processus décrit ailleurs.'),
    },
    'debut-du-sous-processus': {
      symbole: 'Sous-processus déplié',
      forme: 'Un cadre aux coins arrondis, avec dedans un cercle de début, des étapes et un cercle de fin',
      regle: fr('Le cadre regroupe des étapes sous un nom. On y entre par son bord : son contenu commence au cercle de début, qui n’a pas de déclencheur, et suit ses propres flèches jusqu’à sa fin. Aucune flèche ne franchit le bord du cadre. Un sous-processus tient dans un seul couloir : celui de l’acteur qui en répond.'),
    },
    'fin-du-sous-processus': {
      symbole: 'Fin du sous-processus',
      forme: 'Un cercle épais, à l’intérieur du cadre',
      regle: fr('Cette fin n’arrête que le sous-processus : une fois là, le processus reprend par la flèche qui part du bord du cadre.'),
    },
    'attente-echeance': {
      symbole: 'Attente d’une échéance',
      forme: 'Un double cercle avec une horloge',
      regle: 'Un double cercle au milieu du chemin : rien ne se passe tant que l’événement n’est pas arrivé. L’horloge dit qu’on attend une date ou un délai.',
    },
    'attente-message': {
      symbole: 'Attente d’un message',
      forme: 'Un double cercle avec une enveloppe',
      regle: 'Un double cercle au milieu du chemin : rien ne se passe tant que l’événement n’est pas arrivé. L’enveloppe dit qu’on attend une réponse venue d’ailleurs.',
    },
    aiguillage: {
      symbole: 'Passerelle exclusive',
      forme: 'Un losange marqué d’une croix',
      regle: 'Un losange à croix est un aiguillage : un seul des chemins qui en sortent est suivi. La réponse est écrite sur chaque flèche.',
    },
    'ouverture-evenements': {
      symbole: 'Passerelle basée sur les événements',
      forme: 'Un losange marqué d’un pentagone dans un double cercle, suivi d’événements d’attente',
      regle: 'Ce losange attend plusieurs événements à la fois : le premier qui arrive choisit le chemin, et les autres ne sont plus attendus. Personne ne répond à une question : c’est le monde extérieur qui tranche.',
    },
    'jonction-aiguillage': {
      symbole: 'Passerelle exclusive, en jonction',
      forme: 'Un losange marqué d’une croix, où des flèches arrivent',
      regle: 'Quand plusieurs flèches entrent dans un losange à croix, les chemins se rejoignent : on continue dès que l’un d’eux arrive.',
    },
    'ouverture-parallele': {
      symbole: 'Passerelle parallèle',
      forme: 'Un losange marqué d’un « + »',
      regle: 'Un losange à « + » lance tous les chemins qui en sortent, en même temps. Aucune question n’est posée.',
    },
    'jonction-parallele': {
      symbole: 'Passerelle parallèle, en jonction',
      forme: 'Un losange marqué d’un « + », où des flèches arrivent',
      regle: 'Quand plusieurs flèches entrent dans un losange à « + », on attend que tous les chemins soient terminés avant de continuer.',
    },
    'ouverture-inclusive': {
      symbole: 'Passerelle inclusive',
      forme: 'Un losange marqué d’un rond',
      regle: fr('Un losange à rond suit chaque chemin dont la condition est vraie : un seul, plusieurs ou tous, en même temps. La condition est écrite sur chaque flèche. Il est entre les deux autres losanges : la croix n’en suit qu’un, le « + » les lance tous sans rien demander.'),
    },
    'jonction-inclusive': {
      symbole: 'Passerelle inclusive, en jonction',
      forme: 'Un losange marqué d’un rond, où des flèches arrivent',
      regle: fr('Quand plusieurs flèches entrent dans un losange à rond, on attend les chemins qui ont été pris, et seulement eux : ceux dont la condition était fausse n’ont rien à apporter.'),
    },
    'fusion-reprise': {
      symbole: 'Passerelle exclusive, entrée de boucle',
      forme: 'Un losange marqué d’une croix, où revient une flèche venue de la droite',
      regle: 'Une flèche qui repart vers la gauche dessine une boucle. Le losange où elle revient est l’entrée de la boucle : on y passe la première fois, puis à chaque nouveau tour.',
    },
    'controle-reprise': {
      symbole: 'Passerelle exclusive, contrôle de boucle',
      forme: 'Un losange marqué d’une croix, d’où part une flèche qui revient en arrière',
      regle: 'C’est un aiguillage comme un autre : une réponse poursuit, l’autre repart en arrière pour refaire le travail. Une boucle doit pouvoir finir : la réponse qui poursuit doit finir par arriver.',
    },
    'bordure-delai': {
      symbole: 'Minuterie de bordure',
      forme: 'Un double cercle avec une horloge, posé sur le bord d’une activité',
      regle: 'Posé sur le bord d’un rectangle, un événement interrompt ce travail s’il survient avant que le travail soit fini. L’horloge dit que c’est le temps qui passe : au bout du délai, on abandonne le travail et l’on suit la flèche qui part du cercle.',
    },
    'bordure-erreur': {
      symbole: 'Erreur de bordure',
      forme: 'Un double cercle avec un éclair, posé sur le bord d’une activité ou d’un sous-processus',
      regle: 'Posé sur le bord d’un rectangle, un événement interrompt ce travail s’il survient. L’éclair dit que le travail a échoué : on ne le poursuit pas, on suit la flèche qui part du cercle. Sur le bord d’un sous-processus, il rattrape les fins à éclair de son cadre.',
    },
    'bordure-relance': {
      symbole: 'Minuterie de bordure non interruptive',
      forme: 'Un double cercle en pointillés avec une horloge, posé sur le bord d’une activité',
      regle: 'Les pointillés disent que l’événement n’interrompt rien : au bout du délai, le travail continue, et l’on suit en plus la flèche qui part du cercle, souvent pour relancer quelqu’un. Ce chemin s’achève sur sa propre fin : il ne rejoint pas la suite, qui serait sinon parcourue deux fois. Une relance peut aussi se répéter : c’est une minuterie à cycle, qui repart à chaque délai tant que le travail n’est pas fini. BPMN la dessine de la même façon ; c’est son libellé qui dit le rythme, « tous les 3 jours ».',
    },
    'bordure-escalade': {
      symbole: 'Escalade de bordure non interruptive',
      forme: 'Un double cercle en pointillés avec une pointe de flèche creuse, posé sur le bord d’un sous-processus',
      regle: fr('Posée sur le bord d’un sous-processus, la pointe creuse attend qu’une de ses étapes fasse remonter un problème. Les pointillés disent qu’elle n’interrompt rien : le sous-processus continue, et l’on suit en plus la flèche qui part du cercle, souvent chez quelqu’un d’autre, celui qui tranche. Ce chemin s’achève sur sa propre fin. Une escalade se distingue d’une erreur : l’erreur dit que le travail a échoué et l’arrête ; l’escalade demande de l’aide et le laisse continuer.'),
    },
    'bordure-message': {
      symbole: 'Message de bordure',
      forme: 'Un double cercle avec une enveloppe vide, posé sur le bord d’une activité',
      regle: fr('Posé sur le bord d’un rectangle, un événement interrompt ce travail s’il survient. L’enveloppe vide dit qu’un message arrive : dès qu’il arrive, on abandonne le travail et l’on suit la flèche qui part du cercle. Un flux de message en pointillés le relie souvent à celui qui l’envoie.'),
    },
    'bordure-message-a-cote': {
      symbole: 'Message de bordure non interruptif',
      forme: 'Un double cercle en pointillés avec une enveloppe vide, posé sur le bord d’une activité',
      regle: fr('Les pointillés disent que l’événement n’interrompt rien : quand le message arrive, le travail continue, et l’on suit en plus la flèche qui part du cercle pour le traiter. Ce chemin s’achève sur sa propre fin : il ne rejoint pas la suite, qui serait sinon parcourue deux fois. Le trait plein, lui, arrête le travail.'),
    },
  },
  en: {
    debut: {
      symbole: 'Start event',
      forme: 'A thin-lined circle',
      regle: 'A circle is something that happens, not work someone does. Thin line: the process begins.',
    },
    'debut-echeance': {
      symbole: 'Timer start event',
      forme: 'A thin-lined circle with a clock',
      regle: 'Thin line: the process begins. The clock means time triggers it, a date or a schedule, not a request: nobody has to start it, the calendar does.',
    },
    'debut-message': {
      symbole: 'Message start event',
      forme: 'A thin-lined circle with an envelope',
      regle: 'Thin line: the process begins. The envelope means it starts when a message arrives from elsewhere: a request, a form, a letter. Without that message, nothing happens.',
    },
    'fin-message': {
      symbole: 'Message end event',
      forme: 'A thick-lined circle with a filled envelope',
      regle: 'Thick line: the process stops here. The filled envelope means that, as it stops, it sends a message: someone outside the process is told. Filled, it goes out; empty, it comes in.',
    },
    'envoi-message': {
      symbole: 'Intermediate message throw event',
      forme: 'A double circle with a filled envelope',
      regle: 'A double circle happens along the way. Its filled envelope means a message goes out, with no answer awaited: the process goes on at once. The empty envelope, by contrast, waits for a message to come in.',
    },
    escalade: {
      symbole: 'Intermediate throwing escalation event',
      forme: 'A double circle with a filled arrowhead pointing up, inside a sub-process',
      regle: 'The upward arrowhead says that an issue is escalated to whoever is in charge, higher up in the organisation: a limit of authority exceeded, a case nobody here can settle. Filled, it is thrown. An escalation stops nothing: the sub-process goes on after it. Its border catches it, if it provides for an escalation, and starts alongside what is done then.',
    },
    fin: {
      symbole: 'End event',
      forme: 'A thick-lined circle',
      regle: 'Thick line: the process stops here. A diagram can have several ends, one per possible outcome.',
    },
    'fin-erreur': {
      symbole: 'Error end event',
      forme: 'A thick-lined circle with a filled lightning bolt, inside the frame of a sub-process',
      regle: 'Thick line: the path stops here. The lightning bolt means the sub-process fails: everything still under way in it stops, and the error on the border of the frame catches the failure. The process then follows the arrow leaving that border. An ordinary end, in a sub-process, would let it finish normally instead.',
    },
    'fin-arret': {
      symbole: 'Terminate end event',
      forme: 'A thick-lined circle with a filled disc',
      regle: 'Thick line: the process stops here. The filled disc means it also stops everything still under way: the other branches running at the same time, whatever was being handled alongside. An ordinary end stops only its own path: the process ends only with the last path still running.',
    },
    activite: {
      symbole: 'Task',
      forme: 'A rounded rectangle',
      regle: 'A rectangle is work done by someone. It reads “verb + object”.',
    },
    'activite-logicielle': {
      symbole: 'Service task',
      forme: 'A rounded rectangle marked with a gear',
      regle: 'The gear says software does this work on its own, with no one stepping in. Its lane bears the software’s name.',
    },
    appel: {
      symbole: 'Call activity',
      forme: 'A thick-bordered rectangle marked with a “+”',
      regle: 'The thick border and the “+” say that a whole process, described elsewhere, runs here as a single step.',
    },
    'sous-processus': {
      symbole: 'Collapsed sub-process',
      forme: 'A thin-bordered rounded rectangle marked with a “+”',
      regle: 'The “+” on a thin border says that several steps, described right here, are packed into this box: it reads as a single step, and can be expanded to see inside. Do not mistake it for a call activity, whose thick border runs a process described elsewhere.',
    },
    'debut-du-sous-processus': {
      symbole: 'Expanded sub-process',
      forme: 'A rounded frame holding a start circle, steps and an end circle',
      regle: 'The frame groups steps under a name. The flow enters through its border: its content starts at the start circle, which has no trigger, and follows its own arrows to its end. No arrow crosses the border of the frame. A sub-process fits in a single lane: that of the role in charge of it.',
    },
    'fin-du-sous-processus': {
      symbole: 'Sub-process end',
      forme: 'A thick circle, inside the frame',
      regle: 'This end stops only the sub-process: once there, the process goes on along the arrow leaving the border of the frame.',
    },
    'attente-echeance': {
      symbole: 'Timer event',
      forme: 'A double circle with a clock',
      regle: 'A double circle in the middle of a path: nothing happens until the event occurs. The clock means waiting for a date or a delay.',
    },
    'attente-message': {
      symbole: 'Message event',
      forme: 'A double circle with an envelope',
      regle: 'A double circle in the middle of a path: nothing happens until the event occurs. The envelope means waiting for an answer from outside.',
    },
    aiguillage: {
      symbole: 'Exclusive gateway',
      forme: 'A diamond marked with a cross',
      regle: 'A diamond with a cross is a switch: only one of its outgoing paths is followed. The answer is written on each arrow.',
    },
    'ouverture-evenements': {
      symbole: 'Event-based gateway',
      forme: 'A diamond marked with a pentagon in a double circle, followed by catching events',
      regle: 'This diamond waits for several events at once: the first one to occur picks the path, and the others are no longer awaited. No one answers a question: the outside world decides.',
    },
    'jonction-aiguillage': {
      symbole: 'Exclusive gateway, merging',
      forme: 'A diamond marked with a cross, where arrows arrive',
      regle: 'When several arrows enter a diamond with a cross, the paths merge: the process goes on as soon as one of them arrives.',
    },
    'ouverture-parallele': {
      symbole: 'Parallel gateway',
      forme: 'A diamond marked with a “+”',
      regle: 'A diamond with a “+” starts all its outgoing paths at the same time. No question is asked.',
    },
    'jonction-parallele': {
      symbole: 'Parallel gateway, merging',
      forme: 'A diamond marked with a “+”, where arrows arrive',
      regle: 'When several arrows enter a diamond with a “+”, the process waits for all paths to finish before going on.',
    },
    'ouverture-inclusive': {
      symbole: 'Inclusive gateway',
      forme: 'A diamond marked with a circle',
      regle: 'A diamond with a circle follows every path whose condition holds: one, several or all, at the same time. The condition is written on each arrow. It sits between the other two diamonds: the cross takes only one, the “+” starts them all without asking.',
    },
    'jonction-inclusive': {
      symbole: 'Inclusive gateway, merging',
      forme: 'A diamond marked with a circle, where arrows arrive',
      regle: 'When several arrows enter a diamond with a circle, the process waits for the paths that were taken, and only those: the paths whose condition was false have nothing to bring.',
    },
    'fusion-reprise': {
      symbole: 'Exclusive gateway, loop entry',
      forme: 'A diamond marked with a cross, where an arrow coming back from the right arrives',
      regle: 'An arrow that heads back to the left draws a loop. The diamond it returns to is the loop entry: the flow passes it the first time, then on each new round.',
    },
    'controle-reprise': {
      symbole: 'Exclusive gateway, loop check',
      forme: 'A diamond marked with a cross, with an arrow that goes back',
      regle: 'It is a switch like any other: one answer goes on, the other goes back to redo the work. A loop must be able to end: the answer that goes on must eventually come.',
    },
    'bordure-delai': {
      symbole: 'Boundary timer event',
      forme: 'A double circle with a clock, on the edge of a task',
      regle: 'On the edge of a rectangle, an event interrupts that work if it occurs before the work is done. The clock means time running out: when the delay is up, the work is dropped and the flow follows the arrow leaving the circle.',
    },
    'bordure-erreur': {
      symbole: 'Boundary error event',
      forme: 'A double circle with a lightning bolt, on the edge of a task or a sub-process',
      regle: 'On the edge of a rectangle, an event interrupts that work if it occurs. The lightning bolt means the work failed: it is not carried on, the flow follows the arrow leaving the circle. On the border of a sub-process, it catches the lightning-bolt ends of its frame.',
    },
    'bordure-relance': {
      symbole: 'Non-interrupting boundary timer event',
      forme: 'A dashed double circle with a clock, on the edge of a task',
      regle: 'The dashes mean the event interrupts nothing: when the delay is up, the work goes on, and the flow also follows the arrow leaving the circle, often to follow someone up. That path ends on its own end event: it does not rejoin the main flow, which would otherwise be run twice. A follow-up can also repeat: it is a cycle timer, firing again at every delay as long as the work is not done. BPMN draws it the same way; its label states the rhythm, “every 3 days”.',
    },
    'bordure-escalade': {
      symbole: 'Non-interrupting boundary escalation event',
      forme: 'A dashed double circle with a hollow arrowhead, on the edge of a sub-process',
      regle: 'On the edge of a sub-process, the hollow arrowhead waits for one of its steps to escalate an issue. The dashes mean it interrupts nothing: the sub-process goes on, and the flow also follows the arrow leaving the circle, often to someone else, the one who decides. That path ends on its own end event. An escalation is not an error: an error says the work failed and stops it; an escalation asks for help and lets it go on.',
    },
    'bordure-message': {
      symbole: 'Boundary message event',
      forme: 'A double circle with an empty envelope, on the edge of a task',
      regle: 'On the edge of a rectangle, an event interrupts that work if it occurs. The empty envelope means a message arrives: as soon as it does, the work is dropped and the flow follows the arrow leaving the circle. A dashed message flow often links it to whoever sends it.',
    },
    'bordure-message-a-cote': {
      symbole: 'Non-interrupting boundary message event',
      forme: 'A dashed double circle with an empty envelope, on the edge of a task',
      regle: 'The dashes mean the event interrupts nothing: when the message arrives, the work goes on, and the flow also follows the arrow leaving the circle to handle it. That path ends on its own end event: it does not rejoin the main flow, which would otherwise be run twice. The solid line, on the other hand, stops the work.',
    },
  },
};

interface Mots {
  cite: (texte: string, defaut: string) => string;
  quelquun: string;
  /** `porteur` : pour un événement de bordure, le libellé de l'activité qu'il interrompt. */
  /** La phrase ajoutée quand le travail est refait pour chaque élément d'une liste. */
  pourChaque: (quoi: string, mode: ModeDeRepetition) => string;
  elementAPreciser: string;
  /** La phrase ajoutée quand le message est échangé avec un partenaire, dessiné dans sa propre piscine. */
  avecPartenaire: (partenaire: string, emis: boolean) => string;
  /** La phrase ajoutée à ce qui est dessiné dans le cadre d'un sous-processus déplié. */
  dansLeSousProcessus: (nom: string) => string;
  /** Pour une escalade : la phrase qui dit si le bord du sous-processus la rattrape. */
  rattrapage: (rattrapee: boolean) => string;
  /** Pour l'échec d'un sous-processus : la phrase qui dit si son bord le rattrape. */
  echecRattrape: (rattrape: boolean) => string;
  /** Pour l'erreur posée sur le bord d'un sous-processus : ce qu'elle rattrape. */
  bordDEchec: (sousProcessus: string, libelle: string, cite: (t: string, d: string) => string) => string;
  /** Pour une activité : un document qu'elle lit, et l'étape qui le produit s'il y en a une. */
  documentLu: (nom: string, producteur: string | null) => string;
  /** Pour une activité : un document qu'elle produit, et les étapes qui le reprennent. */
  documentProduit: (nom: string, lecteurs: readonly string[]) => string;
  documentsAuDessus: string;
  /** Les notes écrites sur l'étape : elles précisent, sans rien changer au déroulement. */
  notes: (textes: readonly string[]) => string;
  dire: (n: Noeud, sorties: number, entrees: number, reponses: string[], nomAppele: string | null, cite: (t: string, d: string) => string, qui: string, porteur: string) => string;
}

const MOTS: Record<Langue, Mots> = {
  fr: {
    cite: (t, d) => (t.trim() ? `« ${t.trim()} »` : d),
    quelquun: 'Quelqu’un (acteur à préciser)',
    elementAPreciser: 'élément (à préciser)',
    dansLeSousProcessus: (nom) => `Cette étape fait partie du sous-processus ${nom}, dans le cadre qui l’entoure.`,
    documentLu: (nom, producteur) =>
      `Elle s’appuie sur le document ${nom}, ${producteur === null ? 'venu d’ailleurs : aucune étape de ce processus ne le produit' : `produit par l’étape ${producteur}`}.`,
    documentProduit: (nom, lecteurs) => `Elle produit le document ${nom}${lecteurs.length ? `, repris par ${lecteurs.join(', ')}` : ''}.`,
    documentsAuDessus: 'Chaque document est la feuille au coin plié posée au-dessus d’elle ; la pointe des pointillés dit s’il entre ou s’il sort.',
    notes: (textes) => `${textes.length > 1 ? 'Des notes précisent' : 'Une note précise'} : ${textes.join(' ; ')}. C’est le crochet relié par des pointillés : il ne change rien au déroulement.`,
    rattrapage: (oui) =>
      oui
        ? 'Le bord du sous-processus la rattrape : ce qu’on fait alors part de l’escalade posée sur son cadre, en pointillés.'
        : 'Le bord du sous-processus ne prévoit rien pour la rattraper : personne ne traite ce problème. Dites, dans le récit, ce qu’on fait quand un problème remonte.',
    echecRattrape: (oui) =>
      oui
        ? 'L’erreur posée sur le bord du cadre rattrape cet échec : on suit alors le chemin qui en part.'
        : 'Rien sur le bord du cadre ne rattrape cet échec : personne ne le traite. Dites, dans le récit, ce qu’on fait quand le sous-processus échoue.',
    bordDEchec: (sp, libelle, cite) =>
      `Si le sous-processus ${cite(sp, '(à nommer)')} échoue, sur une des fins à éclair de son cadre, tout ce qui y était en cours s’arrête, et l’on suit ce chemin.${libelle.trim() ? ` Ici, l’échec se nomme ${cite(libelle, '')}.` : ''}`,
    avecPartenaire: (p, emis) =>
      emis
        ? `Le message part vers « ${p} », hors du processus : sa piscine est dessinée à part, sous les couloirs, et le flux de message en pointillés va de l’enveloppe jusqu’à elle.`
        : `Le message vient de « ${p} », hors du processus : sa piscine est dessinée à part, sous les couloirs, et le flux de message en pointillés va d’elle jusqu’à l’enveloppe.`,
    pourChaque: (quoi, mode) =>
      mode === 'en-meme-temps'
        ? `Il est refait pour chaque ${quoi}, tous en même temps ; on poursuit quand tous sont faits.`
        : `Il est refait pour chaque ${quoi}, l’un après l’autre ; on poursuit après le dernier.`,
    dire: (n, sorties, entrees, reponses, nomAppele, cite, qui, porteur) => {
      switch (n.genre) {
        case 'debut':
          return `Tout commence quand : ${cite(n.libelle, 'le déclencheur reste à écrire')}.`;
        case 'debut-echeance':
          return `Tout commence à une date, ou selon un rythme : ${cite(n.libelle, 'la date ou le rythme reste à écrire')}. Personne n’a à lancer le processus.`;
        case 'debut-message':
          return `Tout commence quand ce message arrive : ${cite(n.libelle, 'le message reste à écrire')}.`;
        case 'fin':
          if (n.finDuMessage) return 'Le message est traité. Cette fin n’arrête que ce chemin : le travail pendant lequel il est arrivé continue, et le processus avec lui.';
          if (n.finDeRelance) return 'La relance s’achève ici. Cette fin n’arrête qu’elle : le travail qu’elle accompagnait continue, et le processus avec lui.';
          if (n.finDEscalade) return 'Le problème remonté est traité. Cette fin n’arrête que ce chemin : le sous-processus a continué sans l’attendre, et le processus avec lui.';
          return n.origine.sorte === 'resultat'
            ? `Le processus a atteint son résultat : ${cite(n.libelle, 'le résultat reste à écrire')}.`
            : `Le processus s’arrête sur ce chemin : ${cite(n.libelle, 'cette issue reste à nommer')}.`;
        case 'fin-message':
          return `Le processus a atteint son résultat : ${cite(n.libelle, 'le résultat reste à écrire')}. En s’arrêtant, il envoie un message.`;
        case 'fin-erreur':
          return `Le sous-processus échoue sur ce chemin : ${cite(n.libelle, 'cet échec reste à nommer')}. Tout ce qui y est encore en cours s’arrête.`;
        case 'fin-arret':
          return n.origine.sorte === 'resultat'
            ? `Le processus a atteint son résultat : ${cite(n.libelle, 'le résultat reste à écrire')}. Tout ce qui est encore en cours s’arrête avec lui.`
            : `Le processus s’arrête sur ce chemin : ${cite(n.libelle, 'cette issue reste à nommer')}. Tout ce qui est encore en cours ailleurs s’arrête avec lui.`;
        case 'envoi-message':
          return `${qui} envoie ce message : ${cite(n.libelle, 'le message reste à écrire')}. On n’attend pas de réponse : le processus continue aussitôt.`;
        case 'escalade':
          return `${qui} fait remonter ce problème : ${cite(n.libelle, 'le problème reste à écrire')}. Le sous-processus continue aussitôt.`;
        case 'bordure-escalade':
          return `Quand une étape du sous-processus ${cite(porteur, '(à nommer)')} fait remonter un problème, on suit ce chemin, sans l’interrompre : le sous-processus continue en même temps.${n.libelle.trim() ? ` Ici, on le nomme ${cite(n.libelle, '')}.` : ''}`;
        case 'activite':
          return `${qui} fait ce travail : ${cite(n.libelle, 'à décrire')}.`;
        case 'activite-logicielle':
          return `${qui} fait ce travail seul, sans que personne n’intervienne : ${cite(n.libelle, 'à décrire')}.`;
        case 'appel':
          return nomAppele === null
            ? 'Un autre processus doit se dérouler ici ; il reste à choisir.'
            : `Tout le processus ${cite(nomAppele, 'sans nom')} se déroule ici, puis on reprend la suite.`;
        case 'attente-echeance':
          return n.origine.sorte === 'chemin'
            ? `Si cette échéance arrive en premier, ${cite(n.libelle, '(à préciser)')}, on suit ce chemin ; les autres événements ne sont plus attendus.`
            : `On attend une échéance : ${cite(n.libelle, 'à préciser')}.`;
        case 'attente-message':
          return n.origine.sorte === 'chemin'
            ? `Si ce message arrive en premier, ${cite(n.libelle, '(à préciser)')}, on suit ce chemin ; les autres événements ne sont plus attendus.`
            : `On attend un message : ${cite(n.libelle, 'à préciser')}.`;
        case 'ouverture-evenements':
          return `${qui} attend ${sorties} événements à la fois. Le premier qui arrive l’emporte : on suit son chemin, et l’on n’attend plus les autres.`;
        case 'aiguillage':
          return `La question ${cite(n.libelle, '(à écrire)')} se pose. ${sorties} réponses possibles : ${reponses.map((r) => cite(r, '(sans réponse)')).join(', ')}. Une seule est suivie.`;
        case 'jonction-aiguillage':
          return `Les ${entrees} chemins de la question se rejoignent : la suite est la même quelle que soit la réponse.`;
        case 'ouverture-parallele':
          return `À partir d’ici, ${sorties} travaux avancent en même temps.`;
        case 'jonction-parallele':
          return `On attend la fin des ${entrees} travaux lancés ensemble avant de continuer.`;
        case 'ouverture-inclusive':
          return `La question ${cite(n.libelle, '(à écrire)')} se pose. Selon le cas, on suit un seul, plusieurs ou tous les ${sorties} chemins : ${reponses.map((r) => cite(r, '(sans condition)')).join(', ')}. Chaque chemin dont la condition est vraie est suivi, en même temps que les autres.`;
        case 'jonction-inclusive':
          return `Les chemins de la question se rejoignent : on attend ceux qui ont été pris, parmi les ${entrees}, et seulement eux, avant de continuer.`;
        case 'fusion-reprise':
          return 'Ici commence un travail qui peut être refait : on y passe une première fois, puis on y revient chaque fois que le contrôle demande de recommencer.';
        case 'controle-reprise':
          return `${qui} contrôle : ${cite(n.libelle, '(question à écrire)')}. Sur ${cite(reponses[0] ?? '', '(réponse à écrire)')}, on poursuit ; sur ${cite(reponses[1] ?? '', '(réponse à écrire)')}, on corrige s’il le faut et on recommence.`;
        case 'bordure-delai':
          return `Si le travail ${cite(porteur, '(à décrire)')} dépasse le délai ${cite(n.libelle, 'à préciser')}, on l’abandonne et l’on suit ce chemin.`;
        case 'bordure-erreur':
          return `Si le travail ${cite(porteur, '(à décrire)')} échoue sur ${cite(n.libelle, 'une erreur à préciser')}, on ne le poursuit pas et l’on suit ce chemin.`;
        case 'bordure-relance':
          return `Si le travail ${cite(porteur, '(à décrire)')} n’est pas fini au bout du délai ${cite(n.libelle, 'à préciser')}, on relance par ce chemin, sans l’abandonner : le travail continue en même temps.${n.cyclique ? ' Et l’on relance encore à chaque délai, tant qu’il n’est pas fini : c’est une minuterie à cycle, dont le libellé dit le rythme.' : ''}`;
        case 'bordure-message':
          return `Si ce message arrive pendant le travail ${cite(porteur, '(à décrire)')}, ${cite(n.libelle, 'message à préciser')}, on arrête ce travail et l’on suit ce chemin.`;
        case 'bordure-message-a-cote':
          return `Si ce message arrive pendant le travail ${cite(porteur, '(à décrire)')}, ${cite(n.libelle, 'message à préciser')}, on le traite par ce chemin, sans arrêter le travail : il continue en même temps.`;
        case 'sous-processus':
          return `${qui} mène ce sous-processus : ${cite(n.libelle, 'à nommer')}. Il est replié : ses étapes sont rangées dans cette boîte. Dépliez-le, dans le récit, pour les voir dans le schéma.`;
        case 'debut-du-sous-processus':
          return `Ici commence le sous-processus ${cite(porteur, '(à nommer)')}, mené par ${qui}. On entre par le bord de son cadre ; ses étapes se suivent dedans, de ce début jusqu’à sa fin.`;
        case 'fin-du-sous-processus':
          return `Le sous-processus ${cite(porteur, '(à nommer)')} est fini. Le processus reprend par la flèche qui part du bord de son cadre.`;
      }
    },
  },
  en: {
    cite: (t, d) => (t.trim() ? `“${t.trim()}”` : d),
    quelquun: 'Someone (role to be named)',
    elementAPreciser: 'item (to be specified)',
    dansLeSousProcessus: (nom) => `This step is part of the sub-process ${nom}, in the frame around it.`,
    documentLu: (nom, producteur) =>
      `It relies on the document ${nom}, ${producteur === null ? 'which comes from elsewhere: no step of this process produces it' : `produced by the step ${producteur}`}.`,
    documentProduit: (nom, lecteurs) => `It produces the document ${nom}${lecteurs.length ? `, used by ${lecteurs.join(', ')}` : ''}.`,
    documentsAuDessus: 'Each document is the sheet with a folded corner placed above it; the tip of the dotted line says whether it comes in or goes out.',
    notes: (textes) => `${textes.length > 1 ? 'Notes add' : 'A note adds'}: ${textes.join('; ')}. It is the bracket linked by a dotted line: it changes nothing in the flow.`,
    rattrapage: (yes) =>
      yes
        ? 'The border of the sub-process catches it: what is done then starts from the dashed escalation on its frame.'
        : 'The border of the sub-process does not catch it: nobody handles this issue. Say, in the story, what is done when an issue is escalated.',
    echecRattrape: (yes) =>
      yes
        ? 'The error on the border of the frame catches this failure: the flow then follows the path leaving it.'
        : 'Nothing on the border of the frame catches this failure: nobody handles it. Say, in the story, what is done when the sub-process fails.',
    bordDEchec: (sp, libelle, cite) =>
      `If the sub-process ${cite(sp, '(to be named)')} fails, on one of the lightning-bolt ends of its frame, everything still under way in it stops, and the flow follows this path.${libelle.trim() ? ` Here, the failure is called ${cite(libelle, '')}.` : ''}`,
    avecPartenaire: (p, emis) =>
      emis
        ? `The message goes to “${p}”, outside the process: its pool is drawn apart, below the lanes, and the dashed message flow runs from the envelope to it.`
        : `The message comes from “${p}”, outside the process: its pool is drawn apart, below the lanes, and the dashed message flow runs from it to the envelope.`,
    pourChaque: (quoi, mode) =>
      mode === 'en-meme-temps'
        ? `It is done again for each ${quoi}, all at the same time; the flow goes on when all are done.`
        : `It is done again for each ${quoi}, one after the other; the flow goes on after the last one.`,
    dire: (n, sorties, entrees, reponses, nomAppele, cite, qui, porteur) => {
      switch (n.genre) {
        case 'debut':
          return `It all starts when: ${cite(n.libelle, 'the trigger is still to be written')}.`;
        case 'debut-echeance':
          return `It all starts on a date, or on a schedule: ${cite(n.libelle, 'the date or schedule is still to be written')}. Nobody has to start the process.`;
        case 'debut-message':
          return `It all starts when this message arrives: ${cite(n.libelle, 'the message is still to be written')}.`;
        case 'fin':
          if (n.finDuMessage) return 'The message is handled. This end stops only this path: the work during which it arrived goes on, and so does the process.';
          if (n.finDeRelance) return 'The follow-up ends here. This end stops only the follow-up: the work it accompanied goes on, and so does the process.';
          if (n.finDEscalade) return 'The escalated issue is handled. This end stops only this path: the sub-process went on without waiting for it, and so did the process.';
          return n.origine.sorte === 'resultat'
            ? `The process has reached its outcome: ${cite(n.libelle, 'the outcome is still to be written')}.`
            : `The process stops on this path: ${cite(n.libelle, 'this outcome is still to be named')}.`;
        case 'fin-message':
          return `The process has reached its outcome: ${cite(n.libelle, 'the outcome is still to be written')}. As it stops, it sends a message.`;
        case 'fin-erreur':
          return `The sub-process fails on this path: ${cite(n.libelle, 'this failure is still to be named')}. Everything still under way in it stops.`;
        case 'fin-arret':
          return n.origine.sorte === 'resultat'
            ? `The process has reached its outcome: ${cite(n.libelle, 'the outcome is still to be written')}. Everything still under way stops with it.`
            : `The process stops on this path: ${cite(n.libelle, 'this outcome is still to be named')}. Everything still under way elsewhere stops with it.`;
        case 'envoi-message':
          return `${qui} sends this message: ${cite(n.libelle, 'the message is still to be written')}. No answer is awaited: the process goes on at once.`;
        case 'escalade':
          return `${qui} escalates this issue: ${cite(n.libelle, 'the issue is still to be written')}. The sub-process goes on at once.`;
        case 'bordure-escalade':
          return `When a step of the sub-process ${cite(porteur, '(to be named)')} escalates an issue, the flow follows this path, without interrupting it: the sub-process goes on at the same time.${n.libelle.trim() ? ` Here it is called ${cite(n.libelle, '')}.` : ''}`;
        case 'activite':
          return `${qui} does this work: ${cite(n.libelle, 'to be described')}.`;
        case 'activite-logicielle':
          return `${qui} does this work on its own, with no one stepping in: ${cite(n.libelle, 'to be described')}.`;
        case 'appel':
          return nomAppele === null
            ? 'Another process must run here; it is still to be chosen.'
            : `The whole process ${cite(nomAppele, 'without a name')} runs here, then the flow goes on.`;
        case 'attente-echeance':
          return n.origine.sorte === 'chemin'
            ? `If this date or delay comes first, ${cite(n.libelle, '(to be specified)')}, the flow follows this path; the other events are no longer awaited.`
            : `Waiting for a date or a delay: ${cite(n.libelle, 'to be specified')}.`;
        case 'attente-message':
          return n.origine.sorte === 'chemin'
            ? `If this message comes first, ${cite(n.libelle, '(to be specified)')}, the flow follows this path; the other events are no longer awaited.`
            : `Waiting for a message: ${cite(n.libelle, 'to be specified')}.`;
        case 'ouverture-evenements':
          return `${qui} waits for ${sorties} events at once. The first one to occur wins: the flow follows its path, and the others are no longer awaited.`;
        case 'aiguillage':
          return `The question ${cite(n.libelle, '(to be written)')} is asked. ${sorties} possible answers: ${reponses.map((r) => cite(r, '(no answer)')).join(', ')}. Only one is followed.`;
        case 'jonction-aiguillage':
          return `The ${entrees} paths of the question merge: what follows is the same whatever the answer.`;
        case 'ouverture-parallele':
          return `From here, ${sorties} pieces of work move forward at the same time.`;
        case 'jonction-parallele':
          return `The process waits for the ${entrees} pieces of work started together to finish before going on.`;
        case 'ouverture-inclusive':
          return `The question ${cite(n.libelle, '(to be written)')} is asked. Depending on the case, one, several or all of the ${sorties} paths are followed: ${reponses.map((r) => cite(r, '(no condition)')).join(', ')}. Every path whose condition holds is followed, at the same time as the others.`;
        case 'jonction-inclusive':
          return `The paths of the question merge: the process waits for those that were taken, among the ${entrees}, and only those, before going on.`;
        case 'fusion-reprise':
          return 'Here begins work that may be redone: the flow passes here a first time, then comes back each time the check asks to start again.';
        case 'controle-reprise':
          return `${qui} checks: ${cite(n.libelle, '(question to be written)')}. On ${cite(reponses[0] ?? '', '(answer to be written)')}, the flow goes on; on ${cite(reponses[1] ?? '', '(answer to be written)')}, it is corrected if need be and done again.`;
        case 'bordure-delai':
          return `If the work ${cite(porteur, '(to be described)')} runs past the delay ${cite(n.libelle, 'to be specified')}, it is dropped and the flow follows this path.`;
        case 'bordure-erreur':
          return `If the work ${cite(porteur, '(to be described)')} fails with ${cite(n.libelle, 'an error to be specified')}, it is not carried on and the flow follows this path.`;
        case 'bordure-relance':
          return `If the work ${cite(porteur, '(to be described)')} is not done when the delay ${cite(n.libelle, 'to be specified')} is up, a follow-up takes this path without dropping it: the work goes on at the same time.${n.cyclique ? ' And it is followed up again at every delay, as long as it is not done: it is a cycle timer, whose label states the rhythm.' : ''}`;
        case 'bordure-message':
          return `If this message arrives during the work ${cite(porteur, '(to be described)')}, ${cite(n.libelle, 'message to be specified')}, the work is stopped and the flow follows this path.`;
        case 'bordure-message-a-cote':
          return `If this message arrives during the work ${cite(porteur, '(to be described)')}, ${cite(n.libelle, 'message to be specified')}, it is handled by this path without stopping the work: the work goes on at the same time.`;
        case 'sous-processus':
          return `${qui} runs this sub-process: ${cite(n.libelle, 'to be named')}. It is collapsed: its steps are packed into this box. Expand it, in the story, to see them in the diagram.`;
        case 'debut-du-sous-processus':
          return `Here begins the sub-process ${cite(porteur, '(to be named)')}, run by ${qui}. The flow enters through the border of its frame; its steps follow one another inside, from this start to its end.`;
        case 'fin-du-sous-processus':
          return `The sub-process ${cite(porteur, '(to be named)')} is over. The process goes on along the arrow leaving the border of its frame.`;
      }
    },
  },
};

/** Explique un nœud du schéma. `nomAppele` : le nom du processus appelé, quand le nœud est un appel choisi. */
export const lire = (noeud: Noeud, graphe: GrapheDeFlux, nomAppele: string | null = null, langue: Langue = 'fr'): Lecture => {
  const sorties = sortiesDans(graphe, noeud.id);
  const entrees = graphe.arcs.filter((a) => a.vers === noeud.id).length;
  const mots = MOTS[langue];
  const qui = noeud.acteur.trim() || mots.quelquun;
  const r = noeud.repetition;
  // Le début et la fin d'un sous-processus disent son nom ; un événement de bordure, le travail qu'il interrompt.
  const cadre = graphe.sousProcessus.find((s) => s.id === noeud.dans);
  const bordDuCadre = noeud.genre === 'debut-du-sous-processus' || noeud.genre === 'fin-du-sous-processus';
  const porteur = bordDuCadre
    ? (cadre?.libelle ?? '')
    : (graphe.noeuds.find((n) => n.id === noeud.accroche)?.libelle ?? graphe.sousProcessus.find((s) => s.id === noeud.accroche)?.libelle ?? '');
  // L'erreur posée sur le bord d'un sous-processus rattrape son échec, et non celui d'un travail.
  const surUnSousProcessus =
    noeud.genre === 'bordure-erreur' && (graphe.sousProcessus.some((s) => s.id === noeud.accroche) || graphe.noeuds.some((n) => n.id === noeud.accroche && n.genre === 'sous-processus'));
  const dit0 = surUnSousProcessus ? mots.bordDEchec(porteur, noeud.libelle, mots.cite) : mots.dire(noeud, sorties.length, entrees, sorties.map((a) => a.libelle), nomAppele, mots.cite, qui, porteur);
  // Une escalade, ou un échec, dit si le bord de son sous-processus le rattrape : sans quoi, personne ne le traite.
  const dit =
    noeud.genre === 'escalade'
      ? `${dit0} ${mots.rattrapage(rattrapageDe(graphe, noeud) !== undefined)}`
      : noeud.genre === 'fin-erreur'
        ? `${dit0} ${mots.echecRattrape(rattrapageDe(graphe, noeud) !== undefined)}`
        : dit0;
  const avec = noeud.partenaire === undefined ? dit : `${dit} ${mots.avecPartenaire(noeud.partenaire, estUnMessageEmis(noeud.genre))}`;
  const ici0 = cadre && !bordDuCadre ? `${avec} ${mots.dansLeSousProcessus(mots.cite(cadre.libelle, langue === 'fr' ? '(à nommer)' : '(to be named)'))}` : avec;
  // Les documents de l'activité, et d'où ils viennent ou où ils vont : un même nom est un même document qui circule.
  const aNommer = langue === 'fr' ? '(document à nommer)' : '(document to be named)';
  const etape = (id: string): string => mots.cite(graphe.noeuds.find((n) => n.id === id)?.libelle ?? '', langue === 'fr' ? '(à décrire)' : '(to be described)');
  const autres = (nom: string, sens: 'lu' | 'produit'): string[] =>
    nom.trim() ? graphe.documents.filter((d) => d.activite !== noeud.id && d.sens === sens && memeDocument(d.nom, nom)).map((d) => etape(d.activite)) : [];
  const siens = graphe.documents.filter((d) => d.activite === noeud.id);
  const phrases = siens.map((d) =>
    d.sens === 'lu' ? mots.documentLu(mots.cite(d.nom, aNommer), autres(d.nom, 'produit')[0] ?? null) : mots.documentProduit(mots.cite(d.nom, aNommer), [...new Set(autres(d.nom, 'lu'))]),
  );
  const avecDocuments = phrases.length ? `${ici0} ${phrases.join(' ')} ${mots.documentsAuDessus}` : ici0;
  // Les notes de l'étape, ou, sur le début d'un sous-processus déplié, celles du sous-processus.
  const annotation = graphe.annotations.find((a) => a.cible === noeud.id || (noeud.genre === 'debut-du-sous-processus' && a.cible === noeud.dans));
  const textes = (annotation?.notes ?? []).map((n) => mots.cite(n.texte, langue === 'fr' ? '(note vide)' : '(empty note)'));
  const ici = textes.length ? `${avecDocuments} ${mots.notes(textes)}` : avecDocuments;
  if (!r) return { ...NOTATION[langue][noeud.genre], ici };
  return { ...MARQUEURS[langue][r.mode], ici: `${ici} ${mots.pourChaque(mots.cite(r.quoi, mots.elementAPreciser), r.mode)}` };
};

/** La règle de lecture des couloirs, à montrer une fois. */
export const LECTURE_DES_COULOIRS: Record<Langue, string> = {
  fr: 'Chaque bande horizontale est un acteur. Une flèche qui change de bande est un passage de relais : c’est souvent là qu’un dossier attend.',
  en: 'Each horizontal band is a role. An arrow that changes band is a hand-off: that is often where work waits.',
};

/** Une entrée de la légende : un symbole du schéma, sa règle et où le trouver. */
/**
 * Ce qu'une entrée de légende désigne : un symbole, un marqueur posé sur un rectangle, ou ce qui relie le processus
 * à ses partenaires (leur piscine, le flux de message). Ces deux-là désignent les enveloppes qui s'y rattachent.
 */
export type CleDeLegende = GenreDeNoeud | `repetition-${ModeDeRepetition}` | ElementDeCollaboration | 'document' | 'annotation';

/** L'annotation textuelle : elle désigne les symboles qui portent une note. */
const ANNOTATION: Record<Langue, { symbole: string; forme: string; regle: string }> = {
  fr: {
    symbole: 'Annotation textuelle',
    forme: 'Un crochet ouvert et son texte, relié à un symbole par des pointillés',
    regle: fr('Une annotation est une précision pour le lecteur : une règle de gestion, un seuil, un délai. Elle ne fait rien : aucun jeton n’y passe, le déroulement est le même avec ou sans elle. Si elle dit « si… alors… », c’est peut-être une décision à dessiner.'),
  },
  en: {
    symbole: 'Text annotation',
    forme: 'An open bracket and its text, linked to a symbol by a dotted line',
    regle: 'An annotation is a note for the reader: a business rule, a threshold, a deadline. It does nothing: no token passes through it, the flow is the same with or without it. If it says “if… then…”, it may be a decision to draw.',
  },
};

/** Le document, l'objet de données de BPMN : il désigne les activités qui en lisent ou en produisent. */
const DOCUMENT: Record<Langue, { symbole: string; forme: string; regle: string }> = {
  fr: {
    symbole: 'Objet de données',
    forme: 'Une feuille au coin plié, reliée à une activité par des pointillés',
    regle: fr('Une feuille au coin plié est un document : un bon, une facture, un dossier. La pointe des pointillés dit le sens : vers la feuille, l’activité le produit ; vers l’activité, elle s’appuie dessus. Ce n’est pas un message : le document reste dans le processus, rien ne part vers l’extérieur. Un même nom à plusieurs endroits, c’est le même document qui circule ; produit deux fois, c’est souvent une ressaisie.'),
  },
  en: {
    symbole: 'Data object',
    forme: 'A sheet with a folded corner, linked to a task by a dotted line',
    regle: 'A sheet with a folded corner is a document: an order, an invoice, a file. The tip of the dotted line gives the direction: towards the sheet, the task produces it; towards the task, the task relies on it. It is not a message: the document stays inside the process, nothing goes outside. The same name in several places is the same document moving along; produced twice, it is often re-keyed.',
  },
};

/** Ce que le schéma dessine dès qu'un message est échangé avec quelqu'un hors du processus. */
export type ElementDeCollaboration = 'piscine' | 'flux-de-message';

const COLLABORATION: Record<Langue, Record<ElementDeCollaboration, { symbole: string; forme: string; regle: string }>> = {
  fr: {
    piscine: {
      symbole: 'Piscine (participant)',
      forme: 'Une grande bande fermée, au nom d’un partenaire, sous les couloirs du processus',
      regle: fr('Chaque participant a sa piscine : le processus a la sienne, où sont rangés ses couloirs, et chaque partenaire la sienne. Fermée et vide, elle ne dit pas comment il travaille ; seuls comptent les messages échangés avec lui. Aucune flèche pleine ne passe d’une piscine à l’autre : entre deux participants, on n’échange que des messages.'),
    },
    'flux-de-message': {
      symbole: 'Flux de message',
      forme: 'Une ligne en pointillés, un petit cercle à son départ et une pointe creuse à son arrivée',
      regle: fr('Il relie deux participants : il part d’une enveloppe pleine vers le partenaire, ou arrive du partenaire à une enveloppe vide. Ce n’est pas un chemin de jeton : la flèche pleine, le flux de séquence, ne relie que les symboles d’un même participant.'),
    },
  },
  en: {
    piscine: {
      symbole: 'Pool (participant)',
      forme: 'A large closed band, named after a partner, below the lanes of the process',
      regle: 'Each participant has its pool: the process has its own, holding its lanes, and each partner has one. Closed and empty, it does not say how the partner works; only the messages exchanged with it matter. No solid arrow goes from one pool to another: between two participants, only messages are exchanged.',
    },
    'flux-de-message': {
      symbole: 'Message flow',
      forme: 'A dashed line, with a small circle where it starts and a hollow arrowhead where it ends',
      regle: 'It links two participants: it leaves a filled envelope towards the partner, or comes from the partner to an empty envelope. It is not a token path: the solid arrow, the sequence flow, only links symbols of one participant.',
    },
  },
};

/** Le nœud porte-t-il ce symbole, ou ce marqueur ? Une piscine, un flux de message : il est relié à un partenaire. */
export const porteLaCle = (noeud: Noeud, cle: CleDeLegende, graphe?: GrapheDeFlux): boolean =>
  cle === noeud.genre ||
  (cle === 'document' && (graphe?.documents.some((d) => d.activite === noeud.id) ?? false)) ||
  (cle === 'annotation' && (graphe?.annotations.some((a) => a.cible === noeud.id || (noeud.genre === 'debut-du-sous-processus' && a.cible === noeud.dans)) ?? false)) ||
  (noeud.repetition !== undefined && cle === `repetition-${noeud.repetition.mode}`) ||
  ((cle === 'piscine' || cle === 'flux-de-message') && noeud.partenaire !== undefined);

export interface EntreeDeLegende {
  readonly cle: CleDeLegende;
  readonly symbole: string;
  readonly forme: string;
  readonly regle: string;
  /** Les nœuds du schéma qui portent ce symbole. */
  readonly noeuds: readonly string[];
}

/** L'ordre où l'on rencontre les symboles en lisant un schéma : du début à la fin. */
const ORDRE_DE_LECTURE: readonly CleDeLegende[] = [
  'debut',
  'debut-echeance',
  'debut-message',
  'activite',
  'activite-logicielle',
  'repetition-en-meme-temps',
  'repetition-a-la-suite',
  'document',
  'bordure-delai',
  'bordure-erreur',
  'bordure-relance',
  'bordure-message',
  'bordure-message-a-cote',
  'appel',
  'bordure-escalade',
  'sous-processus',
  'debut-du-sous-processus',
  'fin-du-sous-processus',
  'attente-echeance',
  'attente-message',
  'envoi-message',
  'escalade',
  'aiguillage',
  'ouverture-evenements',
  'jonction-aiguillage',
  'ouverture-parallele',
  'jonction-parallele',
  'ouverture-inclusive',
  'jonction-inclusive',
  'fusion-reprise',
  'controle-reprise',
  'fin',
  'fin-message',
  'fin-arret',
  'fin-erreur',
  'annotation',
  'flux-de-message',
  'piscine',
];

/**
 * La légende du schéma : les seuls symboles qu'il emploie, chacun avec sa règle de lecture.
 * On apprend la notation sur son propre processus, pas dans un manuel.
 */
export const legende = (graphe: GrapheDeFlux, langue: Langue = 'fr'): EntreeDeLegende[] =>
  ORDRE_DE_LECTURE.flatMap((cle) => {
    const portent = graphe.noeuds.filter((n) => porteLaCle(n, cle, graphe));
    // Une piscine par partenaire : l'entrée en désigne une enveloppe chacune, pour que son nombre soit celui des piscines.
    const noeuds = (cle === 'piscine' ? portent.filter((n, i) => portent.findIndex((m) => m.partenaire === n.partenaire) === i) : portent).map((n) => n.id);
    if (!noeuds.length) return [];
    const notation =
      cle === 'document'
        ? DOCUMENT[langue]
        : cle === 'annotation'
        ? ANNOTATION[langue]
        : cle === 'piscine' || cle === 'flux-de-message'
        ? COLLABORATION[langue][cle]
        : cle.startsWith('repetition-')
          ? MARQUEURS[langue][cle.slice('repetition-'.length) as ModeDeRepetition]
          : NOTATION[langue][cle as GenreDeNoeud];
    return [{ cle, ...notation, noeuds }];
  });
