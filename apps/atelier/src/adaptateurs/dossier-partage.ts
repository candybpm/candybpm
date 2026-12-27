/**
 * Le dossier partagé, par l'accès aux fichiers du navigateur (ADR « stockage des récits »,
 * D3, premier chemin). Il n'existe que dans les navigateurs Chromium (Chrome, Edge) ; ailleurs
 * l'adaptateur est absent et l'atelier garde le téléchargement et l'ouverture de fichiers.
 *
 * Le dossier choisi est retenu d'une visite à l'autre, dans la base du navigateur : on le
 * rouvre d'un clic, et le navigateur redemande alors la permission d'y écrire.
 */
import type { Processus } from '@atelier/domaine';

/** Un fichier de processus lu dans le dossier. */
export interface FichierDuDossier {
  readonly nom: string;
  readonly texte: string;
}

/** Un dossier ouvert, où l'on a le droit de lire et d'écrire. */
export interface DossierPartage {
  readonly nom: string;
  /** Les fichiers de processus du dossier (`*.processus.json`), sans les sous-dossiers. */
  lister(): Promise<FichierDuDossier[]>;
  /** Le texte d'un fichier, `null` s'il n'existe pas. */
  lire(nom: string): Promise<string | null>;
  ecrire(nom: string, texte: string): Promise<void>;
  /** Retient ce qu'on sait des fichiers du dossier, pour la prochaine visite. */
  memoriser(connus: Readonly<Record<string, string>>): Promise<void>;
}

/** Le dossier de la dernière visite, et ce qu'on savait alors de ses fichiers. */
export interface DossierRetenu {
  readonly nom: string;
  /** Le texte de chaque fichier tel qu'on l'avait lu ou écrit : sans lui, toute différence serait un conflit. */
  readonly connus: Readonly<Record<string, string>>;
  rouvrir(): Promise<DossierPartage | null>;
}

/** Un dossier d'où un processus peut aussi être retiré. Celui du navigateur n'en est pas un : ses fichiers y restent. */
export interface Retrait {
  /** Ce que devient le processus si on le supprime, à lire avant de confirmer ; `null` s'il n'est pas dans le dossier. */
  explication(processusId: string): string | null;
  /** Le retire du dossier ; échoue, sans rien changer, si un collègue l'a enregistré depuis notre lecture. */
  retirer(processusId: string): Promise<void>;
}

/** Le dossier a répondu, et c'est non : le message se montre tel quel, là où une panne se raconte autrement. */
export class RefusDuDossier extends Error {}

/** L'accès aux dossiers : en choisir un, ou rouvrir celui de la dernière visite. */
export interface AccesAuxDossiers {
  /** Demande un dossier ; `null` si la personne renonce. */
  choisir(): Promise<DossierPartage | null>;
  /** Le dossier de la dernière visite, à rouvrir d'un geste ; `null` s'il n'y en a pas. */
  retenu(): Promise<DossierRetenu | null>;
  /** Présent : supprimer un processus le retire aussi du dossier. */
  readonly retrait?: Retrait;
  /**
   * Présent : le dossier s'ouvre de lui-même, et tout changement d'un de ses processus s'y enregistre sans qu'on le
   * demande, signé de ce nom. Celui du navigateur ne l'est pas : on y enregistre soi-même.
   */
  readonly enContinu?: {
    readonly signataire: string;
    /** Pour une page bâtie sur l'atelier : ce que devient un processus qu'un geste de la personne vient de changer. */
    readonly apresUnGeste?: (avant: Processus, apres: Processus) => Processus;
  };
}

export const EXTENSION = '.processus.json';

// L'accès aux fichiers n'est pas encore dans les types du DOM livrés avec TypeScript : on décrit ce dont on se sert.
interface Poignee {
  readonly kind: 'file' | 'directory';
  readonly name: string;
}
interface PoigneeDeFichier extends Poignee {
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(texte: string): Promise<void>; close(): Promise<void> }>;
}
interface PoigneeDeDossier extends Poignee {
  values(): AsyncIterable<Poignee>;
  getFileHandle(nom: string, options?: { create?: boolean }): Promise<PoigneeDeFichier>;
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
}
type FenetreAvecDossiers = Window & { showDirectoryPicker(o: { id?: string; mode: 'readwrite' }): Promise<PoigneeDeDossier> };

const BASE = 'atelier-de-processus';
const MAGASIN = 'dossier';
const CLE = 'partage';
const CONNUS = 'connus';

const base = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const demande = indexedDB.open(BASE, 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
    demande.onsuccess = () => resolve(demande.result);
    demande.onerror = () => reject(demande.error);
  });

const ranger = async (valeurs: Readonly<Record<string, unknown>>): Promise<void> => {
  const db = await base();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MAGASIN, 'readwrite');
    for (const [cle, valeur] of Object.entries(valeurs)) tx.objectStore(MAGASIN).put(valeur, cle);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
};

const relire = async <T,>(cle: string): Promise<T | null> => {
  const db = await base();
  const valeur = await new Promise<T | null>((resolve, reject) => {
    const demande = db.transaction(MAGASIN).objectStore(MAGASIN).get(cle);
    demande.onsuccess = () => resolve((demande.result as T | undefined) ?? null);
    demande.onerror = () => reject(demande.error);
  });
  db.close();
  return valeur;
};

const ouvert = (poignee: PoigneeDeDossier): DossierPartage => ({
  nom: poignee.name,
  async lister() {
    const fichiers: FichierDuDossier[] = [];
    for await (const entree of poignee.values()) {
      if (entree.kind !== 'file' || !entree.name.endsWith(EXTENSION)) continue;
      fichiers.push({ nom: entree.name, texte: await (await (entree as PoigneeDeFichier).getFile()).text() });
    }
    return fichiers.sort((a, b) => a.nom.localeCompare(b.nom));
  },
  async lire(nom) {
    try {
      return await (await (await poignee.getFileHandle(nom)).getFile()).text();
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') return null;
      throw e;
    }
  },
  async ecrire(nom, texte) {
    const flux = await (await poignee.getFileHandle(nom, { create: true })).createWritable();
    await flux.write(texte);
    await flux.close();
  },
  memoriser: (connus) => ranger({ [CONNUS]: connus }),
});

/** L'accès aux dossiers de ce navigateur, ou `null` s'il ne le permet pas. */
export const dossiersDuNavigateur = (): AccesAuxDossiers | null => {
  if (typeof window === 'undefined' || !('showDirectoryPicker' in window)) return null;
  const fenetre = window as unknown as FenetreAvecDossiers;
  return {
    async choisir() {
      try {
        const poignee = await fenetre.showDirectoryPicker({ id: BASE, mode: 'readwrite' });
        // Retenir le dossier ne doit jamais retarder sa lecture : on n'attend pas.
        void ranger({ [CLE]: poignee, [CONNUS]: {} }).catch(() => undefined);
        return ouvert(poignee);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return null;
        throw e;
      }
    },
    async retenu() {
      const poignee = await relire<PoigneeDeDossier>(CLE).catch(() => null);
      if (!poignee) return null;
      const connus = (await relire<Record<string, string>>(CONNUS).catch(() => null)) ?? {};
      return {
        nom: poignee.name,
        connus,
        async rouvrir() {
          const accorde =
            (await poignee.queryPermission({ mode: 'readwrite' })) === 'granted' ||
            (await poignee.requestPermission({ mode: 'readwrite' })) === 'granted';
          return accorde ? ouvert(poignee) : null;
        },
      };
    },
  };
};
