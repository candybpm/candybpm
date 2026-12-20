/**
 * Reconnaître un atelier dans une donnée venue d'ailleurs (fichier, mémoire du
 * navigateur). Rien de ce qui est lu n'est cru sur parole : la forme est
 * vérifiée champ par champ, sinon la donnée est rejetée en entier.
 */

import { ECHANGES, estUnEchange, EXECUTANTS, MODES_DE_REPETITION } from '../recit/recit';
import type { ATOutMoment, Atelier, Chemin, CheminDeCourse, CheminDeDecision, CheminInclusif, CibleDeConseil, ConseilEcarte, DocumentDEtape, NatureDAttente, Etape, Executant, Fin, Issue, NoteDEtape, Imprevu, Processus, Rejeu, Repetition } from '../recit/recit';
import { arreteOuPas, interrompt } from '../recit/recit';

type Champs = Record<string, unknown>;

/**
 * Au-delà de cette profondeur, une donnée n'est pas un récit qu'on raconte (chaque niveau de chemin en compte quatre) :
 * elle est rejetée avant d'être parcourue, plutôt que d'épuiser la pile en la vérifiant.
 */
const PROFONDEUR_MAX = 400;

/** La donnée dépasse-t-elle cette profondeur ? Parcours sans récursion. */
const tropProfonde = (donnee: unknown, max = PROFONDEUR_MAX): boolean => {
  const pile: [unknown, number][] = [[donnee, 0]];
  while (pile.length) {
    const [v, n] = pile.pop() as [unknown, number];
    if (typeof v !== 'object' || v === null) continue;
    if (n >= max) return true;
    for (const x of Object.values(v)) pile.push([x, n + 1]);
  }
  return false;
};

const objet = (v: unknown): v is Champs => typeof v === 'object' && v !== null && !Array.isArray(v);
const texte = (v: unknown): v is string => typeof v === 'string';
const textes = (o: Champs, ...cles: string[]): boolean => cles.every((c) => texte(o[c]));
/**
 * Le partenaire d'un élément : absent, ou un nom non vide. Rend ce qu'il faut étaler dans l'élément,
 * ou `null` si le fichier dit autre chose : un partenaire vide ne s'écrit pas, il s'omet.
 */
const partenaire = (v: unknown, cle = 'partenaire'): Record<string, string> | null =>
  v === undefined ? {} : texte(v) && v.trim() ? { [cle]: v } : null;
const liste = <T>(v: unknown, un: (x: unknown) => T | null): T[] | null => {
  if (!Array.isArray(v)) return null;
  const sortie = v.map(un);
  return sortie.every((x) => x !== null) ? (sortie as T[]) : null;
};

/**
 * Une issue : un libellé, et `arreteTout` ou `echec` à `true` seulement, s'il est dit, jamais les deux ; toute autre
 * valeur est un fichier mal formé.
 */
const fin = (v: unknown): Fin | null => {
  if (!objet(v) || !texte(v.libelle)) return null;
  if ((v.arreteTout !== undefined && v.arreteTout !== true) || (v.echec !== undefined && v.echec !== true) || (v.arreteTout && v.echec)) return null;
  return { libelle: v.libelle, ...(v.arreteTout ? { arreteTout: true as const } : {}), ...(v.echec ? { echec: true as const } : {}) };
};

/** Au bout d'un chemin de question ou de course : une fin, ou l'étape qu'on rejoint, jamais les deux. Une cible absente du récit n'est pas mal formée : la bonne formation la signale. */
const issueDeChemin = (v: unknown): Issue | null => (objet(v) && 'rejoint' in v ? (texte(v.rejoint) && Object.keys(v).length === 1 ? { rejoint: v.rejoint } : null) : fin(v));

/** Le chemin par défaut se dit `true`, ou ne se dit pas : toute autre valeur est un fichier mal formé. */
const parDefaut = (v: unknown): { parDefaut?: true } | null => (v === undefined ? {} : v === true ? { parDefaut: true } : null);

/** On ne suit par défaut qu'un chemin : deux désignés, et le récit ne dit plus lequel. */
const unSeulDefaut = (chemins: readonly { readonly parDefaut?: true }[]): boolean => chemins.filter((c) => c.parDefaut).length <= 1;

const chemin = (decision: boolean) => (v: unknown): Chemin | null => {
  if (!objet(v) || !texte(v.id)) return null;
  const etapes = liste(v.etapes, etape);
  if (!etapes) return null;
  if (!decision) return { id: v.id, etapes };
  const defaut = parDefaut(v.parDefaut);
  if (!texte(v.reponse) || !defaut) return null;
  if (v.fin === null) return { id: v.id, reponse: v.reponse, etapes, fin: null, ...defaut };
  const issue = issueDeChemin(v.fin);
  return issue ? { id: v.id, reponse: v.reponse, etapes, fin: issue, ...defaut } : null;
};

/** Ce sur quoi une étape est refaite ; absente, la clé l'est aussi : un fichier d'avant se relit à l'identique. */
const repetition = (r: unknown): { repetition?: Repetition } | null => {
  if (r === undefined) return {};
  if (!objet(r) || !texte(r.quoi)) return null;
  const mode = MODES_DE_REPETITION.find((m) => m === r.mode);
  return mode ? { repetition: { quoi: r.quoi, mode } } : null;
};

const imprevu = (v: unknown): Imprevu | null => {
  if (!objet(v) || !textes(v, 'id', 'libelle') || (v.nature !== 'delai' && v.nature !== 'echec' && v.nature !== 'relance' && v.nature !== 'escalade' && v.nature !== 'message' && v.nature !== 'condition'))
    return null;
  const etapes = liste(v.etapes, etape);
  if (!etapes) return null;
  const nature: Imprevu['nature'] = v.nature;
  // Seule une relance se répète, et cela se dit par `true` : toute autre valeur est un fichier mal formé.
  if (v.repete !== undefined && (v.repete !== true || nature !== 'relance')) return null;
  // Seuls un message et une condition se traitent à côté ; seul un message nomme qui l'envoie.
  if (v.sansInterrompre !== undefined && (v.sansInterrompre !== true || !arreteOuPas(nature))) return null;
  // Seule une escalade dit qu'elle arrête : un délai et un échec le font toujours.
  if (v.arrete !== undefined && (v.arrete !== true || nature !== 'escalade')) return null;
  const avec = nature === 'message' ? partenaire(v.partenaire) : v.partenaire === undefined ? {} : null;
  if (!avec) return null;
  const base = {
    id: v.id as string,
    nature,
    libelle: v.libelle as string,
    etapes,
    ...(v.repete === true ? { repete: true as const } : {}),
    ...(v.sansInterrompre === true ? { sansInterrompre: true as const } : {}),
    ...(v.arrete === true ? { arrete: true as const } : {}),
    ...avec,
  };
  // Ce qui n'interrompt pas s'achève toujours sur sa propre fin : un fichier qui lui donnerait une issue est mal formé.
  if (v.fin === null) return { ...base, fin: null };
  if (!interrompt(base)) return null;
  const issue = fin(v.fin);
  return issue ? { ...base, fin: issue } : null;
};

const documentDEtape = (v: unknown): DocumentDEtape | null =>
  objet(v) && textes(v, 'id', 'nom') && (v.sens === 'lu' || v.sens === 'produit') && (v.nature === undefined || v.nature === 'base')
    ? { id: v.id as string, nom: v.nom as string, sens: v.sens, ...(v.nature === 'base' ? { nature: 'base' as const } : {}) }
    : null;

const cheminInclusif = (v: unknown): CheminInclusif | null => {
  if (!objet(v) || !textes(v, 'id', 'condition')) return null;
  const etapes = liste(v.etapes, etape);
  const defaut = parDefaut(v.parDefaut);
  return etapes && defaut ? { id: v.id as string, condition: v.condition as string, etapes, ...defaut } : null;
};

const estUnExecutant = (v: unknown): v is Executant => [...EXECUTANTS, ...ECHANGES].includes(v as Executant);
const natureDAttente = (v: unknown): v is NatureDAttente => v === 'echeance' || v === 'message' || v === 'condition';

const cheminDeCourse = (v: unknown): CheminDeCourse | null => {
  if (!objet(v) || !textes(v, 'id', 'libelle') || !natureDAttente(v.nature)) return null;
  const etapes = liste(v.etapes, etape);
  if (!etapes) return null;
  const nature = v.nature;
  const avec = partenaire(v.partenaire);
  if (!avec) return null;
  const base = { id: v.id as string, nature, libelle: v.libelle as string, etapes, ...avec };
  if (v.fin === null) return { ...base, fin: null };
  const issue = issueDeChemin(v.fin);
  return issue ? { ...base, fin: issue } : null;
};

const noteDEtape = (v: unknown): NoteDEtape | null => (objet(v) && textes(v, 'id', 'texte') ? { id: v.id as string, texte: v.texte as string } : null);

/** Toute étape peut porter des notes ; sans note, la clé est absente : une liste vide est un fichier mal formé. */
const etape = (v: unknown): Etape | null => {
  const sans = etapeSansNotes(v);
  if (!sans || !objet(v) || v.notes === undefined) return sans;
  const notes = liste(v.notes, noteDEtape);
  return notes && notes.length ? ({ ...sans, notes } as Etape) : null;
};

const etapeSansNotes = (v: unknown): Etape | null => {
  if (!objet(v) || !texte(v.id)) return null;
  const id = v.id;
  switch (v.type) {
    case 'activite':
      // Un fichier d'avant la distinction n'a pas d'exécutant : ses activités sont faites par des personnes.
      if (v.executant !== undefined && !estUnExecutant(v.executant)) return null;
      if (!textes(v, 'libelle', 'acteur')) return null;
      {
        const activite = { id, type: 'activite', libelle: v.libelle as string, acteur: v.acteur as string, executant: v.executant ?? 'personne' } as const;
        // Sans imprévu ni répétition, la clé est absente : un fichier d'avant se relit à l'identique.
        const imprevus = v.imprevus === undefined ? [] : liste(v.imprevus, imprevu);
        // Une activité ne rattrape pas d'escalade : seul un sous-processus le fait.
        if (!imprevus || imprevus.some((i) => i.nature === 'escalade')) return null;
        const refaite = repetition(v.repetition);
        if (!refaite) return null;
        // Sans document, la clé est absente : une liste vide est un fichier mal formé.
        const documents = v.documents === undefined ? [] : liste(v.documents, documentDEtape);
        if (!documents || (v.documents !== undefined && !documents.length)) return null;
        // Seul un travail d'envoi ou de réception nomme quelqu'un du dehors.
        const avec = partenaire(v.partenaire);
        if (!avec || (avec.partenaire !== undefined && !estUnEchange(activite))) return null;
        return {
          ...activite,
          ...avec,
          ...(imprevus.length ? { imprevus } : {}),
          ...(documents.length ? { documents } : {}),
          ...refaite,
        };
      }
    case 'attente': {
      const avec = partenaire(v.partenaire);
      return avec && textes(v, 'libelle', 'acteur') && natureDAttente(v.nature)
        ? { id, type: 'attente', nature: v.nature, libelle: v.libelle as string, acteur: v.acteur as string, ...avec }
        : null;
    }
    case 'envoi': {
      const avec = partenaire(v.partenaire);
      return avec && textes(v, 'libelle', 'acteur') ? { id, type: 'envoi', libelle: v.libelle as string, acteur: v.acteur as string, ...avec } : null;
    }
    case 'jalon':
      return textes(v, 'libelle', 'acteur') ? { id, type: 'jalon', libelle: v.libelle as string, acteur: v.acteur as string } : null;
    case 'escalade':
      return textes(v, 'libelle', 'acteur') ? { id, type: 'escalade', libelle: v.libelle as string, acteur: v.acteur as string } : null;
    case 'appel': {
      const refait = repetition(v.repetition);
      // Son bord prévoit l'échec du processus appelé, son délai, une relance, un message, au plus un de chaque ; sans rien, la clé est absente.
      const imprevus = v.imprevus === undefined ? [] : liste(v.imprevus, imprevu);
      if (!imprevus || new Set(imprevus.map((i) => i.nature)).size < imprevus.length || imprevus.some((i) => i.nature === 'escalade' || i.nature === 'condition')) return null;
      return refait && texte(v.acteur) && (v.processusId === null || texte(v.processusId))
        ? { id, type: 'appel', processusId: v.processusId, acteur: v.acteur, ...refait, ...(imprevus.length ? { imprevus } : {}) }
        : null;
    }
    case 'decision': {
      const chemins = liste(v.chemins, chemin(true));
      return chemins && unSeulDefaut(chemins as never) && textes(v, 'libelle', 'acteur')
        ? { id, type: 'decision', libelle: v.libelle as string, acteur: v.acteur as string, chemins: chemins as never }
        : null;
    }
    case 'course': {
      const chemins = liste(v.chemins, cheminDeCourse);
      return chemins && texte(v.acteur) ? { id, type: 'course', acteur: v.acteur, chemins } : null;
    }
    case 'parallele': {
      const chemins = liste(v.chemins, chemin(false));
      return chemins ? { id, type: 'parallele', chemins } : null;
    }
    case 'inclusive': {
      const chemins = liste(v.chemins, cheminInclusif);
      return chemins && unSeulDefaut(chemins) && textes(v, 'libelle', 'acteur') ? { id, type: 'inclusive', libelle: v.libelle as string, acteur: v.acteur as string, chemins } : null;
    }
    case 'reprise': {
      // Le travail et les corrections, puis les autres réponses du contrôle, s'il en a : sans chemin par défaut.
      const boucle = Array.isArray(v.chemins) ? liste(v.chemins.slice(0, 2), chemin(false)) : null;
      const autres = Array.isArray(v.chemins) ? liste(v.chemins.slice(2), chemin(true)) : null;
      const chemins = boucle?.length === 2 && autres?.every((c) => !('parDefaut' in c)) ? [...boucle, ...(autres as CheminDeDecision[])] : null;
      return chemins && textes(v, 'libelle', 'acteur', 'sortie', 'retour')
        ? { id, type: 'reprise', libelle: v.libelle as string, acteur: v.acteur as string, sortie: v.sortie as string, retour: v.retour as string, chemins }
        : null;
    }
    case 'sous-processus': {
      const chemins = liste(v.chemins, chemin(false));
      // Replié se dit par `true` ; déplié, la clé est absente. Toute autre valeur est un fichier mal formé.
      if (v.replie !== undefined && v.replie !== true) return null;
      // Un sous-processus de la suite n'attend pas d'événement : voir `aToutMoment`.
      if (v.evenement !== undefined) return null;
      // Son bord porte une escalade, une relance, un message, une condition, un délai, son échec, au plus un de chaque ; sans rien, la clé est absente.
      const imprevus = v.imprevus === undefined ? [] : liste(v.imprevus, imprevu);
      if (!imprevus || new Set(imprevus.map((i) => i.nature)).size < imprevus.length) return null;
      const refait = repetition(v.repetition);
      return refait && chemins && chemins.length === 1 && textes(v, 'libelle', 'acteur')
        ? {
            id,
            type: 'sous-processus',
            libelle: v.libelle as string,
            acteur: v.acteur as string,
            chemins,
            ...(v.replie === true ? { replie: true as const } : {}),
            ...refait,
            ...(imprevus.length ? { imprevus } : {}),
          }
        : null;
    }
    default:
      return null;
  }
};

/** Ce qui peut arriver à tout moment : un sous-processus que lance un événement, toujours déplié, fait une fois, sans rien sur son bord. */
const aToutMoment = (v: unknown): ATOutMoment | null => {
  if (!objet(v) || !objet(v.evenement)) return null;
  const sp = etape({ ...v, evenement: undefined });
  if (sp?.type !== 'sous-processus' || sp.replie || sp.repetition || sp.imprevus) return null;
  const { nature, sansInterrompre } = v.evenement;
  if (!natureDAttente(nature) || (sansInterrompre !== undefined && sansInterrompre !== true)) return null;
  const avec = nature === 'message' ? partenaire(v.evenement.partenaire) : v.evenement.partenaire === undefined ? {} : null;
  return avec && { ...sp, evenement: { nature, ...(sansInterrompre ? { sansInterrompre } : {}), ...avec } };
};

const rejeu = (v: unknown): Rejeu | null => {
  if (!objet(v) || !textes(v, 'id', 'cas', 'date', 'remarque', 'empreinte')) return null;
  if (v.verdict !== 'conforme' && v.verdict !== 'ecart') return null;
  const parcours = liste(v.parcours, (x) => (texte(x) ? x : null));
  if (!parcours) return null;
  const { id, cas, date, remarque, empreinte } = v as Record<string, string>;
  return { id: id as string, cas: cas as string, date: date as string, parcours, verdict: v.verdict, remarque: remarque as string, empreinte: empreinte as string };
};

const CHAMPS_DU_CADRE = ['nom', 'service', 'declencheur', 'resultat', 'beneficiaire'] as const;

const cibleDeConseil = (v: unknown): CibleDeConseil | null => {
  if (!objet(v)) return null;
  if (v.sorte === 'processus') return { sorte: 'processus' };
  if (v.sorte === 'etape') return texte(v.etapeId) ? { sorte: 'etape', etapeId: v.etapeId } : null;
  const champ = v.sorte === 'cadre' ? CHAMPS_DU_CADRE.find((c) => c === v.champ) : undefined;
  return champ ? { sorte: 'cadre', champ } : null;
};

/** Un écart sans motif n'apprend rien à personne : il est mal formé. Une règle inconnue, elle, est gardée telle quelle. */
const conseilEcarte = (v: unknown): ConseilEcarte | null => {
  if (!objet(v) || !textes(v, 'regle', 'objet', 'motif', 'date', 'empreinte')) return null;
  const cible = cibleDeConseil(v.cible);
  const { regle, objet: releve, motif, date, empreinte } = v as Record<string, string>;
  return cible && motif?.trim() ? { regle: regle as string, objet: releve as string, cible, motif, date: date as string, empreinte: empreinte as string } : null;
};

/** Rend le processus si la donnée en a exactement la forme, `null` sinon. Un processus d'avant les rejeux n'en a aucun. */
export const reconnaitreProcessus = (v: unknown): Processus | null => {
  if (tropProfonde(v)) return null;
  return processus(v);
};

const processus = (v: unknown): Processus | null => {
  if (!objet(v) || !textes(v, 'id', 'nom', 'service', 'declencheur', 'resultat', 'beneficiaire')) return null;
  const etapes = liste(v.etapes, etape);
  const rejeux = v.rejeux === undefined ? [] : liste(v.rejeux, rejeu);
  const ecartes = v.conseilsEcartes === undefined ? [] : liste(v.conseilsEcartes, conseilEcarte);
  // Sans rien qui puisse arriver à tout moment, la clé est absente : une liste vide est un fichier mal formé.
  const moments = v.aToutMoment === undefined ? [] : liste(v.aToutMoment, aToutMoment);
  if (!etapes || !rejeux || !ecartes || !moments || (v.aToutMoment !== undefined && !moments.length)) return null;
  const a = v.avancement;
  if (a !== undefined && a !== 'a-relire' && a !== 'valide') return null;
  const m = v.modification;
  if (m !== undefined && !(objet(m) && textes(m, 'par', 'le'))) return null;
  const nature = v.natureDuDeclencheur;
  if (nature !== undefined && nature !== 'echeance' && nature !== 'message' && nature !== 'condition') return null;
  const auBout = v.natureDuResultat;
  if (auBout !== undefined && auBout !== 'message' && auBout !== 'arret') return null;
  const deQui = partenaire(v.partenaireDuDeclencheur, 'partenaireDuDeclencheur');
  const versQui = partenaire(v.partenaireDuResultat, 'partenaireDuResultat');
  if (!deQui || !versQui) return null;
  const { id, nom, service, declencheur, resultat, beneficiaire } = v as Record<string, string>;
  return { id: id as string, nom: nom as string, service: service as string, declencheur: declencheur as string, resultat: resultat as string, beneficiaire: beneficiaire as string, etapes, ...(moments.length ? { aToutMoment: moments } : {}), rejeux,
    ...(nature ? { natureDuDeclencheur: nature } : {}), ...(auBout ? { natureDuResultat: auBout } : {}), ...deQui, ...versQui, ...(ecartes.length ? { conseilsEcartes: ecartes } : {}), ...(a ? { avancement: a } : {}), ...(objet(m) ? { modification: { par: m.par as string, le: m.le as string } } : {}) };
};

/** Rend l'atelier si la donnée en a exactement la forme, `null` sinon. */
export const reconnaitreAtelier = (donnee: unknown): Atelier | null => {
  if (!objet(donnee) || !objet(donnee.processus) || tropProfonde(donnee)) return null;
  const sortie: Record<string, Processus> = {};
  for (const [cle, valeur] of Object.entries(donnee.processus)) {
    const p = processus(valeur);
    // `__proto__` changerait le prototype de l'objet au lieu d'y ranger un processus.
    if (!p || p.id !== cle || cle === '__proto__') return null;
    sortie[cle] = p;
  }
  return { processus: sortie };
};
