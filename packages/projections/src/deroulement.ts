/**
 * Dérouler le processus pas à pas : la sémantique des jetons, rendue jouable et racontée.
 *
 * Un jeton posé sur une flèche attend devant le symbole où elle mène. Chaque pas fait franchir
 * un symbole : une activité laisse passer le jeton, une passerelle exclusive l'envoie sur le
 * seul chemin choisi, une passerelle parallèle le divise, une jonction parallèle attend tous
 * les chemins, une passerelle inclusive l'envoie sur les chemins choisis et sa jonction n'attend qu'eux, une fin le consomme. C'est la règle que `jouerLesJetons` explore en entier ;
 * ici, c'est la personne qui choisit chaque pas, et chaque pas est expliqué.
 * Pur calcul : l'état est une valeur, chaque pas en rend une nouvelle.
 */

import { appelPorteur, cadreGuette, choixInclusifs, estUnBordACote, estUnDebut, estUneFin, estUnMoment, estUnMomentACote, interieurDuCadre, ouvreUnCadre, marqueDuBrin, partACote, rattrapageDe, repetitionDuCadre, sortiesDans, type Arc, type GrapheDeFlux, type Noeud } from './graphe-de-flux';
import { estUneBase, type ModeDeRepetition } from '@atelier/domaine';
import type { Langue } from './lecture';

/**
 * Le nombre de jetons posés sur chaque flèche, par identifiant d'arc ; absent vaut zéro.
 * Une relance partie y ajoute une clé à son propre identifiant : le jeton de l'activité y attend,
 * pour que la relance ne reparte pas. `jetonsSurLesFleches` le replace sur la flèche de l'activité.
 * Une relance qui se répète, elle, peut repartir de cette garde, autant de fois que le délai repasse.
 * Celle d'un sous-processus déplié y ajoute aussi sa clé, mais n'y garde aucun jeton : ceux du cadre continuent. La clé dit
 * seulement qu'elle est partie, et s'efface quand on sort du cadre. Ce qui peut arriver à tout moment et se traite à côté
 * fait de même, jusqu'à la fin du processus : on ne le joue qu'une fois.
 */
export type Marquage = Readonly<Record<string, number>>;

/** Un pas possible : franchir un symbole, et pour une passerelle exclusive, par quelle réponse. */
export interface Pas {
  readonly noeudId: string;
  readonly pris: readonly string[];
  readonly poses: readonly string[];
  /** Pour une passerelle exclusive : la réponse choisie, écrite sur la flèche. */
  readonly reponse?: string;
  /** Pour une passerelle inclusive : les conditions vraies, une par chemin pris, dans l'ordre du récit. */
  readonly conditions?: readonly string[];
  /** Pour une passerelle exclusive ou inclusive : aucune autre réponse ne convenait, on suit le chemin par défaut. */
  readonly parDefaut?: true;
  /** Pour une reprise : le pas fait recommencer (au contrôle) ou ramène à l'entrée de la boucle (à la fusion). */
  readonly recommence?: true;
  /** Pour une relance qui se répète : le délai est repassé, elle repart de sa garde. On peut le faire sans fin. */
  readonly encore?: true;
  /**
   * Pour une fin qui arrête tout : combien d'autres jetons elle emporte, ceux des autres branches et de ce qui se
   * traitait à côté. Franchie, elle vide le marquage, même de ce qu'une ouverture inclusive retenait.
   */
  readonly emporte?: number;
  /**
   * Pour l'échec d'un sous-processus, ou le problème qui remonte et l'arrête : ce qu'il efface, les jetons de son cadre et ce qu'y retenaient les ouvertures,
   * et combien d'autres jetons y étaient encore en cours. `rattrape` dit si le bord du cadre prend la suite.
   */
  readonly echec?: { readonly efface: readonly string[]; readonly emporte: number; readonly rattrape: boolean };
  /** Pour le délai d'un sous-processus déplié, un message ou une condition qui l'arrête : ce qu'il efface de même, et combien de jetons étaient en cours dans son cadre. */
  readonly arretDuCadre?: { readonly efface: readonly string[]; readonly arretes: number };
  /** Pour ce qui arrive à tout moment et arrête tout : ce qu'il efface, et combien de jetons étaient en cours dans le processus. */
  readonly arretDeTout?: { readonly efface: readonly string[]; readonly arretes: number };
  /** Pour la relance d'un sous-processus déplié, un message ou une condition traités à côté : les jetons du cadre restent où ils sont. */
  readonly aCoteDuCadre?: true;
}

/** Une jonction parallèle où une partie des chemins est arrivée ; ou une jonction inclusive, qui n'attend que les chemins pris. */
export interface Attente {
  readonly noeudId: string;
  readonly arrives: number;
  readonly attendus: number;
  readonly inclusive?: true;
}

export interface Situation {
  readonly pas: readonly Pas[];
  readonly attentes: readonly Attente[];
  /** Plus aucun jeton : le processus est allé au bout. */
  readonly termine: boolean;
  /** Des jetons restent, mais aucun ne peut avancer : le schéma se bloque. */
  readonly bloque: boolean;
}

const jetons = (m: Marquage, arc: string): number => m[arc] ?? 0;

/** « « A », « B » et « C » » : des conditions citées, liées par le dernier mot. */
const et = (textes: readonly string[], cite: (t: string, d: string) => string, mot: string, defaut: string): string => {
  const cites = textes.map((t) => cite(t, defaut));
  return cites.length > 1 ? `${cites.slice(0, -1).join(', ')} ${mot} ${cites.at(-1)}` : (cites[0] ?? defaut);
};

/** Combien de jetons s'arrêtent quand on interrompt un sous-processus déplié, dit en clair. */
const jetonsArretes = (n: number): string => (n > 1 ? `les ${n} jetons qui y étaient en cours s’arrêtent` : 'le jeton qui y était en cours s’arrête');
const tokensStopped = (n: number): string => (n > 1 ? `the ${n} tokens under way in it stop` : 'the token under way in it stops');

const entrees = (g: GrapheDeFlux, id: string): Arc[] => g.arcs.filter((a) => a.vers === id);
const sorties = sortiesDans;
/** Les relances posées sur le bord d'une activité : chacune peut garder son jeton, une fois partie. */
const relancesDe = (g: GrapheDeFlux, id: string): string[] => g.noeuds.filter((n) => n.accroche === id && partACote(g, n)).map((n) => n.id);

/**
 * Les jetons à dessiner sur les flèches : celui qu'une relance garde attend toujours devant son activité. Ce qu'une
 * ouverture inclusive retient pour sa jonction n'est pas un jeton : il ne se dessine pas.
 */
export const jetonsSurLesFleches = (graphe: GrapheDeFlux, m: Marquage): Marquage => {
  const vus: Record<string, number> = { ...m };
  for (const arc of graphe.arcs) if (arc.brin !== undefined) delete vus[marqueDuBrin(arc.brin)];
  for (const n of graphe.noeuds) if (cadreGuette(graphe, n) !== undefined || estUnMoment(n.genre)) delete vus[n.id];
  for (const relance of graphe.noeuds.filter((n) => partACote(graphe, n) && jetons(m, n.id) > 0)) {
    const fleche = entrees(graphe, relance.accroche ?? '')[0];
    delete vus[relance.id];
    if (fleche) vus[fleche.id] = jetons(vus, fleche.id) + jetons(m, relance.id);
  }
  return vus;
};

/** Les relances du bord d'un sous-processus déplié, les messages et les conditions traités à côté : partis ou non, ils n'ont plus lieu d'être quand on en sort. */
const relancesDuCadre = (g: GrapheDeFlux, cadre: string): string[] => g.noeuds.filter((n) => n.accroche === cadre && estUnBordACote(n.genre) && cadreGuette(g, n) !== undefined).map((n) => n.id);

/** Tout ce qu'efface un sous-processus déplié qu'on interrompt : ses jetons, ce qu'y retenaient les ouvertures et les relances. */
const contenuDuCadre = (g: GrapheDeFlux, cadre: string): { efface: string[]; jetonsDedans: (m: Marquage) => number } => {
  const { dedans, fleches } = interieurDuCadre(g, cadre);
  return {
    efface: [...fleches.flatMap((a) => [a.id, ...(a.brin === undefined ? [] : [marqueDuBrin(a.brin)])]), ...dedans, ...relancesDuCadre(g, cadre)],
    jetonsDedans: (m) => {
      const vus = jetonsSurLesFleches(g, m);
      return fleches.reduce((total, a) => total + jetons(vus, a.id), 0);
    },
  };
};

/** Le marquage de départ : l'événement de début a eu lieu, un jeton attend sur sa flèche. */
export const commencer = (graphe: GrapheDeFlux): Marquage => {
  const m: Record<string, number> = {};
  for (const debut of graphe.noeuds.filter((n) => estUnDebut(n.genre)))
    for (const arc of sorties(graphe, debut.id)) m[arc.id] = jetons(m, arc.id) + 1;
  return m;
};

/** Ce qui peut arriver maintenant, dans l'ordre du schéma. */
export const situer = (graphe: GrapheDeFlux, m: Marquage): Situation => {
  const rangDe = new Map(graphe.noeuds.map((n, i) => [n.id, i]));
  // Une flèche qui part d'un symbole posé après la fusion revient en arrière : c'est un nouveau tour.
  const revient = (arc: Arc): boolean => (rangDe.get(arc.de) ?? 0) > (rangDe.get(arc.vers) ?? 0);
  const pas: Pas[] = [];
  const attentes: Attente[] = [];
  const moments = graphe.noeuds.filter((n) => estUnMoment(n.genre));
  const restants = Object.entries(m).some(([cle, n]) => n > 0 && !moments.some((x) => x.id === cle));
  // Ce qui arrête tout est déjà arrivé : le processus finit avec son cadre, plus rien d'autre ne peut l'ouvrir.
  const arrete = moments.some((n) => !estUnMomentACote(n.genre) && n.dans !== undefined && interieurDuCadre(graphe, n.dans).fleches.some((a) => jetons(m, a.id) > 0));
  for (const noeud of graphe.noeuds) {
    // Une escalade qui remonte, quand le cadre qui l'entoure la rattrape, lance aussi le chemin de son bord, à côté.
    const rattrape = rattrapageDe(graphe, noeud);
    const s = [...sorties(graphe, noeud.id), ...(rattrape ? sorties(graphe, rattrape.id) : [])].map((a) => a.id);
    // Ce qui guette un sous-processus déplié survient tant qu'il est en cours : un délai, ou un message qui l'arrête, vide son
    // cadre ; une relance, ou un message qui ne l'arrête pas, part à côté.
    const guette = cadreGuette(graphe, noeud);
    if (estUnMoment(noeud.genre)) {
      if (!restants || arrete || jetons(m, noeud.id) > 0) continue;
      if (estUnMomentACote(noeud.genre)) pas.push({ noeudId: noeud.id, pris: [], poses: [noeud.id, ...s] });
      else pas.push({ noeudId: noeud.id, pris: [], poses: s, arretDeTout: { efface: Object.keys(m), arretes: Object.values(jetonsSurLesFleches(graphe, m)).reduce((a, b) => a + b, 0) } });
      continue;
    }
    if (guette !== undefined) {
      if (![...interieurDuCadre(graphe, guette).enCours].some((id) => jetons(m, id) > 0)) continue;
      const partie = jetons(m, noeud.id) > 0;
      if (!estUnBordACote(noeud.genre)) {
        const { efface, jetonsDedans } = contenuDuCadre(graphe, guette);
        pas.push({ noeudId: noeud.id, pris: [], poses: s, arretDuCadre: { efface, arretes: jetonsDedans(m) } });
      } else if (!partie) pas.push({ noeudId: noeud.id, pris: [], poses: [noeud.id, ...s], aCoteDuCadre: true });
      else if (noeud.cyclique) pas.push({ noeudId: noeud.id, pris: [noeud.id], poses: [noeud.id, ...s], encore: true, aCoteDuCadre: true });
      continue;
    }
    // Une relance part à côté : elle laisse le jeton devant l'activité, sous sa garde, et lance son chemin.
    if (partACote(graphe, noeud)) {
      for (const arc of entrees(graphe, noeud.accroche ?? '').filter((a) => jetons(m, a.id) > 0)) pas.push({ noeudId: noeud.id, pris: [arc.id], poses: [noeud.id, ...s] });
      // À cycle, elle repart de sa garde : le jeton de l'activité y reste, une nouvelle relance part à côté.
      if (noeud.cyclique && jetons(m, noeud.id) > 0) pas.push({ noeudId: noeud.id, pris: [noeud.id], poses: [noeud.id, ...s], encore: true });
      continue;
    }
    // Un événement de bordure guette le jeton qui attend devant son activité : il peut le prendre à sa place,
    // même après une relance.
    const e = entrees(graphe, noeud.accroche ?? noeud.id);
    for (const garde of relancesDe(graphe, noeud.accroche ?? noeud.id).filter((id) => jetons(m, id) > 0)) pas.push({ noeudId: noeud.id, pris: [garde], poses: s });
    if (noeud.genre === 'jonction-parallele') {
      const arrives = e.filter((a) => jetons(m, a.id) > 0).length;
      if (e.length && arrives === e.length) pas.push({ noeudId: noeud.id, pris: e.map((a) => a.id), poses: s });
      else if (arrives > 0) attentes.push({ noeudId: noeud.id, arrives, attendus: e.length });
      continue;
    }
    // Une jonction inclusive n'attend que les chemins que l'ouverture a pris : elle l'a retenu, chemin par chemin.
    if (noeud.genre === 'jonction-inclusive') {
      const pris = e.filter((a) => a.brin !== undefined && jetons(m, marqueDuBrin(a.brin)) > 0);
      const arrives = pris.filter((a) => jetons(m, a.id) > 0).length;
      if (pris.length && arrives === pris.length) pas.push({ noeudId: noeud.id, pris: pris.flatMap((a) => [a.id, marqueDuBrin(a.brin ?? '')]), poses: s });
      else if (arrives > 0) attentes.push({ noeudId: noeud.id, arrives, attendus: pris.length, inclusive: true });
      continue;
    }
    // Un sous-processus replié dont aucun chemin ne rend la main ne finit jamais de lui-même : seul son bord prend le jeton.
    if (noeud.genre === 'sous-processus' && !s.length) continue;
    for (const arc of e.filter((a) => jetons(m, a.id) > 0)) {
      if (noeud.genre === 'aiguillage' || noeud.genre === 'controle-reprise' || noeud.genre === 'ouverture-evenements')
        for (const choix of sorties(graphe, noeud.id)) {
          // Après une passerelle basée sur les événements, la « réponse » est l'événement arrivé le premier.
          const reponse = noeud.genre === 'ouverture-evenements' ? (graphe.noeuds.find((n) => n.id === choix.vers)?.libelle ?? '') : choix.libelle;
          const un: Pas = { noeudId: noeud.id, pris: [arc.id], poses: [choix.id], reponse, ...(choix.parDefaut ? { parDefaut: true } : {}) };
          pas.push(choix.origine?.sorte === 'chemin' && noeud.genre === 'controle-reprise' && choix.origine.rang === 1 ? { ...un, recommence: true } : un);
        }
      else if (noeud.genre === 'ouverture-inclusive')
        for (const choix of choixInclusifs(sorties(graphe, noeud.id), (c) => c.parDefaut === true)) {
          const marques = choix.flatMap((c) => (c.origine?.sorte === 'chemin' ? [marqueDuBrin(c.origine.cheminId)] : []));
          pas.push({ noeudId: noeud.id, pris: [arc.id], poses: [...choix.map((c) => c.id), ...marques], conditions: choix.map((c) => c.libelle), ...(choix.some((c) => c.parDefaut) ? { parDefaut: true } : {}) });
        }
      else if (noeud.genre === 'fusion-reprise' && revient(arc)) pas.push({ noeudId: noeud.id, pris: [arc.id], poses: s, recommence: true });
      else if ((noeud.genre === 'fin-erreur' || noeud.genre === 'fin-escalade') && noeud.dans !== undefined) {
        const { efface, jetonsDedans } = contenuDuCadre(graphe, noeud.dans);
        pas.push({ noeudId: noeud.id, pris: [arc.id], poses: s, echec: { efface, emporte: jetonsDedans(m) - 1, rattrape: rattrape !== undefined } });
      } else if (noeud.genre === 'fin-arret') {
        const visibles = Object.values(jetonsSurLesFleches(graphe, m)).reduce((a, b) => a + b, 0);
        pas.push({ noeudId: noeud.id, pris: [arc.id], poses: s, emporte: visibles - 1 });
      }
      else if (noeud.genre === 'fin-du-sous-processus' && noeud.dans !== undefined)
        pas.push({ noeudId: noeud.id, pris: [arc.id, ...relancesDuCadre(graphe, noeud.dans).filter((id) => jetons(m, id) > 0)], poses: s });
      else pas.push({ noeudId: noeud.id, pris: [arc.id], poses: s });
    }
  }
  return { pas, attentes, termine: !restants, bloque: restants && pas.length === 0 };
};

/** Franchit un symbole : rend le marquage suivant. */
export const franchir = (m: Marquage, pas: Pas): Marquage => {
  // Une fin qui arrête tout emporte tous les jetons : plus rien n'est en cours.
  if (pas.emporte !== undefined) return {};
  const suivant: Record<string, number> = { ...m };
  for (const a of pas.pris) suivant[a] = jetons(suivant, a) - 1;
  // L'échec d'un sous-processus, ou ce qui l'arrête de son bord, emporte ce qui était dans son cadre, avant que le jeton parte sur le chemin du bord.
  for (const a of pas.echec?.efface ?? pas.arretDuCadre?.efface ?? pas.arretDeTout?.efface ?? []) delete suivant[a];
  for (const a of pas.poses) suivant[a] = jetons(suivant, a) + 1;
  for (const [a, n] of Object.entries(suivant)) if (n <= 0) delete suivant[a];
  return suivant;
};

interface Mots {
  readonly cite: (texte: string, defaut: string) => string;
  readonly quelquun: string;
  readonly debut: (declencheur: string) => string;
  readonly geste: (n: Noeud, pas: Pas, qui: string, nomAppele: string | null, surUnAppel: boolean) => string;
  readonly recit: (n: Noeud, pas: Pas, qui: string, nomAppele: string | null, surUnAppel: boolean) => string;
  readonly attente: (a: Attente) => string;
  readonly encoreEnCours: string;
  /** Pour une activité multi-instance : le geste et le récit prennent la liste en compte. */
  readonly gestePourChaque: (quoi: string, mode: ModeDeRepetition) => string;
  readonly recitPourChaque: (quoi: string, mode: ModeDeRepetition) => string;
  /** En entrant dans un cadre refait pour chaque élément, puis en en sortant. */
  readonly entreePourChaque: (quoi: string, mode: ModeDeRepetition) => string;
  readonly sortiePourChaque: (quoi: string, mode: ModeDeRepetition) => string;
  /** Les documents d'une activité : ils ne portent pas de jeton, ils disent ce que le travail a lu et laissé. */
  readonly recitDocuments: (lus: readonly string[], produits: readonly string[]) => string;
  /** Les bases d'une activité : ce qu'elle y a lu, ce qu'elle y a écrit. */
  readonly recitBases: (lues: readonly string[], misesAJour: readonly string[]) => string;
  /** Les notes de l'étape franchie, rappelées au passage du jeton. */
  readonly recitNotes: (textes: readonly string[]) => string;
}

const MOTS: Record<Langue, Mots> = {
  fr: {
    cite: (t, d) => (t.trim() ? `« ${t.trim()} »` : d),
    quelquun: 'Quelqu’un',
    debut: (d) => `Tout commence : ${d}. Un jeton est posé sur la première flèche ; il attend devant le symbole suivant.`,
    geste: (n, pas, qui, nom, surUnAppel) => {
      const c = MOTS.fr.cite;
      if (estUnMoment(n.genre)) return `${pas.arretDeTout ? 'Tout arrêter' : 'S’en occuper à côté'}, car ceci arrive : ${c(n.libelle, 'événement à préciser')}`;
      switch (n.genre) {
        case 'activite':
          return `${qui} : ${c(n.libelle, 'activité à décrire')}`;
        case 'activite-ecran':
          return `${qui}, à l’écran : ${c(n.libelle, 'activité à décrire')}`;
        case 'activite-manuelle':
          return `${qui}, à la main : ${c(n.libelle, 'activité à décrire')}`;
        case 'activite-envoi':
          return `${qui}, travail d’envoi : ${c(n.libelle, 'activité à décrire')}`;
        case 'activite-reception':
          return `${qui}, travail de réception : ${c(n.libelle, 'activité à décrire')}`;
        case 'activite-reglee':
          return `${qui}, selon la règle : ${c(n.libelle, 'activité à décrire')}`;
        case 'activite-logicielle':
          return `${qui}, seul : ${c(n.libelle, 'activité à décrire')}`;
        case 'appel':
          return `Dérouler ${nom === null ? 'le processus appelé' : c(nom, 'le processus appelé')}`;
        case 'attente-echeance':
        case 'attente-message':
        case 'attente-condition':
          return `L’attente prend fin : ${c(n.libelle, 'à préciser')}`;
        case 'envoi-message':
          return `${qui} envoie : ${c(n.libelle, 'message à préciser')}`;
        case 'jalon':
          return `Étape clé franchie : ${c(n.libelle, 'à nommer')}`;
        case 'escalade':
          return `${qui} fait remonter : ${c(n.libelle, 'problème à préciser')}`;
        case 'bordure-escalade':
          return `Un problème remonte : ${c(n.libelle, 'à préciser')}`;
        case 'bordure-escalade-arret':
          return `Un problème remonte et arrête le sous-processus : ${c(n.libelle, 'à préciser')}`;
        case 'aiguillage':
          if (pas.parDefaut) return pas.reponse?.trim() ? `Répondre ${c(pas.reponse, '')}, le chemin par défaut` : 'Suivre le chemin par défaut : aucune autre réponse ne convient';
          return `Répondre ${c(pas.reponse ?? '', '(sans réponse)')}`;
        case 'ouverture-evenements':
          return `${c(pas.reponse ?? '', 'Un événement')} arrive en premier`;
        case 'jonction-aiguillage':
          return 'Rejoindre la suite commune';
        case 'ouverture-parallele':
          return 'Lancer les chemins en même temps';
        case 'jonction-parallele':
          return 'Réunir les chemins terminés';
        case 'ouverture-inclusive':
          if (pas.parDefaut) return 'Suivre le chemin par défaut : aucune condition n’est vraie';
          return `Suivre ${et(pas.conditions ?? [], c, 'et', 'un chemin sans condition')}`;
        case 'jonction-inclusive':
          return 'Réunir les chemins pris';
        case 'fusion-reprise':
          return pas.recommence ? 'Revenir au début de la boucle' : 'Entrer dans la boucle';
        case 'controle-reprise':
          return `Répondre ${c(pas.reponse ?? '', '(sans réponse)')}${pas.recommence ? ' et recommencer' : ''}`;
        case 'bordure-delai':
          if (pas.arretDuCadre) return `Le sous-processus prend trop de temps : ${c(n.libelle, 'délai à préciser')}`;
          return `${surUnAppel ? 'Le processus appelé' : 'Ça'} prend trop de temps : ${c(n.libelle, 'délai à préciser')}`;
        case 'bordure-erreur':
          return `${surUnAppel ? 'Le processus appelé échoue' : 'Ça échoue'} : ${c(n.libelle, 'échec à préciser')}`;
        case 'bordure-relance':
          return pas.encore
            ? `Relancer encore : ${c(n.libelle, 'délai à préciser')}`
            : `Relancer sans attendre la fin : ${c(n.libelle, 'délai à préciser')}`;
        case 'bordure-message':
          if (pas.arretDuCadre) return `Le message arrive et arrête le sous-processus : ${c(n.libelle, 'message à préciser')}`;
          return `Le message arrive et arrête ${surUnAppel ? 'le processus appelé' : 'le travail'} : ${c(n.libelle, 'message à préciser')}`;
        case 'bordure-message-a-cote':
          return `Le message arrive, on le traite à côté : ${c(n.libelle, 'message à préciser')}`;
        case 'bordure-condition':
          if (pas.arretDuCadre) return `La condition devient vraie et arrête le sous-processus : ${c(n.libelle, 'condition à préciser')}`;
          return `La condition devient vraie et arrête le travail : ${c(n.libelle, 'condition à préciser')}`;
        case 'bordure-condition-a-cote':
          return `La condition devient vraie, on s’en occupe à côté : ${c(n.libelle, 'condition à préciser')}`;
        case 'fin':
          if (n.finDuMoment) return n.finDuMoment === 'arret' ? 'Finir, et le processus avec' : 'Finir ce qu’on traitait à côté';
          if (n.finDuMessage) return 'Finir de traiter le message';
          if (n.finDeCondition) return 'Finir de s’occuper de la condition';
          if (n.finDEscalade) return 'Finir de traiter le problème remonté';
          return n.finDeRelance ? 'Finir la relance' : `Arriver au bout : ${c(n.libelle, 'issue à nommer')}`;
        case 'fin-message':
          return `Arriver au bout et envoyer le message : ${c(n.libelle, 'issue à nommer')}`;
        case 'fin-arret':
          return `Arriver au bout et tout arrêter : ${c(n.libelle, 'issue à nommer')}`;
        case 'fin-erreur':
          return `Faire échouer le sous-processus : ${c(n.libelle, 'échec à nommer')}`;
        case 'fin-escalade':
          return `${qui} fait remonter, et le sous-processus s’arrête : ${c(n.libelle, 'problème à préciser')}`;
        case 'sous-processus':
          return `Dérouler le sous-processus ${c(n.libelle, 'à nommer')}`;
        case 'debut-du-sous-processus':
          return `Entrer dans le sous-processus ${c(n.libelle, 'à nommer')}`;
        case 'fin-du-sous-processus':
          return `Sortir du sous-processus ${c(n.libelle, 'à nommer')}`;
        case 'debut':
        case 'debut-echeance':
        case 'debut-message':
        case 'debut-condition':
          return 'Commencer';
      }
    },
    recit: (n, pas, qui, nom, surUnAppel) => {
      const c = MOTS.fr.cite;
      if (estUnMoment(n.genre))
        return `Ceci arrive : ${c(n.libelle, 'événement à préciser')}. ${
          pas.arretDeTout
            ? `Le cercle en trait plein arrête tout le processus : ${pas.arretDeTout.arretes > 1 ? `les ${pas.arretDeTout.arretes} jetons en cours s’arrêtent` : 'le jeton en cours s’arrête'}, où qu’on en soit, et un jeton neuf part dans le cadre.`
            : 'Le cercle en pointillés n’interrompt rien : les jetons en cours restent où ils sont, et un autre part dans le cadre. Ici, on ne le joue qu’une fois ; en réalité, il peut s’ouvrir chaque fois que l’événement se produit.'
        }`;
      switch (n.genre) {
        case 'activite':
          return `${qui} a fait ce travail : ${c(n.libelle, 'à décrire')}. Une activité laisse passer le jeton, qui avance vers la suite.`;
        case 'activite-ecran':
          return `${qui} a fait ce travail à l’écran : ${c(n.libelle, 'à décrire')}. Le logiciel sait que c’est fait, et le jeton avance vers la suite.`;
        case 'activite-manuelle':
          return `${qui} a fait ce travail à la main : ${c(n.libelle, 'à décrire')}. Aucun logiciel ne l’a vu : seule cette personne sait que le jeton peut avancer.`;
        case 'activite-envoi':
          return `${qui} a fini ce travail d’envoi : ${c(n.libelle, 'à décrire')}. C’est parti : le jeton avance vers la suite, sans attendre de réponse.`;
        case 'activite-reception':
          return `${qui} a fini ce travail de réception : ${c(n.libelle, 'à décrire')}. Tout est arrivé : le jeton, retenu jusque-là, avance vers la suite.`;
        case 'activite-reglee':
          return `${qui} a appliqué la règle : ${c(n.libelle, 'à décrire')}. Elle a donné le résultat, sans qu’il y ait à décider : le jeton avance vers la suite.`;
        case 'activite-logicielle':
          return `${qui} a fait ce travail seul : ${c(n.libelle, 'à décrire')}. Personne n’a eu à agir : une tâche de service laisse passer le jeton dès que le logiciel a fini.`;
        case 'appel':
          return `Le processus ${nom === null ? 'appelé, encore à choisir,' : c(nom, 'appelé')} s’est déroulé en entier, comme une seule étape ; le jeton reprend ici.`;
        case 'attente-echeance':
          return `L’échéance est arrivée : ${c(n.libelle, 'à préciser')}. Tant qu’elle ne l’était pas, le jeton restait immobile.`;
        case 'attente-message':
          return `La réponse attendue est arrivée : ${c(n.libelle, 'à préciser')}. Tant qu’elle ne l’était pas, le jeton restait immobile.`;
        case 'attente-condition':
          return `La condition est devenue vraie : ${c(n.libelle, 'à préciser')}. Personne ne l’a annoncée : il a fallu la surveiller. Tant qu’elle était fausse, le jeton restait immobile.`;
        case 'envoi-message':
          return `${qui} envoie le message : ${c(n.libelle, 'à préciser')}. L’enveloppe pleine laisse passer le jeton aussitôt : le message part, et l’on n’attend pas de réponse.`;
        case 'jalon':
          return `Une étape clé est franchie : ${c(n.libelle, 'à nommer')}. Personne n’a rien à faire : le jeton passe aussitôt, et l’on sait où l’on en est.`;
        case 'escalade':
          return `${qui} fait remonter un problème : ${c(n.libelle, 'à préciser')}. L’escalade n’arrête rien : le jeton passe, et le sous-processus continue. ${
            pas.poses.length > 1
              ? 'Le bord du sous-processus rattrape ce problème : un second jeton part, à côté, sur le chemin de qui doit le traiter.'
              : 'Le bord du sous-processus ne prévoit rien pour le rattraper : personne ne le traite.'
          }`;
        case 'bordure-escalade':
          return `Un problème remonte de l’intérieur du sous-processus : ${c(n.libelle, 'à préciser')}. L’escalade en pointillés n’interrompt rien : le jeton du sous-processus reste où il est, et un second jeton part sur le chemin de qui doit traiter le problème.`;
        case 'bordure-escalade-arret':
          return `Un problème remonte de l’intérieur du sous-processus : ${c(n.libelle, 'à préciser')}. L’escalade au trait plein l’arrête : ses étapes ne vont pas plus loin, et le jeton part sur le chemin de qui doit traiter le problème.`;
        case 'aiguillage':
          if (pas.parDefaut)
            return `À la question ${c(n.libelle, '(à écrire)')}, aucune des autres réponses ne convient. Le jeton part sur le chemin par défaut${pas.reponse?.trim() ? `, ${c(pas.reponse, '')}` : ''} : c’est ce que dit la flèche barrée d’un petit trait. Les autres chemins ne seront pas parcourus.`;
          return `À la question ${c(n.libelle, '(à écrire)')}, la réponse est ${c(pas.reponse ?? '', '(sans réponse)')}. Une passerelle exclusive n’envoie le jeton que sur ce chemin ; les autres ne seront pas parcourus.`;
        case 'ouverture-evenements':
          return `De tous les événements attendus, c’est ${c(pas.reponse ?? '', 'celui-ci (à préciser)')} qui arrive en premier. La passerelle basée sur les événements envoie le jeton sur son chemin ; les autres événements ne sont plus attendus.`;
        case 'jonction-aiguillage':
          return 'Le chemin choisi rejoint la suite commune. Une jonction exclusive laisse passer le jeton dès qu’il arrive : un seul chemin était parcouru.';
        case 'ouverture-parallele':
          return `Le jeton se divise en ${pas.poses.length} : une passerelle parallèle lance tous ses chemins à la fois. Vous pouvez les faire avancer dans l’ordre que vous voulez : ils ne dépendent pas les uns des autres.`;
        case 'jonction-parallele':
          return `Les ${pas.pris.length} chemins sont terminés : la jonction parallèle les réunit en un seul jeton, et le processus continue.`;
        case 'ouverture-inclusive': {
          const vraies = pas.conditions ?? [];
          const nombre = vraies.length;
          if (pas.parDefaut)
            return `À la question ${c(n.libelle, '(à écrire)')}, aucune condition n’est vraie. Le jeton part sur le seul chemin par défaut${vraies[0]?.trim() ? `, ${c(vraies[0], '')}` : ''}, celui de la flèche barrée d’un petit trait : sans lui, le processus resterait bloqué ici. La jonction n’attendra que lui.`;
          return `À la question ${c(n.libelle, '(à écrire)')}, ${nombre > 1 ? `${nombre} conditions sont vraies : ${et(vraies, c, 'et', '(sans condition)')}` : `seule la condition ${c(vraies[0] ?? '', '(sans condition)')} est vraie`}. La passerelle inclusive envoie un jeton sur ${nombre > 1 ? 'chacun de ces chemins' : 'ce chemin'}, et seulement là : une décision n’en aurait suivi qu’un, un parallèle les aurait tous lancés. Sa jonction n’attendra que ${nombre > 1 ? 'ces chemins' : 'lui'}.`;
        }
        case 'jonction-inclusive':
          return `${pas.pris.length / 2 > 1 ? `Les ${pas.pris.length / 2} chemins pris sont terminés` : 'Le seul chemin pris est terminé'} : la jonction inclusive n’attendait qu’eux, et le processus continue. Les chemins dont la condition était fausse n’avaient pas de jeton à apporter.`;
        case 'fusion-reprise':
          return pas.recommence
            ? 'Le jeton est revenu à l’entrée de la boucle : le même travail va être refait. C’est la flèche qui repart vers la gauche qui l’a ramené.'
            : 'Le jeton entre dans une boucle. Cette passerelle exclusive le laisse passer ; il y reviendra si le contrôle demande de recommencer.';
        case 'controle-reprise':
          return pas.recommence
            ? `${qui} contrôle : ${c(n.libelle, '(à écrire)')}. La réponse est ${c(pas.reponse ?? '', '(sans réponse)')} : le jeton repart en arrière, par les corrections s’il y en a, pour un nouveau tour.`
            : `${qui} contrôle : ${c(n.libelle, '(à écrire)')}. La réponse est ${c(pas.reponse ?? '', '(sans réponse)')} : le jeton sort de la boucle et le processus continue.`;
        case 'bordure-delai':
          if (pas.arretDuCadre)
            return `Le temps a passé avant que le sous-processus soit fini : ${c(n.libelle, 'délai à préciser')}. La minuterie posée sur le bord du cadre l’interrompt tout entier : ${jetonsArretes(pas.arretDuCadre.arretes)}, quelle que soit l’étape atteinte, et un jeton part sur le chemin prévu pour ce cas.`;
          if (surUnAppel)
            return `Le temps a passé avant que le processus appelé${nom === null ? '' : ` ${c(nom, '')}`} soit fini : ${c(n.libelle, 'délai à préciser')}. La minuterie posée sur le bord de l’appel l’arrête, où qu’il en soit, et le jeton part sur le chemin prévu pour ce cas, ici, dans le processus qui l’avait lancé.`;
          return `Le temps a passé avant que le travail soit fini : ${c(n.libelle, 'délai à préciser')}. La minuterie posée sur le bord de l’activité l’interrompt : le travail est abandonné, et le jeton part sur le chemin prévu pour ce cas.`;
        case 'bordure-erreur':
          if (surUnAppel)
            return `Le processus appelé${nom === null ? '' : ` ${c(nom, '')}`} a échoué : ${c(n.libelle, 'échec à préciser')}. L’erreur posée sur le bord de l’appel le rattrape : on ne le poursuit pas, et le jeton part sur le chemin prévu pour ce cas, ici, dans le processus qui l’avait lancé.`;
          return `Le travail a échoué : ${c(n.libelle, 'échec à préciser')}. L’erreur posée sur le bord de l’activité l’interrompt : on ne le poursuit pas, et le jeton part sur le chemin prévu pour ce cas.`;
        case 'bordure-relance':
          return `Le temps a passé et ${pas.aCoteDuCadre ? 'le sous-processus' : surUnAppel ? `le processus appelé${nom === null ? '' : ` ${c(nom, '')}`}` : 'le travail'} n’est pas fini : ${c(n.libelle, 'délai à préciser')}. La minuterie en pointillés n’interrompt rien : ${pas.aCoteDuCadre ? 'ce qui est en cours dans le cadre y reste' : surUnAppel ? 'le processus appelé continue, et le jeton reste sur l’appel' : 'le jeton de l’activité reste où il est'}, et un ${pas.aCoteDuCadre ? 'autre' : 'second'} jeton part sur le chemin de la relance. ${
            pas.encore
              ? 'Le délai est repassé : la minuterie à cycle fait partir une nouvelle relance, avec son propre jeton.'
              : n.cyclique
                ? 'C’est une minuterie à cycle : elle repartira à chaque délai, tant que le travail n’est pas fini.'
                : 'Elle ne partira qu’une fois.'
          }`;
        case 'bordure-message':
          if (pas.arretDuCadre)
            return `Un message arrive pendant le sous-processus : ${c(n.libelle, 'message à préciser')}. L’enveloppe posée sur le bord du cadre l’interrompt tout entier : ${jetonsArretes(pas.arretDuCadre.arretes)}, quelle que soit l’étape atteinte, et un jeton part sur le chemin prévu pour ce message.`;
          if (surUnAppel)
            return `Un message arrive pendant que se déroule le processus appelé${nom === null ? '' : ` ${c(nom, '')}`} : ${c(n.libelle, 'message à préciser')}. L’enveloppe posée sur le bord de l’appel l’arrête, où qu’il en soit, et le jeton part sur le chemin prévu pour ce message, ici, dans le processus qui l’avait lancé.`;
          return `Un message arrive pendant le travail : ${c(n.libelle, 'message à préciser')}. L’enveloppe posée sur le bord de l’activité l’interrompt : le travail est abandonné, et le jeton part sur le chemin prévu pour ce message.`;
        case 'bordure-message-a-cote':
          if (pas.aCoteDuCadre)
            return `Un message arrive pendant le sous-processus : ${c(n.libelle, 'message à préciser')}. L’enveloppe en pointillés n’interrompt rien : ce qui est en cours dans le cadre y reste, et un autre jeton part traiter le message. Elle ne partira qu’une fois.`;
          if (surUnAppel)
            return `Un message arrive pendant que se déroule le processus appelé${nom === null ? '' : ` ${c(nom, '')}`} : ${c(n.libelle, 'message à préciser')}. L’enveloppe en pointillés n’interrompt rien : le processus appelé continue, le jeton reste sur l’appel, et un second jeton part traiter le message. Elle ne partira qu’une fois.`;
          return `Un message arrive pendant le travail : ${c(n.libelle, 'message à préciser')}. L’enveloppe en pointillés n’interrompt rien : le jeton de l’activité reste où il est, et un second jeton part traiter le message. Elle ne partira qu’une fois.`;
        case 'bordure-condition':
          if (pas.arretDuCadre)
            return `Une condition devient vraie pendant le sous-processus : ${c(n.libelle, 'condition à préciser')}. Personne ne l’a annoncée : il a fallu la surveiller. La feuille lignée posée sur le bord du cadre l’interrompt tout entier : ${jetonsArretes(pas.arretDuCadre.arretes)}, quelle que soit l’étape atteinte, et un jeton part sur le chemin prévu pour cette condition.`;
          return `Une condition devient vraie pendant le travail : ${c(n.libelle, 'condition à préciser')}. Personne ne l’a annoncée : il a fallu la surveiller. La feuille lignée posée sur le bord de l’activité l’interrompt : le travail est abandonné, et le jeton part sur le chemin prévu pour cette condition.`;
        case 'bordure-condition-a-cote':
          if (pas.aCoteDuCadre)
            return `Une condition devient vraie pendant le sous-processus : ${c(n.libelle, 'condition à préciser')}. Personne ne l’a annoncée : il a fallu la surveiller. La feuille lignée en pointillés n’interrompt rien : ce qui est en cours dans le cadre y reste, et un autre jeton part s’en occuper. Elle ne partira qu’une fois.`;
          return `Une condition devient vraie pendant le travail : ${c(n.libelle, 'condition à préciser')}. Personne ne l’a annoncée : il a fallu la surveiller. La feuille lignée en pointillés n’interrompt rien : le jeton de l’activité reste où il est, et un second jeton part s’en occuper. Elle ne partira qu’une fois.`;
        case 'fin':
          if (n.finDuMoment)
            return n.finDuMoment === 'arret'
              ? 'Ce qui était prévu est fait : cette fin consomme le dernier jeton. Le processus est fini, sans être allé à son résultat habituel.'
              : 'Ce qui était prévu est fait : cette fin consomme son jeton, et n’arrête que son cadre.';
          if (n.finDuMessage) return 'Le message est traité : sa fin consomme son jeton. Ce qui était en cours quand il est arrivé continue.';
          if (n.finDeCondition) return 'On s’est occupé de la condition : cette fin consomme son jeton. Ce qui était en cours quand elle est devenue vraie continue.';
          if (n.finDEscalade) return 'Le problème remonté est traité : sa fin consomme son jeton. Le sous-processus, lui, a continué sans l’attendre.';
          return n.finDeRelance
            ? 'La relance est faite : sa fin consomme son jeton. Ce qu’elle accompagnait continue.'
            : `Le jeton arrive au bout : ${c(n.libelle, 'issue à nommer')}. Un événement de fin consomme le jeton.`;
        case 'fin-arret':
          return `Le jeton arrive au bout : ${c(n.libelle, 'issue à nommer')}. Le disque plein dit que cette fin arrête tout : ${
            pas.emporte
              ? `elle consomme son jeton, et emporte ${pas.emporte === 1 ? 'l’autre jeton encore en cours' : `les ${pas.emporte} autres jetons encore en cours`}. Le processus est fini, même ce qui n’était pas achevé.`
              : 'elle consomme son jeton. Aucun autre n’était en cours : ici, elle a fait comme une fin ordinaire.'
          }`;
        case 'fin-escalade': {
          const emporte = pas.echec?.emporte ?? 0;
          return `${qui} fait remonter un problème : ${c(n.libelle, 'à préciser')}. Le trait épais dit que le sous-processus s’arrête là : ${
            emporte ? `ce qui y était encore en cours s’arrête avec lui (${emporte === 1 ? 'un autre jeton' : `${emporte} autres jetons`}), et ` : ''
          }le bord du cadre rattrape le problème. Le jeton quitte le sous-processus et part sur le chemin de qui doit le traiter.`;
        }
        case 'fin-erreur': {
          const emporte = pas.echec?.emporte ?? 0;
          return `Le jeton arrive sur un échec : ${c(n.libelle, 'échec à nommer')}. L’éclair dit que le sous-processus échoue : ${
            emporte ? `ce qui y était encore en cours s’arrête avec lui (${emporte === 1 ? 'un autre jeton' : `${emporte} autres jetons`}), et ` : ''
          }${
            pas.echec?.rattrape === false
              ? 'rien sur le bord du cadre ne le rattrape : le jeton s’arrête là, et personne ne traite l’échec.'
              : 'l’erreur posée sur le bord du cadre le rattrape. Le jeton quitte le sous-processus et part sur le chemin prévu pour ce cas.'
          }`;
        }
        case 'fin-message':
          return `Le jeton arrive au bout : ${c(n.libelle, 'issue à nommer')}. L’enveloppe pleine dit que cette fin envoie un message en consommant le jeton : quelqu’un hors du processus en est prévenu.`;
        case 'sous-processus':
          return `${qui} a mené le sous-processus ${c(n.libelle, 'à nommer')}, replié : toutes ses étapes se sont déroulées dans la boîte, comme une seule étape, et le jeton reprend ici.`;
        case 'debut-du-sous-processus':
          return `Le jeton franchit le bord du cadre et entre dans le sous-processus ${c(n.libelle, 'à nommer')}. Il suit maintenant les flèches du dedans, jusqu’à la fin du cadre.`;
        case 'fin-du-sous-processus':
          return `Le sous-processus ${c(n.libelle, 'à nommer')} est fini : sa fin consomme le jeton du dedans, et le sous-processus en rend un au processus, qui sort par le bord du cadre.`;
        case 'debut':
        case 'debut-echeance':
        case 'debut-message':
        case 'debut-condition':
          return MOTS.fr.debut(c(n.libelle, 'le déclencheur reste à écrire'));
      }
    },
    attente: (a) =>
      a.inclusive
        ? `La jonction inclusive attend : ${a.arrives} chemin${a.arrives > 1 ? 's' : ''} sur les ${a.attendus} pris ${a.arrives > 1 ? 'sont arrivés' : 'est arrivé'}. Elle n’attend que les chemins dont la condition était vraie.`
        : `La jonction parallèle attend : ${a.arrives} chemin${a.arrives > 1 ? 's' : ''} sur ${a.attendus} ${a.arrives > 1 ? 'sont arrivés' : 'est arrivé'}. Elle ne laisse rien passer avant que tous le soient.`,
    encoreEnCours: 'D’autres chemins sont encore en cours.',
    gestePourChaque: (q, mode) => (mode === 'tant-que' ? `, tant que ${q}` : `, pour chaque ${q}`),
    entreePourChaque: (q, mode) =>
      mode === 'tant-que' ? `Toutes les étapes de ce cadre seront refaites tant que ${q} : le jeton repart alors du début. On n’en suit qu’un tour ici, car on ne sait pas d’avance combien il en faudra.` :
      `Ce cadre est refait pour chaque ${q}, ${mode === 'en-meme-temps' ? 'tous en même temps : chacun y a son propre jeton' : 'l’un après l’autre : un jeton y entre pour chacun, à son tour'}. On en suit un seul ici, car la liste peut être longue.`,
    sortiePourChaque: (q, mode) =>
      mode === 'tant-que' ? `On a suivi un seul tour : en vrai, le jeton ne ressort du cadre que lorsqu’il n’est plus vrai que ${q}.` :
      `On a suivi un seul ${q} : en vrai, le jeton ne ressort du cadre qu’${mode === 'en-meme-temps' ? 'une fois tous les éléments finis' : 'après le dernier élément'}.`,
    recitPourChaque: (q, mode) =>
      mode === 'tant-que' ? `Ce travail a été refait tant que ${q} : le jeton n’est reparti qu’ensuite. Un seul pas, car on ne sait pas d’avance combien de fois il faudra.` :
      mode === 'en-meme-temps'
        ? `Ce travail a été fait pour chaque ${q}, tous en même temps : le jeton n’est reparti qu’une fois le dernier fini. Un seul pas, car la liste peut être longue.`
        : `Ce travail a été fait pour chaque ${q}, l’un après l’autre : le jeton n’est reparti qu’après le dernier. Un seul pas, car la liste peut être longue.`,
    recitBases: (lues, misesAJour) =>
      [
        lues.length ? `On a consulté ${lues.join(', ')}.` : '',
        misesAJour.length ? `On a mis à jour ${misesAJour.join(', ')}.` : '',
        'Le jeton n’entre pas dans une base : elle sera encore là une fois le processus fini.',
      ]
        .filter(Boolean)
        .join(' '),
    recitDocuments: (lus, produits) =>
      [
        lus.length ? `Pour ce travail, on s’est appuyé sur ${lus.join(', ')}.` : '',
        produits.length ? `Il a laissé ${produits.join(', ')}, que la suite peut lire.` : '',
        'Un document ne porte pas le jeton : il dit seulement ce qu’on a lu et ce qu’on a produit.',
      ]
        .filter(Boolean)
        .join(' '),
    recitNotes: (textes) => `À noter : ${textes.join(' ; ')}.`,
  },
  en: {
    cite: (t, d) => (t.trim() ? `“${t.trim()}”` : d),
    quelquun: 'Someone',
    debut: (d) => `It all starts: ${d}. A token is placed on the first arrow; it waits in front of the next symbol.`,
    geste: (n, pas, qui, nom, surUnAppel) => {
      const c = MOTS.en.cite;
      if (estUnMoment(n.genre)) return `${pas.arretDeTout ? 'Stop everything' : 'Deal with it alongside'}, as this happens: ${c(n.libelle, 'event to be specified')}`;
      switch (n.genre) {
        case 'activite':
          return `${qui}: ${c(n.libelle, 'task to be described')}`;
        case 'activite-ecran':
          return `${qui}, on screen: ${c(n.libelle, 'task to be described')}`;
        case 'activite-manuelle':
          return `${qui}, by hand: ${c(n.libelle, 'task to be described')}`;
        case 'activite-envoi':
          return `${qui}, sending work: ${c(n.libelle, 'task to be described')}`;
        case 'activite-reception':
          return `${qui}, receiving work: ${c(n.libelle, 'task to be described')}`;
        case 'activite-reglee':
          return `${qui}, by the rule: ${c(n.libelle, 'task to be described')}`;
        case 'activite-logicielle':
          return `${qui}, on its own: ${c(n.libelle, 'task to be described')}`;
        case 'appel':
          return `Run ${nom === null ? 'the called process' : c(nom, 'the called process')}`;
        case 'attente-echeance':
        case 'attente-message':
        case 'attente-condition':
          return `The wait is over: ${c(n.libelle, 'to be specified')}`;
        case 'envoi-message':
          return `${qui} sends: ${c(n.libelle, 'message to be specified')}`;
        case 'jalon':
          return `Milestone reached: ${c(n.libelle, 'to be named')}`;
        case 'escalade':
          return `${qui} escalates: ${c(n.libelle, 'issue to be specified')}`;
        case 'bordure-escalade':
          return `An issue is escalated: ${c(n.libelle, 'to be specified')}`;
        case 'bordure-escalade-arret':
          return `An issue is escalated and stops the sub-process: ${c(n.libelle, 'to be specified')}`;
        case 'aiguillage':
          if (pas.parDefaut) return pas.reponse?.trim() ? `Answer ${c(pas.reponse, '')}, the default path` : 'Follow the default path: no other answer fits';
          return `Answer ${c(pas.reponse ?? '', '(no answer)')}`;
        case 'ouverture-evenements':
          return `${c(pas.reponse ?? '', 'An event')} comes first`;
        case 'jonction-aiguillage':
          return 'Rejoin the common path';
        case 'ouverture-parallele':
          return 'Start the paths at once';
        case 'jonction-parallele':
          return 'Bring the finished paths together';
        case 'ouverture-inclusive':
          if (pas.parDefaut) return 'Follow the default path: no condition holds';
          return `Follow ${et(pas.conditions ?? [], c, 'and', 'a path without a condition')}`;
        case 'jonction-inclusive':
          return 'Bring the taken paths together';
        case 'fusion-reprise':
          return pas.recommence ? 'Go back to the start of the loop' : 'Enter the loop';
        case 'controle-reprise':
          return `Answer ${c(pas.reponse ?? '', '(no answer)')}${pas.recommence ? ' and start again' : ''}`;
        case 'bordure-delai':
          if (pas.arretDuCadre) return `The sub-process takes too long: ${c(n.libelle, 'delay to be specified')}`;
          return `${surUnAppel ? 'The called process' : 'It'} takes too long: ${c(n.libelle, 'delay to be specified')}`;
        case 'bordure-erreur':
          return `${surUnAppel ? 'The called process fails' : 'It fails'}: ${c(n.libelle, 'failure to be specified')}`;
        case 'bordure-relance':
          return pas.encore
            ? `Follow up again: ${c(n.libelle, 'delay to be specified')}`
            : `Follow up without waiting for the end: ${c(n.libelle, 'delay to be specified')}`;
        case 'bordure-message':
          if (pas.arretDuCadre) return `The message arrives and stops the sub-process: ${c(n.libelle, 'message to be specified')}`;
          return `The message arrives and stops ${surUnAppel ? 'the called process' : 'the work'}: ${c(n.libelle, 'message to be specified')}`;
        case 'bordure-message-a-cote':
          return `The message arrives, handle it alongside: ${c(n.libelle, 'message to be specified')}`;
        case 'bordure-condition':
          if (pas.arretDuCadre) return `The condition becomes true and stops the sub-process: ${c(n.libelle, 'condition to be specified')}`;
          return `The condition becomes true and stops the work: ${c(n.libelle, 'condition to be specified')}`;
        case 'bordure-condition-a-cote':
          return `The condition becomes true, deal with it alongside: ${c(n.libelle, 'condition to be specified')}`;
        case 'fin':
          if (n.finDuMoment) return n.finDuMoment === 'arret' ? 'Finish, and the process with it' : 'Finish what was handled alongside';
          if (n.finDuMessage) return 'Finish handling the message';
          if (n.finDeCondition) return 'Finish dealing with the condition';
          if (n.finDEscalade) return 'Finish handling the escalated issue';
          return n.finDeRelance ? 'Finish the follow-up' : `Reach the end: ${c(n.libelle, 'outcome to be named')}`;
        case 'fin-message':
          return `Reach the end and send the message: ${c(n.libelle, 'outcome to be named')}`;
        case 'fin-arret':
          return `Reach the end and stop everything: ${c(n.libelle, 'outcome to be named')}`;
        case 'fin-erreur':
          return `Make the sub-process fail: ${c(n.libelle, 'failure to be named')}`;
        case 'fin-escalade':
          return `${qui} escalates, and the sub-process stops: ${c(n.libelle, 'issue to be specified')}`;
        case 'sous-processus':
          return `Run the sub-process ${c(n.libelle, 'to be named')}`;
        case 'debut-du-sous-processus':
          return `Enter the sub-process ${c(n.libelle, 'to be named')}`;
        case 'fin-du-sous-processus':
          return `Leave the sub-process ${c(n.libelle, 'to be named')}`;
        case 'debut':
        case 'debut-echeance':
        case 'debut-message':
        case 'debut-condition':
          return 'Start';
      }
    },
    recit: (n, pas, qui, nom, surUnAppel) => {
      const c = MOTS.en.cite;
      if (estUnMoment(n.genre))
        return `This happens: ${c(n.libelle, 'event to be specified')}. ${
          pas.arretDeTout
            ? `The solid circle stops the whole process: ${pas.arretDeTout.arretes > 1 ? `the ${pas.arretDeTout.arretes} tokens under way stop` : 'the token under way stops'}, wherever it had got to, and a new token starts in the frame.`
            : 'The dashed circle interrupts nothing: the tokens under way stay where they are, and another one starts in the frame. Here it is played only once; in reality, it can open each time the event occurs.'
        }`;
      switch (n.genre) {
        case 'activite':
          return `${qui} did this work: ${c(n.libelle, 'to be described')}. A task lets the token through, and it moves on.`;
        case 'activite-ecran':
          return `${qui} did this work on screen: ${c(n.libelle, 'to be described')}. The software knows it is done, and the token moves on.`;
        case 'activite-manuelle':
          return `${qui} did this work by hand: ${c(n.libelle, 'to be described')}. No software saw it: only this person knows the token can move on.`;
        case 'activite-envoi':
          return `${qui} finished this sending work: ${c(n.libelle, 'to be described')}. It is sent: the token moves on, with no answer awaited.`;
        case 'activite-reception':
          return `${qui} finished this receiving work: ${c(n.libelle, 'to be described')}. Everything is in: the token, held until then, moves on.`;
        case 'activite-reglee':
          return `${qui} applied the rule: ${c(n.libelle, 'to be described')}. It gave the result, with nothing left to decide: the token moves on.`;
        case 'activite-logicielle':
          return `${qui} did this work on its own: ${c(n.libelle, 'to be described')}. No one had to act: a service task lets the token through as soon as the software is done.`;
        case 'appel':
          return `The ${nom === null ? 'called process, still to be chosen,' : `process ${c(nom, '')}`} ran in full, as a single step; the token resumes here.`;
        case 'attente-echeance':
          return `The date has come: ${c(n.libelle, 'to be specified')}. Until then, the token stood still.`;
        case 'attente-message':
          return `The awaited answer has arrived: ${c(n.libelle, 'to be specified')}. Until then, the token stood still.`;
        case 'attente-condition':
          return `The condition has become true: ${c(n.libelle, 'to be specified')}. Nobody announced it: someone had to watch for it. Until then, the token stood still.`;
        case 'envoi-message':
          return `${qui} sends the message: ${c(n.libelle, 'to be specified')}. The filled envelope lets the token through at once: the message goes out, and no answer is awaited.`;
        case 'jalon':
          return `A milestone is reached: ${c(n.libelle, 'to be named')}. Nobody has anything to do: the token goes through at once, and everyone knows how far things have got.`;
        case 'escalade':
          return `${qui} escalates an issue: ${c(n.libelle, 'to be specified')}. The escalation stops nothing: the token goes through, and the sub-process goes on. ${
            pas.poses.length > 1
              ? 'The border of the sub-process catches this issue: a second token sets off, alongside, on the path of whoever must handle it.'
              : 'The border of the sub-process does not catch it: nobody handles it.'
          }`;
        case 'bordure-escalade':
          return `An issue is escalated from inside the sub-process: ${c(n.libelle, 'to be specified')}. The dashed escalation interrupts nothing: the token of the sub-process stays where it is, and a second token takes the path of whoever must handle the issue.`;
        case 'bordure-escalade-arret':
          return `An issue is escalated from inside the sub-process: ${c(n.libelle, 'to be specified')}. The solid-line escalation stops it: its steps go no further, and the token takes the path of whoever must handle the issue.`;
        case 'aiguillage':
          if (pas.parDefaut)
            return `To the question ${c(n.libelle, '(to be written)')}, none of the other answers fits. The token takes the default path${pas.reponse?.trim() ? `, ${c(pas.reponse, '')}` : ''}: that is what the arrow with a small slash means. The other paths will not be taken.`;
          return `To the question ${c(n.libelle, '(to be written)')}, the answer is ${c(pas.reponse ?? '', '(no answer)')}. An exclusive gateway sends the token down this path only; the others will not be taken.`;
        case 'ouverture-evenements':
          return `Of all the awaited events, ${c(pas.reponse ?? '', 'this one (to be specified)')} comes first. The event-based gateway sends the token down its path; the other events are no longer awaited.`;
        case 'jonction-aiguillage':
          return 'The chosen path rejoins the common path. An exclusive merge lets the token through as soon as it arrives: only one path was taken.';
        case 'ouverture-parallele':
          return `The token splits into ${pas.poses.length}: a parallel gateway starts all its paths at once. Move them forward in any order you like: they do not depend on each other.`;
        case 'jonction-parallele':
          return `The ${pas.pris.length} paths are done: the parallel merge joins them into a single token, and the process goes on.`;
        case 'ouverture-inclusive': {
          const vraies = pas.conditions ?? [];
          const nombre = vraies.length;
          if (pas.parDefaut)
            return `To the question ${c(n.libelle, '(to be written)')}, no condition holds. The token takes the default path only${vraies[0]?.trim() ? `, ${c(vraies[0], '')}` : ''}, the one whose arrow has a small slash: without it, the process would be stuck here. The merge will wait for it alone.`;
          return `To the question ${c(n.libelle, '(to be written)')}, ${nombre > 1 ? `${nombre} conditions hold: ${et(vraies, c, 'and', '(no condition)')}` : `only the condition ${c(vraies[0] ?? '', '(no condition)')} holds`}. The inclusive gateway sends a token down ${nombre > 1 ? 'each of these paths' : 'this path'}, and only there: a decision would have taken just one, a parallel gateway would have started them all. Its merge will wait for ${nombre > 1 ? 'these paths' : 'it'} only.`;
        }
        case 'jonction-inclusive':
          return `${pas.pris.length / 2 > 1 ? `The ${pas.pris.length / 2} taken paths are done` : 'The only path taken is done'}: the inclusive merge was waiting for them only, and the process goes on. The paths whose condition was false had no token to bring.`;
        case 'fusion-reprise':
          return pas.recommence
            ? 'The token is back at the loop entry: the same work will be done again. The arrow heading back to the left brought it here.'
            : 'The token enters a loop. This exclusive gateway lets it through; it will come back here if the check asks to start again.';
        case 'controle-reprise':
          return pas.recommence
            ? `${qui} checks: ${c(n.libelle, '(to be written)')}. The answer is ${c(pas.reponse ?? '', '(no answer)')}: the token goes back, through the corrections if any, for a new round.`
            : `${qui} checks: ${c(n.libelle, '(to be written)')}. The answer is ${c(pas.reponse ?? '', '(no answer)')}: the token leaves the loop and the process goes on.`;
        case 'bordure-delai':
          if (pas.arretDuCadre)
            return `Time ran out before the sub-process was done: ${c(n.libelle, 'delay to be specified')}. The timer on the border of the frame interrupts it as a whole: ${tokensStopped(pas.arretDuCadre.arretes)}, whatever step it had reached, and a token takes the path planned for this case.`;
          if (surUnAppel)
            return `Time ran out before the called process${nom === null ? '' : ` ${c(nom, '')}`} was done: ${c(n.libelle, 'delay to be specified')}. The timer on the edge of the call stops it, wherever it has got to, and the token takes the path planned for this case, here, in the process that had started it.`;
          return `Time ran out before the work was done: ${c(n.libelle, 'delay to be specified')}. The timer on the edge of the task interrupts it: the work is dropped, and the token takes the path planned for this case.`;
        case 'bordure-erreur':
          if (surUnAppel)
            return `The called process${nom === null ? '' : ` ${c(nom, '')}`} failed: ${c(n.libelle, 'failure to be specified')}. The error on the edge of the call catches it: it is not carried on, and the token takes the path planned for this case, here, in the process that had started it.`;
          return `The work failed: ${c(n.libelle, 'failure to be specified')}. The error on the edge of the task interrupts it: it is not carried on, and the token takes the path planned for this case.`;
        case 'bordure-relance':
          return `Time has passed and the ${pas.aCoteDuCadre ? 'sub-process' : surUnAppel ? `called process${nom === null ? '' : ` ${c(nom, '')}`}` : 'work'} is not done: ${c(n.libelle, 'delay to be specified')}. The dashed timer interrupts nothing: ${pas.aCoteDuCadre ? 'what is under way in the frame stays there' : surUnAppel ? 'the called process goes on, and the token stays on the call' : "the task's token stays where it is"}, and ${pas.aCoteDuCadre ? 'another' : 'a second'} token takes the follow-up path. ${
            pas.encore
              ? 'The delay has come round again: the cycle timer sends a new follow-up, with its own token.'
              : n.cyclique
                ? 'It is a cycle timer: it will fire again at every delay, as long as the work is not done.'
                : 'It will fire only once.'
          }`;
        case 'bordure-message':
          if (pas.arretDuCadre)
            return `A message arrives during the sub-process: ${c(n.libelle, 'message to be specified')}. The envelope on the border of the frame interrupts it as a whole: ${tokensStopped(pas.arretDuCadre.arretes)}, whatever step it had reached, and a token takes the path planned for this message.`;
          if (surUnAppel)
            return `A message arrives while the called process${nom === null ? '' : ` ${c(nom, '')}`} is running: ${c(n.libelle, 'message to be specified')}. The envelope on the edge of the call stops it, wherever it has got to, and the token takes the path planned for this message, here, in the process that had started it.`;
          return `A message arrives during the work: ${c(n.libelle, 'message to be specified')}. The envelope on the edge of the task interrupts it: the work is dropped, and the token takes the path planned for this message.`;
        case 'bordure-message-a-cote':
          if (pas.aCoteDuCadre)
            return `A message arrives during the sub-process: ${c(n.libelle, 'message to be specified')}. The dashed envelope interrupts nothing: what is under way in the frame stays there, and another token goes to handle the message. It will fire only once.`;
          if (surUnAppel)
            return `A message arrives while the called process${nom === null ? '' : ` ${c(nom, '')}`} is running: ${c(n.libelle, 'message to be specified')}. The dashed envelope interrupts nothing: the called process goes on, the token stays on the call, and a second token goes to handle the message. It will fire only once.`;
          return `A message arrives during the work: ${c(n.libelle, 'message to be specified')}. The dashed envelope interrupts nothing: the task's token stays where it is, and a second token goes to handle the message. It will fire only once.`;
        case 'bordure-condition':
          if (pas.arretDuCadre)
            return `A condition becomes true during the sub-process: ${c(n.libelle, 'condition to be specified')}. Nobody announced it: someone had to watch for it. The lined sheet on the border of the frame interrupts it as a whole: ${tokensStopped(pas.arretDuCadre.arretes)}, whatever step it had reached, and a token takes the path planned for this condition.`;
          return `A condition becomes true during the work: ${c(n.libelle, 'condition to be specified')}. Nobody announced it: someone had to watch for it. The lined sheet on the edge of the task interrupts it: the work is dropped, and the token takes the path planned for this condition.`;
        case 'bordure-condition-a-cote':
          if (pas.aCoteDuCadre)
            return `A condition becomes true during the sub-process: ${c(n.libelle, 'condition to be specified')}. Nobody announced it: someone had to watch for it. The dashed lined sheet interrupts nothing: what is under way in the frame stays there, and another token goes to deal with it. It will fire only once.`;
          return `A condition becomes true during the work: ${c(n.libelle, 'condition to be specified')}. Nobody announced it: someone had to watch for it. The dashed lined sheet interrupts nothing: the task's token stays where it is, and a second token goes to deal with it. It will fire only once.`;
        case 'fin':
          if (n.finDuMoment)
            return n.finDuMoment === 'arret'
              ? 'What was planned is done: this end consumes the last token. The process is over, without reaching its usual result.'
              : 'What was planned is done: this end consumes its token, and stops only its frame.';
          if (n.finDuMessage) return 'The message is handled: its end consumes its token. What was under way when it arrived goes on.';
          if (n.finDeCondition) return 'The condition has been dealt with: this end consumes its token. What was under way when it became true goes on.';
          if (n.finDEscalade) return 'The escalated issue is handled: its end consumes its token. The sub-process went on without waiting for it.';
          return n.finDeRelance
            ? 'The follow-up is done: its end consumes its token. What it accompanied goes on.'
            : `The token reaches the end: ${c(n.libelle, 'outcome to be named')}. An end event consumes the token.`;
        case 'fin-arret':
          return `The token reaches the end: ${c(n.libelle, 'outcome to be named')}. The filled disc means this end stops everything: ${
            pas.emporte
              ? `it consumes its token, and takes away ${pas.emporte === 1 ? 'the other token still under way' : `the ${pas.emporte} other tokens still under way`}. The process is over, even what was not finished.`
              : 'it consumes its token. No other was under way: here, it behaved like an ordinary end.'
          }`;
        case 'fin-escalade': {
          const emporte = pas.echec?.emporte ?? 0;
          return `${qui} escalates an issue: ${c(n.libelle, 'to be specified')}. The thick line means the sub-process stops there: ${
            emporte ? `what was still under way in it stops too (${emporte === 1 ? 'one other token' : `${emporte} other tokens`}), and ` : ''
          }the border of the frame catches the issue. The token leaves the sub-process and takes the path of whoever must handle it.`;
        }
        case 'fin-erreur': {
          const emporte = pas.echec?.emporte ?? 0;
          return `The token reaches a failure: ${c(n.libelle, 'failure to be named')}. The lightning bolt means the sub-process fails: ${
            emporte ? `what was still under way in it stops too (${emporte === 1 ? 'one other token' : `${emporte} other tokens`}), and ` : ''
          }${
            pas.echec?.rattrape === false
              ? 'nothing on the border of the frame catches it: the token stops there, and nobody handles the failure.'
              : 'the error on the border of the frame catches it. The token leaves the sub-process and takes the path planned for this case.'
          }`;
        }
        case 'fin-message':
          return `The token reaches the end: ${c(n.libelle, 'outcome to be named')}. The filled envelope means this end sends a message as it consumes the token: someone outside the process is told.`;
        case 'sous-processus':
          return `${qui} ran the sub-process ${c(n.libelle, 'to be named')}, collapsed: all its steps took place inside the box, as a single step, and the token goes on from here.`;
        case 'debut-du-sous-processus':
          return `The token crosses the border of the frame and enters the sub-process ${c(n.libelle, 'to be named')}. It now follows the arrows inside, up to the end of the frame.`;
        case 'fin-du-sous-processus':
          return `The sub-process ${c(n.libelle, 'to be named')} is over: its end consumes the token inside, and the sub-process hands one back to the process, which leaves through the border of the frame.`;
        case 'debut':
        case 'debut-echeance':
        case 'debut-message':
        case 'debut-condition':
          return MOTS.en.debut(c(n.libelle, 'the trigger is still to be written'));
      }
    },
    attente: (a) =>
      a.inclusive
        ? `The inclusive merge is waiting: ${a.arrives} path${a.arrives > 1 ? 's' : ''} out of the ${a.attendus} taken ${a.arrives > 1 ? 'have' : 'has'} arrived. It waits only for the paths whose condition held.`
        : `The parallel merge is waiting: ${a.arrives} path${a.arrives > 1 ? 's' : ''} out of ${a.attendus} ${a.arrives > 1 ? 'have' : 'has'} arrived. It lets nothing through until all have.`,
    encoreEnCours: 'Other paths are still under way.',
    gestePourChaque: (q, mode) => (mode === 'tant-que' ? `, as long as ${q}` : `, for each ${q}`),
    entreePourChaque: (q, mode) =>
      mode === 'tant-que' ? `All the steps of this frame will be done again as long as ${q}: the token then goes back to the start. We follow just one round here, as nobody knows in advance how many it will take.` :
      `This frame is done again for each ${q}, ${mode === 'en-meme-temps' ? 'all at the same time: each has its own token inside' : 'one after the other: a token enters for each, in turn'}. We follow just one here, as the list may be long.`,
    sortiePourChaque: (q, mode) =>
      mode === 'tant-que' ? `We followed just one round: in reality, the token leaves the frame only once it is no longer true that ${q}.` :
      `We followed just one ${q}: in reality, the token leaves the frame only ${mode === 'en-meme-temps' ? 'once every item is finished' : 'after the last item'}.`,
    recitPourChaque: (q, mode) =>
      mode === 'tant-que' ? `This work was done again as long as ${q}: only then did the token move on. One step only, as nobody knows in advance how many times it will take.` :
      mode === 'en-meme-temps'
        ? `This work was done for each ${q}, all at the same time: the token moved on only once the last one was finished. One step only, as the list may be long.`
        : `This work was done for each ${q}, one after the other: the token moved on only after the last one. One step only, as the list may be long.`,
    recitBases: (lues, misesAJour) =>
      [
        lues.length ? `${lues.join(', ')} was looked up.` : '',
        misesAJour.length ? `${misesAJour.join(', ')} was updated.` : '',
        'The token does not enter a database: it will still be there once the process is over.',
      ]
        .filter(Boolean)
        .join(' '),
    recitDocuments: (lus, produits) =>
      [
        lus.length ? `This work relied on ${lus.join(', ')}.` : '',
        produits.length ? `It left ${produits.join(', ')}, for what follows to read.` : '',
        'A document does not carry the token: it only says what was read and what was produced.',
      ]
        .filter(Boolean)
        .join(' '),
    recitNotes: (textes) => `Note: ${textes.join('; ')}.`,
  },
};

const quiPour = (n: Noeud, langue: Langue): string => n.acteur.trim() || MOTS[langue].quelquun;

/** Ce qu'on dit d'une répétition dont l'élément, ou la condition, n'est pas encore écrit. */
const sansQuoi = (mode: ModeDeRepetition, langue: Langue): string =>
  mode === 'tant-que' ? (langue === 'fr' ? 'ce n’est pas fini' : 'it is not finished') : langue === 'fr' ? 'élément' : 'item';

/** Ce qu'on fait en choisissant ce pas : l'intitulé du bouton. */
export const intitulerLePas = (graphe: GrapheDeFlux, pas: Pas, langue: Langue = 'fr', nomAppele: string | null = null): string => {
  const n = graphe.noeuds.find((x) => x.id === pas.noeudId);
  if (!n) return '';
  const geste = MOTS[langue].geste(n, pas, quiPour(n, langue), nomAppele, appelPorteur(graphe, n) !== undefined);
  const r = n.repetition ?? (n.genre === 'debut-du-sous-processus' ? repetitionDuCadre(graphe, n) : undefined);
  if (!r) return geste;
  // « Comptable : « vérifier » » devient « Comptable, pour chaque « ligne » : « vérifier » ».
  const quoi = MOTS[langue].cite(r.quoi, sansQuoi(r.mode, langue));
  if (n.genre === 'appel' || n.genre === 'sous-processus' || n.genre === 'debut-du-sous-processus') return `${geste}${MOTS[langue].gestePourChaque(quoi, r.mode)}`;
  const deux = geste.indexOf(langue === 'fr' ? ' :' : ':');
  return deux < 0 ? geste : `${geste.slice(0, deux)}${MOTS[langue].gestePourChaque(quoi, r.mode)}${geste.slice(deux)}`;
};

/** Ce qui vient de se passer, et pourquoi, une fois le pas franchi. */
export const raconterLePas = (
  graphe: GrapheDeFlux,
  pas: Pas,
  apres: Marquage,
  langue: Langue = 'fr',
  nomAppele: string | null = null,
): string => {
  const n = graphe.noeuds.find((x) => x.id === pas.noeudId);
  if (!n) return '';
  const dit = MOTS[langue].recit(n, pas, quiPour(n, langue), nomAppele, appelPorteur(graphe, n) !== undefined);
  const duCadre = repetitionDuCadre(graphe, n);
  const r = n.repetition ?? duCadre;
  const { recitPourChaque, entreePourChaque, sortiePourChaque, cite } = MOTS[langue];
  const raconter = !duCadre ? recitPourChaque : n.genre === 'debut-du-sous-processus' ? entreePourChaque : sortiePourChaque;
  const avecListe = r ? `${dit} ${raconter(cite(r.quoi, sansQuoi(r.mode, langue)), r.mode)}` : dit;
  const docs = graphe.documents.filter((d) => d.activite === n.id);
  const noms = (base: boolean, sens: 'lu' | 'produit') =>
    docs
      .filter((d) => estUneBase(d) === base && d.sens === sens)
      .map((d) => MOTS[langue].cite(d.nom, langue === 'fr' ? (base ? 'une base à nommer' : 'un document à nommer') : base ? 'a database to be named' : 'a document to be named'));
  const avecDocs = [
    avecListe,
    ...(docs.some((d) => !estUneBase(d)) ? [MOTS[langue].recitDocuments(noms(false, 'lu'), noms(false, 'produit'))] : []),
    ...(docs.some(estUneBase) ? [MOTS[langue].recitBases(noms(true, 'lu'), noms(true, 'produit'))] : []),
  ].join(' ');
  // Les notes de l'étape franchie, ou du sous-processus où l'on entre.
  const annotation = graphe.annotations.find((a) => a.cible === n.id || (ouvreUnCadre(n.genre) && a.cible === n.dans));
  const textes = (annotation?.notes ?? []).filter((x) => x.texte.trim()).map((x) => MOTS[langue].cite(x.texte, ''));
  const phrase = textes.length ? `${avecDocs} ${MOTS[langue].recitNotes(textes)}` : avecDocs;
  // Les jetons que ce pas vient de poser sont la suite du même chemin : l'échec rattrapé au bord du cadre en pose un
  // sur le chemin de secours, qui n'est pas « un autre chemin encore en cours ».
  const ailleurs = Object.entries(apres).some(([arc, k]) => !graphe.noeuds.some((x) => x.id === arc && estUnMoment(x.genre)) && k - pas.poses.filter((a) => a === arc).length > 0);
  return estUneFin(n.genre) && ailleurs ? `${phrase} ${MOTS[langue].encoreEnCours}` : phrase;
};

/** La phrase du départ. */
export const raconterLeDebut = (graphe: GrapheDeFlux, langue: Langue = 'fr'): string => {
  const debut = graphe.noeuds.find((n) => estUnDebut(n.genre));
  return MOTS[langue].debut(MOTS[langue].cite(debut?.libelle ?? '', langue === 'fr' ? 'le déclencheur reste à écrire' : 'the trigger is still to be written'));
};

/** La phrase d'une jonction qui attend. */
export const raconterLAttente = (attente: Attente, langue: Langue = 'fr'): string => MOTS[langue].attente(attente);
