/**
 * Reconnaître un atelier dans une donnée venue d'ailleurs (fichier, mémoire du
 * navigateur). Rien de ce qui est lu n'est cru sur parole : la forme est
 * vérifiée champ par champ, sinon la donnée est rejetée en entier.
 */

import type { Atelier, Chemin, CheminDeCourse, CheminInclusif, DocumentDEtape, Etape, Fin, NoteDEtape, Imprevu, Processus, Rejeu } from '../recit/recit';
import { interrompt } from '../recit/recit';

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

const chemin = (decision: boolean) => (v: unknown): Chemin | null => {
  if (!objet(v) || !texte(v.id)) return null;
  const etapes = liste(v.etapes, etape);
  if (!etapes) return null;
  if (!decision) return { id: v.id, etapes };
  if (!texte(v.reponse)) return null;
  if (v.fin === null) return { id: v.id, reponse: v.reponse, etapes, fin: null };
  const issue = fin(v.fin);
  return issue ? { id: v.id, reponse: v.reponse, etapes, fin: issue } : null;
};

const imprevu = (v: unknown): Imprevu | null => {
  if (!objet(v) || !textes(v, 'id', 'libelle') || (v.nature !== 'delai' && v.nature !== 'echec' && v.nature !== 'relance' && v.nature !== 'escalade' && v.nature !== 'message'))
    return null;
  const etapes = liste(v.etapes, etape);
  if (!etapes) return null;
  const nature: Imprevu['nature'] = v.nature;
  // Seule une relance se répète, et cela se dit par `true` : toute autre valeur est un fichier mal formé.
  if (v.repete !== undefined && (v.repete !== true || nature !== 'relance')) return null;
  // Seul un message se traite à côté, ou nomme qui l'envoie.
  if (v.sansInterrompre !== undefined && (v.sansInterrompre !== true || nature !== 'message')) return null;
  const avec = nature === 'message' ? partenaire(v.partenaire) : v.partenaire === undefined ? {} : null;
  if (!avec) return null;
  const base = {
    id: v.id as string,
    nature,
    libelle: v.libelle as string,
    etapes,
    ...(v.repete === true ? { repete: true as const } : {}),
    ...(v.sansInterrompre === true ? { sansInterrompre: true as const } : {}),
    ...avec,
  };
  // Ce qui n'interrompt pas s'achève toujours sur sa propre fin : un fichier qui lui donnerait une issue est mal formé.
  if (v.fin === null) return { ...base, fin: null };
  if (!interrompt(base)) return null;
  const issue = fin(v.fin);
  return issue ? { ...base, fin: issue } : null;
};

const documentDEtape = (v: unknown): DocumentDEtape | null =>
  objet(v) && textes(v, 'id', 'nom') && (v.sens === 'lu' || v.sens === 'produit') ? { id: v.id as string, nom: v.nom as string, sens: v.sens } : null;

const cheminInclusif = (v: unknown): CheminInclusif | null => {
  if (!objet(v) || !textes(v, 'id', 'condition')) return null;
  const etapes = liste(v.etapes, etape);
  return etapes ? { id: v.id as string, condition: v.condition as string, etapes } : null;
};

const cheminDeCourse = (v: unknown): CheminDeCourse | null => {
  if (!objet(v) || !textes(v, 'id', 'libelle') || (v.nature !== 'echeance' && v.nature !== 'message')) return null;
  const etapes = liste(v.etapes, etape);
  if (!etapes) return null;
  const nature: CheminDeCourse['nature'] = v.nature === 'message' ? 'message' : 'echeance';
  const avec = partenaire(v.partenaire);
  if (!avec) return null;
  const base = { id: v.id as string, nature, libelle: v.libelle as string, etapes, ...avec };
  if (v.fin === null) return { ...base, fin: null };
  const issue = fin(v.fin);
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
      if (v.executant !== undefined && v.executant !== 'personne' && v.executant !== 'logiciel') return null;
      if (!textes(v, 'libelle', 'acteur')) return null;
      {
        const activite = { id, type: 'activite', libelle: v.libelle as string, acteur: v.acteur as string, executant: v.executant ?? 'personne' } as const;
        // Sans imprévu ni répétition, la clé est absente : un fichier d'avant se relit à l'identique.
        const imprevus = v.imprevus === undefined ? [] : liste(v.imprevus, imprevu);
        // Une activité ne rattrape pas d'escalade : seul un sous-processus le fait.
        if (!imprevus || imprevus.some((i) => i.nature === 'escalade')) return null;
        const r = v.repetition;
        if (r !== undefined && !(objet(r) && texte(r.quoi) && (r.mode === 'a-la-suite' || r.mode === 'en-meme-temps'))) return null;
        // Sans document, la clé est absente : une liste vide est un fichier mal formé.
        const documents = v.documents === undefined ? [] : liste(v.documents, documentDEtape);
        if (!documents || (v.documents !== undefined && !documents.length)) return null;
        return {
          ...activite,
          ...(imprevus.length ? { imprevus } : {}),
          ...(documents.length ? { documents } : {}),
          ...(objet(r) ? { repetition: { quoi: r.quoi as string, mode: r.mode === 'a-la-suite' ? 'a-la-suite' : 'en-meme-temps' } as const } : {}),
        };
      }
    case 'attente': {
      const avec = partenaire(v.partenaire);
      return avec && textes(v, 'libelle', 'acteur') && (v.nature === 'echeance' || v.nature === 'message')
        ? { id, type: 'attente', nature: v.nature, libelle: v.libelle as string, acteur: v.acteur as string, ...avec }
        : null;
    }
    case 'envoi': {
      const avec = partenaire(v.partenaire);
      return avec && textes(v, 'libelle', 'acteur') ? { id, type: 'envoi', libelle: v.libelle as string, acteur: v.acteur as string, ...avec } : null;
    }
    case 'escalade':
      return textes(v, 'libelle', 'acteur') ? { id, type: 'escalade', libelle: v.libelle as string, acteur: v.acteur as string } : null;
    case 'appel':
      return texte(v.acteur) && (v.processusId === null || texte(v.processusId))
        ? { id, type: 'appel', processusId: v.processusId, acteur: v.acteur }
        : null;
    case 'decision': {
      const chemins = liste(v.chemins, chemin(true));
      return chemins && textes(v, 'libelle', 'acteur')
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
      return chemins && textes(v, 'libelle', 'acteur') ? { id, type: 'inclusive', libelle: v.libelle as string, acteur: v.acteur as string, chemins } : null;
    }
    case 'reprise': {
      const chemins = liste(v.chemins, chemin(false));
      return chemins && chemins.length === 2 && textes(v, 'libelle', 'acteur', 'sortie', 'retour')
        ? { id, type: 'reprise', libelle: v.libelle as string, acteur: v.acteur as string, sortie: v.sortie as string, retour: v.retour as string, chemins }
        : null;
    }
    case 'sous-processus': {
      const chemins = liste(v.chemins, chemin(false));
      // Replié se dit par `true` ; déplié, la clé est absente. Toute autre valeur est un fichier mal formé.
      if (v.replie !== undefined && v.replie !== true) return null;
      // Son bord rattrape une escalade, son échec, au plus un de chaque ; sans rien, la clé est absente.
      const imprevus = v.imprevus === undefined ? [] : liste(v.imprevus, imprevu);
      if (!imprevus || !imprevus.every((i) => i.nature === 'escalade' || i.nature === 'echec') || new Set(imprevus.map((i) => i.nature)).size < imprevus.length) return null;
      return chemins && chemins.length === 1 && textes(v, 'libelle', 'acteur')
        ? {
            id,
            type: 'sous-processus',
            libelle: v.libelle as string,
            acteur: v.acteur as string,
            chemins,
            ...(v.replie === true ? { replie: true as const } : {}),
            ...(imprevus.length ? { imprevus } : {}),
          }
        : null;
    }
    default:
      return null;
  }
};

const rejeu = (v: unknown): Rejeu | null => {
  if (!objet(v) || !textes(v, 'id', 'cas', 'date', 'remarque', 'empreinte')) return null;
  if (v.verdict !== 'conforme' && v.verdict !== 'ecart') return null;
  const parcours = liste(v.parcours, (x) => (texte(x) ? x : null));
  if (!parcours) return null;
  const { id, cas, date, remarque, empreinte } = v as Record<string, string>;
  return { id: id as string, cas: cas as string, date: date as string, parcours, verdict: v.verdict, remarque: remarque as string, empreinte: empreinte as string };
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
  if (!etapes || !rejeux) return null;
  const a = v.avancement;
  if (a !== undefined && a !== 'a-relire' && a !== 'valide') return null;
  const m = v.modification;
  if (m !== undefined && !(objet(m) && textes(m, 'par', 'le'))) return null;
  const nature = v.natureDuDeclencheur;
  if (nature !== undefined && nature !== 'echeance' && nature !== 'message') return null;
  const auBout = v.natureDuResultat;
  if (auBout !== undefined && auBout !== 'message' && auBout !== 'arret') return null;
  const deQui = partenaire(v.partenaireDuDeclencheur, 'partenaireDuDeclencheur');
  const versQui = partenaire(v.partenaireDuResultat, 'partenaireDuResultat');
  if (!deQui || !versQui) return null;
  const { id, nom, service, declencheur, resultat, beneficiaire } = v as Record<string, string>;
  return { id: id as string, nom: nom as string, service: service as string, declencheur: declencheur as string, resultat: resultat as string, beneficiaire: beneficiaire as string, etapes, rejeux,
    ...(nature ? { natureDuDeclencheur: nature } : {}), ...(auBout ? { natureDuResultat: auBout } : {}), ...deQui, ...versQui, ...(a ? { avancement: a } : {}), ...(objet(m) ? { modification: { par: m.par as string, le: m.le as string } } : {}) };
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
