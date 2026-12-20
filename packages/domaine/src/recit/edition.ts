/**
 * Écrire le récit : ajouter, retirer, déplacer, reformuler une étape ou un chemin.
 * Chaque geste est une fonction pure : elle rend un nouveau processus ou un refus.
 */

import type { GenerateurId, Id } from '../partage/identite';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import {
  accepteLImprevu,
  aDesBords,
  autresReponses,
  avecCheminsChanges,
  cheminsDe,
  creerCheminDeCourse,
  creerCheminDeDecision,
  creerCheminParallele,
  creerCheminInclusif,
  estUnEchange,
  type Chemin,
  type CheminDeCourse,
  type CheminInclusif,
  type DocumentDEtape,
  type NatureDAttente,
  type NoteDEtape,
  parcourir,
  type CheminDeDecision,
  arreteOuPas,
  interrompt,
  dansLOrdreDuCadre,
  estATOutMoment,
  estUnRenvoi,
  toutesLesEtapes,
  type ATOutMoment,
  type Etape,
  type Executant,
  type Imprevu,
  type NatureDuDeclencheur,
  type NatureDuResultat,
  type Partenaire,
  type Processus,
  type Repetition,
} from './recit';

export type Conteneur = Id | 'racine';

/** Réécrit chaque liste d'étapes, de la plus enfouie à la racine. */
export const reecrire = (
  etapes: readonly Etape[],
  conteneur: Conteneur,
  transforme: (liste: readonly Etape[], conteneur: Conteneur) => readonly Etape[],
): readonly Etape[] =>
  transforme(
    etapes.map((etape) => avecCheminsChanges(etape, (c) => ({ ...c, etapes: reecrire(c.etapes, c.id, transforme) }))),
    conteneur,
  );

export const trouverEtape = (etapes: readonly Etape[], id: Id): Etape | null => {
  for (const etape of etapes) {
    if (etape.id === id) return etape;
    for (const chemin of cheminsDe(etape)) {
      const trouvee = trouverEtape(chemin.etapes, id);
      if (trouvee) return trouvee;
    }
  }
  return null;
};

export const trouverChemin = (etapes: readonly Etape[], id: Id): Chemin | null => {
  for (const etape of etapes)
    for (const chemin of cheminsDe(etape)) {
      if (chemin.id === id) return chemin;
      const trouve = trouverChemin(chemin.etapes, id);
      if (trouve) return trouve;
    }
  return null;
};

const listeDe = (processus: Processus, conteneur: Conteneur): readonly Etape[] | null =>
  conteneur === 'racine' ? processus.etapes : (trouverChemin(toutesLesEtapes(processus), conteneur)?.etapes ?? null);

/** Le processus avec ce qui peut y arriver à tout moment ; sans rien, il redevient exactement ce qu'il était, sans trace. */
const avecMoments = (processus: Processus, moments: readonly ATOutMoment[]): Processus => {
  const { aToutMoment: _, ...reste } = processus;
  return moments.length ? { ...reste, aToutMoment: moments } : reste;
};

/** Réécrit chaque liste d'étapes du processus, celle de ce qui peut arriver à tout moment comprise (`a-tout-moment`). */
export const avecEtapes = (processus: Processus, transforme: (liste: readonly Etape[], c: Conteneur) => readonly Etape[]): Processus =>
  avecMoments(
    { ...processus, etapes: reecrire(processus.etapes, 'racine', transforme) },
    reecrire(processus.aToutMoment ?? [], 'a-tout-moment', transforme).filter(estATOutMoment),
  );

/** Remplace une étape par ce que rend `change`, où qu'elle soit. */
const changerEtape = (processus: Processus, etapeId: Id, change: (etape: Etape) => Etape): Processus =>
  avecEtapes(processus, (liste) => liste.map((e) => (e.id === etapeId ? change(e) : e)));

export type Cadre = Partial<Pick<Processus, 'nom' | 'service' | 'declencheur' | 'resultat' | 'beneficiaire'>>;

export const definirCadre = (processus: Processus, cadre: Cadre): Processus => ({ ...processus, ...cadre });

/**
 * Dit ce qui déclenche le processus : une date ou un rythme (`echeance`), un message reçu (`message`),
 * ou `null` pour un événement quelconque. Sans précision, le processus redevient exactement ce qu'il était.
 */
export const definirNatureDuDeclencheur = (processus: Processus, nature: NatureDuDeclencheur | null): Processus => {
  const { natureDuDeclencheur: _, ...reste } = processus;
  return nature === null ? reste : { ...reste, natureDuDeclencheur: nature };
};

/** Dit que le processus s'achève en envoyant un message (`message`), ou sans rien envoyer (`null`). */
export const definirNatureDuResultat = (processus: Processus, nature: NatureDuResultat | null): Processus => {
  const { natureDuResultat: _, ...reste } = processus;
  return nature === null ? reste : { ...reste, natureDuResultat: nature };
};

/**
 * Pose, change ou retire le partenaire d'un élément : `undefined` n'y touche pas, un nom vide le retire.
 * L'élément sans partenaire redevient exactement ce qu'il était, sans trace.
 */
const avecPartenaire = <T extends { readonly partenaire?: Partenaire }>(element: T, partenaire: string | undefined): T => {
  if (partenaire === undefined) return element;
  const { partenaire: _, ...reste } = element;
  return (partenaire.trim() ? { ...reste, partenaire } : reste) as T;
};

/** Dit qui envoie le message qui déclenche le processus, ou à qui part celui qui l'achève ; un nom vide le retire. */
export const definirPartenaire = (processus: Processus, borne: 'declencheur' | 'resultat', partenaire: string): Processus => {
  const cle = borne === 'declencheur' ? 'partenaireDuDeclencheur' : 'partenaireDuResultat';
  const { [cle]: _, ...reste } = processus;
  return partenaire.trim() ? { ...reste, [cle]: partenaire } : reste;
};

/** Insère une étape dans une liste, au rang donné (borné aux extrémités). */
export const insererEtape = (processus: Processus, conteneur: Conteneur, rang: number, etape: Etape): Resultat<Processus> => {
  const liste = listeDe(processus, conteneur);
  if (!liste) return refuser({ motif: 'chemin-introuvable', cheminId: conteneur });
  if (trouverEtape(toutesLesEtapes(processus), etape.id)) return refuser({ motif: 'identifiant-deja-pris', id: etape.id });
  const place = Math.max(0, Math.min(rang, liste.length));
  return reussite(avecEtapes(processus, (l, c) => (c === conteneur ? [...l.slice(0, place), etape, ...l.slice(place)] : l)));
};

/** Prévoit ce qu'on fait si un événement arrive, à n'importe quel moment du processus. */
export const ajouterATOutMoment = (processus: Processus, moment: ATOutMoment): Resultat<Processus> =>
  trouverEtape(toutesLesEtapes(processus), moment.id)
    ? refuser({ motif: 'identifiant-deja-pris', id: moment.id })
    : reussite(avecMoments(processus, [...(processus.aToutMoment ?? []), moment]));

export const retirerEtape = (processus: Processus, etapeId: Id): Resultat<Processus> =>
  trouverEtape(toutesLesEtapes(processus), etapeId)
    ? reussite(avecEtapes(processus, (liste) => liste.filter((e) => e.id !== etapeId)))
    : refuser({ motif: 'etape-introuvable', etapeId });

/** Avance (-1) ou recule (+1) une étape d'un rang dans sa propre liste. */
export const deplacerEtape = (processus: Processus, etapeId: Id, sens: -1 | 1): Resultat<Processus> => {
  if (!trouverEtape(toutesLesEtapes(processus), etapeId)) return refuser({ motif: 'etape-introuvable', etapeId });
  let bouge = false;
  const suivant = avecEtapes(processus, (liste) => {
    const rang = liste.findIndex((e) => e.id === etapeId);
    const cible = rang + sens;
    if (rang < 0 || cible < 0 || cible >= liste.length) return liste;
    bouge = true;
    const copie = [...liste];
    [copie[rang], copie[cible]] = [copie[cible] as Etape, copie[rang] as Etape];
    return copie;
  });
  return bouge ? reussite(suivant) : refuser({ motif: 'deplacement-impossible', etapeId });
};

export interface Reformulation {
  readonly libelle?: string;
  readonly acteur?: string;
  readonly nature?: NatureDAttente;
  /** Pour une activité : une personne la fait (à l'écran, à la main, ou sans le dire), un logiciel seul, ou une règle que l'on applique. */
  readonly executant?: Executant;
  /** Pour une activité, un sous-processus ou un appel : refait pour chaque élément d'une liste ; `null` : fait une fois. */
  readonly repetition?: Repetition | null;
  /** Pour une reprise : la réponse qui poursuit. */
  readonly sortie?: string;
  /** Pour une reprise : la réponse qui fait recommencer. */
  readonly retour?: string;
  /** Pour un envoi ou une attente, événement ou travail : avec qui l'on échange ce message, hors du processus ; vide : personne. */
  readonly partenaire?: string;
  /** Pour ce qui peut arriver à tout moment : on traite à côté (`true`), ou tout s'arrête (`false`). */
  readonly sansInterrompre?: boolean;
  /** Pour un sous-processus : replié dans le schéma (`true`), ou déplié (`false`). */
  readonly replie?: boolean;
}

/** Change les mots d'une étape. Ce qui ne s'applique pas à son type est ignoré. */
export const reformulerEtape = (processus: Processus, etapeId: Id, mots: Reformulation): Resultat<Processus> => {
  if (!trouverEtape(toutesLesEtapes(processus), etapeId)) return refuser({ motif: 'etape-introuvable', etapeId });
  return reussite(
    changerEtape(processus, etapeId, (etape) => {
      if (etape.type === 'parallele') return etape;
      const acteur = mots.acteur ?? etape.acteur;
      if (etape.type === 'course') return { ...etape, acteur };
      if (etape.type === 'appel') {
        const { repetition, ...reste } = etape;
        const suivante = mots.repetition === undefined ? repetition : mots.repetition;
        return { ...reste, acteur, ...(suivante ? { repetition: suivante } : {}) };
      }
      const libelle = mots.libelle ?? etape.libelle;
      if (etape.type === 'attente') return avecPartenaire({ ...etape, acteur, libelle, nature: mots.nature ?? etape.nature }, mots.partenaire);
      if (etape.type === 'envoi') return avecPartenaire({ ...etape, acteur, libelle }, mots.partenaire);
      if (etape.type === 'reprise')
        return { ...etape, acteur, libelle, sortie: mots.sortie ?? etape.sortie, retour: mots.retour ?? etape.retour };
      if (estATOutMoment(etape)) {
        const { sansInterrompre: avant, partenaire, ...reste } = etape.evenement;
        const nature = mots.nature ?? reste.nature;
        const aCote = mots.sansInterrompre ?? avant === true;
        // Seul un message vient de quelqu'un.
        const evenement = avecPartenaire({ nature, ...(aCote ? { sansInterrompre: true as const } : {}), ...(nature === 'message' && partenaire ? { partenaire } : {}) }, nature === 'message' ? mots.partenaire : undefined);
        return { ...etape, acteur, libelle, evenement };
      }
      if (etape.type === 'sous-processus') {
        const { replie, repetition, ...reste } = etape;
        // Déplié, le sous-processus redevient exactement ce qu'il était : aucune trace du repli.
        const plie = mots.replie === undefined ? replie === true : mots.replie;
        const suivante = mots.repetition === undefined ? repetition : mots.repetition;
        return { ...reste, acteur, libelle, ...(plie ? { replie: true as const } : {}), ...(suivante ? { repetition: suivante } : {}) };
      }
      if (etape.type === 'activite') {
        const { repetition, partenaire, ...reste } = etape;
        const suivante = mots.repetition === undefined ? repetition : mots.repetition;
        // Faite une fois, l'activité ne garde aucune trace de la répétition retirée.
        const dite = { ...reste, acteur, libelle, executant: mots.executant ?? etape.executant, ...(suivante ? { repetition: suivante } : {}) };
        // Seul un travail d'envoi ou de réception se fait avec quelqu'un du dehors.
        return estUnEchange(dite) ? avecPartenaire({ ...dite, ...(partenaire ? { partenaire } : {}) }, mots.partenaire) : dite;
      }
      return { ...etape, acteur, libelle };
    }),
  );
};

export const ajouterChemin = (processus: Processus, etapeId: Id, gen: GenerateurId): Resultat<Processus> => {
  const etape = trouverEtape(toutesLesEtapes(processus), etapeId);
  if (!etape) return refuser({ motif: 'etape-introuvable', etapeId });
  if (etape.type !== 'decision' && etape.type !== 'parallele' && etape.type !== 'inclusive' && etape.type !== 'course' && etape.type !== 'reprise') return refuser({ motif: 'etape-sans-chemins', etapeId });
  return reussite(
    changerEtape(processus, etapeId, (e) => {
      if (e.type === 'decision') return { ...e, chemins: [...e.chemins, creerCheminDeDecision(gen)] };
      // Une autre réponse du contrôle : elle sort de la boucle.
      if (e.type === 'reprise') return { ...e, chemins: [...e.chemins, creerCheminDeDecision(gen)] };
      // Un événement de plus dans la course : on propose une réponse, la plus fréquente.
      if (e.type === 'course') return { ...e, chemins: [...e.chemins, creerCheminDeCourse(gen, 'message')] };
      if (e.type === 'parallele') return { ...e, chemins: [...e.chemins, creerCheminParallele(gen)] };
      if (e.type === 'inclusive') return { ...e, chemins: [...e.chemins, creerCheminInclusif(gen)] };
      return e;
    }),
  );
};

const porteurDuChemin = (etapes: readonly Etape[], cheminId: Id): Etape | null => {
  for (const etape of etapes)
    for (const chemin of cheminsDe(etape)) {
      if (chemin.id === cheminId) return etape;
      const plusBas = porteurDuChemin(chemin.etapes, cheminId);
      if (plusBas) return plusBas;
    }
  return null;
};

/**
 * Prévoit ce qu'on fait si l'activité prend trop de temps (`delai`), échoue (`echec`), traîne
 * au point qu'on relance sans l'abandonner (`relance`), ou si un message arrive pendant qu'on la fait
 * (`message`) ; ou, pour un sous-processus, ce qu'on fait quand une de ses étapes fait remonter un problème
 * (`escalade`), quand un message arrive (`message`), une condition devient vraie (`condition`), quand il prend trop de temps (`delai`), traîne (`relance`) ou échoue
 * (`echec`) ; ou, pour un appel, ce qu'on fait quand le processus appelé échoue (`echec`), prend trop de temps (`delai`) ou traîne (`relance`).
 * Une étape porte au plus un imprévu de chaque nature : le second dirait la même chose.
 */
export const ajouterImprevu = (processus: Processus, etapeId: Id, imprevu: Imprevu): Resultat<Processus> => {
  const etape = trouverEtape(toutesLesEtapes(processus), etapeId);
  if (!etape) return refuser({ motif: 'etape-introuvable', etapeId });
  if (imprevu.nature === 'escalade' && etape.type !== 'sous-processus') return refuser({ motif: 'pas-un-sous-processus', etapeId });
  if (!aDesBords(etape) || estATOutMoment(etape) || !accepteLImprevu(etape, imprevu.nature)) return refuser({ motif: 'pas-une-activite', etapeId });
  if ((etape.imprevus ?? []).some((i) => i.nature === imprevu.nature)) return refuser({ motif: 'imprevu-deja-prevu', etapeId, nature: imprevu.nature });
  if (trouverChemin(toutesLesEtapes(processus), imprevu.id)) return refuser({ motif: 'identifiant-deja-pris', id: imprevu.id });
  // Ce qui n'interrompt pas s'achève toujours sur sa propre fin : il n'a pas d'issue à choisir.
  const pose = interrompt(imprevu) ? imprevu : { ...imprevu, fin: null };
  const ranger = (imprevus: readonly Imprevu[]): Imprevu[] => (etape.type === 'sous-processus' ? dansLOrdreDuCadre(imprevus) : [...imprevus]);
  return reussite(
    changerEtape(processus, etapeId, (e) => (aDesBords(e) ? { ...e, imprevus: ranger([...(e.imprevus ?? []), pose]) } : e)),
  );
};

/** L'étape sans l'imprévu donné ; sans imprévu, elle redevient exactement ce qu'elle était, sans trace. */
const sansImprevu = (e: Etape, cheminId: Id): Etape => {
  if (!aDesBords(e)) return e;
  const { imprevus, ...reste } = e;
  const restants = (imprevus ?? []).filter((c) => c.id !== cheminId);
  return restants.length ? { ...reste, imprevus: restants } : reste;
};

/** Un imprévu de l'étape, s'il porte cet identifiant. */
const estUnImprevuDe = (etape: Etape, cheminId: Id): boolean =>
  aDesBords(etape) && (etape.imprevus ?? []).some((i) => i.id === cheminId);

/**
 * Retire un chemin et tout ce qu'il contient. Une décision ou un parallèle garde au moins deux chemins ; un imprévu se
 * retire toujours. D'une reprise, seules les autres réponses se retirent : le travail et les corrections la définissent.
 */
export const retirerChemin = (processus: Processus, cheminId: Id): Resultat<Processus> => {
  const porteur = porteurDuChemin(toutesLesEtapes(processus), cheminId);
  if (!porteur) return refuser({ motif: 'chemin-introuvable', cheminId });
  if (estUnImprevuDe(porteur, cheminId)) return reussite(changerEtape(processus, porteur.id, (e) => sansImprevu(e, cheminId)));
  if (porteur.type === 'reprise' && autresReponses(porteur).some((c) => c.id === cheminId))
    return reussite(changerEtape(processus, porteur.id, (e) => (e.type === 'reprise' ? { ...e, chemins: e.chemins.filter((c) => c.id !== cheminId) } : e)));
  if (porteur.type === 'reprise' || aDesBords(porteur)) return refuser({ motif: 'chemins-fixes', etapeId: porteur.id });
  if (cheminsDe(porteur).length <= 2) return refuser({ motif: 'il-faut-deux-chemins', etapeId: porteur.id });
  return reussite(
    changerEtape(processus, porteur.id, (e) => {
      if (e.type === 'decision') return { ...e, chemins: e.chemins.filter((c) => c.id !== cheminId) };
      if (e.type === 'course') return { ...e, chemins: e.chemins.filter((c) => c.id !== cheminId) };
      if (e.type === 'parallele') return { ...e, chemins: e.chemins.filter((c) => c.id !== cheminId) };
      if (e.type === 'inclusive') return { ...e, chemins: e.chemins.filter((c) => c.id !== cheminId) };
      return e;
    }),
  );
};

/** L'activité qui mentionne ce document, à toute profondeur. */
const porteurDuDocument = (etapes: readonly Etape[], documentId: Id): Etape | null => {
  let trouve: Etape | null = null;
  parcourir(etapes, (e) => {
    if (!trouve && e.type === 'activite' && (e.documents ?? []).some((d) => d.id === documentId)) trouve = e;
  });
  return trouve;
};

/** L'activité avec ses documents changés ; sans document, elle redevient exactement ce qu'elle était, sans trace. */
const avecDocuments = (e: Etape, change: (documents: readonly DocumentDEtape[]) => readonly DocumentDEtape[]): Etape => {
  if (e.type !== 'activite') return e;
  const { documents, ...reste } = e;
  const suivants = change(documents ?? []);
  return suivants.length ? { ...reste, documents: suivants } : reste;
};

/** Dit qu'une activité s'appuie sur un document (`lu`), ou qu'elle en produit un. Seule une activité manie des documents. */
export const ajouterDocument = (processus: Processus, etapeId: Id, doc: DocumentDEtape): Resultat<Processus> => {
  const etape = trouverEtape(toutesLesEtapes(processus), etapeId);
  if (!etape) return refuser({ motif: 'etape-introuvable', etapeId });
  if (etape.type !== 'activite') return refuser({ motif: 'pas-une-activite', etapeId });
  if (porteurDuDocument(toutesLesEtapes(processus), doc.id) || trouverEtape(toutesLesEtapes(processus), doc.id) || trouverChemin(toutesLesEtapes(processus), doc.id))
    return refuser({ motif: 'identifiant-deja-pris', id: doc.id });
  return reussite(changerEtape(processus, etapeId, (e) => avecDocuments(e, (ds) => [...ds, doc])));
};

/** Renomme un document, ou dit qu'il est lu plutôt que produit. */
export const reformulerDocument = (processus: Processus, documentId: Id, mots: { readonly nom?: string; readonly sens?: DocumentDEtape['sens'] }): Resultat<Processus> => {
  const porteur = porteurDuDocument(toutesLesEtapes(processus), documentId);
  if (!porteur) return refuser({ motif: 'document-introuvable', documentId });
  return reussite(
    changerEtape(processus, porteur.id, (e) => avecDocuments(e, (ds) => ds.map((d) => (d.id !== documentId ? d : { ...d, nom: mots.nom ?? d.nom, sens: mots.sens ?? d.sens })))),
  );
};

export const retirerDocument = (processus: Processus, documentId: Id): Resultat<Processus> => {
  const porteur = porteurDuDocument(toutesLesEtapes(processus), documentId);
  if (!porteur) return refuser({ motif: 'document-introuvable', documentId });
  return reussite(changerEtape(processus, porteur.id, (e) => avecDocuments(e, (ds) => ds.filter((d) => d.id !== documentId))));
};

const porteurDeLaNote = (etapes: readonly Etape[], noteId: Id): Etape | null => {
  let trouve: Etape | null = null;
  parcourir(etapes, (e) => {
    if (!trouve && (e.notes ?? []).some((n) => n.id === noteId)) trouve = e;
  });
  return trouve;
};

/** L'étape avec ses notes changées ; sans note, elle redevient exactement ce qu'elle était, sans trace. */
const avecNotes = (e: Etape, change: (notes: readonly NoteDEtape[]) => readonly NoteDEtape[]): Etape => {
  const { notes, ...reste } = e;
  const suivantes = change(notes ?? []);
  return (suivantes.length ? { ...reste, notes: suivantes } : reste) as Etape;
};

/** Écrit une précision sur une étape, quelle qu'elle soit. */
export const ajouterNote = (processus: Processus, etapeId: Id, note: NoteDEtape): Resultat<Processus> => {
  if (!trouverEtape(toutesLesEtapes(processus), etapeId)) return refuser({ motif: 'etape-introuvable', etapeId });
  if (porteurDeLaNote(toutesLesEtapes(processus), note.id) || porteurDuDocument(toutesLesEtapes(processus), note.id) || trouverEtape(toutesLesEtapes(processus), note.id) || trouverChemin(toutesLesEtapes(processus), note.id))
    return refuser({ motif: 'identifiant-deja-pris', id: note.id });
  return reussite(changerEtape(processus, etapeId, (e) => avecNotes(e, (ns) => [...ns, note])));
};

export const reformulerNote = (processus: Processus, noteId: Id, texte: string): Resultat<Processus> => {
  const porteur = porteurDeLaNote(toutesLesEtapes(processus), noteId);
  if (!porteur) return refuser({ motif: 'note-introuvable', noteId });
  return reussite(changerEtape(processus, porteur.id, (e) => avecNotes(e, (ns) => ns.map((n) => (n.id === noteId ? { ...n, texte } : n)))));
};

export const retirerNote = (processus: Processus, noteId: Id): Resultat<Processus> => {
  const porteur = porteurDeLaNote(toutesLesEtapes(processus), noteId);
  if (!porteur) return refuser({ motif: 'note-introuvable', noteId });
  return reussite(changerEtape(processus, porteur.id, (e) => avecNotes(e, (ns) => ns.filter((n) => n.id !== noteId))));
};

export interface ReformulationDeChemin {
  readonly reponse?: string;
  /** Pour un chemin de passerelle inclusive : quand on le suit (« s'il faut du matériel »). */
  readonly condition?: string;
  /** Pour un imprévu ou une course : ce qui arrive (« 15 jours sans réponse », « réponse du client »). */
  readonly libelle?: string;
  /** Pour une course : on attend une date ou un délai, ou un message. */
  readonly nature?: CheminDeCourse['nature'];
  /** `null` : le chemin reprend la suite ; une fin : le processus s'arrête au bout ; un renvoi : on rejoint une étape (question, course ou contrôle). */
  readonly fin?: CheminDeDecision['fin'];
  /** Pour une relance : elle repart à chaque délai (`true`) ou ne part qu'une fois (`false`). Ignoré ailleurs. */
  readonly repete?: boolean;
  /**
   * Pour un message ou une condition qui survient pendant le travail, un problème qui remonte, ou le temps qui passe : on le traite à côté
   * (`true`) ou il interrompt (`false`). Un délai qui n'interrompt plus devient une relance, et l'inverse. Ignoré ailleurs.
   */
  readonly sansInterrompre?: boolean;
  /** Pour un chemin de décision ou à condition : on le suit quand aucun autre ne convient. Un seul par étape. Ignoré ailleurs. */
  readonly parDefaut?: boolean;
  /** Pour un chemin de course ou un message qui arrive pendant le travail : qui l'envoie, hors du processus ; vide : personne. */
  readonly partenaire?: string;
}

/** L'issue d'un chemin de secours : il reprend la suite ou s'arrête, mais ne rejoint pas d'étape ; un renvoi est ignoré. */
const issueDuSecours = (c: Imprevu, mots: ReformulationDeChemin): Imprevu['fin'] => (mots.fin === undefined || estUnRenvoi(mots.fin) ? c.fin : mots.fin);

/**
 * Les mots d'un message qui arrive pendant le travail, ou d'une condition qui devient vraie, et s'il arrête le travail ;
 * pour un message seulement, qui l'envoie. Traité à côté, il n'a
 * pas d'issue à choisir : son chemin s'achève sur sa propre fin, et l'issue qu'il avait est oubliée. Qui interrompt
 * redevient exactement ce qu'il était, sans trace.
 */
const reformulerCeQuiSurvient = (c: Imprevu, mots: ReformulationDeChemin): Imprevu => {
  const { sansInterrompre: avant, ...sans } = c;
  const aCote = mots.sansInterrompre ?? avant === true;
  const base = avecPartenaire({ ...sans, libelle: mots.libelle ?? c.libelle }, c.nature === 'message' ? mots.partenaire : undefined);
  return aCote ? { ...base, sansInterrompre: true, fin: null } : { ...base, fin: issueDuSecours(c, mots) };
};

/**
 * Les mots d'un problème qui remonte, et s'il arrête le sous-processus. Traité à côté, il n'a pas d'issue à choisir, et
 * redevient exactement ce qu'il était, sans trace.
 */
const reformulerCeQuiRemonte = (c: Imprevu, mots: ReformulationDeChemin): Imprevu => {
  const { arrete: avant, ...sans } = c;
  const arrete = mots.sansInterrompre === undefined ? avant === true : !mots.sansInterrompre;
  const base = { ...sans, libelle: mots.libelle ?? c.libelle };
  return arrete ? { ...base, arrete: true, fin: issueDuSecours(c, mots) } : { ...base, fin: null };
};

/**
 * Le temps qui passe arrête le travail (`delai`) ou le laisse continuer (`relance`) : d'un mot, l'un devient l'autre. Son
 * délai et ses étapes restent ; l'issue d'un délai, ou la répétition d'une relance, n'a plus de sens et s'oublie.
 */
const changerLEffetDuTemps = (c: Imprevu, aCote: boolean): Imprevu => {
  const { repete: _, ...sans } = c;
  return { ...sans, nature: aCote ? 'relance' : 'delai', fin: null };
};

/**
 * Désigne le chemin par défaut, ou lève cette désignation. Un seul par étape : en désigner un la lève sur les autres,
 * et un chemin qui ne l'est plus redevient exactement ce qu'il était, sans trace.
 */
const avecDefaut = <C extends CheminDeDecision | CheminInclusif>(chemins: readonly C[], cheminId: Id, parDefaut: boolean | undefined): readonly C[] =>
  parDefaut === undefined
    ? chemins
    : chemins.map((c) => {
        if (c.id === cheminId && parDefaut) return { ...c, parDefaut: true as const };
        if (c.parDefaut === undefined || (c.id !== cheminId && !parDefaut)) return c;
        const { parDefaut: _, ...sans } = c;
        return sans as C;
      });

/** Change la réponse d'un chemin de décision ou les mots d'un imprévu, ou dit que le processus s'y arrête. */
export const reformulerChemin = (processus: Processus, cheminId: Id, mots: ReformulationDeChemin): Resultat<Processus> => {
  const porteur = porteurDuChemin(toutesLesEtapes(processus), cheminId);
  if (!porteur) return refuser({ motif: 'chemin-introuvable', cheminId });
  if (estUnImprevuDe(porteur, cheminId)) {
    const tous = aDesBords(porteur) ? (porteur.imprevus ?? []) : [];
    const avant = tous.find((c) => c.id === cheminId);
    const voulue = avant && (avant.nature === 'delai' || avant.nature === 'relance') && mots.sansInterrompre !== undefined ? (mots.sansInterrompre ? 'relance' : 'delai') : undefined;
    const changeDEffet = voulue !== undefined && voulue !== avant?.nature;
    if (changeDEffet && tous.some((c) => c.nature === voulue)) return refuser({ motif: 'imprevu-deja-prevu', etapeId: porteur.id, nature: voulue });
    const ranger = (imprevus: readonly Imprevu[]): readonly Imprevu[] => (porteur.type === 'sous-processus' ? dansLOrdreDuCadre(imprevus) : imprevus);
    return reussite(
      changerEtape(processus, porteur.id, (e) =>
        !aDesBords(e)
          ? e
          : {
              ...e,
              imprevus: ranger((e.imprevus ?? []).map((trouve) => {
                if (trouve.id !== cheminId) return trouve;
                const c = changeDEffet ? changerLEffetDuTemps(trouve, voulue === 'relance') : trouve;
                if (arreteOuPas(c.nature)) return reformulerCeQuiSurvient(c, mots);
                if (c.nature === 'escalade') return reformulerCeQuiRemonte(c, mots);
                // Une relance n'a pas d'issue à choisir : elle s'achève toujours sur sa propre fin.
                const change = { ...c, libelle: mots.libelle ?? c.libelle, fin: interrompt(c) ? issueDuSecours(c, mots) : c.fin };
                // Seule une relance se répète ; une fois, elle redevient exactement ce qu'elle était, sans trace.
                if (c.nature !== 'relance' || mots.repete === undefined) return change;
                const { repete: _, ...unique } = change;
                return mots.repete ? { ...unique, repete: true as const } : unique;
              })),
            },
      ),
    );
  }
  if (porteur.type === 'course')
    return reussite(
      changerEtape(processus, porteur.id, (e) =>
        e.type !== 'course'
          ? e
          : {
              ...e,
              chemins: e.chemins.map((c) =>
                c.id !== cheminId
                  ? c
                  : avecPartenaire({ ...c, libelle: mots.libelle ?? c.libelle, nature: mots.nature ?? c.nature, fin: mots.fin === undefined ? c.fin : mots.fin }, mots.partenaire),
              ),
            },
      ),
    );
  if (porteur.type === 'inclusive')
    return reussite(
      changerEtape(processus, porteur.id, (e) =>
        e.type !== 'inclusive' ? e : { ...e, chemins: avecDefaut(e.chemins.map((c) => (c.id !== cheminId ? c : { ...c, condition: mots.condition ?? c.condition })), cheminId, mots.parDefaut) },
      ),
    );
  // Une autre réponse du contrôle. Elle n'a pas de chemin par défaut : « sinon » se dirait de celle qui poursuit.
  if (porteur.type === 'reprise' && autresReponses(porteur).some((c) => c.id === cheminId))
    return reussite(
      changerEtape(processus, porteur.id, (e) =>
        e.type !== 'reprise'
          ? e
          : { ...e, chemins: e.chemins.map((c) => (c.id !== cheminId || !('reponse' in c) ? c : { ...c, reponse: mots.reponse ?? c.reponse, fin: mots.fin === undefined ? c.fin : mots.fin })) },
      ),
    );
  if (porteur.type !== 'decision') return refuser({ motif: 'pas-un-chemin-de-decision', cheminId });
  return reussite(
    changerEtape(processus, porteur.id, (e) =>
      e.type !== 'decision'
        ? e
        : {
            ...e,
            chemins: avecDefaut(
              e.chemins.map((c) => (c.id !== cheminId ? c : { ...c, reponse: mots.reponse ?? c.reponse, fin: mots.fin === undefined ? c.fin : mots.fin })),
              cheminId,
              mots.parDefaut,
            ),
          },
    ),
  );
};
