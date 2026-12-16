/**
 * Chercher un geste avec ses mots : « si ça traîne, on relance », « le premier qui répond ». Un lexique fixe par langue,
 * sans réseau ni apprentissage : les mêmes mots donnent toujours les mêmes propositions, et l'on peut dire pourquoi.
 * Il propose, la personne choisit ; quand il ne reconnaît rien, il rend une liste vide plutôt qu'une supposition.
 */

import type { Geste, Mot } from '@atelier/domaine';
import type { Langue } from './lecture';

/** Ce qu'on prévoit, refait ou joint : cela se dit sous une étape déjà racontée, pas dans une étape de plus. */
export type SousLEtape = 'temps' | 'relance' | 'echec' | 'message' | 'condition' | 'escalade' | 'liste' | 'tant-que' | 'lu' | 'produit' | 'base' | 'base-mise-a-jour' | 'note';

/** Ce qui se raconte à un endroit précis du récit, sans être une étape ni une question. */
export type Ailleurs = 'debut' | 'calendrier' | 'seuil' | 'fin' | 'sinon' | 'moment';

export type Proposition =
  | { readonly sorte: 'etape'; readonly geste: Geste; readonly mot: Mot }
  | { readonly sorte: 'sous-l-etape'; readonly quoi: SousLEtape }
  | { readonly sorte: 'ailleurs'; readonly ou: Ailleurs };

/**
 * Les mots d'une proposition. Un motif est une suite de mots ; `*` finit un radical (« relanc* »), `#` vaut un nombre, en
 * chiffres ou en lettres ; `&` réunit des motifs qui doivent tous être là, dans n'importe quel ordre. Les indices ne
 * suffisent pas à décider, mais départagent.
 */
interface Lexique {
  readonly signes: readonly string[];
  readonly indices?: readonly string[];
}

const etape = (geste: Geste, mot: Mot): Proposition => ({ sorte: 'etape', geste, mot });
const sous = (quoi: SousLEtape): Proposition => ({ sorte: 'sous-l-etape', quoi });
const ailleurs = (ou: Ailleurs): Proposition => ({ sorte: 'ailleurs', ou });

/** Un moment, départ ou travail en cours, et une condition à surveiller, dans la même phrase : ni l'un ni l'autre ne suffit. */
const ensemble = (moments: readonly string[], conditions: readonly string[]): string[] => moments.flatMap((v) => conditions.map((c) => `${v} & ${c}`));

/** À égalité, l'ordre de la liste tranche : le plus courant d'abord. */
const FICHES: readonly { readonly proposition: Proposition; readonly fr: Lexique; readonly en: Lexique }[] = [
  {
    proposition: etape('faire', 'personne'),
    fr: { signes: ['rempli*', 'prepar*', 'redig*', 'sign*', 'saisi*', 'instrui*', 'examin*', 'calcul*'], indices: ['valid*', 'verifi*', 'control*', 'enregistr*', 'trait*', 'class*', 'fai*', 'cree*', 'rang*'] },
    en: { signes: ['fill*', 'prepar*', 'draft*', 'sign', 'signs', 'review*', 'calculat*'], indices: ['approv*', 'check*', 'record*', 'handl*', 'create*', 'does', 'file*'] },
  },
  {
    proposition: etape('faire', 'ecran'),
    fr: { signes: ['ecran*', 'ordinateur*', 'en ligne', 'tableur*', 'excel', 'dans le logiciel', 'dans un logiciel', 'dans l application', 'dans une application', 'dans le systeme'], indices: ['saisi*', 'rempli*', 'formulaire*', 'logiciel*'] },
    en: { signes: ['screen*', 'computer*', 'online', 'spreadsheet*', 'excel', 'in the software', 'in the system', 'in the application', 'type in', 'key in'], indices: ['fill*', 'form', 'forms', 'software', 'enter*'] },
  },
  {
    proposition: etape('faire', 'main'),
    fr: { signes: ['a la main', 'sans logiciel', 'sans ordinateur', 'papier', 'manuel*', 'en main propre'], indices: ['rang*', 'class*', 'remet*', 'port*', 'sign*', 'rempli*'] },
    en: { signes: ['by hand', 'without software', 'on paper', 'paper', 'manual*', 'in person'], indices: ['fill*', 'carr*', 'hand*', 'sign', 'signs'] },
  },
  {
    proposition: etape('faire', 'logiciel'),
    fr: { signes: ['automati*', 'logiciel*', 'robot*', 'application', 'systeme', 'tout seul'], indices: ['seul', 'calcul*'] },
    en: { signes: ['automat*', 'software', 'robot*', 'application', 'system', 'by itself'], indices: ['alone', 'calculat*'] },
  },
  {
    // « Régler la facture » s'écrit comme « règle » une fois les accents ôtés : on exige l'article ou le verbe « appliquer ».
    proposition: etape('faire', 'regle'),
    fr: { signes: ['la regle', 'une regle', 'les regles', 'des regles', 'regle de calcul', 'bareme*', 'appliqu*', 'grille*', 'formule*', 'calcul*'], indices: ['selon', 'remise*', 'taux', 'tarif*', 'montant*'] },
    en: { signes: ['rule', 'rules', 'price list', 'pricing', 'applies', 'formula*', 'calculat*'], indices: ['apply', 'according', 'discount*', 'rate', 'rates', 'amount*'] },
  },
  {
    proposition: etape('attendre', 'echeance'),
    fr: {
      signes: ['# jour*', '# heure*', '# semaine*', '# mois', '# minute*', 'fin du mois', 'fin de mois', 'le lendemain', 'date*', 'delai*', 'echeance*', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'],
      indices: ['attend*', 'attente', 'jusqu a', 'jusqu au', 'patient*'],
    },
    en: {
      signes: ['# day*', '# hour*', '# week*', '# month*', '# minute*', 'end of the month', 'end of month', 'next day', 'date*', 'delay*', 'deadline*', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      indices: ['wait*', 'until'],
    },
  },
  {
    proposition: etape('attendre', 'message'),
    fr: { signes: ['reponse*', 'repond*', 'accord', 'recoi*', 'recevoir', 'recu', 'recue'], indices: ['attend*', 'attente', 'retour*', 'message*', 'courrier*', 'mail*', 'client*', 'fournisseur*'] },
    en: { signes: ['answer*', 'reply', 'replies', 'respon*', 'agreement', 'receiv*'], indices: ['wait*', 'message*', 'mail*', 'email*', 'customer*', 'supplier*'] },
  },
  {
    proposition: etape('attendre', 'recevoir'),
    fr: { signes: ['receptionn*', 'colis', 'livraison*', 'marchandise*', 'recueill*'], indices: ['recoi*', 'recevoir', 'attend*', 'dossier*'] },
    en: { signes: ['take* delivery', 'parcel*', 'deliver*', 'goods', 'collect*'], indices: ['receiv*', 'wait*', 'file*'] },
  },
  {
    proposition: etape('attendre', 'condition'),
    fr: { signes: ['attend* que', 'attend* qu', 'condition*', 'soit vrai*', 'passe sous', 'passe au dessus', 'des que', 'seuil*', 'surveill*', 'atteint', 'atteign*'], indices: ['attend*', 'niveau*', 'depass*', 'soit', 'soient'] },
    en: { signes: ['wait* until', 'condition*', 'is true', 'drops below', 'falls below', 'goes above', 'as soon as', 'threshold*', 'monitor*', 'watch*', 'reach*'], indices: ['wait*', 'level*', 'exceed*', 'until'] },
  },
  {
    proposition: etape('attendre', 'premier'),
    fr: {
      signes: ['le premier qui', 'premier* arriv*', 'ou bien', 'au plus tard', 'reponse* & # jour*', 'reponse* & # semaine*', 'reponse* & # heure*', 'reponse* & # mois', 'reponse* & delai*', 'accord & # jour*', 'accord & # semaine*'],
      indices: ['attend*', 'au plus', 'maximum'],
    },
    en: {
      signes: ['whichever comes first', 'first to', 'at the latest', 'answer* & # day*', 'answer* & # week*', 'reply & # day*', 'reply & # week*', 'answer* & delay*'],
      indices: ['wait*', 'at most', 'maximum'],
    },
  },
  {
    proposition: etape('prevenir', 'envoi'),
    fr: { signes: ['prevenir', 'previen*', 'avert*', 'inform*', 'envo*', 'notifi*', 'ecri*', 'transmet*', 'communi*'], indices: ['mail*', 'courriel*', 'courrier*', 'message*', 'client*', 'fournisseur*', 'repond*'] },
    en: { signes: ['tell*', 'inform*', 'send*', 'sent', 'notif*', 'write*', 'let * know', 'forward*'], indices: ['mail*', 'email*', 'letter*', 'message*', 'customer*', 'supplier*'] },
  },
  {
    proposition: etape('prevenir', 'envoyer'),
    fr: { signes: ['recommande*', 'expedi*', 'affranch*', 'sous pli'], indices: ['envo*', 'courrier*', 'colis', 'dossier*'] },
    en: { signes: ['registered letter*', 'registered mail', 'ship', 'ships', 'shipping', 'dispatch*'], indices: ['send*', 'letter*', 'parcel*', 'file*'] },
  },
  {
    proposition: etape('prevenir', 'escalade'),
    fr: { signes: ['remont*', 'escalad*', 'alert*', 'hierarch*', 'signal* & probleme*'], indices: ['probleme*', 'responsable*', 'chef*', 'manager*'] },
    en: { signes: ['escalat*', 'alert*', 'report* & problem*', 'report* & issue*'], indices: ['problem*', 'issue*', 'manager*', 'boss', 'in charge'] },
  },
  {
    proposition: etape('prevenir', 'jalon'),
    fr: { signes: ['jalon*', 'etape cle', 'etapes cles', 'franchi*', 'cap', 'point d avancement', 'marqu* & etape*'], indices: ['acquis*', 'atteint*', 'est valide*', 'est signe*'] },
    en: { signes: ['milestone*', 'key stage*', 'key step*', 'checkpoint*'], indices: ['reach*', 'achiev*'] },
  },
  {
    proposition: etape('separer', 'un-seul'),
    fr: { signes: ['oui ou non', 'si oui', 'si non', 'sinon', 'choi*', 'decid*', 'decision*', 'question*', 'accept*', 'refus*', 'soit * soit', 'selon que'], indices: ['si', 's il', 's ils', 'selon', 'cas'] },
    en: { signes: ['yes or no', 'if yes', 'if not', 'if no', 'otherwise', 'choos*', 'choice*', 'decid*', 'decision*', 'question*', 'accept*', 'refus*', 'reject*', 'either', 'whether'], indices: ['if', 'depend*', 'case*'] },
  },
  {
    proposition: etape('separer', 'tous'),
    fr: { signes: ['en meme temps', 'en parallele', 'parallele*', 'simultane*', 'pendant que', 'a la fois', 'de son cote'], indices: ['pendant', 'plusieurs'] },
    en: { signes: ['at the same time', 'in parallel', 'parallel*', 'simultaneous*', 'meanwhile', 'at once'], indices: ['while', 'several'] },
  },
  {
    proposition: etape('separer', 'plusieurs'),
    fr: { signes: ['un ou plusieurs', 'selon le cas', 'selon les cas', 'selon le dossier', 'et ou', 'ou les deux', 'au besoin', 'si besoin'], indices: ['selon', 'plusieurs', 'eventuel*'] },
    en: { signes: ['one or several', 'one or more', 'as needed', 'if needed', 'and or', 'or both'], indices: ['depend*', 'several', 'possibly'] },
  },
  {
    proposition: etape('recommencer', 'reprise'),
    fr: { signes: ['recommenc*', 'refai*', 'corrig*', 'rectifi*', 'tant que', 'pas bon', 'pas bonne', 'jusqu a ce que', 'boucl*'], indices: ['verifi*', 'control*', 'relecture*', 'reli*', 'incomplet*'] },
    en: { signes: ['start again', 'start over', 'do it again', 'redo*', 'correct*', 'as long as', 'not right', 'loop*', 'rework*'], indices: ['check*', 'again', 'until', 'incomplete'] },
  },
  {
    proposition: etape('regrouper', 'sur-place'),
    fr: { signes: ['regroup*', 'sous processus', 'sous un nom'], indices: ['ensemble', 'group*', 'etapes', 'replier'] },
    en: { signes: ['group*', 'sub process*', 'subprocess*', 'under a name'], indices: ['together', 'steps', 'collapse'] },
  },
  {
    proposition: etape('regrouper', 'ailleurs'),
    fr: { signes: ['reutilis*', 'autre processus', 'deja decrit*', 'meme processus', 'processus * ailleurs'], indices: ['ailleurs', 'autre service', 'commun*'] },
    en: { signes: ['reus*', 'another process', 'other process', 'already described', 'same process'], indices: ['elsewhere', 'other department', 'shared'] },
  },
  {
    proposition: sous('temps'),
    fr: { signes: ['trop long*', 'trop de temps', 'train*', 'tard*', 'retard*', 'temps passe', 'depass*', 'hors delai*', 'pas a temps'], indices: ['# jour*', '# semaine*', '# heure*', 'delai*', 'abandon*'] },
    en: { signes: ['too long', 'too much time', 'drag*', 'late', 'time passes', 'overdue', 'exceed*', 'not * on time'], indices: ['# day*', '# week*', '# hour*', 'delay*', 'give up'] },
  },
  {
    proposition: sous('relance'),
    fr: { signes: ['relanc*', 'rappel*', 'au bout de', 'sans nouvelle*'], indices: ['# jour*', '# semaine*', '# heure*', 'train*', 'tard*', 'retard*'] },
    en: { signes: ['remind*', 'chas*', 'follow up*', 'no news'], indices: ['# day*', '# week*', '# hour*', 'drag*', 'late', 'after'] },
  },
  {
    proposition: sous('echec'),
    fr: { signes: ['echou*', 'echec*', 'erreur*', 'rate', 'ratent', 'panne*', 'impossible*', 'plant*', 'marche pas', 'fonctionne pas'], indices: ['probleme*', 'rejet*'] },
    en: { signes: ['fail*', 'error*', 'impossible', 'crash*', 'break*', 'not work*', 'goes wrong'], indices: ['problem*', 'reject*'] },
  },
  {
    proposition: sous('message'),
    fr: { signes: ['annul*', 'change * avis', 'entre temps', 'en cours de route', 'interromp*', 'message* arriv*'], indices: ['pendant', 'message*', 'client*'] },
    en: { signes: ['cancel*', 'change* * mind', 'in the meantime', 'along the way', 'interrupt*', 'message* arriv*'], indices: ['during', 'message*', 'customer*'] },
  },
  {
    proposition: sous('condition'),
    fr: { signes: ['devien* vrai*', ...ensemble(['pendant', 'entre temps', 'en cours de route'], ['passe sous', 'passe au dessus', 'depass*', 'seuil*', 'condition*'])], indices: ['condition*', 'si', 'pendant'] },
    en: { signes: ['become* true', ...ensemble(['during', 'in the meantime', 'along the way'], ['below', 'above', 'exceed*', 'threshold*', 'condition*'])], indices: ['condition*', 'if', 'during'] },
  },
  {
    proposition: sous('liste'),
    fr: { signes: ['pour chaque', 'pour chacun*', 'chacun*', 'un par un', 'une par une', 'l un apres l autre', 'l une apres l autre', 'pour tous les', 'pour toutes les', 'plusieurs fois'], indices: ['chaque', 'liste*', 'tous les', 'toutes les'] },
    en: { signes: ['for each', 'for every', 'one by one', 'one after the other', 'for all', 'several times'], indices: ['each', 'every', 'list*'] },
  },
  {
    proposition: sous('tant-que'),
    fr: { signes: ['tant que', 'jusqu a ce que', 'repet*', 'autant de fois'], indices: ['plusieurs fois', 'encore', 'continu*'] },
    en: { signes: ['as long as', 'until', 'repeat*', 'as many times', 'keep *'], indices: ['several times', 'again', 'while'] },
  },
  {
    proposition: sous('lu'),
    fr: { signes: ['document*', 'piece* jointe*', 'a partir d*', 's appu*', 'consult*'], indices: ['facture*', 'contrat*', 'formulaire*', 'bon', 'fichier*', 'lit', 'lire'] },
    en: { signes: ['document*', 'attachment*', 'based on', 'consult*'], indices: ['invoice*', 'contract*', 'form', 'file', 'reads'] },
  },
  {
    proposition: sous('produit'),
    fr: { signes: ['produi*', 'genere*', 'imprim*', 'edit*'], indices: ['document*', 'facture*', 'contrat*', 'compte rendu'] },
    en: { signes: ['produc*', 'generat*', 'print*', 'issue* & invoice*'], indices: ['document*', 'invoice*', 'contract*', 'report'] },
  },
  {
    proposition: sous('base'),
    fr: { signes: ['base', 'bases', 'registre*', 'annuaire*', 'repertoire*', 'crm', 'erp', 'referentiel*', 'fichier* client*', 'fichier* fournisseur*', 'fichier* article*', 'le stock'], indices: ['consult*', 'cherch*', 'lit', 'lire', 'dans'] },
    en: { signes: ['database*', 'the register', 'a register', 'registry', 'directory', 'crm', 'erp', 'data store*', 'customer file*', 'supplier file*', 'the stock'], indices: ['look*', 'search*', 'reads', 'in'] },
  },
  {
    proposition: sous('base-mise-a-jour'),
    fr: { signes: ['met* a jour', 'mis* a jour', 'mise* a jour', 'actualis*', 'enregistr* dans', 'inscri*'], indices: ['base', 'registre*', 'annuaire*', 'crm', 'erp', 'stock*', 'fichier*'] },
    en: { signes: ['updat*', 'record* in'], indices: ['database*', 'register', 'registry', 'directory', 'crm', 'erp', 'stock', 'file*'] },
  },
  {
    proposition: sous('note'),
    fr: { signes: ['precision*', 'precis*', 'remarque*', 'commentaire*', 'au dela de', 'a savoir', 'annot*'], indices: ['note', 'regle*', 'seuil*', 'attention'] },
    en: { signes: ['remark*', 'comment*', 'annotat*', 'explain*', 'above *'], indices: ['note', 'rule*', 'threshold*', 'beware'] },
  },
  {
    proposition: ailleurs('calendrier'),
    fr: { signes: ['chaque jour', 'chaque semaine', 'chaque mois', 'chaque lundi', 'chaque annee', 'chaque trimestre', 'tous les jours', 'tous les mois', 'tous les ans', 'tous les lundis', 'tous les #', 'toutes les semaines'], indices: ['commenc*', 'declench*', 'demarr*'] },
    en: { signes: ['every day', 'every week', 'every month', 'every monday', 'every year', 'each week', 'each month', 'each day', 'every #'], indices: ['start*', 'trigger*', 'begin*'] },
  },
  {
    proposition: ailleurs('seuil'),
    fr: { signes: ensemble(['commenc*', 'declench*', 'demarr*'], ['des que', 'passe sous', 'depass*', 'seuil*', 'condition*']) },
    en: { signes: ensemble(['start*', 'trigger*', 'begin*'], ['as soon as', 'below', 'exceed*', 'threshold*', 'condition*']) },
  },
  {
    proposition: ailleurs('debut'),
    fr: { signes: ['commenc*', 'declench*', 'demarr*', 'debut*'], indices: ['quand'] },
    en: { signes: ['trigger*', 'begin*', 'starts when', 'start event'], indices: ['start*', 'when'] },
  },
  {
    proposition: ailleurs('fin'),
    fr: { signes: ['termin*', 'finir', 'finit', 'finissent', 'fin du processus', 'c est fini', 'arret*', 'stop*', 'clotur*', 'abandon*'], indices: ['fini', 'fin'] },
    en: { signes: ['end', 'ends', 'finish*', 'stop*', 'close*', 'abandon*', 'over'], indices: ['done'] },
  },
  {
    proposition: ailleurs('moment'),
    fr: { signes: ['a tout moment', 'n importe quand', 'a n importe quel moment', 'a tout instant', 'ou qu on en soit'] },
    en: { signes: ['at any time', 'at any point', 'any time', 'anytime', 'wherever things stand'] },
  },
  {
    proposition: ailleurs('sinon'),
    fr: { signes: ['sinon', 'par defaut', 'autres cas', 'autre cas'] },
    en: { signes: ['otherwise', 'by default', 'other cases', 'else'] },
  },
];

const NOMBRES: Record<Langue, ReadonlySet<string>> = {
  fr: new Set(['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'dix', 'quinze', 'trente']),
  en: new Set(['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'ten', 'fifteen', 'thirty']),
};

/** Sans accents, sans majuscules ni ponctuation : « Ça traîne ? » et « ca traine » sont les mêmes mots. */
const motsDe = (texte: string): string[] =>
  texte
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const convient = (motif: string, mot: string | undefined, nombres: ReadonlySet<string>): boolean => {
  if (mot === undefined) return false;
  if (motif === '#') return /^\d+$/.test(mot) || nombres.has(mot);
  return motif.endsWith('*') ? mot.startsWith(motif.slice(0, -1)) : mot === motif;
};

/** Le poids d'un motif reconnu, ou 0 : plus il compte de mots, moins il doit au hasard. */
const poids = (motif: string, mots: readonly string[], nombres: ReadonlySet<string>): number => {
  let total = 0;
  for (const partie of motif.split(' & ')) {
    const suite = partie.split(' ');
    if (!mots.some((_, i) => suite.every((m, j) => convient(m, mots[i + j], nombres)))) return 0;
    total += suite.length;
  }
  return 2 + total;
};

/**
 * Les propositions que ces mots évoquent, la plus sûre d'abord. Celles qui pèsent moins du tiers de la première sont
 * tues : elles ne tiennent qu'à un mot passe-partout.
 */
export const chercherUnGeste = (texte: string, langue: Langue = 'fr'): Proposition[] => {
  const mots = motsDe(texte);
  const nombres = NOMBRES[langue];
  const notees = FICHES.map((f) => {
    const { signes, indices = [] } = f[langue];
    const note = signes.reduce((n, m) => n + poids(m, mots, nombres), 0) + indices.filter((m) => poids(m, mots, nombres) > 0).length;
    return { proposition: f.proposition, note };
  }).filter((f) => f.note > 0);
  const meilleure = Math.max(0, ...notees.map((f) => f.note));
  return notees
    .filter((f) => f.note * 3 >= meilleure)
    .sort((a, b) => b.note - a.note)
    .map((f) => f.proposition);
};

/** Toutes les propositions que le lexique connaît, pour vérifier qu'aucun geste n'y manque. */
export const PROPOSITIONS: readonly Proposition[] = FICHES.map((f) => f.proposition);
