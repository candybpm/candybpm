/**
 * Six gestes, puis un mot. On raconte d'abord ce qui se passe (« on attend »), puis l'on précise d'un mot (« une date »,
 * « une réponse », « le premier qui arrive ») : l'étape change alors de symbole, en gardant ce qui est déjà raconté.
 * Un mot qui ferait perdre du texte ou des étapes est refusé : c'est à la personne de les retirer d'abord.
 */

import type { GenerateurId, Id } from '../partage/identite';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import { verifierBonneFormation } from './bonne-formation';
import { reecrire, trouverEtape } from './edition';
import {
  acteurs,
  cheminsDe,
  creerActivite,
  creerAppel,
  creerAttente,
  creerCheminDeCourse,
  creerCourse,
  creerDecision,
  creerEnvoi,
  creerEscalade,
  creerReprise,
  creerSousProcessus,
  estUneBase,
  parcourir,
  EXECUTANTS,
  type CheminDeCourse,
  type Etape,
  type Executant,
  type NatureDAttente,
  type Processus,
} from './recit';

export type Geste = 'faire' | 'attendre' | 'prevenir' | 'separer' | 'recommencer' | 'regrouper';

export type Mot =
  | Executant
  | 'echeance'
  | 'message'
  | 'condition'
  | 'premier'
  | 'envoi'
  | 'escalade'
  | 'un-seul'
  | 'tous'
  | 'plusieurs'
  | 'reprise'
  | 'sur-place'
  | 'ailleurs';

/** Les six gestes, dans l'ordre où l'on les propose, et leurs mots, le plus courant d'abord. */
export const MOTS_DU_GESTE: Readonly<Record<Geste, readonly Mot[]>> = {
  faire: EXECUTANTS,
  attendre: ['echeance', 'message', 'condition', 'premier'],
  prevenir: ['envoi', 'escalade'],
  separer: ['un-seul', 'tous', 'plusieurs'],
  recommencer: ['reprise'],
  regrouper: ['sur-place', 'ailleurs'],
};

export const GESTES = Object.keys(MOTS_DU_GESTE) as readonly Geste[];

/** Le mot qui dit l'étape telle qu'elle est. */
export const motDe = (etape: Etape): Mot => {
  switch (etape.type) {
    case 'activite':
      return etape.executant;
    case 'attente':
      return etape.nature;
    case 'course':
      return 'premier';
    case 'decision':
      return 'un-seul';
    case 'parallele':
      return 'tous';
    case 'inclusive':
      return 'plusieurs';
    case 'sous-processus':
      return 'sur-place';
    case 'appel':
      return 'ailleurs';
    case 'envoi':
    case 'escalade':
    case 'reprise':
      return etape.type;
  }
};

export const gesteDe = (etape: Etape): Geste => GESTES.find((g) => MOTS_DU_GESTE[g].includes(motDe(etape)))!;

const dit = (texte: string | undefined): boolean => !!texte?.trim();
const raconte = (c: CheminDeCourse): boolean => dit(c.libelle) || dit(c.partenaire) || c.etapes.length > 0 || c.fin !== null;

/** « Oui » et « Non », les réponses d'une décision neuve : posées par l'outil, elles ne comptent pas comme un récit. */
const REPONSES_NEUVES = ['Oui', 'Non'] as const;

type Separation = Extract<Etape, { type: 'decision' | 'parallele' | 'inclusive' }>;

/** Les chemins d'une séparation, sous une forme commune : ce qui fait prendre chacun, et ce qu'on y fait. */
const separer = (etape: Separation, mot: Mot, acteur: string): Etape | null => {
  const neuves = etape.type === 'decision' && etape.chemins.length === 2 && etape.chemins.every((c, i) => c.reponse === REPONSES_NEUVES[i]);
  const chemins = etape.chemins.map((c) => ({
    id: c.id,
    etapes: c.etapes,
    quand: 'reponse' in c ? (neuves ? '' : c.reponse) : 'condition' in c ? c.condition : '',
    defaut: 'parDefaut' in c && c.parDefaut ? { parDefaut: true as const } : {},
    fin: 'fin' in c ? c.fin : null,
  }));
  const commun = { id: etape.id, ...(etape.notes ? { notes: etape.notes } : {}) };
  const question = etape.type === 'parallele' ? { libelle: '', acteur } : { libelle: etape.libelle, acteur: etape.acteur };
  if (mot === 'un-seul') {
    const vierges = chemins.length === 2 && chemins.every((c) => !dit(c.quand));
    return { ...commun, type: 'decision', ...question, chemins: chemins.map((c, i) => ({ id: c.id, reponse: vierges ? REPONSES_NEUVES[i]! : c.quand, etapes: c.etapes, fin: c.fin, ...c.defaut })) };
  }
  // Seule une décision peut finir le processus au bout d'un chemin : les autres se rejoignent toujours.
  if (chemins.some((c) => c.fin !== null)) return null;
  if (mot === 'plusieurs') return { ...commun, type: 'inclusive', ...question, chemins: chemins.map((c) => ({ id: c.id, condition: c.quand, etapes: c.etapes, ...c.defaut })) };
  if (dit(question.libelle) || chemins.some((c) => dit(c.quand) || 'parDefaut' in c.defaut)) return null;
  return { ...commun, type: 'parallele', chemins: chemins.map((c) => ({ id: c.id, etapes: c.etapes })) };
};

const estUnExecutant = (mot: Mot): mot is Executant => (EXECUTANTS as readonly Mot[]).includes(mot);

const natureDe = (mot: Mot): NatureDAttente => (mot === 'message' || mot === 'condition' ? mot : 'echeance');

/** L'étape dite avec un autre mot du même geste ; `null` si ce mot perdrait quelque chose, ou n'est pas de ce geste. */
const dire = (etape: Etape, mot: Mot, gen: GenerateurId, acteur: string): Etape | null => {
  if (mot === motDe(etape)) return etape;
  if (!MOTS_DU_GESTE[gesteDe(etape)].includes(mot)) return null;
  const garde = { id: etape.id, ...(etape.notes ? { notes: etape.notes } : {}) };
  switch (etape.type) {
    case 'activite':
      // Le couloir d'un logiciel porte son nom : tant que rien n'est raconté, on n'y laisse pas la personne reprise de l'étape d'avant.
      if (!estUnExecutant(mot)) return null;
      if (dit(etape.libelle)) return { ...etape, executant: mot };
      return { ...etape, executant: mot, acteur: mot !== 'logiciel' ? etape.acteur || acteur : etape.acteur === acteur ? '' : etape.acteur };
    case 'attente': {
      if (mot !== 'premier') return { ...etape, nature: natureDe(mot) };
      const neuve = creerCourse(gen, etape.acteur);
      const { libelle, partenaire } = etape;
      return {
        ...neuve,
        ...garde,
        chemins: neuve.chemins.map((c, i) => {
          // Une date prend la place du délai ; une réponse ou une condition, celle du premier chemin.
          const place = etape.nature === 'echeance' ? c.nature === 'echeance' : i === 0;
          return place ? { ...c, nature: etape.nature, libelle, ...(partenaire ? { partenaire } : {}) } : c;
        }),
      };
    }
    case 'course': {
      const racontes = etape.chemins.filter(raconte);
      const seul = racontes[0] ?? creerCheminDeCourse(gen, 'message');
      if (racontes.length > 1 || seul.etapes.length || seul.fin) return null;
      return { ...creerAttente(gen, etape.acteur, seul.libelle, natureDe(mot)), ...garde, ...(seul.partenaire ? { partenaire: seul.partenaire } : {}) };
    }
    case 'envoi':
      return dit(etape.partenaire) ? null : { ...creerEscalade(gen, etape.acteur, etape.libelle), ...garde };
    case 'escalade':
      return { ...creerEnvoi(gen, etape.acteur, etape.libelle), ...garde };
    case 'decision':
    case 'parallele':
    case 'inclusive':
      return separer(etape, mot, acteur);
    case 'sous-processus': {
      if (dit(etape.libelle) || etape.imprevus?.length || etape.chemins.some((c) => c.etapes.length)) return null;
      return { ...creerAppel(gen, etape.acteur), ...garde, ...(etape.repetition ? { repetition: etape.repetition } : {}) };
    }
    case 'appel':
      return etape.processusId !== null || etape.imprevus?.length ? null : { ...creerSousProcessus(gen, etape.acteur), ...garde, ...(etape.repetition ? { repetition: etape.repetition } : {}) };
    case 'reprise':
      return null;
  }
};

/** Ce mot peut-il dire l'étape sans rien perdre de ce qui est raconté ? */
export const peutSeDire = (etape: Etape, mot: Mot): boolean => dire(etape, mot, (prefixe) => prefixe, '') !== null;

/**
 * Dit l'étape avec un autre mot du même geste. Son identifiant, ses notes, son texte et ses chemins restent.
 * `acteur` : qui agit dans l'étape d'avant, repris par une étape qui n'a pas le sien (« en même temps »).
 */
export const changerDeMot = (processus: Processus, etapeId: Id, mot: Mot, gen: GenerateurId, acteur = ''): Resultat<Processus> => {
  const etape = trouverEtape(processus.etapes, etapeId);
  if (!etape) return refuser({ motif: 'etape-introuvable', etapeId });
  const dite = dire(etape, mot, gen, acteur);
  if (!dite) return refuser({ motif: 'mot-qui-perdrait', etapeId });
  return reussite({ ...processus, etapes: reecrire(processus.etapes, 'racine', (liste) => liste.map((e) => (e.id === etapeId ? dite : e))) });
};

/**
 * L'étape neuve que pose un geste : dite avec `mot`, s'il est de ce geste, ou avec le plus courant. Dans un sous-processus,
 * on n'en regroupe pas un second.
 */
export const creerParGeste = (geste: Geste, gen: GenerateurId, acteur: string, dedans: boolean, mot?: Mot): Etape => {
  const neuve = creerLePlusCourant(geste, gen, acteur, dedans);
  if (mot === undefined || (dedans && mot === 'sur-place')) return neuve;
  return dire(neuve, mot, gen, acteur) ?? neuve;
};

const creerLePlusCourant = (geste: Geste, gen: GenerateurId, acteur: string, dedans: boolean): Etape => {
  switch (geste) {
    case 'faire':
      return creerActivite(gen, acteur);
    case 'attendre':
      return creerAttente(gen, acteur);
    case 'prevenir':
      return creerEnvoi(gen, acteur);
    case 'separer':
      return creerDecision(gen, acteur);
    case 'recommencer':
      return creerReprise(gen, acteur);
    case 'regrouper':
      return dedans ? creerAppel(gen, acteur) : creerSousProcessus(gen, acteur);
  }
};

/** Ce qu'une étape perdrait en changeant de geste : on le dit à la personne avant, pour qu'elle tranche. */
export type Perte =
  | { readonly quoi: 'texte'; readonly texte: string }
  /** Les réponses, les conditions ou les événements écrits à l'entrée de ses chemins. */
  | { readonly quoi: 'entrees'; readonly textes: readonly string[] }
  | { readonly quoi: 'etapes' | 'issues' | 'imprevus' | 'documents' | 'bases'; readonly nombre: number }
  | { readonly quoi: 'repetition'; readonly texte: string }
  | { readonly quoi: 'partenaire'; readonly texte: string }
  | { readonly quoi: 'appel' }
  /** Rien ne s'efface, mais les étapes de ces acteurs passent dans le couloir de l'acteur du sous-processus. */
  | { readonly quoi: 'couloirs'; readonly noms: readonly string[]; readonly vers: string };

export interface Changement {
  readonly processus: Processus;
  /** L'étape à montrer ensuite : la même, ou le bloc qui la contient désormais. */
  readonly etapeId: Id;
  readonly pertes: readonly Perte[];
}

const perdues = (avant: Etape, apres: Etape): Perte[] => {
  const pertes: Perte[] = [];
  if ('libelle' in avant && dit(avant.libelle) && !('libelle' in apres)) pertes.push({ quoi: 'texte', texte: avant.libelle.trim() });
  const chemins = cheminsDe(avant);
  const entrees =
    avant.type === 'reprise'
      ? [avant.sortie, avant.retour]
      : avant.type === 'decision' || avant.type === 'inclusive' || avant.type === 'course'
        ? avant.chemins.map((c) => ('reponse' in c ? c.reponse : 'condition' in c ? c.condition : c.libelle))
        : [];
  if (!(entrees.length === 2 && entrees.every((e, i) => e === REPONSES_NEUVES[i])) && entrees.some(dit)) pertes.push({ quoi: 'entrees', textes: entrees.filter(dit).map((e) => e.trim()) });
  const compter = (quoi: 'etapes' | 'issues' | 'imprevus' | 'documents' | 'bases', nombre: number) => nombre > 0 && pertes.push({ quoi, nombre });
  let etapes = 0;
  for (const c of chemins) parcourir(c.etapes, () => etapes++);
  compter('etapes', etapes);
  compter('issues', chemins.filter((c) => 'fin' in c && c.fin !== null).length);
  compter('imprevus', 'imprevus' in avant ? (avant.imprevus ?? []).length : 0);
  const pieces = avant.type === 'activite' ? (avant.documents ?? []) : [];
  compter('documents', pieces.filter((d) => !estUneBase(d)).length);
  compter('bases', pieces.filter(estUneBase).length);
  if ('repetition' in avant && avant.repetition && !('repetition' in apres)) pertes.push({ quoi: 'repetition', texte: avant.repetition.quoi.trim() });
  if ('partenaire' in avant && dit(avant.partenaire) && !('partenaire' in apres)) pertes.push({ quoi: 'partenaire', texte: avant.partenaire!.trim() });
  if (avant.type === 'course') for (const c of avant.chemins) if (dit(c.partenaire)) pertes.push({ quoi: 'partenaire', texte: c.partenaire!.trim() });
  if (avant.type === 'appel' && avant.processusId !== null) pertes.push({ quoi: 'appel' });
  return pertes;
};

/** `neuve`, avec ce que `avant` peut lui donner : sa place, ses notes, son acteur, son texte, et ce que les deux savent porter. */
const reprendre = (avant: Etape, neuve: Etape): Etape => {
  const acteur = avant.type !== 'parallele' && dit(avant.acteur) ? { acteur: avant.acteur } : {};
  const libelle = 'libelle' in avant && 'libelle' in neuve ? { libelle: avant.libelle } : {};
  // Un message garde celui avec qui on l'échange ; l'attendre, c'est alors attendre une réponse.
  const partenaire =
    'partenaire' in avant && dit(avant.partenaire) && (avant.type !== 'attente' || avant.nature === 'message')
      ? neuve.type === 'envoi'
        ? { partenaire: avant.partenaire }
        : neuve.type === 'attente'
          ? { partenaire: avant.partenaire, nature: 'message' as const }
          : {}
      : {};
  const repetition = 'repetition' in avant && avant.repetition && (neuve.type === 'activite' || neuve.type === 'appel') ? { repetition: avant.repetition } : {};
  return { ...neuve, ...acteur, ...libelle, ...partenaire, ...repetition, ...(avant.notes ? { notes: avant.notes } : {}), id: avant.id } as Etape;
};

const contientUnSousProcessus = (etape: Etape): boolean => {
  let trouve = false;
  parcourir([etape], (e) => (trouve ||= e.type === 'sous-processus'));
  return trouve;
};

/**
 * Change le geste d'une étape : `neuve` (voir `creerParGeste`) prend sa place et ce qu'elle peut en garder ; `pertes` dit
 * le reste, que l'appelant fait valider. Un sous-processus ou une boucle n'efface rien : il prend l'étape en dedans,
 * telle quelle. C'est refusé quand le récit obtenu serait moins bien formé : une issue du processus dans un
 * sous-processus, par exemple.
 */
export const changerDeGeste = (processus: Processus, etapeId: Id, neuve: Etape): Resultat<Changement> => {
  const avant = trouverEtape(processus.etapes, etapeId);
  if (!avant) return refuser({ motif: 'etape-introuvable', etapeId });
  if (gesteDe(avant) === gesteDe(neuve)) return refuser({ motif: 'deja-ce-geste', etapeId });
  const avec = (apres: Etape): Processus => ({ ...processus, etapes: reecrire(processus.etapes, 'racine', (liste) => liste.map((e) => (e.id === etapeId ? apres : e))) });
  if (neuve.type !== 'sous-processus' && neuve.type !== 'reprise') {
    const apres = reprendre(avant, neuve);
    return reussite({ processus: avec(apres), etapeId, pertes: perdues(avant, apres) });
  }
  const dedans = acteurs({ ...processus, etapes: [avant] });
  const sien = avant.type === 'parallele' ? '' : avant.acteur.trim();
  const acteur = sien || (dedans.length === 1 ? dedans[0]! : neuve.acteur);
  if (neuve.type === 'reprise') {
    const [corps, correction] = neuve.chemins;
    const apres: Etape = { ...neuve, acteur, chemins: [{ ...corps!, etapes: [avant] }, correction!] };
    return bienEnveloppe(processus, avec(apres)) ? reussite({ processus: avec(apres), etapeId: neuve.id, pertes: [] }) : refuser({ motif: 'bloc-impossible', etapeId });
  }
  if (contientUnSousProcessus(avant)) return refuser({ motif: 'bloc-impossible', etapeId });
  // Dans un sous-processus, l'étape est chez l'acteur du cadre : elle n'a plus besoin du sien.
  const contenu: Etape = avant.type === 'parallele' ? avant : { ...avant, acteur: '' };
  const apres: Etape = { ...neuve, acteur, chemins: neuve.chemins.map((c) => ({ ...c, etapes: [contenu] })) };
  if (!bienEnveloppe(processus, avec(apres))) return refuser({ motif: 'bloc-impossible', etapeId });
  const deplaces = dedans.filter((nom) => nom !== acteur.trim());
  return reussite({ processus: avec(apres), etapeId: neuve.id, pertes: deplaces.length ? [{ quoi: 'couloirs', noms: deplaces, vers: acteur.trim() }] : [] });
};

/** Mettre l'étape dans un bloc ne doit rien casser : pas un constat de plus. */
const bienEnveloppe = (avant: Processus, apres: Processus): boolean => verifierBonneFormation(apres).length <= verifierBonneFormation(avant).length;
