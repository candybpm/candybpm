/**
 * L'état de l'écran : l'atelier, le processus ouvert, et de quoi revenir en arrière.
 * Fonctions pures. Toute règle métier reste dans le domaine : ici on appelle, on
 * range le résultat, ou on garde le refus pour le dire à l'utilisateur.
 */

import {
  avecModification,
  remplacerProcessus,
  reussite,
  type Atelier,
  type Id,
  type Modification,
  type Processus,
  type Refus,
  type Resultat,
} from '@atelier/domaine';

export interface Instantane {
  readonly atelier: Atelier;
  readonly ouvert: Id | null;
}

export interface Etat extends Instantane {
  readonly passe: readonly Instantane[];
  readonly futur: readonly Instantane[];
  /** Le dernier geste, pour fondre une frappe continue en un seul pas d'historique. */
  readonly cle: string | null;
  readonly refus: Refus | null;
}

export type Geste = (instant: Instantane) => Resultat<Instantane>;

export type Action =
  | { readonly type: 'geste'; readonly geste: Geste; readonly cle?: string }
  /** La signature écrite dans le fichier : elle suit l'enregistrement, sans pas d'historique. */
  | { readonly type: 'signer'; readonly id: Id; readonly modification: Modification | undefined }
  /** L'exemple intact réécrit dans l'autre langue : ce n'est pas un geste de la personne, il ne s'annule pas. */
  | { readonly type: 'traduire-l-exemple'; readonly atelier: Atelier }
  /**
   * Ce qui arrive d'un dossier tenu en continu n'est pas un geste de la personne : « Annuler » ne doit pas le défaire,
   * l'ancienne version repartirait aussitôt dans le dossier. `remplaces` : des processus déjà là ont changé.
   */
  | { readonly type: 'recevoir'; readonly atelier: Atelier; readonly ouvert: Id | null; readonly remplaces: boolean }
  | { readonly type: 'annuler' }
  | { readonly type: 'retablir' }
  | { readonly type: 'oublier-le-refus' };

export const etatInitial = (atelier: Atelier): Etat => ({
  atelier,
  ouvert: Object.keys(atelier.processus)[0] ?? null,
  passe: [],
  futur: [],
  cle: null,
  refus: null,
});

const instant = (etat: Etat): Instantane => ({ atelier: etat.atelier, ouvert: etat.ouvert });

export const reduire = (etat: Etat, action: Action): Etat => {
  switch (action.type) {
    case 'geste': {
      const resultat = action.geste(instant(etat));
      if (!resultat.ok) return { ...etat, refus: resultat.refus };
      const fondu = action.cle !== undefined && action.cle === etat.cle;
      return {
        ...resultat.valeur,
        passe: fondu ? etat.passe : [...etat.passe, instant(etat)].slice(-200),
        futur: [],
        cle: action.cle ?? null,
        refus: null,
      };
    }
    case 'signer': {
      const p = etat.atelier.processus[action.id];
      if (!p) return etat;
      const processus = { ...etat.atelier.processus, [action.id]: avecModification(p, action.modification) };
      return { ...etat, atelier: { ...etat.atelier, processus } };
    }
    case 'traduire-l-exemple':
      return { ...etat, atelier: action.atelier };
    case 'recevoir': {
      const { atelier, ouvert, remplaces } = action;
      const arrives = Object.entries(atelier.processus).filter(([id]) => !etat.atelier.processus[id]);
      const avecEux = (i: Instantane): Instantane => ({ ...i, atelier: { ...i.atelier, processus: { ...i.atelier.processus, ...Object.fromEntries(arrives) } } });
      return { ...etat, atelier, ouvert, refus: null, ...(remplaces ? { passe: [], futur: [], cle: null } : { passe: etat.passe.map(avecEux), futur: etat.futur.map(avecEux) }) };
    }
    case 'annuler': {
      const avant = etat.passe.at(-1);
      if (!avant) return etat;
      return { ...avant, passe: etat.passe.slice(0, -1), futur: [instant(etat), ...etat.futur], cle: null, refus: null };
    }
    case 'retablir': {
      const [apres, ...reste] = etat.futur;
      if (!apres) return etat;
      return { ...apres, passe: [...etat.passe, instant(etat)], futur: reste, cle: null, refus: null };
    }
    case 'oublier-le-refus':
      return { ...etat, refus: null };
  }
};

/** Un geste sur le processus ouvert : `change` rend sa nouvelle version, ou un refus. */
export const surLeProcessusOuvert =
  (change: (processus: Processus) => Resultat<Processus> | Processus): Geste =>
  ({ atelier, ouvert }) => {
    const processus = ouvert === null ? undefined : atelier.processus[ouvert];
    if (!processus) return { ok: false, refus: { motif: 'processus-introuvable', processusId: ouvert ?? '' } };
    const change_ = change(processus);
    const suivant = 'ok' in change_ ? change_ : reussite(change_);
    if (!suivant.ok) return suivant;
    const range = remplacerProcessus(atelier, suivant.valeur);
    return range.ok ? reussite({ atelier: range.valeur, ouvert }) : range;
  };

/** Le même geste, puis une retouche de chaque processus qu'il a changé : elle entre dans le même pas d'historique. */
export const retoucher =
  (geste: Geste, retouche: (avant: Processus, apres: Processus) => Processus): Geste =>
  (instant) => {
    const r = geste(instant);
    if (!r.ok) return r;
    const { atelier } = r.valeur;
    const retouches = Object.values(atelier.processus).flatMap((apres) => {
      const avant = instant.atelier.processus[apres.id];
      const suivant = avant && avant !== apres ? retouche(avant, apres) : apres;
      return suivant === apres ? [] : [[apres.id, suivant] as const];
    });
    return retouches.length ? reussite({ ...r.valeur, atelier: { ...atelier, processus: { ...atelier.processus, ...Object.fromEntries(retouches) } } }) : r;
  };

/** Un geste sur tout l'atelier. */
export const surLAtelier =
  (change: (atelier: Atelier, ouvert: Id | null) => Resultat<Instantane>): Geste =>
  ({ atelier, ouvert }) =>
    change(atelier, ouvert);
