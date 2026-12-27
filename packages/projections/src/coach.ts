/**
 * Le coach : des règles déterministes qui conseillent le narrateur, sans jamais
 * le bloquer (ADR « coach pédagogique », en brouillon).
 * Il ne lit que le récit et le graphe de flux (règle 3 de la directive) :
 * ni géométrie, ni atelier. Chaque conseil nomme la règle qui l'a produit,
 * dit pourquoi et donne un exemple.
 */

import { acteurs, aDesBords, autresReponses, cheminsDe, ecartAJour, estLEcartDe, estUnEchange, estUneBase, finNommee, interrompt, memeDocument, parcourir, rejeuAJour, toutesLesEtapes, type ATOutMoment, type CibleDeConseil, type Etape, type Imprevu, type Processus, type SousProcessus } from '@atelier/domaine';
import { estUnDebut, texteDansLaBoite, type GrapheDeFlux } from './graphe-de-flux';
import type { Langue } from './lecture';

export type Niveau = 'conseil' | 'repere';

export type Regle =
  | 'cadre-nom-absent'
  | 'cadre-nom-sans-verbe'
  | 'cadre-service-absent'
  | 'cadre-declencheur-absent'
  /** Le déclencheur parle de calendrier, mais le cercle de début n'en dit rien : une minuterie l'aurait montré. */
  | 'declencheur-calendrier'
  /** Le déclencheur parle d'un seuil, mais le cercle de début n'en dit rien : la feuille lignée dirait qu'on le surveille. */
  | 'declencheur-condition'
  | 'cadre-resultat-absent'
  | 'cadre-beneficiaire-absent'
  | 'activite-sans-intitule'
  | 'activite-commence-par-article'
  | 'activite-forme-nominale'
  | 'activite-verbe-vague'
  | 'activite-pas-infinitif'
  | 'activite-trop-longue'
  /** L'intitulé ne tient pas dans sa boîte : le schéma le coupe, et l'on n'en lit que le début. */
  | 'intitule-coupe'
  | 'etape-sans-acteur'
  | 'decision-sans-question'
  | 'decision-pas-une-question'
  | 'decision-comme-activite'
  | 'decision-reponse-absente'
  | 'decision-reponses-identiques'
  /** Une réponse dit « sinon » ou « autre », mais son chemin n'est pas marqué : est-ce le chemin par défaut ? */
  | 'defaut-a-marquer'
  | 'issue-sans-nom'
  /** Un événement d'une course sans nom : on ne sait pas ce qu'on guette. */
  | 'course-evenement-sans-nom'
  /** Une course où rien ne borne l'attente : si aucun message n'arrive, on attend toujours. */
  | 'course-sans-delai'
  | 'parallele-chemin-vide'
  /** Un chemin de passerelle inclusive sans condition : on ne sait pas quand le suivre. */
  | 'inclusive-condition-absente'
  /** Un chemin de passerelle inclusive sans rien dedans : sa condition, vraie, ne fait rien faire. */
  | 'inclusive-chemin-vide'
  /** Une passerelle inclusive sans chemin par défaut : si aucune condition n'est vraie, on ne sait pas quoi faire. */
  | 'inclusive-sans-defaut'
  | 'reprise-sans-controle'
  | 'reprise-rien-a-refaire'
  | 'reprise-sans-correction'
  | 'attente-sans-objet'
  /** Une réponse et un délai attendus l'un après l'autre : si la réponse ne vient pas, le délai ne part jamais. */
  | 'attentes-qui-se-suivent'
  /** Une condition qui parle d'une date, ou d'une réponse : l'horloge ou l'enveloppe le dirait mieux. */
  | 'condition-autrement-dite'
  /** Un travail dit « à la main », dont le texte parle d'un logiciel. */
  | 'main-ou-ecran'
  /** Une règle que l'on applique, sans document ni précision qui dise où la lire. */
  | 'regle-a-situer'
  /** Un message envoyé sans dire lequel : on ne sait ni ce qui part, ni vers qui. */
  | 'envoi-sans-objet'
  /** Un message échangé sans dire avec qui : nommé, ce partenaire aurait sa piscine dans le schéma. */
  | 'message-sans-partenaire'
  | 'imprevu-sans-objet'
  /** Une relance dont le chemin ne dit rien : au bout du délai, personne ne fait rien. */
  | 'relance-sans-geste'
  /** Une relance qui se répète sans dire à quel rythme : le symbole ne le montre pas, seul le libellé le peut. */
  | 'relance-sans-rythme'
  /** Une relance dont le libellé dit un rythme, mais qui ne part qu'une fois : se répète-t-elle ? */
  | 'relance-rythmee'
  /** Un message traité à côté du travail dont le chemin ne dit rien : il arrive, et personne n'en fait rien. */
  | 'message-sans-geste'
  /** Une condition dont on s'occupe à côté du travail, et dont le chemin ne dit rien : elle devient vraie, et personne n'agit. */
  | 'condition-sans-geste'
  /**
   * Une fin qui arrête tout, là où rien d'autre ne peut tourner : ni branche menée en même temps, ni relance ou message
   * traité à côté. Elle fait comme une fin ordinaire, et le disque plein promet au lecteur un arrêt qui n'a pas lieu.
   */
  | 'arret-sans-effet'
  /** Une activité, ou un sous-processus, refait pour chaque élément d'une liste, sans dire lesquels. */
  | 'repetition-sans-objet'
  /** Un travail qui recommence sans dire tant que quoi : on ne sait pas quand s'arrêter. */
  | 'repetition-sans-condition'
  /** Un document sans nom : on ne sait pas quelle pièce le travail lit ou laisse. */
  | 'document-sans-nom'
  /** Une base sans nom : on ne sait pas où chercher, ni où écrire. */
  | 'base-sans-nom'
  /** Le même document produit par deux activités : est-ce une ressaisie, ou deux pièces qu'il faudrait distinguer ? */
  | 'document-produit-deux-fois'
  /** Une note sans texte : le crochet est dessiné, mais il ne dit rien. */
  | 'note-vide'
  /** Une note qui pose une condition (« si… ») : un choix décrit en toutes lettres, que le schéma pourrait montrer. */
  | 'note-qui-decide'
  | 'appel-non-choisi'
  | 'trop-d-etapes'
  | 'sous-processus-sans-nom'
  | 'sous-processus-vide'
  | 'sous-processus-d-une-etape'
  /** Ce qui peut arriver à tout moment, sans dire quoi : on ne sait pas ce qu'on guette. */
  | 'moment-sans-objet'
  /** Un événement qui peut arriver à tout moment, sans rien prévoir : il arrête tout, ou ne change rien, sans que personne n'agisse. */
  | 'moment-sans-geste'
  /** Une étape clé sans nom : le lecteur ne sait pas ce qui est acquis. */
  | 'jalon-sans-nom'
  /** Une étape clé dite comme un travail (« Valider la commande ») : un jalon nomme ce qui est acquis, personne n'y travaille. */
  | 'jalon-ou-travail'
  /** On fait remonter un problème sans dire lequel : qui le reçoit ne sait pas quoi trancher. */
  | 'escalade-sans-objet'
  /** On fait remonter un problème, mais le sous-processus ne prévoit rien pour le rattraper : personne ne le traite. */
  | 'escalade-non-rattrapee'
  /** Le sous-processus rattrape les escalades, mais son chemin ne dit rien : personne n'agit quand un problème remonte. */
  | 'escalade-sans-geste'
  | 'passages-de-relais'
  | 'aucun-cas-rejoue'
  | 'rejeu-a-refaire'
  | 'ecart-constate';

/** Où porte le conseil : un champ du cadre, une étape ou un chemin du récit, ou le processus entier. */
export type Cible = CibleDeConseil;

export interface Conseil {
  readonly regle: Regle;
  readonly niveau: Niveau;
  readonly cible: Cible;
  /** Le mot ou le nombre que la règle relève (« gérer », « 5 ») ; vide si elle n'en relève aucun. */
  readonly objet: string;
  readonly titre: string;
  readonly pourquoi: string;
  readonly exemple: string;
}

/* ---------- Langue : ce que les règles savent reconnaître ---------- */

interface Grammaire {
  readonly articles: readonly string[];
  readonly vagues: readonly string[];
  readonly nominal: RegExp;
  /** `null` : la langue n'a pas de forme infinitive reconnaissable par la forme du mot. */
  readonly infinitif: ((mot: string) => boolean) | null;
  /** Les mots du calendrier : un déclencheur qui les emploie part sans doute d'une date ou d'un rythme. */
  readonly calendrier: RegExp;
  /** Un seuil qu'on franchit : un déclencheur qui en parle est sans doute une condition, que quelqu'un surveille. */
  readonly seuil: RegExp;
  /** Les mots d'un rythme, plus étroits que ceux du calendrier : « le 15 » dit une date, « tous les 3 jours » un rythme. */
  readonly rythme: RegExp;
  /** Une durée (« 8 jours ») : elle borne souvent une attente, alors qu'une date (« le 15 ») ne fait que la placer. */
  readonly duree: RegExp;
  /** Quelqu'un répond ou prévient : ce n'est plus une condition qu'on surveille. */
  readonly annonce: RegExp;
  /** Un travail qui se fait dans un logiciel, même au clavier : ce n'est pas la main de la notation. */
  readonly aLEcran: RegExp;
  /** Une réponse qui dit, en entier, « dans tous les autres cas » ; « autre fournisseur », qui nomme un cas, n'en est pas une. */
  readonly autresCas: RegExp;
  /** Les mots d'une condition : une note qui les emploie décrit peut-être un choix que le schéma devrait montrer. */
  readonly condition: RegExp;
}

const IRREGULIERS = ['faire', 'dire', 'lire', 'écrire', 'mettre', 'prendre', 'rendre', 'joindre', 'inscrire', 'transmettre', 'émettre', 'soumettre', 'remettre', 'produire', 'conduire', 'construire', 'décrire', 'clore', 'conclure', 'inclure', 'exclure', 'voir', 'recevoir', 'prévoir', 'devoir', 'savoir', 'valoir', 'être', 'avoir', 'boire', 'suivre', 'vivre', 'naître', 'connaître', 'paraître', 'croire', 'rire', 'traduire', 'réduire', 'détruire', 'instruire', 'battre', 'combattre', 'abattre'];
/** Noms courants terminés comme un infinitif, qui tromperaient la règle (fait F2 de l'ADR). */
const FAUX_INFINITIFS = ['dossier', 'fichier', 'courrier', 'papier', 'métier', 'panier', 'calendrier', 'premier', 'dernier', 'entier', 'cahier', 'chantier', 'clavier', 'collier', 'escalier', 'foyer', 'loyer', 'quartier', 'sentier', 'atelier', 'dossiers', 'désir', 'loisir', 'avenir', 'plaisir', 'soir', 'espoir', 'devoir', 'pouvoir', 'savoir', 'avoir', 'miroir', 'tiroir', 'couloir', 'trottoir', 'comptoir', 'hiver', 'enfer', 'fer', 'mer', 'air', 'cuir', 'père', 'mère', 'frère', 'livre', 'titre', 'centre', 'lettre', 'nombre', 'ordre', 'registre', 'ministre', 'chiffre', 'offre', 'membre', 'cadre', 'dossier'];

const GRAMMAIRES: Record<Langue, Grammaire> = {
  fr: {
    articles: ['le', 'la', 'les', 'un', 'une', 'des', 'du', "l'", 'ce', 'cette', 'ces', 'son', 'sa', 'ses'],
    vagues: ['gérer', 'traiter', 'faire', 'effectuer', 'réaliser', 'occuper', 'suivre', 'piloter', 'administrer', 'process', 'manager'],
    nominal: /(tion|sion|ment|age|ure|ance|ence)s?$/,
    infinitif: (mot) =>
      IRREGULIERS.includes(mot) || ((/(er|ir|re|oir)$/.test(mot) && !FAUX_INFINITIFS.includes(mot) && mot.length > 3)),
    calendrier: /\b(chaque|tous les|toutes les|fin de mois|début de mois|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|mensuel(le)?|hebdomadaire|trimestriel(le)?|annuel(le)?|le \d{1,2}(er)?\b)/i,
    rythme: /(^|[^\p{L}])(chaque|tous les|toutes les|par (jour|semaine|mois)|quotidien(ne)?|hebdomadaire|mensuel(le)?)($|[^\p{L}])/iu,
    seuil: /(^|[^\p{L}])((passe|descend|tombe)(nt)? (sous|au-dessus|en dessous|en-dessous|à zéro)|dépasse(nt)?|attein(t|dra) \d+|seuils?)($|[^\p{L}])/iu,
    duree: /(^|[^\p{L}\d])(\d+|une?|deux|trois|quatre|cinq|six|sept|huit|dix|quinze|trente) ?(minutes?|min|heures?|h|jours?|j|semaines?|mois|ans?)($|[^\p{L}])/iu,
    annonce: /(^|[^\p{L}])(répon\p{L}*|confirm\p{L}*|prévien\p{L}*|envoi\p{L}*|écri(t|ve)|donne(nt)? (son|leur) accord)($|[^\p{L}])/iu,
    aLEcran: /(^|[^\p{L}])(logiciels?|applications?|écrans?|ordinateurs?|tableurs?|excel|courriels?|e-?mails?|en ligne|sites?|saisi(r|t|e|es|s)?|télécharg\p{L}*)($|[^\p{L}])/iu,
    autresCas: /^(sinon|autres?|autres? cas|autrement|(dans )?(tous )?les autres cas|par défaut|aucun(e)?( de(s| ces) .+)?)$/iu,
    condition: /(^|[^\p{L}])(si|sinon|s’il|s'il|s’ils|s'ils|selon que)($|[^\p{L}])/iu,
  },
  en: {
    articles: ['the', 'a', 'an', 'this', 'these', 'those', 'its', 'their'],
    vagues: ['handle', 'manage', 'process', 'deal', 'do', 'perform', 'carry', 'follow', 'take', 'treat'],
    nominal: /(tion|sion|ment|ance|ence|al)s?$/,
    infinitif: null,
    calendrier: /\b(every|each|monthly|weekly|quarterly|yearly|annually|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|end of (the )?month|on the \d{1,2}(st|nd|rd|th)?)\b/i,
    rythme: /\b(every|each|daily|weekly|monthly|per (day|week|month))\b/i,
    seuil: /\b((falls?|drops?|goes) (below|under|above|over|to zero)|exceeds?|rises? above|reaches \d+|thresholds?)\b/i,
    duree: /\b(\d+|an?|one|two|three|four|five|six|seven|eight|ten|fifteen|thirty)[ -]?((working|business|calendar) )?(minutes?|min|hours?|h|days?|d|weeks?|months?|years?)\b/i,
    annonce: /\b(answer\w*|repl(y|ies|ied)|respond\w*|confirm\w*|tells?|sends?|writes?|agrees?)\b/i,
    aLEcran: /\b(software|apps?|applications?|screens?|computers?|spreadsheets?|excel|e-?mails?|online|websites?|type in|key in|downloads?|uploads?)\b/i,
    autresCas: /^(otherwise|else|others?|other cases?|(in )?(all |any )?(the )?other cases?|by default|default|none( of .+)?)$/i,
    condition: /\b(if|otherwise|unless|whether)\b/i,
  },
};

const mots = (texte: string): string[] =>
  texte.trim().toLowerCase().replace(/[’]/g, "'").split(/\s+/).filter(Boolean);

/** Le mot qui porte l'action : on saute « se » / « s' » et l'élision. */
const premierMot = (texte: string): string => {
  const m = mots(texte);
  const [a, b] = m;
  if (!a) return '';
  if ((a === 'se' || a === "s'") && b) return b;
  return a.replace(/^(s'|l'|d')/, '');
};

/* ---------- Messages ---------- */

type Texte = { titre: string; pourquoi: string; exemple: string };
type Messages = Record<Regle, (x: string) => Texte>;

const FR: Messages = {
  'cadre-nom-absent': () => ({ titre: 'Donnez un nom au processus', pourquoi: 'Un nom partagé évite que deux services décrivent la même chose sous deux noms.', exemple: '« Rembourser une note de frais ».' }),
  'cadre-nom-sans-verbe': () => ({ titre: 'Nommez le processus par ce qu’il accomplit', pourquoi: 'Un processus est une suite d’actions tournée vers un résultat : un verbe le dit mieux qu’un nom.', exemple: '« Recruter un collaborateur » plutôt que « Recrutement ».' }),
  'cadre-service-absent': () => ({ titre: 'Indiquez le service responsable', pourquoi: 'Pour être réutilisé ailleurs, un processus doit avoir un responsable qui en garantit la justesse.', exemple: '« Ressources humaines », « Achats ».' }),
  'cadre-declencheur-absent': () => ({ titre: 'Qu’est-ce qui déclenche le processus ?', pourquoi: 'Sans déclencheur, personne ne sait quand le processus commence. Il devient le cercle de début du schéma.', exemple: '« Note de frais déposée ».' }),
  'declencheur-calendrier': () => ({ titre: 'Est-ce le calendrier qui le lance ?', pourquoi: 'Le déclencheur parle d’une date ou d’un rythme. Marqué comme tel, le cercle de début porte une horloge : on voit d’un coup d’œil que personne n’a à lancer le processus.', exemple: 'Sous « Tout commence quand », choisissez « Déclenché par : le calendrier ».' }),
  'declencheur-condition': () => ({ titre: 'Est-ce une condition que l’on surveille ?', pourquoi: 'Le déclencheur parle d’un seuil. Personne n’annonce qu’il est franchi : marqué comme tel, le cercle de début porte une feuille lignée, et l’on voit qu’il faut le surveiller.', exemple: 'Sous « Tout commence quand », choisissez « Déclenché par : une condition ».' }),
  'cadre-resultat-absent': () => ({ titre: 'Quel résultat le processus produit-il ?', pourquoi: 'Le résultat est sa raison d’être. Il devient le cercle de fin du schéma.', exemple: '« Collaborateur remboursé ».' }),
  'cadre-beneficiaire-absent': () => ({ titre: 'Pour qui ce processus crée-t-il de la valeur ?', pourquoi: 'Sans bénéficiaire, un processus dérive vers la procédure administrative. Le nommer oriente chaque étape.', exemple: '« Le collaborateur », « Le client ».' }),
  'activite-sans-intitule': () => ({ titre: 'Dites ce qui est fait', pourquoi: 'Une boîte vide ne transmet rien au lecteur.', exemple: '« Valider la demande ».' }),
  'activite-commence-par-article': (x) => ({ titre: 'Commencez par un verbe', pourquoi: 'Une activité est une action ; un nom décrit une chose, pas ce qu’on en fait.', exemple: `« ${x} » devient « Contrôler ${x.toLowerCase()} ».` }),
  'activite-forme-nominale': (x) => ({ titre: 'Remplacez le nom par un verbe', pourquoi: 'La forme nominale cache qui agit et masque l’action.', exemple: `« ${x}… » devient un verbe : « Validation de la demande » → « Valider la demande ».` }),
  'activite-verbe-vague': (x) => ({ titre: `« ${x} » est trop vague`, pourquoi: 'Un verbe générique cache plusieurs activités différentes ; c’est là que naissent les malentendus.', exemple: 'Dites précisément ce qui est fait : « Émettre le virement », « Contrôler le montant ».' }),
  'activite-pas-infinitif': () => ({ titre: 'Écrivez le verbe à l’infinitif', pourquoi: 'L’infinitif rend l’activité valable quel que soit celui qui la fait, aujourd’hui comme demain.', exemple: '« Vérifie le dossier » devient « Vérifier le dossier ».' }),
  'activite-trop-longue': () => ({ titre: 'Intitulé long', pourquoi: 'Au-delà de huit mots, l’intitulé devient une procédure ; le schéma devient difficile à lire.', exemple: 'Gardez verbe + objet + une précision.' }),
  'intitule-coupe': (x) => ({ titre: 'L’intitulé ne tient pas dans sa boîte', pourquoi: `Dans le schéma, on lit seulement « ${x} ». Toutes les boîtes ont la même taille : un intitulé court s’y lit d’un coup d’œil.`, exemple: '« Vérifier la facture », et le détail dans une précision, sous l’étape.' }),
  'etape-sans-acteur': () => ({ titre: 'Qui fait cette étape ?', pourquoi: 'Chaque acteur devient un couloir du schéma : on voit d’un coup d’œil qui travaille, et où l’on se passe le relais.', exemple: 'Un rôle, pas une personne : « Manager », « Comptabilité ».' }),
  'decision-sans-question': () => ({ titre: 'Posez la question', pourquoi: 'Le losange aiguille selon une réponse : sans question, l’aiguillage est arbitraire.', exemple: '« Le montant dépasse-t-il 500 € ? »' }),
  'decision-pas-une-question': () => ({ titre: 'Formulez une question', pourquoi: 'Une question fermée rend les chemins évidents et sans recouvrement.', exemple: 'Terminez par « ? » : « Le dossier est-il complet ? »' }),
  'decision-comme-activite': () => ({ titre: 'Une décision n’est pas une activité', pourquoi: 'Vérifier est un travail qui vient avant ; le losange ne fait que poser la question sur son résultat.', exemple: 'Une activité « Vérifier le dossier », puis la question « Le dossier est-il complet ? ».' }),
  'decision-reponse-absente': () => ({ titre: 'Chaque chemin porte sa réponse', pourquoi: 'Sans réponse écrite sur la flèche, le lecteur ne sait pas quel chemin suivre.', exemple: '« Oui » / « Non », ou « Moins de 500 € » / « 500 € et plus ».' }),
  'decision-reponses-identiques': () => ({ titre: 'Deux chemins portent la même réponse', pourquoi: 'Les réponses doivent s’exclure, sinon deux chemins seraient suivis à la fois.', exemple: 'Rendez chaque réponse distincte.' }),
  'defaut-a-marquer': (x) => ({ titre: `« ${x} » : est-ce le chemin par défaut ?`, pourquoi: 'Le BPMN a un signe pour « dans tous les autres cas » : un petit trait en travers de la flèche. Il dit qu’aucun dossier ne restera sans réponse.', exemple: 'Si oui, appuyez sur « Sinon », en face de ce chemin. S’il ne couvre qu’un cas précis, nommez ce cas.' }),
  'course-evenement-sans-nom': () => ({ titre: 'Qu’attend-on ?', pourquoi: 'Un événement sans nom ne dit pas ce qu’il faut guetter, ni à quoi reconnaître celui qui arrive en premier.', exemple: '« Réponse du client », « 8 jours sans nouvelles ».' }),
  'course-sans-delai': () => ({ titre: 'Et si rien n’arrive ?', pourquoi: 'Sans délai parmi les événements attendus, le processus peut attendre indéfiniment un événement qui ne vient pas.', exemple: 'Ajoutez « 8 jours sans réponse » comme autre événement possible.' }),
  'issue-sans-nom': (x) => ({ titre: `Nommez l’issue du chemin « ${x} »`, pourquoi: 'Une fin anonyme ne dit pas dans quel état on laisse le demandeur.', exemple: '« Demande refusée ».' }),
  'inclusive-condition-absente': () => ({ titre: 'Quand suit-on chaque chemin ?', pourquoi: 'Le losange à rond suit chaque chemin dont la condition est vraie : sans condition écrite sur la flèche, on ne sait pas s’il faut le prendre.', exemple: '« S’il faut du matériel », « S’il faut un badge ».' }),
  'inclusive-chemin-vide': () => ({ titre: 'Un chemin à condition est vide', pourquoi: 'Quand sa condition est vraie, ce chemin ne fait rien faire : il n’apporte rien au schéma.', exemple: 'Dites ce qu’on fait dans ce cas, ou retirez ce chemin.' }),
  'inclusive-sans-defaut': () => ({ titre: 'Et si aucune condition n’est vraie ?', pourquoi: 'Le losange à rond ne suit que les chemins dont la condition est vraie. Si aucune ne l’est, le dossier reste bloqué devant lui.', exemple: 'Appuyez sur « Sinon », en face d’un chemin, même vide. Si une condition est toujours vraie, il n’y a rien à faire.' }),
  'parallele-chemin-vide': () => ({ titre: 'Un chemin parallèle est vide', pourquoi: 'Le parallélisme suppose plusieurs travaux simultanés ; un chemin vide n’apporte rien.', exemple: 'Ajoutez-y un travail, ou retirez ce chemin.' }),
  'reprise-sans-controle': () => ({ titre: 'Dites ce que l’on contrôle', pourquoi: 'C’est la réponse au contrôle qui fait sortir de la boucle ou recommencer : sans elle, on ne sait pas quand s’arrêter.', exemple: '« Le dossier est-il complet ? »' }),
  'reprise-rien-a-refaire': () => ({ titre: 'Dites ce que l’on refait', pourquoi: 'Une boucle refait un travail : sans travail dedans, le contrôle tourne sur lui-même.', exemple: '« Vérifier les pièces du dossier »' }),
  'reprise-sans-correction': () => ({ titre: 'Qu’est-ce qui change entre deux tours ?', pourquoi: 'Si rien n’est corrigé avant de recommencer, le contrôle risque de donner la même réponse, et la boucle de ne jamais finir.', exemple: '« Demander les pièces manquantes », avant de refaire.' }),
  'document-sans-nom': () => ({ titre: 'Quel document ?', pourquoi: 'Une feuille sans nom ne dit pas quelle pièce on lit ou on laisse : la personne qui reprend le travail ne saura pas quoi chercher.', exemple: '« Bon de commande », « Facture », « Contrat signé ».' }),
  'base-sans-nom': () => ({ titre: 'Quelle base ?', pourquoi: 'Un cylindre sans nom ne dit pas où chercher, ni où écrire : la personne qui reprend le travail ouvrira peut-être un autre fichier.', exemple: '« Fichier clients », « Registre du courrier », « Stock ».' }),
  'document-produit-deux-fois': (x) => ({ titre: 'Ce document est produit deux fois', pourquoi: `Deux activités produisent « ${x} ». Si c'est la même pièce, la seconde la ressaisit sans doute : la lire suffirait. Si ce sont deux pièces, donnez-leur deux noms.`, exemple: '« Facture » puis « Facture corrigée », ou bien la seconde activité lit la facture au lieu de la produire.' }),
  'note-vide': () => ({ titre: 'Que dit cette note ?', pourquoi: 'Une note vide dessine un crochet qui ne dit rien : le lecteur cherche ce qui manque.', exemple: '« Au-delà de 5 000 €, double signature », « Délai légal : 30 jours ».' }),
  'note-qui-decide': () => ({ titre: 'Une décision cachée dans la note ?', pourquoi: 'Cette note dit « si… » : si le chemin change selon le cas, une décision le montrerait sur le schéma, et le pas à pas le suivrait. Si elle rappelle seulement une règle, gardez-la.', exemple: '« Si le montant dépasse 5 000 € » devient la question « Le montant dépasse-t-il 5 000 € ? », avec ses réponses.' }),
  'repetition-sans-objet': () => ({ titre: 'Pour chaque quoi ?', pourquoi: 'Un travail refait sans dire sur quoi il porte ne dit pas combien de fois le faire, ni quand il est fini.', exemple: '« ligne de la commande », « candidat retenu », « pièce du dossier ».' }),
  'repetition-sans-condition': () => ({ titre: 'Tant que quoi ?', pourquoi: 'Un travail qui recommence sans dire jusqu’à quand ne s’arrête jamais, ou s’arrête quand chacun le décide.', exemple: '« le client n’a pas validé », « il manque une pièce ».' }),
  'imprevu-sans-objet': (x) =>
    x === 'condition'
      ? { titre: 'Quelle condition surveille-t-on ?', pourquoi: 'Une feuille lignée sans nom ne dit pas quoi surveiller pendant le travail, ni quand changer de chemin.', exemple: '« Le stock passe sous 10 », « Le budget est dépassé ».' }
      : x === 'message'
      ? { titre: 'Quel message peut arriver ?', pourquoi: 'Une enveloppe sans nom ne dit pas quel message guetter pendant le travail, ni de qui il vient.', exemple: '« Annulation de la commande », « Demande de report du client ».' }
      : x === 'relance'
      ? { titre: 'Au bout de combien de temps relance-t-on ?', pourquoi: 'Une relance sans délai ne dit pas quand se manifester, pendant que le travail continue.', exemple: '« 3 jours sans réponse », « Veille de l’échéance ».' }
      : { titre: x === 'delai' ? 'Au bout de combien de temps ?' : 'Qu’est-ce qui échoue ?', pourquoi: x === 'delai' ? 'Un délai sans durée ne dit pas quand abandonner le travail pour passer au secours.' : 'Un échec sans nom ne dit pas ce qu’il faut surveiller, ni quand passer au secours.', exemple: x === 'delai' ? '« 15 jours sans réponse », « Pas fini avant le 25 ».' : '« Virement rejeté par la banque », « Pièce introuvable ».' },
  'relance-sans-rythme': () => ({ titre: 'À quel rythme relance-t-on ?', pourquoi: 'BPMN dessine une relance qui se répète comme une relance unique : seul son libellé peut dire à quel rythme elle repart.', exemple: '« Tous les 3 jours sans réponse », « Chaque lundi tant que rien n’est arrivé ».' }),
  'relance-rythmee': () => ({ titre: 'Relance-t-on à chaque délai ?', pourquoi: 'Le délai parle d’un rythme, mais la relance ne part qu’une fois. Si elle doit revenir tant que le travail n’est pas fini, dites-le : le schéma en fera une minuterie à cycle.', exemple: 'Sous la relance, choisissez « On relance : à chaque délai ».' }),
  'arret-sans-effet': () => ({ titre: 'Cette fin n’a rien d’autre à arrêter', pourquoi: 'Quand on arrive ici, aucun autre travail ne peut être en cours : ni branche menée en même temps, ni relance ou message traité à côté. Elle arrête le processus comme une fin ordinaire, et le disque plein annonce au lecteur un arrêt qui n’a pas lieu.', exemple: 'Choisissez « va à son terme », sauf si un travail mené en même temps doit vraiment s’arrêter ici.' }),
  'message-sans-geste': () => ({ titre: 'Que fait-on de ce message ?', pourquoi: 'Le message arrive pendant le travail, qui continue, mais rien n’est prévu pour lui : il s’achève sans que personne n’ait agi.', exemple: '« Répondre au client », « Noter la demande dans le dossier ».' }),
  'condition-sans-geste': () => ({ titre: 'Que fait-on quand elle devient vraie ?', pourquoi: 'La condition devient vraie pendant le travail, qui continue, mais rien n’est prévu : on l’a surveillée pour rien.', exemple: '« Commander du stock », « Prévenir le responsable ».' }),
  'relance-sans-geste': () => ({ titre: 'Que fait-on à la relance ?', pourquoi: 'Le délai passe, mais rien n’est prévu : la relance s’achève sans que personne n’ait agi.', exemple: '« Relancer le client par courriel », « Prévenir le responsable ».' }),
  'message-sans-partenaire': (x) => ({
    titre: 'Avec qui échange-t-on ce message ?',
    pourquoi: 'Nommé, celui qui reçoit ou envoie ce message hors du processus aurait sa propre piscine dans le schéma, reliée à l’enveloppe par un flux de message : on verrait d’un coup d’œil avec qui le processus échange.',
    exemple: x === 'emis' ? 'Sous le message, après « à : », écrivez « Le fournisseur » ou « Le client ».' : 'Sous le message, après « de la part de : », écrivez « Le client » ou « La banque ».',
  }),
  'envoi-sans-objet': () => ({ titre: 'Quel message envoie-t-on ?', pourquoi: 'Un envoi sans objet ne dit ni ce qui part, ni à qui : personne ne saurait quoi envoyer.', exemple: '« Facture envoyée au client », « Dossier transmis à la banque ».' }),
  'attentes-qui-se-suivent': (x) => ({ titre: 'L’un puis l’autre, ou l’un ou l’autre ?', pourquoi: `Le schéma attend « ${x} » et ce délai l’un après l’autre. Si le premier n’arrive jamais, le processus reste bloqué.`, exemple: '« Sans réponse sous 8 jours, on relance » : choisissez « l’un ou l’autre, au premier arrivé », écrivez les deux, puis supprimez l’étape en trop.' }),
  'condition-autrement-dite': (x) =>
    x === 'date-au-debut'
      ? { titre: 'Est-ce le calendrier qui le lance ?', pourquoi: 'Cette condition parle d’une date ou d’un rythme. L’horloge le dirait d’un coup d’œil ; la feuille lignée annonce autre chose à surveiller, comme un stock ou un seuil.', exemple: 'Sous « Tout commence quand », choisissez « le calendrier ».' }
      : x === 'reponse-au-debut'
        ? { titre: 'Quelqu’un vous préviendra-t-il ?', pourquoi: 'Cette condition parle d’un message. Si quelqu’un vous l’envoie, l’enveloppe le dit, et le schéma peut montrer de qui il vient. Une condition, personne ne l’annonce : on la surveille.', exemple: 'Sous « Tout commence quand », choisissez « un message ».' }
        : x === 'date'
          ? { titre: 'Est-ce une date, ou un délai ?', pourquoi: 'Cette condition parle de temps. L’horloge le dirait d’un coup d’œil ; la feuille lignée annonce autre chose à surveiller, comme un stock ou un seuil.', exemple: 'Sous « On attend quoi ? », choisissez « une date, un délai ».' }
          : x === 'date-au-bord'
            ? { titre: 'Est-ce le temps qui passe ?', pourquoi: 'Cette condition parle de temps. L’horloge le dirait d’un coup d’œil ; la feuille lignée annonce autre chose à surveiller, comme un stock ou un seuil.', exemple: 'Sous « Et si… ? », choisissez « le temps passe », puis retirez cette condition.' }
            : x === 'reponse-au-bord'
              ? { titre: 'Quelqu’un vous préviendra-t-il ?', pourquoi: 'Cette condition parle d’un message. Si quelqu’un vous l’envoie, l’enveloppe le dit, et le schéma peut montrer de qui il vient. Une condition, personne ne l’annonce : on la surveille.', exemple: 'Sous « Et si… ? », choisissez « un message arrive », puis retirez cette condition.' }
            : x === 'date-a-tout-moment'
              ? { titre: 'Est-ce le temps qui passe ?', pourquoi: 'Cette condition parle de temps. L’horloge le dirait d’un coup d’œil ; la feuille lignée annonce autre chose à surveiller, comme un stock ou un seuil.', exemple: 'Sous « À tout moment, si… », choisissez « une date, un délai ».' }
            : x === 'reponse-a-tout-moment'
              ? { titre: 'Quelqu’un vous préviendra-t-il ?', pourquoi: 'Cette condition parle d’un message. Si quelqu’un vous l’envoie, l’enveloppe le dit, et le schéma peut montrer de qui il vient. Une condition, personne ne l’annonce : on la surveille.', exemple: 'Sous « À tout moment, si… », choisissez « un message arrive ».' }
          : { titre: 'Quelqu’un vous préviendra-t-il ?', pourquoi: 'Cette condition parle d’une réponse. Si quelqu’un vous la donne, l’enveloppe le dit, et le schéma peut montrer de qui elle vient. Une condition, personne ne l’annonce : on la surveille.', exemple: 'Sous « On attend quoi ? », choisissez « une réponse ».' },
  'main-ou-ecran': () => ({ titre: 'Vraiment sans logiciel ?', pourquoi: 'La main dit qu’aucun logiciel n’intervient. Ce travail semble se faire à l’écran, même si quelqu’un tape au clavier.', exemple: 'Sous « Qui le fait ? », choisissez « une personne, à l’écran ».' }),
  'regle-a-situer': () => ({ titre: 'Où cette règle est-elle écrite ?', pourquoi: 'La petite table annonce une règle que tout le monde applique de la même façon. Si personne ne sait où la lire, chacun appliquera la sienne.', exemple: 'Sous « Avec quoi ? », joignez le document qui la porte, « Barème des remises », ou écrivez-la dans une précision.' }),
  'attente-sans-objet': () => ({ titre: 'Qu’attend-on ?', pourquoi: 'Une attente sans objet laisse le processus en suspens sans raison visible.', exemple: '« Fin du mois », « Réponse du fournisseur ».' }),
  'appel-non-choisi': () => ({ titre: 'Choisissez le processus appelé', pourquoi: 'Le rectangle à « + » renvoie à un autre processus : il faut dire lequel.', exemple: 'Choisissez-le dans la liste.' }),
  'trop-d-etapes': (x) => ({ titre: `${x} étapes à ce niveau`, pourquoi: 'Une longue suite se lit mal d’un seul regard ; le lecteur perd le fil.', exemple: 'Rangez les étapes qui vont ensemble dans un sous-processus, à nommer ; ou, si d’autres processus les font aussi, dans un processus à part, appelé ici comme une seule étape.' }),
  'sous-processus-sans-nom': () => ({ titre: 'Nommez le sous-processus', pourquoi: 'Son nom est tout ce qu’on lit de lui quand il est replié : il dit ce que ses étapes accomplissent ensemble.', exemple: '« Préparer l’arrivée »' }),
  'sous-processus-vide': () => ({ titre: 'Racontez ce que contient le sous-processus', pourquoi: 'Un cadre vide ne regroupe rien : le lecteur ne sait pas ce qui s’y passe.', exemple: '« Commander le poste », puis « Créer les comptes »' }),
  'sous-processus-d-une-etape': () => ({ titre: 'Une seule étape dans le sous-processus', pourquoi: 'Regrouper sert à alléger un schéma chargé : une étape seule se lit aussi bien sans cadre autour.', exemple: 'Gardez-la comme une simple étape, ou ajoutez celles qui vont avec elle.' }),
  'moment-sans-objet': () => ({ titre: 'Qu’est-ce qui peut arriver à tout moment ?', pourquoi: 'Ce cadre s’ouvre quand un événement arrive : sans le nommer, on ne sait pas ce qu’il faut guetter.', exemple: '« Le client annule sa commande », « 60 jours depuis la demande ».' }),
  'moment-sans-geste': (x) => ({ titre: 'Que fait-on si cela arrive ?', pourquoi: x === 'arret' ? 'L’événement arrête tout, et rien n’est prévu ensuite : ce qui était commencé reste en plan.' : 'L’événement arrive, le processus continue, et rien n’est prévu : personne ne fait rien.', exemple: '« Annuler les réservations », « Prévenir le client ».' }),
  'jalon-sans-nom': () => ({ titre: 'Quelle étape clé est franchie ?', pourquoi: 'Ce cercle ne dit que ce qui est acquis : sans nom, il n’apprend rien au lecteur.', exemple: '« Commande validée », « Dossier complet ».' }),
  'jalon-ou-travail': (x) => ({ titre: 'Une étape clé, ou un travail ?', pourquoi: `« ${x} » dit un travail. Ici, personne ne travaille : une étape clé nomme ce qui est acquis.`, exemple: 'Nommez ce qui est acquis, « Commande validée » ; ou, si quelqu’un le fait, changez l’étape en « On fait quelque chose ».' }),
  'escalade-sans-objet': () => ({ titre: 'Quel problème fait-on remonter ?', pourquoi: 'Celui qui reçoit l’escalade doit savoir ce qu’on lui demande de trancher.', exemple: '« Le montant dépasse ma délégation », « Le fournisseur conteste la pénalité ».' }),
  'escalade-non-rattrapee': () => ({ titre: 'Qui traite le problème qui remonte ?', pourquoi: 'Le problème remonte, mais le sous-processus ne prévoit rien pour le rattraper : en BPMN, personne ne le traite.', exemple: 'Sous le sous-processus, choisissez « Et si un problème remonte ? », puis dites qui tranche.' }),
  'escalade-sans-geste': () => ({ titre: 'Que fait-on quand un problème remonte ?', pourquoi: 'Le bord du sous-processus rattrape le problème, mais rien n’est prévu : personne n’agit.', exemple: '« Directeur financier : valider le dépassement ».' }),
  'aucun-cas-rejoue': () => ({ titre: 'Rejouez un cas réel', pourquoi: 'Un schéma peut être bien formé et faux : seul un cas qui a vraiment eu lieu dit si le récit suit le travail réel.', exemple: '« Vérifier pas à pas » en suivant la facture Dupont du 2 décembre.' }),
  'rejeu-a-refaire': (x) => ({ titre: 'Le récit a changé depuis le dernier cas rejoué', pourquoi: `Le rejeu de « ${x} » valait pour l’ancien récit ; il ne prouve plus rien pour celui-ci.`, exemple: 'Rejouez ce cas, ou un autre, sur le récit actuel.' }),
  'ecart-constate': (x) => ({ titre: 'Un cas réel ne suit pas le récit', pourquoi: `Lors du rejeu de « ${x} », le travail réel s’est écarté du schéma.`, exemple: 'Corrigez le récit à l’endroit de l’écart, puis rejouez le cas.' }),
  'passages-de-relais': (x) => ({ titre: `${x} passages de relais entre acteurs`, pourquoi: 'Chaque flèche qui change de couloir est une file d’attente possible : c’est souvent là que se perd le délai.', exemple: 'Un même acteur pourrait-il enchaîner plusieurs étapes ?' }),
};

const EN: Messages = {
  'cadre-nom-absent': () => ({ titre: 'Name the process', pourquoi: 'A shared name stops two departments describing the same thing under two names.', exemple: '“Reimburse an expense claim”.' }),
  'cadre-nom-sans-verbe': () => ({ titre: 'Name the process by what it achieves', pourquoi: 'A process is a sequence of actions towards an outcome: a verb says it better than a noun.', exemple: '“Hire an employee” rather than “Hiring”.' }),
  'cadre-service-absent': () => ({ titre: 'Name the owning department', pourquoi: 'To be reused elsewhere, a process needs an owner who vouches for it.', exemple: '“Human resources”, “Purchasing”.' }),
  'cadre-declencheur-absent': () => ({ titre: 'What triggers the process?', pourquoi: 'Without a trigger, nobody knows when the process starts. It becomes the start circle of the diagram.', exemple: '“Expense claim submitted”.' }),
  'declencheur-calendrier': () => ({ titre: 'Does the calendar start it?', pourquoi: 'The trigger speaks of a date or a schedule. Marked as such, the start circle shows a clock: anyone sees at a glance that nobody has to start the process.', exemple: 'Under “It all starts when”, choose “Triggered by: the calendar”.' }),
  'declencheur-condition': () => ({ titre: 'Is it a condition someone watches for?', pourquoi: 'The trigger speaks of a threshold. Nobody announces that it has been crossed: marked as such, the start circle shows a lined sheet, and anyone sees it has to be watched.', exemple: 'Under “It all starts when”, choose “Triggered by: a condition”.' }),
  'cadre-resultat-absent': () => ({ titre: 'What does the process produce?', pourquoi: 'The outcome is why the process exists. It becomes the end circle of the diagram.', exemple: '“Employee reimbursed”.' }),
  'cadre-beneficiaire-absent': () => ({ titre: 'Who gains from this process?', pourquoi: 'Without a beneficiary, a process drifts into paperwork. Naming one gives each step a direction.', exemple: '“The employee”, “The customer”.' }),
  'activite-sans-intitule': () => ({ titre: 'Say what is done', pourquoi: 'An empty box tells the reader nothing.', exemple: '“Approve the request”.' }),
  'activite-commence-par-article': (x) => ({ titre: 'Start with a verb', pourquoi: 'A task is an action; a noun describes a thing, not what is done with it.', exemple: `“${x}” becomes “Check ${x.toLowerCase()}”.` }),
  'activite-forme-nominale': (x) => ({ titre: 'Use a verb instead of a noun', pourquoi: 'The noun form hides who acts and what is done.', exemple: `“${x}…” becomes a verb: “Approval of the request” → “Approve the request”.` }),
  'activite-verbe-vague': (x) => ({ titre: `“${x}” is too vague`, pourquoi: 'A generic verb hides several different tasks; that is where misunderstandings start.', exemple: 'Say exactly what is done: “Issue the transfer”, “Check the amount”.' }),
  'activite-pas-infinitif': () => ({ titre: 'Use the base form of the verb', pourquoi: 'It keeps the task valid whoever does it.', exemple: '“Checks the file” becomes “Check the file”.' }),
  'activite-trop-longue': () => ({ titre: 'Long label', pourquoi: 'Beyond eight words a label turns into a procedure and the diagram gets hard to read.', exemple: 'Keep verb + object + one detail.' }),
  'intitule-coupe': (x) => ({ titre: 'The label does not fit in its box', pourquoi: `In the diagram, only “${x}” can be read. All boxes have the same size: a short label is read at a glance.`, exemple: '“Check the invoice”, with the detail in a note, under the step.' }),
  'etape-sans-acteur': () => ({ titre: 'Who does this step?', pourquoi: 'Each role becomes a lane of the diagram: you see at a glance who works and where work is handed over.', exemple: 'A role, not a person: “Manager”, “Accounting”.' }),
  'decision-sans-question': () => ({ titre: 'Ask the question', pourquoi: 'The diamond switches on an answer: without a question, the switch is arbitrary.', exemple: '“Is the amount above €500?”' }),
  'decision-pas-une-question': () => ({ titre: 'Phrase it as a question', pourquoi: 'A closed question makes the paths obvious and non-overlapping.', exemple: 'End with “?”: “Is the file complete?”' }),
  'decision-comme-activite': () => ({ titre: 'A decision is not a task', pourquoi: 'Checking is work that comes first; the diamond only asks the question about its result.', exemple: 'A task “Check the file”, then the question “Is the file complete?”.' }),
  'decision-reponse-absente': () => ({ titre: 'Each path carries its answer', pourquoi: 'Without an answer on the arrow, the reader cannot tell which path to follow.', exemple: '“Yes” / “No”, or “Under €500” / “€500 or more”.' }),
  'decision-reponses-identiques': () => ({ titre: 'Two paths carry the same answer', pourquoi: 'Answers must exclude each other, otherwise two paths would be followed at once.', exemple: 'Make each answer distinct.' }),
  'defaut-a-marquer': (x) => ({ titre: `“${x}”: is it the default path?`, pourquoi: 'BPMN has a sign for “in all other cases”: a small slash across the arrow. It says that no case will be left without an answer.', exemple: 'If so, press “Otherwise”, next to this path. If it covers one specific case, name that case.' }),
  'course-evenement-sans-nom': () => ({ titre: 'What is awaited?', pourquoi: 'An unnamed event does not say what to watch for, nor how to recognise the one that comes first.', exemple: '“Customer reply”, “8 days without news”.' }),
  'course-sans-delai': () => ({ titre: 'What if nothing comes?', pourquoi: 'With no delay among the awaited events, the process may wait forever for an event that never comes.', exemple: 'Add “No answer within 8 days” as another possible event.' }),
  'issue-sans-nom': (x) => ({ titre: `Name the outcome of the “${x}” path`, pourquoi: 'An anonymous end does not say in what state the requester is left.', exemple: '“Request rejected”.' }),
  'inclusive-condition-absente': () => ({ titre: 'When is each path taken?', pourquoi: 'The diamond with a circle follows every path whose condition holds: without a condition on the arrow, no one knows whether to take it.', exemple: '“If equipment is needed”, “If a badge is needed”.' }),
  'inclusive-chemin-vide': () => ({ titre: 'A conditional path is empty', pourquoi: 'When its condition holds, this path makes no one do anything: it adds nothing to the diagram.', exemple: 'Say what is done in that case, or remove the path.' }),
  'inclusive-sans-defaut': () => ({ titre: 'What if no condition holds?', pourquoi: 'The diamond with a circle only follows paths whose condition holds. If none does, the case is stuck in front of it.', exemple: 'Press “Otherwise” next to one path, even an empty one. If one condition always holds, there is nothing to do.' }),
  'parallele-chemin-vide': () => ({ titre: 'A parallel path is empty', pourquoi: 'Parallel paths mean several pieces of work at once; an empty path adds nothing.', exemple: 'Add work to it, or remove the path.' }),
  'reprise-sans-controle': () => ({ titre: 'Say what is checked', pourquoi: 'The answer to the check is what leaves the loop or starts it again: without it, nobody knows when to stop.', exemple: '“Is the file complete?”' }),
  'reprise-rien-a-refaire': () => ({ titre: 'Say what is redone', pourquoi: 'A loop redoes some work: with no work inside, the check spins on itself.', exemple: '“Check the documents in the file”' }),
  'reprise-sans-correction': () => ({ titre: 'What changes between two rounds?', pourquoi: 'If nothing is corrected before starting again, the check may give the same answer, and the loop may never end.', exemple: '“Ask for the missing documents”, before redoing.' }),
  'document-sans-nom': () => ({ titre: 'Which document?', pourquoi: 'A sheet without a name does not say which document is read or left: whoever takes over the work will not know what to look for.', exemple: '“Purchase order”, “Invoice”, “Signed contract”.' }),
  'base-sans-nom': () => ({ titre: 'Which database?', pourquoi: 'A cylinder without a name does not say where to look, nor where to write: whoever takes over the work may open another file.', exemple: '“Customer file”, “Mail register”, “Stock”.' }),
  'document-produit-deux-fois': (x) => ({ titre: 'This document is produced twice', pourquoi: `Two activities produce “${x}”. If it is the same document, the second probably re-keys it: reading it would be enough. If they are two documents, give them two names.`, exemple: '“Invoice” then “Corrected invoice”, or the second activity reads the invoice instead of producing it.' }),
  'note-vide': () => ({ titre: 'What does this note say?', pourquoi: 'An empty note draws a bracket that says nothing: readers look for what is missing.', exemple: '“Above €5,000, two signatures”, “Legal deadline: 30 days”.' }),
  'note-qui-decide': () => ({ titre: 'A decision hidden in the note?', pourquoi: 'This note says “if…”: if the path changes depending on the case, a decision would show it on the diagram, and the walkthrough would follow it. If it only recalls a rule, keep it.', exemple: '“If the amount exceeds €5,000” becomes the question “Does the amount exceed €5,000?”, with its answers.' }),
  'repetition-sans-objet': () => ({ titre: 'For each what?', pourquoi: 'Work redone without saying what it is about does not say how many times to do it, nor when it is done.', exemple: '“order line”, “shortlisted candidate”, “document in the file”.' }),
  'repetition-sans-condition': () => ({ titre: 'As long as what?', pourquoi: 'Work that starts again without saying until when never stops, or stops when each person decides.', exemple: '“the customer has not approved”, “a document is missing”.' }),
  'imprevu-sans-objet': (x) =>
    x === 'condition'
      ? { titre: 'Which condition is watched for?', pourquoi: 'An unnamed lined sheet does not say what to watch for during the work, nor when to change path.', exemple: '“Stock drops below 10”, “The budget is exceeded”.' }
      : x === 'message'
      ? { titre: 'Which message can arrive?', pourquoi: 'An unnamed envelope does not say which message to watch for during the work, nor who sends it.', exemple: '“Order cancelled”, “Customer asks to postpone”.' }
      : x === 'relance'
      ? { titre: 'After how long do we follow up?', pourquoi: 'A follow-up with no delay does not say when to step in while the work goes on.', exemple: '“No answer within 3 days”, “The day before the deadline”.' }
      : { titre: x === 'delai' ? 'After how long?' : 'What fails?', pourquoi: x === 'delai' ? 'A delay with no duration does not say when to drop the work and switch to the fallback.' : 'A failure with no name does not say what to watch for, nor when to switch to the fallback.', exemple: x === 'delai' ? '“No answer within 15 days”, “Not done by the 25th”.' : '“Transfer rejected by the bank”, “Document not found”.' },
  'relance-sans-rythme': () => ({ titre: 'How often do we follow up?', pourquoi: 'BPMN draws a repeating follow-up just like a single one: only its label can say how often it fires again.', exemple: '“Every 3 days without an answer”, “Each Monday until it arrives”.' }),
  'relance-rythmee': () => ({ titre: 'Follow up at every delay?', pourquoi: 'The delay speaks of a rhythm, but the follow-up fires only once. If it should come back as long as the work is not done, say so: the diagram will make it a cycle timer.', exemple: 'Under the follow-up, choose “Follow up: at every delay”.' }),
  'arret-sans-effet': () => ({ titre: 'This end has nothing else to stop', pourquoi: 'When the flow gets here, no other work can be under way: no branch running at the same time, no follow-up or message handled alongside. It stops the process like an ordinary end, and the filled disc promises the reader a stop that never happens.', exemple: 'Choose “runs to its end”, unless some work running at the same time really has to stop here.' }),
  'message-sans-geste': () => ({ titre: 'What is done with this message?', pourquoi: 'The message arrives during the work, which goes on, but nothing is planned for it: it ends without anyone acting.', exemple: '“Answer the customer”, “Note the request in the file”.' }),
  'condition-sans-geste': () => ({ titre: 'What is done when it becomes true?', pourquoi: 'The condition becomes true during the work, which goes on, but nothing is planned: it was watched for nothing.', exemple: '“Order more stock”, “Alert the manager”.' }),
  'relance-sans-geste': () => ({ titre: 'What is done to follow up?', pourquoi: 'The delay passes, but nothing is planned: the follow-up ends without anyone acting.', exemple: '“Remind the customer by email”, “Alert the manager”.' }),
  'message-sans-partenaire': (x) => ({
    titre: 'Who is this message exchanged with?',
    pourquoi: 'Once named, whoever receives or sends this message outside the process gets its own pool in the diagram, linked to the envelope by a message flow: anyone sees at a glance who the process deals with.',
    exemple: x === 'emis' ? 'Under the message, after “to:”, write “The supplier” or “The customer”.' : 'Under the message, after “from:”, write “The customer” or “The bank”.',
  }),
  'envoi-sans-objet': () => ({ titre: 'What message is sent?', pourquoi: 'A send with no object says neither what goes out nor to whom: nobody would know what to send.', exemple: '“Invoice sent to the customer”, “File passed to the bank”.' }),
  'attentes-qui-se-suivent': (x) => ({ titre: 'One then the other, or one or the other?', pourquoi: `The diagram waits for “${x}” and this delay one after the other. If the first never comes, the process stays stuck.`, exemple: '“No answer within 8 days, we chase”: choose “one or the other, whichever comes first”, write both, then delete the extra step.' }),
  'condition-autrement-dite': (x) =>
    x === 'date-au-debut'
      ? { titre: 'Does the calendar start it?', pourquoi: 'This condition speaks of a date or a schedule. A clock would say so at a glance; the lined sheet announces something else to watch, such as a stock or a threshold.', exemple: 'Under “It all starts when”, choose “the calendar”.' }
      : x === 'reponse-au-debut'
        ? { titre: 'Will someone let you know?', pourquoi: 'This condition speaks of a message. If someone sends it to you, the envelope says so, and the diagram can show who it comes from. Nobody announces a condition: you watch for it.', exemple: 'Under “It all starts when”, choose “a message”.' }
        : x === 'date'
          ? { titre: 'Is it a date, or a delay?', pourquoi: 'This condition speaks of time. A clock would say so at a glance; the lined sheet announces something else to watch, such as a stock or a threshold.', exemple: 'Under “What do we wait for?”, choose “a date, a delay”.' }
          : x === 'date-au-bord'
            ? { titre: 'Is it time passing?', pourquoi: 'This condition speaks of time. A clock would say so at a glance; the lined sheet announces something else to watch, such as a stock or a threshold.', exemple: 'Under “What if…?”, choose “time passes”, then remove this condition.' }
            : x === 'reponse-au-bord'
              ? { titre: 'Will someone let you know?', pourquoi: 'This condition speaks of a message. If someone sends it to you, the envelope says so, and the diagram can show who it comes from. Nobody announces a condition: you watch for it.', exemple: 'Under “What if…?”, choose “a message arrives”, then remove this condition.' }
            : x === 'date-a-tout-moment'
              ? { titre: 'Is it time passing?', pourquoi: 'This condition speaks of time. A clock would say so at a glance; the lined sheet announces something else to watch, such as a stock or a threshold.', exemple: 'Under “At any time, if…”, choose “a date, a delay”.' }
            : x === 'reponse-a-tout-moment'
              ? { titre: 'Will someone let you know?', pourquoi: 'This condition speaks of a message. If someone sends it to you, the envelope says so, and the diagram can show who it comes from. Nobody announces a condition: you watch for it.', exemple: 'Under “At any time, if…”, choose “a message arrives”.' }
          : { titre: 'Will someone let you know?', pourquoi: 'This condition speaks of an answer. If someone gives it to you, the envelope says so, and the diagram can show who it comes from. Nobody announces a condition: you watch for it.', exemple: 'Under “What do we wait for?”, choose “an answer”.' },
  'main-ou-ecran': () => ({ titre: 'Really without software?', pourquoi: 'The hand says no software is involved. This work seems to happen on screen, even if someone types it in.', exemple: 'Under “Who does it?”, choose “a person, on screen”.' }),
  'regle-a-situer': () => ({ titre: 'Where is this rule written?', pourquoi: 'The small table announces a rule everyone applies the same way. If nobody knows where to read it, each person will apply their own.', exemple: 'Under “With what?”, attach the document that holds it, “Discount scale”, or write it in a note.' }),
  'attente-sans-objet': () => ({ titre: 'What are we waiting for?', pourquoi: 'A wait without an object leaves the process on hold for no visible reason.', exemple: '“End of month”, “Supplier’s answer”.' }),
  'appel-non-choisi': () => ({ titre: 'Choose the called process', pourquoi: 'The rectangle with a “+” points to another process: say which one.', exemple: 'Pick it from the list.' }),
  'trop-d-etapes': (x) => ({ titre: `${x} steps at this level`, pourquoi: 'A long sequence is hard to take in at a glance; the reader loses the thread.', exemple: 'Pack the steps that belong together into a sub-process, and name it; or, if other processes do them too, into a separate process, called here as a single step.' }),
  'sous-processus-sans-nom': () => ({ titre: 'Name the sub-process', pourquoi: 'Its name is all one reads of it when it is collapsed: it says what its steps achieve together.', exemple: '“Prepare the arrival”' }),
  'sous-processus-vide': () => ({ titre: 'Tell what the sub-process holds', pourquoi: 'An empty frame groups nothing: the reader cannot tell what happens in it.', exemple: '“Order the laptop”, then “Create the accounts”' }),
  'sous-processus-d-une-etape': () => ({ titre: 'A single step in the sub-process', pourquoi: 'Grouping is meant to lighten a busy diagram: a lone step reads just as well without a frame around it.', exemple: 'Keep it as a plain step, or add the ones that go with it.' }),
  'moment-sans-objet': () => ({ titre: 'What can happen at any time?', pourquoi: 'This frame opens when an event occurs: without naming it, nobody knows what to watch for.', exemple: '“The customer cancels the order”, “60 days since the request”.' }),
  'moment-sans-geste': (x) => ({ titre: 'What is done if this happens?', pourquoi: x === 'arret' ? 'The event stops everything, and nothing is planned next: what was started is left as it is.' : 'The event occurs, the process goes on, and nothing is planned: nobody does anything.', exemple: '“Cancel the bookings”, “Tell the customer”.' }),
  'jalon-sans-nom': () => ({ titre: 'Which milestone is reached?', pourquoi: 'This circle only names the state reached: without a name, it tells the reader nothing.', exemple: '“Order approved”, “File complete”.' }),
  'jalon-ou-travail': (x) => ({ titre: 'A state reached, or work?', pourquoi: `“${x}” describes work. Nobody works here: a milestone names what has been achieved.`, exemple: 'Name the state reached, “Order approved”; or, if someone does it, change the step to “We do something”.' }),
  'escalade-sans-objet': () => ({ titre: 'What issue is escalated?', pourquoi: 'Whoever receives the escalation must know what they are asked to settle.', exemple: '“The amount exceeds my authority”, “The supplier disputes the penalty”.' }),
  'escalade-non-rattrapee': () => ({ titre: 'Who handles the escalated issue?', pourquoi: 'The issue is escalated, but the sub-process does not catch it: in BPMN, nobody handles it.', exemple: 'Under the sub-process, choose “What if an issue is escalated?”, then say who decides.' }),
  'escalade-sans-geste': () => ({ titre: 'What is done when an issue is escalated?', pourquoi: 'The border of the sub-process catches the issue, but nothing is planned: nobody acts.', exemple: '“Finance director: approve the overrun”.' }),
  'aucun-cas-rejoue': () => ({ titre: 'Replay a real case', pourquoi: 'A diagram can be well formed and wrong: only a case that really happened tells whether the story follows the actual work.', exemple: '“Check step by step” following the Dupont invoice of 2 December.' }),
  'rejeu-a-refaire': (x) => ({ titre: 'The story has changed since the last replayed case', pourquoi: `The replay of “${x}” held for the old story; it proves nothing for this one.`, exemple: 'Replay this case, or another, on the current story.' }),
  'ecart-constate': (x) => ({ titre: 'A real case does not follow the story', pourquoi: `When “${x}” was replayed, the actual work departed from the diagram.`, exemple: 'Fix the story where it departs, then replay the case.' }),
  'passages-de-relais': (x) => ({ titre: `${x} hand-offs between roles`, pourquoi: 'Each arrow that changes lane is a possible queue: that is often where time is lost.', exemple: 'Could one role do several steps in a row?' }),
};

const MESSAGES: Record<Langue, Messages> = { fr: FR, en: EN };

/** Toutes les règles du coach, dans l'ordre où il les applique. */
export const REGLES = Object.keys(FR) as Regle[];

/** Ce que dit une règle, dans une langue, pour un mot ou un nombre donné. */
export const expliquer = (regle: Regle, langue: Langue, x = ''): { titre: string; pourquoi: string; exemple: string } => {
  const { titre, pourquoi, exemple } = MESSAGES[langue][regle](x);
  // En français, les guillemets et la ponctuation haute ne se séparent pas de leur mot en fin de ligne.
  const insecable = (t: string): string =>
    langue === 'fr' ? t.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»').replace(/ ([?:;!])/g, '\u00a0$1') : t;
  return { titre: insecable(titre), pourquoi: insecable(pourquoi), exemple: insecable(exemple) };
};

/** Au-delà, la suite se lit mal d'un regard. Le seuil est un conseil, pas une loi (voir l'objection du 2026-12-11). */
const ETAPES_PAR_NIVEAU = 9;
const RELAIS = 4;
/** En deçà, le récit est encore une ébauche : le rejouer serait prématuré. */
const ETAPES_AVANT_REJEU = 3;
const MOTS_PAR_INTITULE = 8;

/* ---------- Ce qui peut encore tourner ---------- */

/** Ce qui part à côté d'une activité et peut lui survivre : une relance, une escalade, un message traité à côté, s'ils font quelque chose. */
const partACoteEtDure = (e: Etape): boolean =>
  aDesBords(e) && (e.imprevus ?? []).some((i) => !interrompt(i) && i.etapes.length > 0);

/**
 * Les fins qui arrêtent tout là où rien d'autre ne peut tourner : les étapes qui les portent, et le résultat s'il en est
 * une. Autre chose tourne dans une branche menée en même temps que d'autres, ou après qu'un travail a lancé quelque
 * chose à côté, qui peut ne pas être fini. Le parcours suit le récit : il ne regarde ni le temps, ni l'ordre réel.
 */
const arretsSansEffet = (processus: Processus): { readonly etapes: readonly string[]; readonly resultat: boolean } => {
  const etapes: string[] = [];
  /**
   * Parcourt une suite où quelque chose tourne déjà ailleurs (`enCours`), ou non. Rend vrai si elle lance elle-même
   * quelque chose qui peut lui survivre : une branche à côté. Une branche « en même temps », elle, est finie à la jonction.
   */
  const suite = (liste: readonly Etape[], enCours: boolean): boolean => {
    let tourne = enCours;
    let lance = false;
    for (const e of liste) {
      // Un chemin parti à côté tourne pendant que le travail continue ; celui d'un imprévu qui interrompt, pendant que ce
      // qui est parti à côté du même travail peut tourner encore.
      const aCote = partACoteEtDure(e);
      const ensemble = e.type === 'parallele' || e.type === 'inclusive';
      let laisse = false;
      for (const c of cheminsDe(e)) {
        const imprevu = aDesBords(e) ? (e.imprevus ?? []).find((i) => i.id === c.id) : undefined;
        const dedans = tourne || ensemble || (imprevu !== undefined && (aCote || !interrompt(imprevu)));
        if ('fin' in c && finNommee(c.fin)?.arreteTout && !dedans) etapes.push(e.id);
        laisse = suite(c.etapes, dedans) || laisse;
      }
      if (aCote || laisse) {
        tourne = true;
        lance = true;
      }
    }
    return lance;
  };
  // Ce qu'on traite à côté, si un événement arrive à tout moment, peut tourner n'importe quand.
  const tourne = suite(processus.etapes, (processus.aToutMoment ?? []).some((m) => m.evenement.sansInterrompre && m.chemins.some((c) => c.etapes.length > 0)));
  return { etapes: [...new Set(etapes)], resultat: processus.natureDuResultat === 'arret' && !tourne };
};

/* ---------- Règles ---------- */

export const coacher = (processus: Processus, graphe: GrapheDeFlux, langue: Langue = 'fr'): Conseil[] => {
  const g = GRAMMAIRES[langue];
  const sortie: Conseil[] = [];
  const conseiller = (regle: Regle, cible: Cible, x = '', niveau: Niveau = 'conseil') =>
    sortie.push({ regle, niveau, cible, objet: x, ...expliquer(regle, langue, x) });
  const cadre = (champ: 'nom' | 'service' | 'declencheur' | 'resultat' | 'beneficiaire'): Cible => ({ sorte: 'cadre', champ });
  const etape = (id: string): Cible => ({ sorte: 'etape', etapeId: id });

  if (!processus.nom.trim()) conseiller('cadre-nom-absent', cadre('nom'));
  else if (g.infinitif && !g.infinitif(premierMot(processus.nom))) conseiller('cadre-nom-sans-verbe', cadre('nom'));
  if (!processus.declencheur.trim()) conseiller('cadre-declencheur-absent', cadre('declencheur'));
  else if (!processus.natureDuDeclencheur && g.calendrier.test(processus.declencheur)) conseiller('declencheur-calendrier', cadre('declencheur'), '', 'repere');
  else if (!processus.natureDuDeclencheur && g.seuil.test(processus.declencheur)) conseiller('declencheur-condition', cadre('declencheur'), '', 'repere');
  else if (processus.natureDuDeclencheur === 'condition') {
    // Une durée n'est pas une date : « la facture est impayée depuis 30 jours » se surveille bel et bien.
    if (g.calendrier.test(processus.declencheur)) conseiller('condition-autrement-dite', cadre('declencheur'), 'date-au-debut', 'repere');
    else if (g.annonce.test(processus.declencheur)) conseiller('condition-autrement-dite', cadre('declencheur'), 'reponse-au-debut', 'repere');
  }
  if (processus.natureDuDeclencheur === 'message' && !processus.partenaireDuDeclencheur) conseiller('message-sans-partenaire', cadre('declencheur'), 'recu', 'repere');
  if (processus.natureDuResultat === 'message' && !processus.partenaireDuResultat) conseiller('message-sans-partenaire', cadre('resultat'), 'emis', 'repere');
  if (!processus.resultat.trim()) conseiller('cadre-resultat-absent', cadre('resultat'));
  if (!processus.beneficiaire.trim()) conseiller('cadre-beneficiaire-absent', cadre('beneficiaire'));
  if (!processus.service.trim()) conseiller('cadre-service-absent', cadre('service'));

  /** L'intitulé que le schéma coupe dans sa boîte : on montre ce qu'on en lit. Rend vrai s'il l'est. */
  const conseillerLaCoupe = (id: string, libelle: string): boolean => {
    const noeud = graphe.noeuds.find((n) => n.id === id);
    const ecrit = noeud && texteDansLaBoite(graphe, noeud, libelle);
    if (!ecrit || ecrit.tient) return false;
    conseiller('intitule-coupe', etape(id), ecrit.lignes.join(' '));
    return true;
  };

  const intitule = (id: string, libelle: string): void => {
    const texte = libelle.trim();
    if (!texte) {
      conseiller('activite-sans-intitule', etape(id));
      return;
    }
    const m = mots(texte);
    const tete = premierMot(texte);
    if (g.articles.includes(m[0] ?? '') || g.articles.some((a) => a.endsWith("'") && (m[0] ?? '').startsWith(a)))
      conseiller('activite-commence-par-article', etape(id), texte);
    else if (g.nominal.test(tete) && !(g.infinitif?.(tete) ?? false)) conseiller('activite-forme-nominale', etape(id), texte.split(/\s+/)[0] ?? texte);
    else if (g.vagues.includes(tete)) conseiller('activite-verbe-vague', etape(id), tete);
    else if (g.infinitif && !g.infinitif(tete)) conseiller('activite-pas-infinitif', etape(id));
    if (!conseillerLaCoupe(id, texte) && m.length > MOTS_PAR_INTITULE) conseiller('activite-trop-longue', etape(id));
  };

  const longueur = (etapes: readonly Etape[]): void => {
    if (etapes.length > ETAPES_PAR_NIVEAU) conseiller('trop-d-etapes', etape(etapes[ETAPES_PAR_NIVEAU]?.id ?? ''), String(etapes.length));
  };

  /** Une réponse qui dit « sinon » sans être marquée : on le demande, on ne marque jamais à la place de la personne. */
  const conseillerLeDefaut = (etapeId: string, chemins: readonly { readonly mot: string; readonly parDefaut: true | undefined }[]): boolean => {
    const sinon = chemins.some((c) => c.parDefaut) ? undefined : chemins.find((c) => g.autresCas.test(c.mot));
    if (sinon) conseiller('defaut-a-marquer', { sorte: 'etape', etapeId }, sinon.mot, 'repere');
    return sinon !== undefined;
  };

  /** Une relance, sur une activité, un sous-processus ou un appel : ce qu'on y fait, et si son délai dit un rythme. */
  const conseillerLaRelance = (etapeId: string, i: Imprevu): void => {
    if (i.nature !== 'relance') return;
    if (!i.etapes.length) conseiller('relance-sans-geste', etape(etapeId));
    if (i.libelle.trim() && i.repete && !g.rythme.test(i.libelle)) conseiller('relance-sans-rythme', etape(etapeId));
    if (!i.repete && g.rythme.test(i.libelle)) conseiller('relance-rythmee', etape(etapeId), '', 'repere');
  };

  /** Un message qui arrive pendant une activité, un sous-processus ou un appel : ce qu'on en fait, s'il n'arrête rien, et qui l'envoie. */
  const conseillerLeMessage = (etapeId: string, i: Imprevu): void => {
    if (i.nature !== 'message') return;
    if (i.sansInterrompre && !i.etapes.length) conseiller('message-sans-geste', etape(etapeId));
    if (!i.partenaire) conseiller('message-sans-partenaire', etape(etapeId), 'recu', 'repere');
  };

  /** Une condition surveillée pendant une activité ou un sous-processus : ce qu'on fait alors, et si un autre mot la dirait mieux. */
  const conseillerLaCondition = (etapeId: string, i: Imprevu): void => {
    if (i.nature !== 'condition') return;
    if (i.sansInterrompre && !i.etapes.length) conseiller('condition-sans-geste', etape(etapeId));
    if (g.duree.test(i.libelle) || g.calendrier.test(i.libelle)) conseiller('condition-autrement-dite', etape(etapeId), 'date-au-bord', 'repere');
    else if (g.annonce.test(i.libelle)) conseiller('condition-autrement-dite', etape(etapeId), 'reponse-au-bord', 'repere');
  };

  /** Une réponse, ou une condition, et une durée qui se suivent : le conseil porte sur la seconde, là où l'on vient d'écrire. */
  const conseillerLesAttentes = (avant: Etape | undefined, e: Etape): void => {
    if (avant?.type !== 'attente' || e.type !== 'attente' || avant.nature === e.nature) return;
    const [delai, reponse] = e.nature === 'echeance' ? [e, avant] : [avant, e];
    if (delai.nature === 'echeance' && reponse.libelle.trim() && g.duree.test(delai.libelle) && !g.rythme.test(delai.libelle))
      conseiller('attentes-qui-se-suivent', etape(e.id), reponse.libelle.trim(), 'repere');
  };

  const visiter = (etapes: readonly Etape[], acteurConnu: boolean, sousProcessus: SousProcessus | null = null): void => {
    longueur(etapes);
    let connu = acteurConnu;
    for (const [rang, e] of etapes.entries()) {
      conseillerLesAttentes(etapes[rang - 1], e);
      // Personne ne travaille à une étape clé : on ne demande pas qui la fait.
      if (e.type !== 'parallele' && e.type !== 'jalon') {
        // Un seul rappel : les étapes suivantes héritent de l'acteur dans le schéma.
        if (!e.acteur.trim() && !connu) conseiller('etape-sans-acteur', etape(e.id));
        connu = true;
      }
      switch (e.type) {
        case 'activite':
          intitule(e.id, e.libelle);
          if (estUnEchange(e) && !e.partenaire?.trim()) conseiller('message-sans-partenaire', etape(e.id), e.executant === 'envoi' ? 'emis' : 'recu', 'repere');
          if (e.executant === 'main' && g.aLEcran.test(e.libelle)) conseiller('main-ou-ecran', etape(e.id), '', 'repere');
          if (e.executant === 'regle' && e.libelle.trim() && !e.notes?.length && !e.documents?.some((d) => d.sens === 'lu')) conseiller('regle-a-situer', etape(e.id), '', 'repere');
          if (e.repetition && !e.repetition.quoi.trim()) conseiller(e.repetition.mode === 'tant-que' ? 'repetition-sans-condition' : 'repetition-sans-objet', etape(e.id));
          if (e.documents?.some((d) => !estUneBase(d) && !d.nom.trim())) conseiller('document-sans-nom', etape(e.id));
          if (e.documents?.some((d) => estUneBase(d) && !d.nom.trim())) conseiller('base-sans-nom', etape(e.id));
          for (const i of e.imprevus ?? []) {
            if (!i.libelle.trim()) conseiller('imprevu-sans-objet', etape(e.id), i.nature);
            conseillerLaRelance(e.id, i);
            conseillerLeMessage(e.id, i);
            conseillerLaCondition(e.id, i);
            if (i.fin !== null && !i.fin.libelle.trim()) conseiller('issue-sans-nom', etape(e.id), i.libelle.trim() || '…');
          }
          break;
        case 'attente':
          if (!e.libelle.trim()) conseiller('attente-sans-objet', etape(e.id));
          if (e.nature === 'condition') {
            if (g.duree.test(e.libelle) || g.calendrier.test(e.libelle)) conseiller('condition-autrement-dite', etape(e.id), 'date', 'repere');
            else if (g.annonce.test(e.libelle)) conseiller('condition-autrement-dite', etape(e.id), 'reponse', 'repere');
          }
          if (e.nature === 'message' && !e.partenaire) conseiller('message-sans-partenaire', etape(e.id), 'recu', 'repere');
          break;
        case 'jalon':
          if (!e.libelle.trim()) conseiller('jalon-sans-nom', etape(e.id));
          else if (g.infinitif?.(premierMot(e.libelle))) conseiller('jalon-ou-travail', etape(e.id), e.libelle.trim(), 'repere');
          break;
        case 'escalade':
          if (!e.libelle.trim()) conseiller('escalade-sans-objet', etape(e.id));
          if (sousProcessus && !(sousProcessus.imprevus ?? []).some((i) => i.nature === 'escalade')) conseiller('escalade-non-rattrapee', etape(e.id));
          break;
        case 'envoi':
          if (!e.libelle.trim()) conseiller('envoi-sans-objet', etape(e.id));
          if (!e.partenaire) conseiller('message-sans-partenaire', etape(e.id), 'emis', 'repere');
          break;
        case 'appel':
          if (e.processusId === null) conseiller('appel-non-choisi', etape(e.id));
          if (e.repetition && !e.repetition.quoi.trim()) conseiller(e.repetition.mode === 'tant-que' ? 'repetition-sans-condition' : 'repetition-sans-objet', etape(e.id));
          for (const i of e.imprevus ?? []) {
            if (!i.libelle.trim()) conseiller('imprevu-sans-objet', etape(e.id), i.nature);
            conseillerLaRelance(e.id, i);
            conseillerLeMessage(e.id, i);
            if (i.fin !== null && !i.fin.libelle.trim()) conseiller('issue-sans-nom', etape(e.id), i.libelle.trim() || '…');
          }
          break;
        case 'decision': {
          const q = e.libelle.trim();
          if (!q) conseiller('decision-sans-question', etape(e.id));
          else if (!q.endsWith('?')) {
            if (g.infinitif?.(premierMot(q)) || g.vagues.includes(premierMot(q))) conseiller('decision-comme-activite', etape(e.id));
            else conseiller('decision-pas-une-question', etape(e.id));
          }
          // Le chemin par défaut peut se passer de réponse : « dans tous les autres cas » en est une.
          const reponses = e.chemins.filter((c) => !c.parDefaut || c.reponse.trim()).map((c) => c.reponse.trim().toLowerCase());
          if (reponses.some((r) => !r)) conseiller('decision-reponse-absente', etape(e.id));
          else if (new Set(reponses).size < reponses.length) conseiller('decision-reponses-identiques', etape(e.id));
          for (const c of e.chemins) if (finNommee(c.fin)?.libelle.trim() === '') conseiller('issue-sans-nom', etape(e.id), c.reponse.trim() || '…');
          conseillerLeDefaut(e.id, e.chemins.map((c) => ({ mot: c.reponse.trim(), parDefaut: c.parDefaut })));
          break;
        }
        case 'course':
          if (e.chemins.some((c) => !c.libelle.trim())) conseiller('course-evenement-sans-nom', etape(e.id));
          if (!e.chemins.some((c) => c.nature === 'echeance')) conseiller('course-sans-delai', etape(e.id), '', 'repere');
          if (e.chemins.some((c) => c.nature === 'message' && !c.partenaire)) conseiller('message-sans-partenaire', etape(e.id), 'recu', 'repere');
          for (const c of e.chemins) if (finNommee(c.fin)?.libelle.trim() === '') conseiller('issue-sans-nom', etape(e.id), c.libelle.trim() || '…');
          break;
        case 'parallele':
          if (e.chemins.some((c) => !c.etapes.length)) conseiller('parallele-chemin-vide', etape(e.id));
          break;
        case 'inclusive':
          if (!e.libelle.trim()) conseiller('decision-sans-question', etape(e.id));
          // Le chemin par défaut n'a pas besoin de condition, et peut être vide : « sinon, rien à faire » est une réponse.
          if (e.chemins.some((c) => !c.parDefaut && !c.condition.trim())) conseiller('inclusive-condition-absente', etape(e.id));
          if (e.chemins.some((c) => !c.parDefaut && !c.etapes.length)) conseiller('inclusive-chemin-vide', etape(e.id));
          if (!conseillerLeDefaut(e.id, e.chemins.map((c) => ({ mot: c.condition.trim(), parDefaut: c.parDefaut }))) && !e.chemins.some((c) => c.parDefaut))
            conseiller('inclusive-sans-defaut', etape(e.id), '', 'repere');
          break;
        case 'sous-processus': {
          const contenu = e.chemins[0]?.etapes ?? [];
          if (!e.libelle.trim()) conseiller('sous-processus-sans-nom', etape(e.id));
          // Déplié, son nom s'écrit sur le cadre, où il a la place ; replié, dans une boîte comme les autres.
          if (e.replie) conseillerLaCoupe(e.id, e.libelle);
          if (e.repetition && !e.repetition.quoi.trim()) conseiller(e.repetition.mode === 'tant-que' ? 'repetition-sans-condition' : 'repetition-sans-objet', etape(e.id));
          if (!contenu.length) conseiller('sous-processus-vide', etape(e.id));
          else if (contenu.length === 1 && cheminsDe(contenu[0] as Etape).length === 0) conseiller('sous-processus-d-une-etape', etape(e.id), '', 'repere');
          for (const i of e.imprevus ?? []) {
            if (i.nature === 'escalade' && !i.etapes.length) conseiller('escalade-sans-geste', etape(e.id));
            // Un échec ou une escalade se passe de nom : ce qui les lance, dans le cadre, le dit déjà. Le reste, non.
            if (i.nature !== 'echec' && i.nature !== 'escalade' && !i.libelle.trim()) conseiller('imprevu-sans-objet', etape(e.id), i.nature);
            conseillerLaRelance(e.id, i);
            conseillerLeMessage(e.id, i);
            conseillerLaCondition(e.id, i);
            if (i.fin !== null && !i.fin.libelle.trim()) conseiller('issue-sans-nom', etape(e.id), i.libelle.trim() || '…');
          }
          break;
        }
        case 'reprise': {
          const q = e.libelle.trim();
          if (!q) conseiller('reprise-sans-controle', etape(e.id));
          else if (!q.endsWith('?')) conseiller('decision-pas-une-question', etape(e.id));
          const reponses = [e.sortie, e.retour, ...autresReponses(e).map((c) => c.reponse)].map((r) => r.trim().toLowerCase());
          if (reponses.some((r) => !r)) conseiller('decision-reponse-absente', etape(e.id));
          else if (new Set(reponses).size < reponses.length) conseiller('decision-reponses-identiques', etape(e.id));
          for (const c of autresReponses(e)) if (finNommee(c.fin)?.libelle.trim() === '') conseiller('issue-sans-nom', etape(e.id), c.reponse.trim() || '…');
          if (!e.chemins[0]?.etapes.length) conseiller('reprise-rien-a-refaire', etape(e.id));
          else if (!e.chemins[1]?.etapes.length) conseiller('reprise-sans-correction', etape(e.id), '', 'repere');
          break;
        }
      }
      // Le contenu d'un sous-processus est dedans ; son escalade, rattrapée sur le bord, est dehors.
      cheminsDe(e).forEach((c, rang) => visiter(c.etapes, connu, e.type === 'sous-processus' && rang === 0 ? e : sousProcessus));
    }
  };
  visiter(processus.etapes, false);

  /** Ce qui peut arriver à tout moment : quoi, ce qu'on fait alors, et si un autre mot le dirait mieux. */
  const conseillerLeMoment = (m: ATOutMoment): void => {
    const { nature, sansInterrompre, partenaire } = m.evenement;
    const contenu = m.chemins[0]?.etapes ?? [];
    if (!m.libelle.trim()) conseiller('moment-sans-objet', etape(m.id));
    if (!contenu.length) conseiller('moment-sans-geste', etape(m.id), sansInterrompre ? 'a-cote' : 'arret');
    if (nature === 'message' && !partenaire) conseiller('message-sans-partenaire', etape(m.id), 'recu', 'repere');
    if (nature === 'condition') {
      if (g.duree.test(m.libelle) || g.calendrier.test(m.libelle)) conseiller('condition-autrement-dite', etape(m.id), 'date-a-tout-moment', 'repere');
      else if (g.annonce.test(m.libelle)) conseiller('condition-autrement-dite', etape(m.id), 'reponse-a-tout-moment', 'repere');
    }
    visiter(contenu, Boolean(m.acteur.trim()) || acteurs(processus).length > 0);
  };
  for (const m of processus.aToutMoment ?? []) conseillerLeMoment(m);

  // Une fin qui arrête tout n'a d'effet que si autre chose peut encore tourner quand on y arrive.
  const finsSansEffet = arretsSansEffet(processus);
  for (const id of finsSansEffet.etapes) conseiller('arret-sans-effet', etape(id), '', 'repere');
  if (finsSansEffet.resultat) conseiller('arret-sans-effet', cadre('resultat'), '', 'repere');

  // Les notes, sur toute étape : vides, ou qui décrivent un choix en toutes lettres.
  parcourir(toutesLesEtapes(processus), (e) => {
    const notes = e.notes ?? [];
    if (notes.some((n) => !n.texte.trim())) conseiller('note-vide', etape(e.id));
    if (notes.some((n) => g.condition.test(n.texte))) conseiller('note-qui-decide', etape(e.id), '', 'repere');
  });

  // Une base se met à jour autant de fois qu'il le faut ; un même document produit deux fois étonne : le conseil porte sur la seconde activité, celle qui le refait.
  const produits: string[] = [];
  parcourir(toutesLesEtapes(processus), (e) => {
    if (e.type !== 'activite') return;
    for (const d of e.documents ?? []) {
      if (estUneBase(d) || d.sens !== 'produit' || !d.nom.trim()) continue;
      if (produits.some((nom) => memeDocument(nom, d.nom))) conseiller('document-produit-deux-fois', etape(e.id), d.nom.trim(), 'repere');
      else produits.push(d.nom);
    }
  });

  // Passages de relais : une flèche qui arrive sur un travail porté par un autre acteur que celui d'où elle part.
  const noeuds = new Map(graphe.noeuds.map((n) => [n.id, n]));
  const travail = new Set(['activite', 'activite-ecran', 'activite-manuelle', 'activite-logicielle', 'activite-reglee', 'activite-envoi', 'activite-reception', 'appel', 'attente-echeance', 'attente-message', 'attente-condition']);
  const relais = graphe.arcs.filter((a) => {
    const [de, vers] = [noeuds.get(a.de), noeuds.get(a.vers)];
    return de && vers && !estUnDebut(de.genre) && travail.has(vers.genre) && de.acteur.trim() && vers.acteur.trim() && de.acteur !== vers.acteur;
  }).length;
  if (relais >= RELAIS) conseiller('passages-de-relais', { sorte: 'processus' }, String(relais), 'repere');

  // Justesse (S15) : un cas réel rejoué sur le récit actuel, et ce qu'il a montré.
  let nombre = 0;
  parcourir(toutesLesEtapes(processus), () => nombre++);
  const aJour = processus.rejeux.filter((r) => rejeuAJour(processus, r));
  const dernier = processus.rejeux.at(-1);
  if (!processus.rejeux.length) {
    if (nombre >= ETAPES_AVANT_REJEU) conseiller('aucun-cas-rejoue', { sorte: 'processus' }, '', 'repere');
  } else if (!aJour.length && dernier) conseiller('rejeu-a-refaire', { sorte: 'processus' }, dernier.cas, 'repere');
  const ecart = aJour.at(-1);
  if (ecart?.verdict === 'ecart') conseiller('ecart-constate', { sorte: 'processus' }, ecart.cas);

  return sortie;
};

/* ---------- Les conseils écartés ---------- */

/** Un conseil à dire. `motifPasse` : on l'avait écarté pour cette raison, mais ce qu'il visait a changé depuis. */
export type ConseilADire = Conseil & { readonly motifPasse?: string };

export interface ConseilsTries {
  readonly aDire: readonly ConseilADire[];
  /** Ceux qui s'appliqueraient si la personne ne les avait pas écartés : on peut les relire, et les rétablir. */
  readonly ecartes: readonly { readonly conseil: Conseil; readonly motif: string; readonly date: string }[];
}

/**
 * Sépare les conseils du coach de ceux que la personne a écartés. Le coach, lui, ne change pas d'avis : il dit toujours
 * la même chose du même récit, et c'est ici qu'on regarde ce qui a été écarté, et si cela vaut encore.
 */
export const trierLesConseils = (processus: Processus, conseils: readonly Conseil[]): ConseilsTries => {
  const aDire: ConseilADire[] = [];
  const ecartes: { conseil: Conseil; motif: string; date: string }[] = [];
  for (const conseil of conseils) {
    const ecart = processus.conseilsEcartes?.find((e) => estLEcartDe(e, conseil));
    if (!ecart) aDire.push(conseil);
    else if (ecartAJour(processus, ecart)) ecartes.push({ conseil, motif: ecart.motif, date: ecart.date });
    else aDire.push({ ...conseil, motifPasse: ecart.motif });
  }
  return { aDire, ecartes };
};
