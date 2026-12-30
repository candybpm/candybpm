import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  acteurs,
  renommer,
  type EndroitDuNom,
  partenaires,
  nomsDeBases,
  nomsDeDocuments,
  creerBase,
  creerDocument,
  creerNote,
  ajouterNote,
  reformulerNote,
  retirerNote,
  ajouterDocument,
  reformulerDocument,
  retirerDocument,
  definirPartenaire,
  ajouterChemin,
  ajouterProcessus,
  choisirProcessusAppele,
  changerDeGeste,
  changerDeMot,
  creerParGeste,
  creerImprevu,
  ajouterATOutMoment,
  ajouterImprevu,
  creerProcessus,
  definirCadre,
  definirNatureDuDeclencheur,
  definirNatureDuResultat,
  deplacerEtape,
  insererEtape,
  reformulerChemin,
  reformulerEtape,
  retirerChemin,
  retirerEtape,
  retirerRejeu,
  ecarterConseil,
  retablirConseil,
  empreinte,
  garderRejeu,
  reussite,
  supprimerProcessus,
  appelesManquants,
  comparerAuFichier,
  deciderEcriture,
  nomDansLeDossier,
  separerLesVersions,
  texteDuFichier,
  lireFichier,
  ouvrirFichier,
  versFichier,
  definirAvancement,
  memeContenu,
  signer,
  type FichierDeProcessus,
  type Ouverture,
  verifierBonneFormation,
  ajouterDesProcessus,
  type Atelier as AtelierDuDomaine,
  type Etape,
  creerATOutMoment,
  type GenerateurId,
  type Id,
  type Processus,
  servicesDesAutres,
} from '@atelier/domaine';
import {
  appelPorteur,
  coacher,
  commencer,
  disposer,
  franchir,
  projeterEnGrapheDeFlux,
  raconterLeDebut,
  raconterLePas,
  situer,
  voisinage,
  trierLesConseils,
  type Conseil as ConseilDuCoach,
  type ConseilADire,
  porteLaCle,
  legende,
  type CleDeLegende,
  type Marquage,
  jetonsSurLesFleches,
  type Noeud,
  type Pas,
  intitulerLePas,
  importerBpmn,
  ouvreUnCadre,
  type ImportBpmn,
  type Remarque,
} from '@atelier/projections';

/** Dix mégaoctets : un fichier de processus en fait quelques dizaines de kilooctets. */
const TAILLE_MAX_D_UN_FICHIER = 10 * 1024 * 1024;
import { basculerEnBeaute, changerDeProcessusEnBeaute } from './composants/bascules';
import { Conseil } from './composants/Conseil';
import { Deroulement } from './composants/Deroulement';
import { Entree, MenuDEnTete, Rubrique } from './composants/MenuDEnTete';
import { Exporter, nomDeFichier, type SortiesEnPlus, type Telecharger } from './composants/Exporter';
import { Version } from './composants/Version';
import { BORDE_PETIT, DISCRET_PETIT, EN_TETE, PLEIN } from './composants/boutons';
import { Cadre } from './composants/Cadre';
import type { ServicesEnPlus } from './composants/ChampDuService';
import { Lecture } from './composants/Lecture';
import { Recit, type Gestes } from './composants/Recit';
import { CadreDuSchema, OUTIL } from './composants/CadreDuSchema';
import { colonnes, Poignee } from './composants/Poignee';
import { Schema } from './composants/Schema';
import { Voisinage } from './composants/Voisinage';
import { ConseilsEcartes } from './composants/ConseilsEcartes';
import { Rejeux } from './composants/Rejeux';
import { Confirmer } from './composants/Confirmer';
import { Planche } from './composants/Planche';
import { Renommer } from './composants/Renommer';
import { Suivi } from './composants/Suivi';
import { Icone } from './composants/Icone';
import { ChoixDuProcessus } from './composants/ChoixDuProcessus';
import { Fichier } from './composants/Fichier';
import { Guide } from './composants/Guide';
import { relever, type EtapeDuGuide, type MemoireDuGuide } from './etat/guide';
import { atelierDExemple, traduireLExemple } from './exemple';
import { schemaEnSvg } from './composants/schemaEnSvg';
import { teintesDuProcessus } from './composants/teintes';
import type { MoyensDeLAvis } from './adaptateurs/avis';
import { DonnerUnAvis } from './composants/DonnerUnAvis';
import type { PleinEcran } from './adaptateurs/plein-ecran';
import { RefusDuDossier, type AccesAuxDossiers, type DossierPartage, type DossierRetenu } from './adaptateurs/dossier-partage';
import { etatInitial, reduire, retoucher, surLAtelier, surLeProcessusOuvert, type Action } from './etat/etat';
import { direConstat, direRefus, direRemarque } from './textes/dire';
import { FournisseurDeTextes, TEXTES, type Langue } from './textes/langue';

export interface Apparence {
  readonly langue: Langue;
  readonly theme: 'jour' | 'nuit';
  readonly recitADroite: boolean;
  /** La largeur du récit, en pixels, si la personne l'a réglée. */
  readonly largeurDuRecit?: number;
}

/** Les champs où Entrée ne fait pas passer au suivant : cases, boutons, réglages. */
const CASES: ReadonlySet<string> = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range', 'hidden']);
/** Le déclencheur et le résultat ouvrent et ferment le fil du récit : leurs conseils s'y disent. */
const BORNES: ReadonlySet<string> = new Set(['declencheur', 'resultat']);

/**
 * Choisir une étape au clavier la déplie et replie la précédente : le champ qui vient de prendre le focus peut glisser
 * hors de la vue. On l'y ramène aussitôt, sans animation, que la touche suivante interromprait. Rend vrai s'il l'a fallu.
 */
const ramenerLeFocus = (): boolean => {
  const focus = document.activeElement;
  if (!(focus instanceof HTMLElement) || !focus.closest('.fil')) return false;
  const { top, bottom } = focus.getBoundingClientRect();
  const entete = document.querySelector('.entete-collante')?.getBoundingClientRect().bottom ?? 0;
  if (top >= entete && bottom <= window.innerHeight) return false;
  focus.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return true;
};

/** Montre un élément s'il est caché par le défilement, sans bouger s'il est déjà visible. */
const montrer = (selecteur: string): void => {
  const element = document.querySelector(selecteur);
  element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
};

/** Un fichier BPMN qui vient d'entrer dans l'atelier. */
export interface ImportFait {
  readonly texte: string;
  readonly fichier: string;
  readonly lu: Extract<ImportBpmn, { ok: true }>;
  readonly langue: Langue;
}

/** Ce qu'une page bâtie sur l'atelier voit de lui, et ce qu'elle peut lui demander. */
export interface DansLAtelier {
  readonly atelier: AtelierDuDomaine;
  /** Le processus à l'écran ; `null` : aucun. */
  readonly ouvert: Id | null;
  readonly langue: Langue;
  /** Ouvre un processus à la place de celui qui l'est. */
  readonly ouvrir: (id: Id) => void;
  /** Renomme aux seuls endroits désignés ; le geste s'annule comme un autre. */
  readonly renommer: (ancien: string, nouveau: string, endroits: readonly EndroitDuNom[]) => void;
  /** Retire un processus de cet atelier seulement, sans toucher au dossier ; le geste s'annule comme un autre. */
  readonly retirer: (id: Id) => void;
  /** Relit le dossier partagé, en le rouvrant s'il le faut. */
  readonly relireLeDossier: () => void;
}

/** Le processus à créer, tel qu'une page bâtie sur l'atelier le demande avant qu'il existe. */
export interface CreationDuProcessus {
  readonly langue: Langue;
  readonly atelier: AtelierDuDomaine;
  /** Le service du processus à l'écran, d'où l'on part souvent ; vide s'il n'en a pas. */
  readonly service: string;
  /** Crée le processus et l'ouvre. Dans un dossier tenu en continu, il y entre aussi. */
  readonly creer: (cadre: { readonly nom: string; readonly service: string }) => Id;
  readonly fermer: () => void;
}

export interface Props {
  readonly depart: AtelierDuDomaine;
  readonly ouvert: Id | null;
  readonly gen: GenerateurId;
  /** Garde l'atelier pour la prochaine visite ; rend faux quand ce n'est pas possible. */
  readonly garder?: (atelier: AtelierDuDomaine) => boolean;
  readonly apparence: Apparence;
  readonly garderApparence?: (apparence: Apparence) => void;
  /** Remet un fichier exporté à la personne ; sans lui, l'export n'est pas proposé. */
  readonly telecharger?: Telecharger;
  /** Des entrées de plus à l'export, dans « Ce processus », pour une page bâtie sur l'atelier. */
  readonly sortiesEnPlus?: SortiesEnPlus;
  /** Ce qu'une page bâtie sur l'atelier ajoute à côté du choix du processus ; l'atelier seul n'y met rien. */
  readonly aCoteDuChoix?: (dans: DansLAtelier) => ReactNode;
  /** De même, après le menu « Ce processus » : ce qui se dit de lui, et ce qu'on fait à plusieurs. */
  readonly apresCeProcessus?: (dans: DansLAtelier) => ReactNode;
  /** Des entrées en tête du menu « Ce processus », puis en tête du menu au bout de la barre. */
  readonly entreesDuProcessus?: (dans: DansLAtelier) => ReactNode;
  readonly entreesDuMenu?: (dans: DansLAtelier) => ReactNode;
  /**
   * Pour une page bâtie sur l'atelier : ce qu'elle dit des étapes, avant la première ; d'une étape, sous elle dans le
   * récit ; et au coin de son symbole dans le schéma (du SVG, dont l'origine est ce coin). Rien n'en entre dans le récit,
   * ni dans ce qu'on exporte.
   */
  readonly avantLesEtapes?: (dans: DansLAtelier) => ReactNode;
  readonly sousLEtape?: (dans: DansLAtelier, etape: Id) => ReactNode;
  readonly auCoinDuSymbole?: (dans: DansLAtelier, etape: Id) => ReactNode;
  /** Pour une page bâtie sur l'atelier : ce qu'elle demande à « Nouveau », avant de créer ; sans lui, le processus naît vide. */
  readonly aLaCreation?: (creation: CreationDuProcessus) => ReactNode;
  /** Des services à proposer en plus de ceux des récits, pour une page bâtie sur l'atelier ; demandés à chaque entrée dans le champ. */
  readonly servicesEnPlus?: (langue: Langue) => ServicesEnPlus;
  /**
   * Pour une page bâtie sur l'atelier : elle apprend ce qui entre, et dit elle-même ce que deviennent les réglages
   * d'exécution du fichier. `null` : elle n'en fait rien, et l'atelier dit qu'il ne les garde pas.
   */
  readonly aLImport?: (fait: ImportFait) => readonly string[] | null;
  /** Le jour qu'il est, AAAA-MM-JJ, pour dater un cas réel rejoué ; sans lui, le rejeu n'est pas daté. */
  readonly aujourdhui?: () => string;
  /** L'instant qu'il est, AAAA-MM-JJTHH:MM ; sans lui, les enregistrements ne sont pas signés. */
  readonly maintenant?: () => string;
  /** Le nom dont la personne signe, retenu d'une visite à l'autre. */
  readonly signataire?: string;
  readonly garderSignataire?: (nom: string) => void;
  /** Le plein écran du navigateur ; sans lui, le bouton n'est pas proposé. */
  readonly pleinEcran?: PleinEcran;
  /** De quoi préparer un avis par mail ; sans lui, l'entrée n'est pas proposée. */
  readonly moyensDeLAvis?: MoyensDeLAvis;
  /** Le dossier partagé où enregistrer les processus ; sans lui, enregistrer télécharge un fichier. */
  readonly dossiers?: AccesAuxDossiers | null;
  /** Ce que le guide retient d'une visite à l'autre ; sans lui, le guide n'est pas proposé. */
  readonly guide?: MemoireDuGuide;
}

/** Le dossier partagé branché : ce qu'on y a lu ou écrit, fichier par fichier, pour ne rien y écraser. */
interface Branchement {
  readonly acces: DossierPartage;
  /** Le texte connu de chaque fichier, tel qu'on l'a lu ou écrit. */
  readonly connus: Readonly<Record<string, string>>;
  /** Le fichier de chaque processus : un processus renommé garde le sien. */
  readonly parId: Readonly<Record<Id, string>>;
}

/** Deux versions d'un processus se sont croisées : la nôtre et celle qu'un collègue a enregistrée. */
interface Croisement {
  readonly id: Id;
  readonly fichier: FichierDeProcessus;
  /** Le fichier du dossier et son texte : les connaître, c'est avoir tranché. */
  readonly nom: string;
  readonly texte: string;
}

/** Le texte d'un fichier du dossier, relu comme un fichier de processus ; `null` s'il ne l'est pas. */
/** Le logo candyBPM, s'il a été construit dans la page ; sinon le nom s'écrit en texte. */
const LOGO = typeof __LOGO__ === 'undefined' ? null : __LOGO__;

/** Le temps d'une pause dans la frappe, puis celui de laisser revenir un dossier qui ne répond pas. */
const APRES_LA_FRAPPE = 1500;
const APRES_UN_ECHEC = 5000;
const OUVERTURE = '';

/** Le récit a-t-il changé depuis ce texte, qui l'a enregistré ou qui a été lu ? Comparé à chaque frappe : le résultat se garde. */
const compares = new WeakMap<Processus, { readonly avec: string | undefined; readonly change: boolean }>();
const changeDepuis = (enregistre: string | undefined, p: Processus): boolean => {
  const deja = compares.get(p);
  if (deja && deja.avec === enregistre) return deja.change;
  const change = enregistre === undefined || (enregistre !== JSON.stringify(p) && !memeContenu(JSON.parse(enregistre) as Processus, p));
  compares.set(p, { avec: enregistre, change });
  return change;
};

const relireTexte = (texte: string): FichierDeProcessus | null => {
  try {
    const lu = lireFichier(JSON.parse(texte));
    return lu.ok ? lu.fichier : null;
  } catch {
    return null;
  }
};

/** L'étape du récit qu'un nœud du schéma représente. */
const etapeDuNoeud = (noeud: Noeud | undefined): Id | null =>
  noeud && (noeud.origine.sorte === 'etape' || noeud.origine.sorte === 'chemin') ? noeud.origine.etapeId : null;

/**
 * Les mots des boutons de l'en-tête, qui tient sur une ligne dès 1280 px. La barre a un budget (budget-de-choix.test.tsx) :
 * ce qui ne sert pas à chaque instant va dans « Ce processus » ou dans « Menu ». Sans mot, l'icône garde le nom du bouton pour qui ne la voit pas.
 */
const MOT = 'hidden min-[1200px]:inline';
const NOM_DU_DOSSIER = 'hidden max-w-[11rem] truncate min-[2200px]:inline-block';

const Bouton = ({ children, ...reste }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    {...reste}
    className={EN_TETE}
  >
    {children}
  </button>
);

export const Atelier = ({ depart, ouvert, gen, garder, apparence: apparenceDeDepart, garderApparence, telecharger, sortiesEnPlus, aCoteDuChoix, apresCeProcessus, entreesDuProcessus, entreesDuMenu, avantLesEtapes, sousLEtape, auCoinDuSymbole, aLaCreation, servicesEnPlus, aLImport, aujourdhui = () => '', maintenant, signataire = '', garderSignataire, pleinEcran, moyensDeLAvis, dossiers = null, guide }: Props) => {
  const enContinu = dossiers?.enContinu !== undefined;
  const [apparence, changerApparence] = useState(apparenceDeDepart);
  const t = TEXTES[apparence.langue];
  const basculer = (change: Partial<Apparence>) => changerApparence((a) => ({ ...a, ...change }));
  useEffect(() => {
    document.documentElement.dataset.theme = apparence.theme;
    document.documentElement.lang = apparence.langue;
    garderApparence?.(apparence);
  }, [apparence, garderApparence]);
  const [etat, envoyerTelQuel] = useReducer(reduire, { ...etatInitial(depart), ouvert: ouvert ?? etatInitial(depart).ouvert });
  const apresUnGeste = dossiers?.enContinu?.apresUnGeste;
  const envoyer = useCallback((action: Action) => envoyerTelQuel(action.type === 'geste' && apresUnGeste ? { ...action, geste: retoucher(action.geste, apresUnGeste) } : action), [apresUnGeste]);
  const [choisi, choisirSeul] = useState<string | null>(null);
  // Le symbole choisi dans la légende ; choisir un élément précis le fait oublier.
  const [genreMontre, montrerGenre] = useState<CleDeLegende | null>(null);
  // La légende se replie d'elle-même quand on revient au schéma, sauf si on l'a épinglée.
  const [legendeOuverte, ouvrirLegende] = useState(false);
  const [legendeEpinglee, epinglerLegende] = useState(false);
  const choisir = (id: string | null) => {
    choisirSeul(id);
    if (id !== null) montrerGenre(null);
    if (!legendeEpinglee) ouvrirLegende(false);
  };
  const [nouvelle, marquerNouvelle] = useState<Id | null>(null);
  // L'acteur survolé dans l'en-tête du récit : ses étapes ressortent, et son couloir dans le schéma.
  const [acteurMontre, montrerActeur] = useState<string | null>(null);
  const processus = etat.ouvert === null ? undefined : etat.atelier.processus[etat.ouvert];

  // Un travail qui ne se garde plus doit se voir tout de suite, pas à la prochaine visite.
  const [nonGarde, constaterNonGarde] = useState(false);
  useEffect(() => {
    if (garder) constaterNonGarde(!garder(etat.atelier));
  }, [etat.atelier, garder]);
  // Entrée valide un champ et passe au suivant, comme Tab. Un champ de formulaire garde son Entrée : elle l'envoie.
  useEffect(() => {
    const entree = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const champ = e.target;
      // Un texte qui passe à la ligne (l'action d'une étape) se valide de même : il n'a pas de retour forcé.
      if (!(champ instanceof HTMLInputElement || champ instanceof HTMLTextAreaElement) || champ.form || CASES.has(champ.type)) return;
      const champs = [...document.querySelectorAll<HTMLElement>('input, select, textarea')].filter(
        (el) => el === champ || (!(el as HTMLInputElement).disabled && el.tabIndex >= 0 && !CASES.has((el as HTMLInputElement).type) && !el.closest('[hidden], [inert]')),
      );
      const suivant = champs[champs.indexOf(champ) + 1];
      // Une liste de suggestions (les acteurs connus) prend d'abord l'Entrée pour la suggestion choisie.
      const aller = () => (suivant ? suivant.focus() : champ.blur());
      if (champ instanceof HTMLInputElement && champ.list) requestAnimationFrame(aller);
      else {
        e.preventDefault();
        aller();
      }
    };
    document.addEventListener('keydown', entree);
    return () => document.removeEventListener('keydown', entree);
  }, []);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      e.preventDefault();
      envoyer({ type: e.shiftKey ? 'retablir' : 'annuler' });
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, []);

  const graphe = useMemo(() => (processus ? projeterEnGrapheDeFlux(processus) : null), [processus]);
  // Un déroulement vaut pour le récit exact qu'il joue : toute modification le termine.
  // Un déroulement peut suivre un cas réel : on en garde le nom et les pas franchis, pour le rejeu.
  const [deroule, changerDeroule] = useState<{
    pour: Processus;
    marquage: Marquage;
    journal: readonly string[];
    cas: string;
    parcours: readonly string[];
    /** Le rejeu de ce parcours vient d'être gardé, et comment. */
    garde: 'conforme' | 'ecart' | null;
  } | null>(null);
  // Garder un rejeu change le processus, pas son récit : le déroulement continue tant que le récit est le même.
  const enCours =
    deroule && processus && (deroule.pour === processus || (deroule.pour.id === processus.id && empreinte(deroule.pour) === empreinte(processus)))
      ? deroule
      : null;
  const disposition = useMemo(() => (graphe ? disposer(graphe) : null), [graphe]);
  const constats = useMemo(() => (processus ? verifierBonneFormation(processus).map((c) => direConstat(t, c, processus)) : []), [processus, t]);
  const { aDire: conseils, ecartes: conseilsEcartes } = useMemo(
    () => (processus && graphe ? trierLesConseils(processus, coacher(processus, graphe, apparence.langue)) : { aDire: [], ecartes: [] }),
    [processus, graphe, apparence.langue],
  );
  const conseilsParEtape = useMemo(() => {
    const par = new Map<Id, ConseilADire[]>();
    for (const c of conseils) if (c.cible.sorte === 'etape') par.set(c.cible.etapeId, [...(par.get(c.cible.etapeId) ?? []), c]);
    return par;
  }, [conseils]);
  const nomsAppeles = useMemo(() => {
    const noms = new Map<string, string>();
    for (const n of graphe?.noeuds ?? []) {
      // L'erreur posée sur le bord d'un appel dit, elle aussi, le nom du processus appelé.
      const appel = n.genre === 'appel' ? n : graphe ? appelPorteur(graphe, n) : undefined;
      if (appel?.processusId) noms.set(n.id, etat.atelier.processus[appel.processusId]?.nom.trim() || t.sansNom);
    }
    return noms;
  }, [graphe, etat.atelier, t]);

  const surProcessus = (change: Parameters<typeof surLeProcessusOuvert>[0], cle?: string) =>
    envoyer({ type: 'geste', geste: surLeProcessusOuvert(change), ...(cle ? { cle } : {}) });

  const gestes: Gestes = {
    inserer: (conteneur, rang, geste, acteur, dedans, mot) => {
      const etape = creerParGeste(geste, gen, acteur, dedans, mot);
      surProcessus((p) => insererEtape(p, conteneur, rang, etape));
      marquerNouvelle(etape.id);
      choisir(etape.id);
    },
    changerDeGeste: (id, geste, acteur, dedans) => {
      if (!processus) return;
      const neuve = creerParGeste(geste, gen, acteur, dedans);
      const change = changerDeGeste(processus, id, neuve);
      if (!change.ok) return;
      surProcessus((p) => {
        const r = changerDeGeste(p, id, neuve);
        return r.ok ? reussite(r.valeur.processus) : r;
      });
      marquerNouvelle(change.valeur.etapeId);
      choisir(change.valeur.etapeId);
    },
    changerDeMot: (id, mot, acteur) => {
      surProcessus((p) => changerDeMot(p, id, mot, gen, acteur));
      // L'étape n'est plus neuve : redessinée, elle ne doit pas prendre le focus à qui choisit encore au clavier.
      marquerNouvelle(null);
    },
    retirer: (id) => {
      surProcessus((p) => retirerEtape(p, id));
      choisir(null);
    },
    deplacer: (id, sens) => surProcessus((p) => deplacerEtape(p, id, sens)),
    // Replier ou déplier est un geste à part entière : chacun s'annule seul, sans se fondre avec le précédent.
    reformuler: (id, mots) => surProcessus((p) => reformulerEtape(p, id, mots), 'replie' in mots ? undefined : `etape:${id}:${Object.keys(mots).join()}`),
    ajouterChemin: (id) => surProcessus((p) => ajouterChemin(p, id, gen)),
    retirerChemin: (id) => surProcessus((p) => retirerChemin(p, id)),
    reformulerChemin: (id, mots) =>
      surProcessus((p) => reformulerChemin(p, id, mots), 'reponse' in mots || 'condition' in mots || 'libelle' in mots || 'partenaire' in mots ? `chemin:${id}:${Object.keys(mots).join()}` : undefined),
    ajouterDocument: (etapeId, sens) => {
      const doc = creerDocument(gen, sens);
      surProcessus((p) => ajouterDocument(p, etapeId, doc));
      marquerNouvelle(doc.id);
    },
    ajouterBase: (etapeId, sens) => {
      const base = creerBase(gen, sens);
      surProcessus((p) => ajouterDocument(p, etapeId, base));
      marquerNouvelle(base.id);
    },
    reformulerDocument: (id, mots) => surProcessus((p) => reformulerDocument(p, id, mots), 'nom' in mots ? `document:${id}:nom` : undefined),
    retirerDocument: (id) => surProcessus((p) => retirerDocument(p, id)),
    ajouterNote: (etapeId) => {
      const note = creerNote(gen);
      surProcessus((p) => ajouterNote(p, etapeId, note));
      marquerNouvelle(note.id);
    },
    reformulerNote: (id, texte) => surProcessus((p) => reformulerNote(p, id, texte), `note:${id}`),
    retirerNote: (id) => surProcessus((p) => retirerNote(p, id)),
    ajouterImprevu: (etapeId, nature) => {
      const imprevu = creerImprevu(gen, nature);
      surProcessus((p) => ajouterImprevu(p, etapeId, imprevu));
      marquerNouvelle(imprevu.id);
    },
    ajouterATOutMoment: (acteur) => {
      const moment = creerATOutMoment(gen, acteur);
      surProcessus((p) => ajouterATOutMoment(p, moment));
      marquerNouvelle(moment.id);
      choisir(moment.id);
    },
    repeter: (etapeId, repetition) => {
      // La frappe dans « pour chaque … » s'annule d'un coup ; ajouter, changer de mode ou retirer s'annulent chacun à part.
      surProcessus((p) => reformulerEtape(p, etapeId, { repetition }), repetition?.quoi ? `etape:${etapeId}:repetition:${repetition.mode}` : undefined);
      if (repetition && !repetition.quoi) marquerNouvelle(`${etapeId}:pour-chaque`);
    },
    choisirAppel: (etapeId, cibleId) =>
      envoyer({
        type: 'geste',
        geste: surLAtelier((atelier, o) => {
          const r = o === null ? choisirProcessusAppele(atelier, '', etapeId, cibleId) : choisirProcessusAppele(atelier, o, etapeId, cibleId);
          return r.ok ? reussite({ atelier: r.valeur, ouvert: o }) : r;
        }),
      }),
  };

  // Les exemples ne naissent qu'au premier lancement : ce geste ajoute ceux du jour à côté des processus de la personne,
  // sans rien remplacer. Un exemple qui porterait le nom d'un processus existant est marqué, pour ne pas les confondre.
  const ajouterLesExemples = () => {
    const { atelier: exemples, ouvert: premier } = atelierDExemple(gen, apparence.langue);
    const noms = new Set(Object.values(etat.atelier.processus).map((p) => p.nom.trim()));
    const marques = Object.values(exemples.processus).filter((p) => noms.has(p.nom.trim())).length;
    envoyer({
      type: 'geste',
      geste: surLAtelier((atelier) => {
        let suite = atelier;
        for (const p of Object.values(exemples.processus)) {
          const r = ajouterProcessus(suite, noms.has(p.nom.trim()) ? { ...p, nom: t.exemples.marque(p.nom) } : p);
          if (!r.ok) return r;
          suite = r.valeur;
        }
        return reussite({ atelier: suite, ouvert: premier });
      }),
    });
    choisir(null);
    donnerAvis(t.exemples.ajoutes(Object.keys(exemples.processus).length, marques));
  };

  // Renommer partout : la fenêtre montre chaque endroit, la personne coche et valide ; le tout s'annule d'un coup.
  const [aRenommer, ouvrirLeRenommage] = useState<string | null>(null);
  const [plancheOuverte, montrerLaPlanche] = useState(false);
  const ouvrirLaPlanche = useCallback(() => montrerLaPlanche(true), []);
  const fermerLaPlanche = useCallback(() => montrerLaPlanche(false), []);
  const fermerLeRenommage = useCallback(() => ouvrirLeRenommage(null), []);
  const renommerPartout = (ancien: string, nouveau: string, endroits: readonly EndroitDuNom[]) => {
    envoyer({
      type: 'geste',
      geste: surLAtelier((atelier, o) => {
        const r = renommer(atelier, ancien, nouveau, endroits);
        return r.ok ? reussite({ atelier: r.valeur, ouvert: o }) : r;
      }),
    });
    fermerLeRenommage();
    montrerActeur(null);
    const touches = [...new Set(endroits.map((e) => e.processusId))];
    const fait = t.renommer.fait(t.cite(ancien), t.cite(nouveau), touches.map((id) => t.cite(etat.atelier.processus[id]?.nom.trim() || t.sansNom)).join(', '));
    // « Enregistrer » n'écrit que le processus ouvert : les autres ne doivent pas s'oublier.
    donnerAvis(touches.length > 1 && !enContinu && (telecharger || branche || retenu) ? `${fait} ${t.renommer.aEnregistrer}` : fait);
  };

  const [creationOuverte, ouvrirLaCreation] = useState(false);
  const demanderUnProcessus = () => (aLaCreation ? ouvrirLaCreation(true) : void nouveauProcessus());
  const nouveauProcessus = (cadre?: { readonly nom: string; readonly service: string }) => {
    const p = { ...creerProcessus(gen, cadre?.service ?? processus?.service ?? ''), ...(cadre ? { nom: cadre.nom } : {}) };
    if (cadre) mettreEnCommun(p.id);
    envoyer({
      type: 'geste',
      geste: surLAtelier((atelier) => {
        const r = ajouterProcessus(atelier, p);
        return r.ok ? reussite({ atelier: r.valeur, ouvert: p.id }) : r;
      }),
    });
    choisir(null);
    return p.id;
  };

  // Les fichiers : ce qu'on a enregistré ou ouvert pendant la visite, pour dire si le processus a changé depuis.
  const [enregistres, noterEnregistre] = useState<Readonly<Record<Id, string>>>({});
  const [avis, donnerAvis] = useState<string | null>(null);
  const [aTrancher, trancher] = useState<FichierDeProcessus | null>(null);
  /** Le rapport d'un import BPMN : ce qui est entré, et ce qui a été approché ou laissé de côté. */
  const [rapport, montrerLeRapport] = useState<{ readonly titre: string; readonly lignes: readonly string[]; readonly ouvert: boolean } | null>(null);
  const [monNom, nommer] = useState(dossiers?.enContinu?.signataire ?? signataire);
  // Sans accès aux dossiers (Safari, Firefox, Brave), « Enregistrer » télécharge : on le dit une fois par visite.
  const [prevenuSansDossier, prevenirSansDossier] = useState(false);
  /** Ce que cette personne a enregistré sans dire son nom, pendant la visite. */
  const sansNom = useRef(new Set<Id>());
  const signerAvantDEcrire = (atelier: AtelierDuDomaine, id: Id, connu: Processus | null): AtelierDuDomaine => {
    const p = atelier.processus[id];
    if (!p || !maintenant) return atelier;
    // Enregistré sans nom, puis enregistré de nouveau avec : le récit n'a pas changé, et pourtant c'est bien à signer.
    const resigner = monNom.trim() !== '' && sansNom.current.has(id);
    const inchange = connu !== null && memeContenu(connu, p);
    if (monNom.trim()) sansNom.current.delete(id);
    else if (!inchange) sansNom.current.add(id);
    return { ...atelier, processus: { ...atelier.processus, [id]: signer(p, resigner ? null : connu, monNom, maintenant()) } };
  };
  /** Ce qui suit un enregistrement réussi : l'écran porte la signature écrite dans le fichier. */
  const noterLaSignature = ({ id, modification }: Processus) => {
    envoyer({ type: 'signer', id, modification });
    if (!enContinu) donnerAvis(maintenant && modification?.par === '' && !monNom.trim() ? t.suivi.sansSignataire : null);
  };
  const enregistrer = () => {
    if (branche) return void enregistrerDansLeDossier(branche);
    // Un dossier est retenu mais pas encore rouvert : on l'écrit là, pas dans un téléchargement. Le navigateur
    // redemande la permission ; refusée, rien ne part ailleurs en silence.
    if (retenu) return void enregistrerApresRelecture(retenu);
    if (!processus || !telecharger) return;
    const avant = enregistres[processus.id];
    const connu = avant === undefined ? null : (JSON.parse(avant) as Processus);
    const fichier = versFichier(signerAvantDEcrire(etat.atelier, processus.id, connu), processus.id);
    if (!fichier) return;
    telecharger(nomDeFichier(processus.nom, 'processus.json'), `${JSON.stringify(fichier, null, 2)}\n`, 'application/json');
    noterEnregistre((e) => ({ ...e, [fichier.processus.id]: JSON.stringify(fichier.processus) }));
    noterLaSignature(fichier.processus);
    if (!dossiers && !prevenuSansDossier) {
      prevenirSansDossier(true);
      const sansNom = maintenant && fichier.processus.modification?.par === '' && !monNom.trim() ? t.suivi.sansSignataire : '';
      donnerAvis([t.fichier.sansDossier, sansNom].filter(Boolean).join(' '));
    }
  };
  const entrer = (fichier: FichierDeProcessus, comment: Ouverture) => {
    trancher(null);
    const r = ouvrirFichier(etat.atelier, fichier, comment, gen);
    if (!r.ok) {
      const nom = t.cite(fichier.processus.nom.trim() || t.sansNom);
      donnerAvis(
        r.refus.motif === 'appel-circulaire'
          ? t.fichier.boucle(nom, t.cite(etat.atelier.processus[r.refus.cibleId]?.nom.trim() || t.sansNom))
          : t.refus.autre,
      );
      return;
    }
    const { atelier, processusId } = r.valeur;
    envoyer({ type: 'geste', geste: () => reussite({ atelier, ouvert: processusId }) });
    choisir(null);
    if (comment !== 'copie') noterEnregistre((e) => ({ ...e, [processusId]: JSON.stringify(fichier.processus) }));
    const manquants = appelesManquants(etat.atelier, fichier);
    donnerAvis(manquants.length ? t.fichier.manquants(manquants.map((m) => t.cite(m.nom.trim() || t.sansNom)).join(', ')) : null);
  };
  /** Un schéma BPMN d'un autre outil : tous ses processus entrent, puis le rapport dit ce qui a été approché. */
  const importerLeBpmn = (texte: string, nomDuFichier: string) => {
    const r = importerBpmn(texte, gen, apparence.langue);
    const fichier = t.cite(nomDuFichier);
    const plusieurs = new Set(r.remarques.flatMap((m) => (m.code === 'reglages' ? [] : [m.processus]))).size > 1;
    const dire = (remarques: readonly Remarque[]): string[] => remarques.map((m) => direRemarque(t, m, plusieurs));
    const refuses = r.remarques.some((m) => m.code === 'refuse');
    if (!r.ok) {
      const titre = r.pourquoi === 'pas-du-bpmn' ? t.importBpmn.pasDuBpmn : r.pourquoi === 'trop-gros' ? t.importBpmn.tropGros : refuses ? t.importBpmn.rienImporte(fichier) : t.importBpmn.aucunProcessus;
      return montrerLeRapport({ titre, lignes: dire(r.remarques), ouvert: true });
    }
    const range = ajouterDesProcessus(etat.atelier, r.processus);
    if (!range.ok) return donnerAvis(direRefus(t, range.refus, etat.atelier));
    envoyer({ type: 'geste', geste: () => reussite({ atelier: range.valeur, ouvert: r.principal }) });
    choisir(null);
    const desReglages = aLImport?.({ texte, fichier: nomDuFichier, lu: r, langue: apparence.langue }) ?? null;
    const lignes = desReglages ? [...desReglages, ...dire(r.remarques.filter((m) => m.code !== 'reglages'))] : dire(r.remarques);
    // Des réglages d'exécution perdus se disent d'emblée, sans un clic de plus : c'est le travail d'un autre.
    const reglages = desReglages ? desReglages.length > 0 : r.remarques.some((m) => m.code === 'reglages');
    montrerLeRapport({ titre: t.importBpmn.importes(r.processus.length, fichier), lignes, ouvert: refuses || reglages });
  };
  const ouvrirLeFichier = async (choisi: File) => {
    trancher(null);
    donnerAvis(null);
    montrerLeRapport(null);
    // Un fichier démesuré n'est pas lu : ni processus ni schéma n'approchent cette taille.
    if (choisi.size > TAILLE_MAX_D_UN_FICHIER) return donnerAvis(t.fichier.tropGros);
    const texte = await choisi.text();
    // Un fichier XML, ou nommé comme tel, est un schéma BPMN ; le reste doit être le fichier d'un processus.
    if (/\.(bpmn|xml)$/i.test(choisi.name) || texte.trimStart().startsWith('<')) return importerLeBpmn(texte, choisi.name);
    let donnee: unknown = null;
    try {
      donnee = JSON.parse(texte);
    } catch {
      // Un fichier qui n'est pas du JSON n'est pas un fichier de processus : la lecture le dira.
    }
    const lu = lireFichier(donnee);
    if (!lu.ok) return donnerAvis(lu.pourquoi === 'version-inconnue' ? t.fichier.versionInconnue : t.fichier.illisible);
    const comparaison = comparerAuFichier(etat.atelier, lu.fichier);
    if (comparaison === 'different') return trancher(lu.fichier);
    if (comparaison === 'identique') {
      ouvrir(lu.fichier.processus.id);
      noterEnregistre((e) => ({ ...e, [lu.fichier.processus.id]: JSON.stringify(lu.fichier.processus) }));
      return donnerAvis(null);
    }
    entrer(lu.fichier, 'ajouter');
  };
  const etatDuFichier =
    processus && enregistres[processus.id] !== undefined
      ? enregistres[processus.id] === JSON.stringify(processus)
        ? 'enregistre'
        : 'modifie'
      : null;

  // Le dossier partagé (ADR « stockage des récits ») : on y lit les processus des collègues, on y enregistre
  // les siens, et rien ne s'y écrase en silence.
  const [branche, poserLaBranche] = useState<Branchement | null>(null);
  // Plusieurs lectures et écritures se suivent sans attendre que l'écran se redessine : chacune part de la dernière.
  const brancheActuelle = useRef<Branchement | null>(null);
  const brancher = (suite: Branchement | null | ((b: Branchement | null) => Branchement | null)) => {
    brancheActuelle.current = typeof suite === 'function' ? suite(brancheActuelle.current) : suite;
    poserLaBranche(brancheActuelle.current);
  };
  const [retenu, noterRetenu] = useState<DossierRetenu | null>(null);
  const [enLecture, lireEnCours] = useState<string | null>(null);
  // Ce qu'on sait du dossier survit à la visite : à la prochaine, une différence ne sera un conflit que si le fichier a bougé.
  useEffect(() => {
    if (branche) void branche.acces.memoriser(branche.connus).catch(() => undefined);
  }, [branche]);
  const [croisements, signalerCroisements] = useState<readonly Croisement[]>([]);
  useEffect(() => {
    let vivant = true;
    void dossiers?.retenu().then((r) => vivant && noterRetenu(r));
    return () => {
      vivant = false;
    };
  }, [dossiers]);
  // Les lectures et écritures du dossier prennent du temps : elles partent de l'atelier tel qu'il est à leur fin.
  const actuel = useRef({ atelier: etat.atelier, ouvert: etat.ouvert, enregistres });
  actuel.current = { atelier: etat.atelier, ouvert: etat.ouvert, enregistres };
  /** Fait le travail ; dit l'erreur s'il y en a une, et répond si tout s'est bien passé. */
  const raisonDe = (e: unknown): string => (e instanceof RefusDuDossier ? e.message : t.dossier.erreur(e instanceof Error ? `${e.name} : ${e.message}` : String(e)));
  const enDouceur = async (travail: () => Promise<void>): Promise<boolean> => {
    try {
      await travail();
      return true;
    } catch (e) {
      donnerAvis(raisonDe(e));
      return false;
    } finally {
      lireEnCours(null);
    }
  };

  // Le processus est-il resté tel que le dossier le contenait quand on l'a lu ou écrit ?
  const versionConnue = (texte: string | undefined, present: Processus) => {
    const fichier = texte === undefined ? null : relireTexte(texte);
    return fichier !== null && memeContenu(fichier.processus, present);
  };
  const relireLeDossier = (acces: DossierPartage, connusAvant: Readonly<Record<string, string>> = {}) => enDouceur(() => lireLeDossier(acces, connusAvant, true));
  /** `raconter` : vrai si la personne l'a demandé ; sinon seul ce qui n'a pas pu s'ouvrir se dit. */
  const lireLeDossier = async (acces: DossierPartage, connusAvant: Readonly<Record<string, string>>, raconter: boolean) => {
    if (raconter) lireEnCours(acces.nom);
    const fichiers = await acces.lister();
    const { atelier: depart, ouvert, enregistres: dejaVus } = actuel.current;
    let atelier = depart;
    const connus: Record<string, string> = {};
    const parId: Record<Id, string> = {};
    const vus: Record<Id, string> = {};
    const croises: Croisement[] = [];
    let nouveaux = 0;
    let misAJour = 0;
    let illisibles = 0;
    for (const { nom, texte } of fichiers) {
      connus[nom] = texte;
      const fichier = relireTexte(texte);
      if (!fichier || parId[fichier.processus.id] !== undefined) {
        illisibles++;
        continue;
      }
      const id = fichier.processus.id;
      parId[id] = nom;
      const present = atelier.processus[id];
      const comparaison = comparerAuFichier(atelier, fichier);
      if (comparaison === 'identique') {
        vus[id] = JSON.stringify(fichier.processus);
      } else if (comparaison === 'nouveau') {
        const r = ouvrirFichier(atelier, fichier, 'ajouter', gen);
        if (!r.ok) illisibles++;
        else {
          atelier = r.valeur.atelier;
          vus[id] = JSON.stringify(fichier.processus);
          nouveaux++;
        }
      } else if (connusAvant[nom] === texte) {
        // Le fichier n'a pas bougé depuis notre dernière lecture : la différence, c'est notre saisie en cours.
      } else if (present && (dejaVus[id] === JSON.stringify(present) || versionConnue(connusAvant[nom], present))) {
        // Nous n'y avions pas touché : la version du collègue prend sa place.
        const r = ouvrirFichier(atelier, fichier, 'remplacer', gen);
        if (r.ok) {
          atelier = r.valeur.atelier;
          vus[id] = JSON.stringify(fichier.processus);
          misAJour++;
        }
      } else {
        // Tant qu'on n'a pas tranché, ce texte n'est pas « connu » : l'enregistrement resterait refusé.
        const avant = connusAvant[nom];
        if (avant === undefined) delete connus[nom];
        else connus[nom] = avant;
        croises.push({ id, fichier, nom, texte });
      }
    }
    brancher({ acces, connus, parId });
    // Une fois dans le dossier, la demande est servie : si un collègue l'en retire, il ne doit pas y repartir de lui-même.
    nePlusMettre((id) => parId[id] !== undefined);
    for (const id of Object.keys(vus)) compterEchec(id, null);
    noterEnregistre((e) => ({ ...e, ...vus }));
    signalerCroisements(croises);
    if (atelier !== depart) {
      const ouvrir = ouvert !== null && atelier.processus[ouvert] ? ouvert : (Object.keys(atelier.processus)[0] ?? null);
      envoyer(enContinu ? { type: 'recevoir', atelier, ouvert: ouvrir, remplaces: misAJour > 0 } : { type: 'geste', geste: () => reussite({ atelier, ouvert: ouvrir }) });
    }
    if (!raconter) {
      if (illisibles) donnerAvis(t.dossier.illisibles(illisibles));
      return;
    }
    donnerAvis(
      [t.dossier.relu(acces.nom, fichiers.length - illisibles, nouveaux, misAJour), illisibles ? t.dossier.illisibles(illisibles) : '']
        .filter(Boolean)
        .join(' '),
    );
  };

  const choisirLeDossier = () =>
    enDouceur(async () => {
      const acces = await dossiers?.choisir();
      if (!acces) return;
      noterRetenu({ nom: acces.nom, connus: {}, rouvrir: async () => acces });
      await relireLeDossier(acces);
    });
  const rouvrirLeDossier = () =>
    enDouceur(async () => {
      const acces = await retenu?.rouvrir();
      if (acces) await relireLeDossier(acces, retenu?.connus);
      else donnerAvis(t.dossier.refuse);
    });

  // Enregistrer quand le dossier n'est que retenu : on le rouvre et on le relit d'abord, pour ne rien écraser de ce
  // qu'un collègue y a mis ; l'écriture attend que l'écran porte cette relecture (l'effet ci-dessous).
  const [aEnregistrer, demanderLEnregistrement] = useState(false);
  const enregistrerApresRelecture = (r: DossierRetenu) =>
    enDouceur(async () => {
      const acces = await r.rouvrir();
      if (!acces) return donnerAvis(t.dossier.refuse);
      if (await relireLeDossier(acces, r.connus)) demanderLEnregistrement(true);
    });
  useEffect(() => {
    if (!aEnregistrer || !branche) return;
    demanderLEnregistrement(false);
    void enregistrerDansLeDossier(branche);
  }, [aEnregistrer, branche]);

  const enregistrerDansLeDossier = (b: Branchement) => enDouceur(async () => void (processus && (await ecrireDansLeDossier(b, processus.id))));
  const ecrireDansLeDossier = async (b: Branchement, id: Id) => {
    const { atelier } = actuel.current;
    const connu = relireTexte(b.connus[b.parId[id] ?? ''] ?? '')?.processus ?? null;
    const fichier = versFichier(signerAvantDEcrire(atelier, id, connu), id);
    if (!fichier) return;
    const texte = texteDuFichier(fichier);
    const pris = new Set(Object.keys(b.connus));
    let nom = nomDansLeDossier(b.parId[id], nomDeFichier(fichier.processus.nom, 'processus.json'), pris);
    // Un collègue a pu prendre ce nom pour un autre processus depuis notre lecture : on en cherche un autre.
    for (;;) {
      const surDisque = await b.acces.lire(nom);
      const decision = deciderEcriture(b.connus[nom] ?? null, surDisque, texte);
      if (decision === 'change-ailleurs') {
        const leSien = surDisque === null ? null : relireTexte(surDisque);
        if (leSien?.processus.id === id) {
          signalerCroisements((c) => [{ id, fichier: leSien, nom, texte: surDisque! }, ...c.filter((x) => x.id !== id)]);
          return;
        }
        pris.add(nom);
        nom = nomDansLeDossier(undefined, nom, pris);
        continue;
      }
      if (decision === 'ecrire') await b.acces.ecrire(nom, texte);
      brancher({ ...b, connus: { ...b.connus, [nom]: texte }, parId: { ...b.parId, [id]: nom } });
      noterEnregistre((e) => ({ ...e, [id]: JSON.stringify(fichier.processus) }));
      signalerCroisements((c) => c.filter((x) => x.id !== id));
      noterLaSignature(fichier.processus);
      return;
    }
  };

  // ─── Un dossier tenu en continu : il s'ouvre seul, et ce qu'on y change s'y enregistre seul. ───
  /** Les processus d'ici que la personne a voulus dans le dossier, et qui n'y sont pas encore. */
  const [aMettre, noterAMettre] = useState<ReadonlySet<Id>>(new Set());
  const mettreEnCommun = (id: Id) => {
    if (enContinu) noterAMettre((s) => new Set([...s, id]));
  };
  const nePlusMettre = (lequel: (id: Id) => boolean) => noterAMettre((s) => ([...s].some(lequel) ? new Set([...s].filter((id) => !lequel(id))) : s));
  /** Pourquoi un processus n'est pas encore enregistré ; `OUVERTURE` : le dossier lui-même ne s'ouvre pas. */
  const [echecs, noterEchecs] = useState<Readonly<Record<Id, string>>>({});
  const [essai, reessayer] = useState(0);
  const compterEchec = (cle: Id, raison: string | null) =>
    noterEchecs((e) => {
      const { [cle]: _avant, ...reste } = e;
      return raison === null ? (cle in e ? reste : e) : { ...reste, [cle]: raison };
    });
  const aEcrire = (): Id[] =>
    !enContinu || !branche
      ? []
      : Object.values(etat.atelier.processus)
          .filter((p) => !croisements.some((c) => c.id === p.id))
          .filter((p) => (branche.parId[p.id] === undefined ? aMettre.has(p.id) : changeDepuis(enregistres[p.id], p)))
          .map((p) => p.id);
  const enAttente = aEcrire();
  const listeEnAttente = useRef(enAttente);
  listeEnAttente.current = enAttente;
  // Une lecture et une écriture qui se croisent se prendraient l'une l'autre pour un collègue : chacune attend son tour.
  const file = useRef<Promise<void>>(Promise.resolve());
  const aSonTour = (travail: () => Promise<void>) => (file.current = file.current.then(travail, travail));
  const ecrireCeQuiAttend = () =>
    aSonTour(async () => {
      for (const id of listeEnAttente.current) {
        if (!brancheActuelle.current) return;
        try {
          await ecrireDansLeDossier(brancheActuelle.current, id);
          compterEchec(id, null);
          nePlusMettre((x) => x === id);
        } catch (e) {
          compterEchec(id, raisonDe(e));
          reessayer((n) => n + 1);
        }
      }
    });
  const relireEnSilence = () =>
    aSonTour(async () => {
      try {
        const deja = brancheActuelle.current;
        const acces = deja?.acces ?? (await retenu?.rouvrir());
        if (!acces) return;
        await lireLeDossier(acces, deja?.connus ?? retenu?.connus ?? {}, false);
        compterEchec(OUVERTURE, null);
      } catch (e) {
        // Une relecture manquée ne gêne personne ; sans première lecture, rien ne peut s'enregistrer.
        if (brancheActuelle.current) return;
        compterEchec(OUVERTURE, raisonDe(e));
        reessayer((n) => n + 1);
      }
    });
  useEffect(() => {
    if (!enContinu || !retenu || branche) return;
    if (!essai) return void relireEnSilence();
    const minuterie = setTimeout(() => void relireEnSilence(), APRES_UN_ECHEC);
    return () => clearTimeout(minuterie);
  }, [retenu, branche, essai]);
  useEffect(() => {
    if (!enAttente.length) return;
    const minuterie = setTimeout(() => void ecrireCeQuiAttend(), enAttente.some((id) => !(id in echecs)) ? APRES_LA_FRAPPE : APRES_UN_ECHEC);
    return () => clearTimeout(minuterie);
  }, [etat.atelier, enAttente.join('\n'), essai]);
  // Quitter la page des yeux enregistre sans attendre ; y revenir montre ce que les collègues ont fait entre-temps.
  const auRegard = useRef<() => void>(() => undefined);
  auRegard.current = () => void (document.visibilityState === 'hidden' ? ecrireCeQuiAttend() : relireEnSilence());
  useEffect(() => {
    if (!enContinu) return;
    const regard = () => auRegard.current();
    document.addEventListener('visibilitychange', regard);
    window.addEventListener('focus', regard);
    return () => {
      document.removeEventListener('visibilitychange', regard);
      window.removeEventListener('focus', regard);
    };
  }, [enContinu]);
  const suiviContinu =
    !enContinu || !processus || !branche
      ? null
      : branche.parId[processus.id] === undefined && !aMettre.has(processus.id)
        ? 'ici'
        : croisements.some((c) => c.id === processus.id)
          ? 'attend'
          : !enAttente.includes(processus.id)
            ? 'enregistre'
            : processus.id in echecs
              ? 'attend'
              : 'en-cours';
  // Un échec ne vaut que tant que son processus attend encore : annuler le changement, ou le retirer, l'efface.
  const echec = Object.entries(echecs).find(([cle]) => (cle === OUVERTURE ? !branche : enAttente.includes(cle)))?.[1];

  const croisement = croisements[0];
  const trancheLeCroisement = (c: Croisement) => {
    signalerCroisements((x) => x.filter((y) => y.id !== c.id));
    brancher((b) => b && { ...b, connus: { ...b.connus, [c.nom]: c.texte }, parId: { ...b.parId, [c.id]: c.nom } });
  };
  const prendreLaVersionDuDossier = (c: Croisement) => {
    const r = ouvrirFichier(etat.atelier, c.fichier, 'remplacer', gen);
    if (!r.ok) return;
    trancheLeCroisement(c);
    envoyer(enContinu ? { type: 'recevoir', atelier: r.valeur.atelier, ouvert: c.id, remplaces: true } : { type: 'geste', geste: () => reussite({ atelier: r.valeur.atelier, ouvert: c.id }) });
    noterEnregistre((e) => ({ ...e, [c.id]: JSON.stringify(c.fichier.processus) }));
    choisir(null);
  };
  const garderLesDeux = (c: Croisement) => {
    const r = separerLesVersions(etat.atelier, c.id, c.fichier, t.dossier.maVersion, gen);
    if (!r.ok) return;
    trancheLeCroisement(c);
    envoyer(enContinu ? { type: 'recevoir', atelier: r.valeur.atelier, ouvert: r.valeur.copieId, remplaces: true } : { type: 'geste', geste: () => reussite({ atelier: r.valeur.atelier, ouvert: r.valeur.copieId }) });
    mettreEnCommun(r.valeur.copieId);
    noterEnregistre((e) => ({ ...e, [c.id]: JSON.stringify(c.fichier.processus) }));
    choisir(null);
    donnerAvis((enContinu ? t.dossier.continu : t.dossier).copieGardee(t.cite(r.valeur.atelier.processus[r.valeur.copieId]!.nom.trim() || t.sansNom)));
  };

  // Supprimer passe par une confirmation où l'on tape le mot demandé.
  const [aSupprimer, demanderSuppression] = useState(false);
  // Le récit se replie d'un bouton, pour laisser toute la place au schéma ; rien n'est retenu d'une visite à l'autre.
  const [recitReplie, replierRecit] = useState(false);
  const zoneDeTravail = useRef<HTMLElement>(null);
  const zoneDuSchema = useRef<HTMLElement>(null);
  const [enPleinEcran, passerEnPleinEcran] = useState(false);
  useEffect(() => pleinEcran?.suivre(passerEnPleinEcran), [pleinEcran]);

  const retirerDeLAtelier = (id: Id) => {
    nePlusMettre((x) => x === id);
    envoyer({
      type: 'geste',
      geste: ({ atelier, ouvert }) => {
        const r = supprimerProcessus(atelier, id);
        return r.ok ? reussite({ atelier: r.valeur, ouvert: ouvert === id ? (Object.keys(r.valeur.processus)[0] ?? null) : ouvert }) : r;
      },
    });
  };
  const supprimerLeProcessus = () => {
    demanderSuppression(false);
    if (!processus) return;
    const { id } = processus;
    const retrait = dossiers?.retrait;
    // Un processus encore appelé ne se supprime pas : l'atelier le dit, et le dossier n'a rien à en savoir.
    if (!retrait?.explication(id) || !supprimerProcessus(etat.atelier, id).ok) {
      retirerDeLAtelier(id);
      choisir(null);
      return;
    }
    // Le dossier d'abord : s'il refuse, le processus reste aussi dans l'atelier.
    void enDouceur(async () => {
      await retrait.retirer(id);
      brancher((b) => {
        const nom = b?.parId[id];
        if (!b || nom === undefined) return b;
        const { [nom]: _texte, ...connus } = b.connus;
        const { [id]: _nom, ...parId } = b.parId;
        return { ...b, connus, parId };
      });
      retirerDeLAtelier(id);
      choisir(null);
    });
  };

  const ouvrir = (id: Id) => {
    envoyer({ type: 'geste', geste: ({ atelier }) => reussite({ atelier, ouvert: id }) });
    choisir(null);
  };
  /** Le même geste, demandé dans la liste ou par un lien du voisinage : la page passe de l'un à l'autre sous les yeux. */
  const passerA = (id: Id) => {
    const ordre = Object.entries(parService).sort(([a], [b]) => a.localeCompare(b, 'fr')).flatMap(([, les]) => les.map((p) => p.id));
    changerDeProcessusEnBeaute(etat.ouvert !== null && ordre.indexOf(id) < ordre.indexOf(etat.ouvert) ? -1 : 1, () => ouvrir(id));
  };
  // Une étape du guide commence : dérouler se lance depuis la légende, que cache un symbole choisi ; le récit doit se voir.
  const preparerLEtape = (etape: EtapeDuGuide) => {
    if (etape === 'derouler') choisir(null);
    if (etape !== 'garder' && etape !== 'schema') replierRecit(false);
  };

  const noeudChoisi = graphe?.noeuds.find((n) => n.id === choisi) ?? null;
  const etapeChoisie = etapeDuNoeud(noeudChoisi ?? undefined) ?? (choisi && !graphe?.noeuds.some((n) => n.id === choisi) ? choisi : null);
  // Choisir une étape dans le récit montre son symbole dans le schéma, et l'inverse.
  // Un sous-processus déplié n'a pas de nœud à son nom : c'est son cadre, porté par son début, qui le montre.
  const noeudMontre =
    noeudChoisi ??
    graphe?.noeuds.find((n) => n.id === etapeChoisie) ??
    graphe?.noeuds.find((n) => ouvreUnCadre(n.genre) && n.origine.sorte === 'etape' && n.origine.etapeId === etapeChoisie) ??
    null;
  useEffect(() => {
    if (noeudMontre) montrer(`[data-noeud="${CSS.escape(noeudMontre.id)}"]`);
  }, [noeudMontre?.id]);
  const premierDesigne = genreMontre ? graphe?.noeuds.find((n) => porteLaCle(n, genreMontre, graphe))?.id : undefined;
  useEffect(() => {
    if (premierDesigne) montrer(`[data-noeud="${CSS.escape(premierDesigne)}"]`);
  }, [premierDesigne]);
  // Un symbole choisi dans le schéma amène son bloc en haut du récit : l'étape, ou l'imprévu pour un événement de bordure.
  // Choisi dans le récit, le bloc est déjà sous les yeux : on ne le montre que s'il est caché.
  const depuisLeSchema = useRef(false);
  // Les cercles de début et de fin sont les deux bornes du fil du récit : le déclencheur, le résultat.
  const borneChoisie = noeudChoisi?.origine.sorte === 'declencheur' || noeudChoisi?.origine.sorte === 'resultat' ? noeudChoisi.origine.sorte : null;
  const blocChoisi = borneChoisie
    ? `[data-borne="${borneChoisie}"]`
    : // Un événement de bordure, ou l'un des événements d'une course : on montre son chemin.
    noeudChoisi?.origine.sorte === 'chemin' && (noeudChoisi.accroche !== undefined || noeudChoisi.genre.startsWith('attente-'))
      ? `[data-chemin="${CSS.escape(noeudChoisi.origine.cheminId)}"]`
      : etapeChoisie
        ? `[data-etape="${CSS.escape(etapeChoisie)}"]`
        : null;
  useEffect(() => {
    if (blocChoisi && depuisLeSchema.current) document.querySelector(blocChoisi)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    else if (blocChoisi && !ramenerLeFocus()) montrer(blocChoisi);
    depuisLeSchema.current = false;
  }, [blocChoisi]);
  const parService = Object.values(etat.atelier.processus).reduce<Record<string, { id: Id; nom: string; note?: string }[]>>((acc, p) => {
    const service = p.service.trim() || t.sansService;
    (acc[service] ??= []).push({ id: p.id, nom: p.nom.trim() || t.sansNom, ...(p.avancement ? { note: t.suivi.etats[p.avancement] } : {}) });
    return acc;
  }, {});

  // Recommencer garde le cas suivi : on rejoue souvent le même cas après une erreur de clic.
  const lancerLeDeroulement = (cas = enCours?.cas ?? '') => {
    if (!processus || !graphe) return;
    choisirSeul(null);
    montrerGenre(null);
    changerDeroule({ pour: processus, marquage: commencer(graphe), journal: [raconterLeDebut(graphe, apparence.langue)], cas, parcours: [], garde: null });
  };
  // Une fois un rejeu gardé, un autre nom de cas est un autre cas : il se suit depuis le début,
  // sinon son parcours hériterait des pas du cas précédent. Avant, c'est une simple correction du nom.
  const nommerLeCas = (cas: string) => {
    if (!enCours) return;
    if (enCours.garde === null) changerDeroule({ ...enCours, cas });
    else lancerLeDeroulement(cas);
  };
  const garderLeRejeu = (verdict: 'conforme' | 'ecart', remarque: string) => {
    if (!enCours) return;
    const cas = enCours.cas.trim();
    const r = garderRejeu(processus!, { id: gen('rej'), cas, date: aujourdhui(), parcours: enCours.parcours, verdict, remarque });
    if (!r.ok) return donnerAvis(direRefus(t, r.refus, etat.atelier));
    // Garder le rejeu change le processus, pas son récit : le déroulement continue et le confirme.
    surProcessus(() => r);
    changerDeroule({ ...enCours, garde: verdict });
  };
  // Ce que le guide relève de l'écran : les symboles qu'on a choisis pour les lire, les pas qu'on a franchis.
  const [symbolesLus, lireUnSymbole] = useState(0);
  const [pasFranchis, franchirUnPas] = useState(0);
  const releve = useMemo(() => relever(processus, symbolesLus, pasFranchis), [processus, symbolesLus, pasFranchis]);
  const faireLePas = (pas: Pas) => {
    if (!enCours || !graphe) return;
    franchirUnPas((n) => n + 1);
    const apres = franchir(enCours.marquage, pas);
    const nom = nomsAppeles.get(pas.noeudId) ?? null;
    const phrase = raconterLePas(graphe, pas, apres, apparence.langue, nom);
    const intitule = intitulerLePas(graphe, pas, apparence.langue, nom);
    changerDeroule({ ...enCours, marquage: apres, journal: [...enCours.journal, phrase], parcours: [...enCours.parcours, intitule] });
  };
  const pasPossibles = enCours && graphe ? situer(graphe, enCours.marquage).pas : [];
  // À chaque pas, le schéma montre le prochain symbole à franchir.
  const prochain = pasPossibles[0]?.noeudId;
  useEffect(() => {
    if (prochain) montrer(`[data-noeud="${CSS.escape(prochain)}"]`);
  }, [prochain, enCours?.journal.length]);
  // Pendant un déroulement, cliquer un symbole qu'on peut franchir le franchit, s'il n'y a qu'une façon de le faire.
  const surSymbole = (id: string | null) => {
    depuisLeSchema.current = id !== null;
    if (id !== null && !enCours) lireUnSymbole((n) => n + 1);
    if (!enCours) return choisir(id);
    const pour = pasPossibles.filter((p) => p.noeudId === id);
    if (pour.length === 1) faireLePas(pour[0] as Pas);
  };

  // Écarter un conseil : un geste comme un autre, qui s'annule, avec la raison que la personne en donne.
  const ecarterLeConseil = (conseil: ConseilDuCoach, motif: string) => {
    surProcessus((p) => ecarterConseil(p, conseil, motif, aujourdhui()));
    donnerAvis(t.coach.ecarteAvis);
  };

  const relireLeDossierBranche = () => void aSonTour(async () => void (branche && (await relireLeDossier(branche.acces, brancheActuelle.current?.connus))));

  const dans: DansLAtelier = {
    atelier: etat.atelier,
    ouvert: processus ? processus.id : null,
    langue: apparence.langue,
    ouvrir,
    renommer: renommerPartout,
    retirer: retirerDeLAtelier,
    relireLeDossier: () => void (enContinu ? relireLeDossierBranche() : branche ? relireLeDossier(branche.acces, branche.connus) : rouvrirLeDossier()),
  };

  const poignee = !recitReplie && (
    <Poignee
      zone={zoneDeTravail}
      recitADroite={apparence.recitADroite}
      largeur={apparence.largeurDuRecit}
      surLargeur={(largeurDuRecit) => changerApparence(({ largeurDuRecit: _, ...a }) => (largeurDuRecit === undefined ? a : { ...a, largeurDuRecit }))}
    />
  );
  const recit = (
    <section id="le-recit" tabIndex={-1} aria-label={t.zones.recit} className="relative min-h-0 min-w-0 outline-none overflow-y-auto overflow-x-hidden px-5 pb-[45vh]" onClick={() => choisir(null)}>
      {processus && (
        <>
          <Cadre
            processus={processus}
            conseils={conseils.filter((c) => c.cible.sorte === 'cadre' && !BORNES.has(c.cible.champ))}
            surEcarter={ecarterLeConseil}
            servicesConnus={servicesDesAutres(etat.atelier, processus.id)}
            servicesEnPlus={servicesEnPlus && (() => servicesEnPlus(apparence.langue))}
            surChange={(cadre) => surProcessus((p) => definirCadre(p, cadre), `cadre:${Object.keys(cadre).join()}`)}
          >
            <Suivi
              processus={processus}
              surAvancement={(a) => surProcessus((p) => definirAvancement(p, a))}
              nom={enContinu ? null : monNom}
              surNom={(n) => {
                nommer(n);
                garderSignataire?.(n);
              }}
            />
            <Voisinage voisinage={voisinage(etat.atelier, processus.id)} surOuvrir={passerA} />
            <Rejeux processus={processus} surRetirer={(id) => surProcessus((p) => retirerRejeu(p, id))} />
          </Cadre>
          {avantLesEtapes?.(dans)}
          <Recit
            atelier={etat.atelier}
            processus={processus}
            gestes={gestes}
            choisie={etapeChoisie}
            borneChoisie={borneChoisie}
            surChoix={choisir}
            nouvelle={nouvelle}
            acteursConnus={[...new Set(Object.values(etat.atelier.processus).flatMap(acteurs))]}
            partenairesConnus={[...new Set(Object.values(etat.atelier.processus).flatMap(partenaires))]}
            documentsConnus={[...new Set(Object.values(etat.atelier.processus).flatMap(nomsDeDocuments))]}
            basesConnues={[...new Set(Object.values(etat.atelier.processus).flatMap(nomsDeBases))]}
            surPartenaire={(borne, partenaire) => surProcessus((p) => definirPartenaire(p, borne, partenaire), `partenaire:${borne}`)}
            conseils={conseilsParEtape}
            surEcarter={ecarterLeConseil}
            surCadre={(cadre) => surProcessus((p) => definirCadre(p, cadre), `cadre:${Object.keys(cadre).join()}`)}
            surNatureDuDeclencheur={(nature) => surProcessus((p) => definirNatureDuDeclencheur(p, nature))}
            surNatureDuResultat={(nature) => surProcessus((p) => definirNatureDuResultat(p, nature))}
            conseilsDesBornes={conseils.filter((c) => c.cible.sorte === 'cadre' && BORNES.has(c.cible.champ))}
            acteurMontre={acteurMontre}
            surMontrerActeur={montrerActeur}
            surRenommer={ouvrirLeRenommage}
            surPlanche={ouvrirLaPlanche}
            {...(sousLEtape ? { sousLEtape: (etape: Id) => sousLEtape(dans, etape) } : {})}
          />
          {conseils.some((c) => c.cible.sorte === 'processus') && (
            <div className="mt-6 rounded-2xl border border-trait bg-feuille px-4 py-3" aria-label={t.coach.zone}>
              {conseils
                .filter((c) => c.cible.sorte === 'processus')
                .map((c) => (
                  <Conseil key={c.regle} conseil={c} deplie surEcarter={ecarterLeConseil} />
                ))}
            </div>
          )}
          <ConseilsEcartes processus={processus} ecartes={conseilsEcartes} surRetablir={(c) => surProcessus((p) => retablirConseil(p, c))} surMontrer={choisir} />
        </>
      )}
    </section>
  );

  return (
    <FournisseurDeTextes value={t}>
    <div className="flex h-full flex-col lg:overflow-hidden">
      {/* Liens d'évitement (RGAA 12.7) : invisibles tant qu'on ne les atteint pas au clavier, premiers de la page. */}
      {!recitReplie && (
        <a href="#le-recit" className="evitement">
          {t.zones.allerAuRecit}
        </a>
      )}
      {/* Sans feuille de style, les deux liens restent séparés. */}{' '}
      <a href="#le-schema" className="evitement">
        {t.zones.allerAuSchema}
      </a>
      <header className="relative flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-trait bg-feuille px-4 py-2.5 min-[2000px]:gap-x-2.5 min-[2000px]:px-5">
        <h1 className="text-[15px] font-semibold tracking-tight text-encre">
          {LOGO ? (
            <>
              {/* Une version par ambiance : « BPM », bleu marine le jour, s'éclaircit la nuit. Une seule se montre. */}
              <img src={LOGO.jour} alt={t.titre} className="logo-jour block h-[22px] w-auto" />
              <img src={LOGO.nuit} alt={t.titre} className="logo-nuit block h-[22px] w-auto" />
            </>
          ) : (
            t.titre
          )}
        </h1>
        <Version langue={apparence.langue} />
        <span className="h-5 w-px bg-trait" aria-hidden="true" />
        <span className="flex items-center gap-2 text-[13px] text-encre-douce">
          <span aria-hidden="true" className="hidden min-[2000px]:inline">{t.barre.processus}</span>
          <ChoixDuProcessus
            etiquette={t.barre.processus}
            ouvert={etat.ouvert}
            aucun={t.vide.aucun}
            actions={[
              { libelle: t.renommer.ouvrir, aide: t.renommer.ouvrirAide, signe: 'pencil', surClic: () => ouvrirLeRenommage('') },
              { libelle: t.exemples.ajouter, aide: t.exemples.aide, signe: 'plus', surClic: ajouterLesExemples },
            ]}
            surChoix={passerA}
            groupes={Object.entries(parService)
              .sort(([a], [b]) => a.localeCompare(b, 'fr'))
              .map(([service, processus]) => ({ service, processus }))}
          />
        </span>
        {aCoteDuChoix?.(dans)}
        <Bouton onClick={demanderUnProcessus} title={t.barre.nouveau} aria-label={t.barre.nouveau}>
          <Icone nom="plus" />
          <span className={MOT}>{t.barre.nouveau}</span>
        </Bouton>
        {processus && (
          <MenuDEnTete repere="processus" titre={t.barre.ceProcessus} dataGuide="exporter">
            {entreesDuProcessus && <Rubrique>{entreesDuProcessus(dans)}</Rubrique>}
            {telecharger && (
              <Exporter
                atelier={etat.atelier}
                processusId={processus.id}
                nom={processus.nom}
                langue={apparence.langue}
                dessiner={() =>
                  graphe && disposition
                    ? schemaEnSvg({ graphe, disposition, nomsAppeles, teintes: teintesDuProcessus(processus), titre: processus.nom.trim() || t.sansNom, langue: apparence.langue })
                    : null
                }
                telecharger={telecharger}
                enPlus={sortiesEnPlus}
              />
            )}
            <Rubrique>
              <Entree icone="trash-2" titre={t.barre.supprimer} danger surClic={() => demanderSuppression(true)} />
            </Rubrique>
          </MenuDEnTete>
        )}
        {apresCeProcessus?.(dans)}
        {/* Le dossier partagé, une fois branché : relire ce que les collègues y ont mis reste à un clic. */}
        {branche && !enContinu ? (
          <Bouton onClick={relireLeDossierBranche} title={t.dossier.relireAide(branche.acces.nom)} aria-label={branche.acces.nom}>
            <Icone nom="folder-sync" />
            <span className={NOM_DU_DOSSIER}>{branche.acces.nom}</span>
          </Bouton>
        ) : retenu && !enContinu ? (
          <Bouton onClick={() => void rouvrirLeDossier()} title={`${t.dossier.rouvrir(retenu.nom)}. ${t.dossier.rouvrirAide}`} aria-label={t.dossier.rouvrir(retenu.nom)}>
            <Icone nom="folder-sync" className="text-accent" />
            <span className={NOM_DU_DOSSIER}>{t.dossier.rouvrir(retenu.nom)}</span>
          </Bouton>
        ) : null}
        {suiviContinu && branche && (
          <span className="flex items-center gap-1.5" data-guide="garder">
            {suiviContinu === 'ici' ? (
              <Bouton onClick={() => mettreEnCommun(processus!.id)} title={t.dossier.continu.mettreAide(branche.acces.nom)}>
                <Icone nom="save" />
                {t.dossier.continu.mettre}
              </Bouton>
            ) : (
              <span title={suiviContinu === 'attend' ? t.dossier.continu.attendAide : t.dossier.continu.enregistreAide(branche.acces.nom)} className={`min-w-[7.5rem] whitespace-nowrap px-2.5 text-[12px] ${suiviContinu === 'attend' ? 'text-chaud' : 'text-encre-douce'}`}>
                {suiviContinu === 'attend' ? t.dossier.continu.attend : suiviContinu === 'en-cours' ? t.dossier.continu.enCours : t.fichier.enregistre}
              </span>
            )}
          </span>
        )}
        {!enContinu && (telecharger || branche || retenu) && (
          <span className="flex items-center gap-1.5" data-guide="garder">
            <Bouton
              onClick={enregistrer}
              aria-label={t.fichier.enregistrer}
              disabled={!processus}
              title={
                branche
                  ? t.dossier.enregistrerAide(branche.acces.nom)
                  : retenu
                    ? t.dossier.enregistrerAide(retenu.nom)
                    : dossiers
                      ? t.fichier.enregistrerAide
                      : t.fichier.enregistrerSansDossierAide
              }
            >
              <Icone nom="save" />
              <span className={MOT}>{t.fichier.enregistrer}</span>
            </Bouton>
            {etatDuFichier && (
              <span title={etatDuFichier === 'modifie' ? t.fichier.modifie : t.fichier.enregistre} className={`etat-du-fichier text-[12px] ${etatDuFichier === 'modifie' ? 'text-chaud' : 'text-encre-douce'}`}>
                {etatDuFichier === 'modifie' ? `● ${t.fichier.modifie}` : t.fichier.enregistre}
              </span>
            )}
          </span>
        )}
        <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
          <Bouton onClick={() => envoyer({ type: 'annuler' })} disabled={!etat.passe.length} title={t.barre.annulerAide} aria-label={t.barre.annuler}>
            <Icone nom="undo-2" />
            <span className="hidden min-[1760px]:inline">{t.barre.annuler}</span>
          </Bouton>
          <Bouton onClick={() => envoyer({ type: 'retablir' })} disabled={!etat.futur.length} title={t.barre.retablirAide} aria-label={t.barre.retablir}>
            <Icone nom="redo-2" />
            <span className="hidden min-[1760px]:inline">{t.barre.retablir}</span>
          </Bouton>
          <span className="mx-1 h-5 w-px bg-trait" aria-hidden="true" />
          {moyensDeLAvis && <DonnerUnAvis moyens={moyensDeLAvis} />}
          <MenuDEnTete repere="menu" titre={t.barre.menu} aDroite>
            {entreesDuMenu && <Rubrique>{entreesDuMenu(dans)}</Rubrique>}
            <Rubrique>
              <Fichier surOuvrir={(choisi) => void ouvrirLeFichier(choisi)} surDossier={enContinu ? undefined : dossiers ? () => void choisirLeDossier() : null} dejaUnDossier={!!(branche || retenu)} />
              {/* Tenu en continu, le dossier se relit de lui-même : le relire à la main est rare. */}
              {branche && enContinu && <Entree icone="folder-sync" titre={branche.acces.nom} aide={t.dossier.relireAide(branche.acces.nom)} surClic={relireLeDossierBranche} />}
            </Rubrique>
            <Rubrique titre={t.barre.affichage}>
              <Entree
                icone={apparence.theme === 'nuit' ? 'sun' : 'moon'}
                titre={apparence.theme === 'nuit' ? t.barre.versJour : t.barre.versNuit}
                surClic={(depuis) => {
                  const theme = apparence.theme === 'nuit' ? 'jour' : 'nuit';
                  basculerEnBeaute('encre', depuis, () => {
                    basculer({ theme });
                    document.documentElement.dataset.theme = theme;
                  });
                }}
              />
              {/* Écrit dans l'autre langue, il en porte la marque. */}
              <Entree
                icone="languages"
                titre={t.barre.autreLangue}
                attributs={{ lang: apparence.langue === 'fr' ? 'en' : 'fr' }}
                surClic={(depuis) => {
                  const langue = apparence.langue === 'fr' ? 'en' : 'fr';
                  const traduit = traduireLExemple(etat.atelier, apparence.langue, langue);
                  basculerEnBeaute('langue', depuis, () => {
                    basculer({ langue });
                    if (traduit) envoyer({ type: 'traduire-l-exemple', atelier: traduit });
                    document.documentElement.lang = langue;
                  });
                }}
              />
              <Entree icone="arrow-left-right" titre={apparence.recitADroite ? t.barre.recitAGauche : t.barre.recitADroite} surClic={() => basculer({ recitADroite: !apparence.recitADroite })} />
            </Rubrique>
            {guide && (
              <Rubrique>
                <Guide
                  memoire={guide}
                  processus={processus}
                  releve={releve}
                  enContinu={enContinu}
                  nomDe={(id) => etat.atelier.processus[id]?.nom ?? null}
                  surCommencer={() => {
                    replierRecit(false);
                    changerDeroule(null);
                    return nouveauProcessus();
                  }}
                  surRevenir={ouvrir}
                  surEtape={preparerLEtape}
                />
              </Rubrique>
            )}
          </MenuDEnTete>
        </span>
      </header>

      {aTrancher && (
        <div role="alert" className="apparait flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-chaud/30 bg-chaud-doux px-5 py-2.5 text-[14px] text-encre">
          <span className="flex-1">{t.fichier.different(t.cite(aTrancher.processus.nom.trim() || t.sansNom))}</span>
          <button type="button" onClick={() => entrer(aTrancher, 'remplacer')} className={BORDE_PETIT}>
            {t.fichier.remplacer}
          </button>
          <button type="button" onClick={() => entrer(aTrancher, 'copie')} className={BORDE_PETIT}>
            {t.fichier.copie}
          </button>
          <button type="button" onClick={() => trancher(null)} className={DISCRET_PETIT}>
            {t.fichier.annuler}
          </button>
        </div>
      )}
      {enLecture && (
        <div role="status" className="apparait flex items-center gap-2 border-b border-trait bg-accent-doux px-5 py-2.5 text-[14px] text-encre">
          <Icone nom="folder-sync" taille={15} />
          {t.dossier.lecture(enLecture)}
        </div>
      )}
      {croisement && (
        <div role="alert" className="apparait flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-chaud/30 bg-chaud-doux px-5 py-2.5 text-[14px] text-encre">
          <span className="flex-1">
            {t.dossier.croise(t.cite(croisement.fichier.processus.nom.trim() || t.sansNom))}
            {croisements.length > 1 && <span className="text-encre-douce"> {t.dossier.autresCroisements(croisements.length - 1)}</span>}
          </span>
          <button type="button" onClick={() => prendreLaVersionDuDossier(croisement)} className={BORDE_PETIT}>
            {t.dossier.prendre}
          </button>
          <button type="button" onClick={() => garderLesDeux(croisement)} className={BORDE_PETIT}>
            {t.dossier.lesDeux}
          </button>
          {/* En continu, remettre à plus tard laisserait la personne écrire une version qui ne s'enregistre plus. */}
          {!enContinu && (
            <button type="button" onClick={() => signalerCroisements((x) => x.slice(1))} className={DISCRET_PETIT}>
              {t.dossier.plusTard}
            </button>
          )}
        </div>
      )}
      {aSupprimer && processus && (
        <Confirmer
          titre={t.confirmer.titreProcessus(t.cite(processus.nom.trim() || t.sansNom))}
          explication={dossiers?.retrait?.explication(processus.id) ?? (branche?.parId[processus.id] ? `${t.confirmer.explicationProcessus} ${t.dossier.resteDansLeDossier}` : t.confirmer.explicationProcessus)}
          bouton={dossiers?.retrait?.explication(processus.id) ? t.barre.supprimer : undefined}
          surConfirmer={supprimerLeProcessus}
          surAnnuler={() => demanderSuppression(false)}
        />
      )}
      {plancheOuverte && <Planche presents={new Set(graphe ? legende(graphe).map((e) => e.cle) : [])} surFermer={fermerLaPlanche} />}
      {aRenommer !== null && (
        <Renommer atelier={etat.atelier} nomDeDepart={aRenommer} surValider={renommerPartout} surFermer={fermerLeRenommage} />
      )}
      {avis && (
        <div role="status" className="apparait flex items-start gap-3 border-b border-trait bg-accent-doux px-5 py-2.5 text-[14px] text-encre">
          <span className="flex-1">{avis}</span>
          <button type="button" onClick={() => donnerAvis(null)} className={DISCRET_PETIT}>
            {t.fichier.compris}
          </button>
        </div>
      )}
      {creationOuverte &&
        aLaCreation?.({ langue: apparence.langue, atelier: etat.atelier, service: processus?.service ?? '', creer: nouveauProcessus, fermer: () => ouvrirLaCreation(false) })}
      {echec && (
        <div role="alert" className="apparait border-b border-chaud/30 bg-chaud-doux px-5 py-2.5 text-[14px] text-encre">
          {t.dossier.continu.echec(echec)}
        </div>
      )}
      {nonGarde && (
        <div role="alert" className="apparait flex items-start gap-3 border-b border-chaud/30 bg-chaud-doux px-5 py-2.5 text-[14px] text-encre">
          <span className="flex-1">{t.memoire.nonGarde}</span>
        </div>
      )}
      {rapport && (
        <div role="status" className="apparait flex items-start gap-3 border-b border-trait bg-accent-doux px-5 py-2.5 text-[14px] text-encre">
          <div className="flex-1">
            <p>{rapport.titre}</p>
            {rapport.lignes.length > 0 && (
              <details className="mt-1.5" open={rapport.ouvert}>
                <summary className="cursor-pointer font-medium text-accent hover:underline">{t.importBpmn.aRevoir(rapport.lignes.length)}</summary>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {rapport.lignes.map((ligne, i) => (
                    <li key={i}>{ligne}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <button type="button" onClick={() => montrerLeRapport(null)} className={DISCRET_PETIT}>
            {t.fichier.compris}
          </button>
        </div>
      )}
      {etat.refus && (
        <div role="alert" className="apparait flex items-start gap-3 border-b border-chaud/30 bg-chaud-doux px-5 py-2.5 text-[14px] text-encre">
          <span className="flex-1">{direRefus(t, etat.refus, etat.atelier)}</span>
          <button type="button" onClick={() => envoyer({ type: 'oublier-le-refus' })} className={DISCRET_PETIT}>
            {t.refus.compris}
          </button>
        </div>
      )}

      {processus && graphe && disposition ? (
        <main
          ref={zoneDeTravail}
          style={{ '--colonnes': colonnes(apparence.largeurDuRecit, apparence.recitADroite) } as CSSProperties}
          className={`grid min-h-0 flex-1 lg:grid-rows-[minmax(0,1fr)] ${recitReplie ? '' : 'lg:grid-cols-(--colonnes)'}`}
        >
          {!apparence.recitADroite && !recitReplie && recit}
          {!apparence.recitADroite && poignee}
          <section
            ref={zoneDuSchema}
            id="le-schema"
            tabIndex={-1}
            aria-label={t.zones.schema}
            className={`relative flex outline-none min-h-0 min-w-0 flex-col bg-papier ${recitReplie ? '' : apparence.recitADroite ? 'border-r' : 'border-l'} border-trait lg:border-0`}
          >
            <h2 className="sr-only">{t.zones.schema}</h2>
            {constats.length > 0 && (
              <ul className="grid gap-1.5 border-b border-chaud/30 bg-chaud-doux px-5 py-3" aria-label={t.zones.constats}>
                {constats.map((c) => (
                  <li key={`${c.cible}${c.titre}`} className="text-[14px] text-encre">
                    <button type="button" className="text-left" onClick={() => choisir(c.cible)}>
                      <span className="font-semibold">{c.titre}</span> <span className="text-encre-douce">{c.quoiFaire}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <CadreDuSchema
              disposition={disposition}
              sujet={processus.id}
              outilsADroite={apparence.recitADroite}
              className="feuille-du-schema relative min-h-0 flex-1 p-4 pt-14"
              outils={
                <>
                  {!enPleinEcran && (
                    <button
                      type="button"
                      onClick={() => replierRecit(!recitReplie)}
                      title={recitReplie ? t.barre.deplierRecit : t.barre.replierRecit}
                      aria-label={recitReplie ? t.barre.deplierRecit : t.barre.replierRecit}
                      aria-pressed={recitReplie}
                      className={OUTIL}
                    >
                      <Icone
                        nom={
                          apparence.recitADroite
                            ? recitReplie ? 'panel-right-open' : 'panel-right-close'
                            : recitReplie ? 'panel-left-open' : 'panel-left-close'
                        }
                        taille={17}
                      />
                    </button>
                  )}
                  {pleinEcran && (
                    <button
                      type="button"
                      onClick={() => zoneDuSchema.current && pleinEcran.basculer(zoneDuSchema.current)}
                      title={enPleinEcran ? t.barre.quitterPleinEcran : t.barre.pleinEcran}
                      aria-label={enPleinEcran ? t.barre.quitterPleinEcran : t.barre.pleinEcran}
                      aria-pressed={enPleinEcran}
                      className={OUTIL}
                    >
                      <Icone nom={enPleinEcran ? 'minimize-2' : 'maximize-2'} taille={17} />
                    </button>
                  )}
                </>
              }
            >
              <Schema
                graphe={graphe}
                disposition={disposition}
                choisi={noeudMontre?.id ?? null}
                surChoix={surSymbole}
                nomsAppeles={nomsAppeles}
                teintes={teintesDuProcessus(processus)}
                acteurMontre={acteurMontre}
                {...(auCoinDuSymbole ? { auCoin: (etape: Id) => auCoinDuSymbole(dans, etape) } : {})}
                designes={
                  new Set(
                    enCours
                      ? pasPossibles.map((p) => p.noeudId)
                      : noeudMontre || !genreMontre
                        ? []
                        : graphe.noeuds.filter((n) => porteLaCle(n, genreMontre, graphe)).map((n) => n.id),
                  )
                }
                {...(enCours ? { jetons: jetonsSurLesFleches(graphe, enCours.marquage) } : {})}
              />
            </CadreDuSchema>
            {enCours ? (
              <Deroulement
                graphe={graphe}
                nomsAppeles={nomsAppeles}
                marquage={enCours.marquage}
                journal={enCours.journal}
                surPas={faireLePas}
                surRecommencer={() => lancerLeDeroulement()}
                surArreter={() => changerDeroule(null)}
                cas={enCours.cas}
                surCas={nommerLeCas}
                garde={enCours.garde}
                surGarder={garderLeRejeu}
              />
            ) : (
              <Lecture
                noeud={noeudMontre}
                graphe={graphe}
                nomAppele={noeudMontre ? (nomsAppeles.get(noeudMontre.id) ?? null) : null}
                genre={genreMontre}
                surGenre={montrerGenre}
                ouverte={legendeOuverte}
                epinglee={legendeEpinglee}
                surOuvrir={(ouverte) => {
                  ouvrirLegende(ouverte);
                  if (!ouverte) montrerGenre(null);
                }}
                surEpingler={(epinglee) => {
                  epinglerLegende(epinglee);
                  ouvrirLegende(epinglee);
                  if (!epinglee) montrerGenre(null);
                }}
                surDerouler={() => lancerLeDeroulement()}
                surPlanche={ouvrirLaPlanche}
              />
            )}
          </section>
          {apparence.recitADroite && poignee}
          {apparence.recitADroite && !recitReplie && recit}
        </main>
      ) : (
        <main className="grid flex-1 place-items-center">
          {/* Le dossier se lit encore : dire « vide » serait faux, et proposer d'écrire, trop tôt. */}
          {enContinu && !branche && !echec ? (
            <p role="status" className="text-[14px] text-encre-douce">{retenu ? t.dossier.lecture(retenu.nom) : ''}</p>
          ) : (
          <div className="text-center">
            <p className="text-[20px] font-semibold">{t.vide.titre}</p>
            <button type="button" onClick={demanderUnProcessus} className={`mt-3 ${PLEIN}`}>
              {t.vide.action}
            </button>
          </div>
          )}
        </main>
      )}
    </div>
    </FournisseurDeTextes>
  );
};
