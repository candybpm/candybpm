/**
 * Le fichier d'un processus (ADR « stockage des récits », brouillon) : un processus par
 * fichier, portable, écrit sur un geste explicite et relu sans rien croire sur parole.
 *
 * Le fichier porte aussi le nom et le service des processus appelés : ouvert dans un autre
 * atelier, il sait dire lesquels manquent. Rouvrir un processus déjà présent et différent
 * ne l'écrase jamais sans choix : on le remplace, ou on l'ouvre comme une copie.
 */

import { appels, avecCheminsChanges, estATOutMoment, estUnRenvoi, parcourir, toutesLesEtapes, type ConseilEcarte, type Atelier, type Etape, type GenerateurId, type Id, type Processus } from '../recit/recit';
import { ranger } from '../partage/ranger';
import { refuser, reussite, type Resultat } from '../partage/resultat';
import { ajouterProcessus, atteint, remplacerProcessus } from './atelier';
import { reconnaitreProcessus } from './reconnaitre';

export const FORMAT_DU_FICHIER = 'atelier-de-processus/processus';
export const VERSION_DU_FICHIER = 1;

/** Ce qu'on sait d'un processus appelé, pour le reconnaître ou dire qu'il manque. */
export interface ProcessusAppele {
  readonly id: Id;
  readonly nom: string;
  readonly service: string;
}

export interface FichierDeProcessus {
  readonly format: typeof FORMAT_DU_FICHIER;
  readonly version: typeof VERSION_DU_FICHIER;
  readonly processus: Processus;
  readonly appeles: readonly ProcessusAppele[];
}

/** Le contenu du fichier d'un processus de l'atelier ; `null` s'il n'existe pas. */
export const versFichier = (atelier: Atelier, id: Id): FichierDeProcessus | null => {
  const processus = atelier.processus[id];
  if (!processus) return null;
  const appeles = [...new Set(appels(processus))].flatMap((a) => {
    const p = atelier.processus[a];
    return p ? [{ id: p.id, nom: p.nom, service: p.service }] : [];
  });
  return { format: FORMAT_DU_FICHIER, version: VERSION_DU_FICHIER, processus, appeles };
};

/** Pourquoi une donnée n'est pas un fichier de processus lisible. */
export type LectureDuFichier =
  | { readonly ok: true; readonly fichier: FichierDeProcessus }
  | { readonly ok: false; readonly pourquoi: 'pas-un-fichier-de-processus' | 'version-inconnue' };

const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Relit un fichier venu d'ailleurs : la forme est vérifiée champ par champ, sinon tout est rejeté. */
export const lireFichier = (donnee: unknown): LectureDuFichier => {
  if (!objet(donnee) || donnee.format !== FORMAT_DU_FICHIER) return { ok: false, pourquoi: 'pas-un-fichier-de-processus' };
  if (donnee.version !== VERSION_DU_FICHIER) return { ok: false, pourquoi: 'version-inconnue' };
  const processus = reconnaitreProcessus(donnee.processus);
  if (!processus || !Array.isArray(donnee.appeles)) return { ok: false, pourquoi: 'pas-un-fichier-de-processus' };
  const appeles: ProcessusAppele[] = [];
  for (const a of donnee.appeles) {
    if (!objet(a) || typeof a.id !== 'string' || typeof a.nom !== 'string' || typeof a.service !== 'string')
      return { ok: false, pourquoi: 'pas-un-fichier-de-processus' };
    appeles.push({ id: a.id, nom: a.nom, service: a.service });
  }
  return { ok: true, fichier: { format: FORMAT_DU_FICHIER, version: VERSION_DU_FICHIER, processus, appeles } };
};

/** Ce que l'ouverture ferait : ajouter un nouveau processus, ne rien changer, ou demander quoi faire. */
export const comparerAuFichier = (atelier: Atelier, fichier: FichierDeProcessus): 'nouveau' | 'identique' | 'different' => {
  const present = atelier.processus[fichier.processus.id];
  if (!present) return 'nouveau';
  return JSON.stringify(ranger(present)) === JSON.stringify(ranger(fichier.processus)) ? 'identique' : 'different';
};

/** Les processus que ce fichier appelle et que l'atelier n'a pas. */
export const appelesManquants = (atelier: Atelier, fichier: FichierDeProcessus): ProcessusAppele[] =>
  [...new Set(appels(fichier.processus))]
    .filter((id) => !atelier.processus[id] && id !== fichier.processus.id)
    .map((id) => fichier.appeles.find((a) => a.id === id) ?? { id, nom: '', service: '' });

const PREFIXES: Record<Etape['type'], string> = { activite: 'act', attente: 'att', envoi: 'env', escalade: 'esc', jalon: 'jal', decision: 'dec', course: 'crs', parallele: 'par', inclusive: 'inc', reprise: 'rep', appel: 'app', 'sous-processus': 'sp' };

/** Le même récit, avec des identifiants neufs partout : une copie qui ne se confond avec rien. */
const renumeroter = (etapes: readonly Etape[], gen: GenerateurId): Etape[] =>
  etapes.map((etape): Etape => {
    const id = gen(PREFIXES[etape.type]);
    const copie = { ...avecCheminsChanges(etape, (c) => ({ ...c, id: gen('ch'), etapes: renumeroter(c.etapes, gen) })), id };
    // Les documents d'une activité ont leurs propres identifiants : la copie en prend de neufs, elle aussi.
    const avecDocs: Etape = copie.type === 'activite' && copie.documents ? { ...copie, documents: copie.documents.map((d) => ({ ...d, id: gen('doc') })) } : copie;
    return avecDocs.notes ? { ...avecDocs, notes: avecDocs.notes.map((n) => ({ ...n, id: gen('note') })) } : avecDocs;
  });

/** Les renvois désignent l'étape qu'ils rejoignent par son identifiant : dans la copie, ils mènent à la même étape, renumérotée. */
const suivreLesRenvois = (apres: readonly Etape[], nouveau: ReadonlyMap<Id, Id>): Etape[] =>
  apres.map((etape) =>
    avecCheminsChanges(etape, (c) => {
      const copie = { ...c, etapes: suivreLesRenvois(c.etapes, nouveau) };
      return 'fin' in copie && estUnRenvoi(copie.fin) ? { ...copie, fin: { rejoint: nouveau.get(copie.fin.rejoint) ?? copie.fin.rejoint } } : copie;
    }),
  );

const copierLesEtapes = (etapes: readonly Etape[], gen: GenerateurId): Etape[] => {
  const apres = renumeroter(etapes, gen);
  const [de, vers]: [Id[], Id[]] = [[], []];
  parcourir(etapes, (e) => de.push(e.id));
  parcourir(apres, (e) => vers.push(e.id));
  return suivreLesRenvois(apres, new Map(de.map((id, i) => [id, vers[i] as Id])));
};

/** Les conseils écartés désignent leur étape par son identifiant : dans la copie, ils suivent la même étape, renumérotée. */
const suivreLesEtapes = (ecarts: readonly ConseilEcarte[], avant: readonly Etape[], apres: readonly Etape[]): ConseilEcarte[] => {
  const [de, vers]: [Id[], Id[]] = [[], []];
  parcourir(avant, (e) => de.push(e.id));
  parcourir(apres, (e) => vers.push(e.id));
  return ecarts.map((e) => (e.cible.sorte === 'etape' ? { ...e, cible: { sorte: 'etape', etapeId: vers[de.indexOf(e.cible.etapeId)] ?? e.cible.etapeId } } : e));
};

export type Ouverture = 'ajouter' | 'remplacer' | 'copie';

/**
 * Fait entrer le processus du fichier dans l'atelier. `ajouter` refuse un identifiant déjà
 * pris ; `remplacer` écrase le processus présent ; `copie` l'ajoute à côté, renuméroté.
 * Les refus du domaine valent ici comme ailleurs : aucun appel circulaire n'entre.
 */
export const ouvrirFichier = (
  atelier: Atelier,
  fichier: FichierDeProcessus,
  comment: Ouverture,
  gen: GenerateurId,
): Resultat<{ readonly atelier: Atelier; readonly processusId: Id }> => {
  const p = fichier.processus;
  // Un processus ajouté peut fermer une boucle : un processus présent l'appelait déjà, et il le rappelle.
  const sansBoucle = (r: Resultat<Atelier>, ajoute: Processus) => {
    if (!r.ok) return r;
    const boucle = appels(ajoute).find((cible) => atteint(r.valeur, cible, ajoute.id));
    return boucle === undefined
      ? reussite({ atelier: r.valeur, processusId: ajoute.id })
      : refuser({ motif: 'appel-circulaire', processusId: ajoute.id, cibleId: boucle });
  };
  switch (comment) {
    case 'ajouter':
      return sansBoucle(ajouterProcessus(atelier, p), p);
    case 'remplacer': {
      const r = remplacerProcessus(atelier, p);
      return r.ok ? reussite({ atelier: r.valeur, processusId: p.id }) : r;
    }
    case 'copie': {
      const id = gen('proc');
      const etapes = copierLesEtapes(p.etapes, gen);
      const moments = p.aToutMoment ? { aToutMoment: copierLesEtapes(p.aToutMoment, gen).filter(estATOutMoment) } : {};
      const suivis = p.conseilsEcartes ? { conseilsEcartes: suivreLesEtapes(p.conseilsEcartes, toutesLesEtapes(p), toutesLesEtapes({ etapes, ...moments })) } : {};
      const copie: Processus = { ...p, id, etapes, ...moments, ...suivis };
      return sansBoucle(ajouterProcessus(atelier, copie), copie);
    }
  }
};
