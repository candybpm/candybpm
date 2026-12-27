import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import {
  autresReponses,
  accepteLImprevu,
  acteurs,
  aDesBords,
  arreteOuPas,
  escaladeArrete,
  atteint,
  changerDeGeste,
  creerParGeste,
  gesteDe,
  GESTES,
  interrompt,
  motDe,
  MOTS_DU_GESTE,
  motDeLaListe,
  instantOuTravail,
  estUnEchange,
  estUnRenvoi,
  etapesARejoindre,
  finNommee,
  peutSeDire,
  type Atelier,
  type ATOutMoment,
  type Cadre as CadreDuProcessus,
  type Chemin,
  type CheminDeCourse,
  type CheminDeDecision,
  type CheminInclusif,
  type Fin,
  type Issue as IssueDeChemin,
  type Geste,
  type Mot,
  type Perte,
  type Etape,
  type EtapeABords,
  type Id,
  type Imprevu,
  type Executant,
  type NatureDAttente,
  type NatureDImprevu,
  type NatureDuDeclencheur,
  type NatureDuResultat,
  type Processus,
  type Repetition,
  type DocumentDEtape,
  type NoteDEtape,
  type SensDuDocument,
  type ModeDeRepetition,
} from '@atelier/domaine';
import { chercherUnGeste, genreDeLEscalade, genreDuBord, genreDuMoment, GENRE_DE_L_ACTIVITE, type ConseilADire, type GenreDeNoeud, type SousLEtape } from '@atelier/projections';
import { Conseil, type SurEcarter } from './Conseil';
import { Icone } from './Icone';
import { useTextes } from '../textes/langue';
import { BORDE_PETIT, DISCRET_PETIT } from './boutons';
import { nommerLEtape } from '../textes/dire';
import type { Textes } from '../textes/fr';
import { Vignette, VignetteDeBase, VignetteDeDocument, VignetteDeNote, VignetteParDefaut } from './Symbole';
import type { NomDIcone } from './icones-lucide';
import { Recherche, type Trouvaille } from './Recherche';
import { teinteDe, teintesDuProcessus, type Teintes } from './teintes';

export interface Gestes {
  readonly inserer: (conteneur: Id | 'racine', rang: number, geste: Geste, acteur: string, dedans: boolean, mot?: Mot) => void;
  /** L'étape devient autre chose, à sa place, en gardant ce qu'elle peut ; ce qu'elle perd a été validé. */
  readonly changerDeGeste: (etapeId: Id, geste: Geste, acteur: string, dedans: boolean) => void;
  /** Précise l'étape d'un autre mot du même geste ; `acteur` : celui de l'étape d'avant, si elle n'en a pas. */
  readonly changerDeMot: (etapeId: Id, mot: Mot, acteur: string) => void;
  readonly retirer: (etapeId: Id) => void;
  readonly deplacer: (etapeId: Id, sens: -1 | 1) => void;
  readonly reformuler: (
    etapeId: Id,
    mots: { libelle?: string; acteur?: string; nature?: NatureDAttente; executant?: Executant; sortie?: string; retour?: string; partenaire?: string; replie?: boolean; sansInterrompre?: boolean },
  ) => void;
  readonly ajouterChemin: (etapeId: Id) => void;
  readonly retirerChemin: (cheminId: Id) => void;
  readonly reformulerChemin: (
    cheminId: Id,
    mots: { reponse?: string; condition?: string; libelle?: string; nature?: NatureDAttente; fin?: IssueDeChemin | null; repete?: boolean; sansInterrompre?: boolean; partenaire?: string; parDefaut?: boolean },
  ) => void;
  /** Prévoit ce qu'on fait si une activité prend trop de temps ou échoue. */
  readonly ajouterImprevu: (etapeId: Id, nature: NatureDImprevu) => void;
  /** Prévoit ce qu'on fait si un événement arrive, où qu'en soit le processus. */
  readonly ajouterATOutMoment: (acteur: string) => void;
  /** L'activité est refaite pour chaque élément d'une liste ; `null` : elle n'est faite qu'une fois. */
  readonly repeter: (etapeId: Id, repetition: Repetition | null) => void;
  /** Un document que l'activité lit ou laisse : une feuille au coin plié, au-dessus d'elle dans le schéma. */
  readonly ajouterDocument: (etapeId: Id, sens: SensDuDocument) => void;
  /** Une base ou un registre que l'activité consulte ou met à jour : un cylindre, au-dessus d'elle dans le schéma. */
  readonly ajouterBase: (etapeId: Id, sens: SensDuDocument) => void;
  readonly reformulerDocument: (documentId: Id, mots: { nom?: string; sens?: SensDuDocument }) => void;
  readonly retirerDocument: (documentId: Id) => void;
  /** Une précision libre sur une étape, quelle qu'elle soit : le crochet de l'annotation, au-dessus de son symbole. */
  readonly ajouterNote: (etapeId: Id) => void;
  readonly reformulerNote: (noteId: Id, texte: string) => void;
  readonly retirerNote: (noteId: Id) => void;
  readonly choisirAppel: (etapeId: Id, cibleId: Id | null) => void;
}

interface Proprietes {
  readonly atelier: Atelier;
  readonly processus: Processus;
  readonly gestes: Gestes;
  readonly choisie: Id | null;
  /** Le cercle de début ou de fin choisi dans le schéma : sa borne s'éclaire dans le récit. */
  readonly borneChoisie: 'declencheur' | 'resultat' | null;
  readonly surChoix: (etapeId: Id) => void;
  readonly nouvelle: Id | null;
  readonly acteursConnus: readonly string[];
  /** Ouvre la planche de tous les symboles. */
  readonly surPlanche: () => void;
  /** Ouvre « Renommer partout » sur ce nom. */
  readonly surRenommer: (nom: string) => void;
  /** Les partenaires déjà nommés, hors du processus : les proposer évite deux piscines pour le même. */
  readonly partenairesConnus: readonly string[];
  /** Les documents déjà nommés : les proposer évite deux feuilles pour la même pièce. */
  readonly documentsConnus: readonly string[];
  /** Les bases déjà nommées, de même. */
  readonly basesConnues: readonly string[];
  /** Qui envoie le message qui déclenche le processus, ou à qui part celui qui l'achève ; vide : personne. */
  readonly surPartenaire: (borne: 'declencheur' | 'resultat', partenaire: string) => void;
  /** Les conseils du coach, par étape. */
  readonly conseils: ReadonlyMap<Id, readonly ConseilADire[]>;
  readonly surEcarter: SurEcarter;
  /** Le début et la fin du récit sont deux lignes du cadre : ce qui déclenche, ce qui fait dire que c'est réussi. */
  readonly surCadre: (cadre: CadreDuProcessus) => void;
  /** Ce qui déclenche le processus : un événement quelconque (`null`), une date ou un rythme, un message reçu. */
  readonly surNatureDuDeclencheur: (nature: NatureDuDeclencheur | null) => void;
  /** Ce que fait la fin du processus en s'arrêtant : rien de plus (`null`), ou envoyer un message. */
  readonly surNatureDuResultat: (nature: NatureDuResultat | null) => void;
  /** Les conseils du coach qui portent sur le déclencheur ou le résultat. */
  readonly conseilsDesBornes: readonly ConseilADire[];
  /** L'acteur survolé dans l'en-tête, que le schéma montre aussi sur son couloir. */
  readonly acteurMontre: string | null;
  readonly surMontrerActeur: (acteur: string | null) => void;
  /** Ce qu'une page bâtie sur l'atelier écrit sous une étape. */
  readonly sousLEtape?: (etape: Id) => ReactNode;
}

interface Contexte extends Proprietes {
  readonly t: Textes;
  readonly teintes: Teintes;
  /** Dans un sous-processus : l'acteur qui le mène, et donc chacune de ses étapes (un seul couloir). */
  readonly chez?: string;
  /** Dans un sous-processus qu'un problème qui remonte arrête : l'étape qui le fait remonter y est la dernière de son chemin. */
  readonly escaladeFinit?: boolean;
  /** Dans ce qui peut arriver à tout moment : aucun bord n'y rattrape une escalade ni un échec. */
  readonly aToutMoment?: true;
  /**
   * Dans une branche menée en même temps que d'autres (« en même temps », « selon le cas ») : une fin n'y est possible
   * que si elle arrête tout, sans quoi la jonction attendrait une branche qui n'arrive jamais.
   */
  readonly enMemeTemps?: true;
}

/** Un blanc à remplir dans une phrase. Sa largeur suit ce qu'on y écrit. */
export const Blanc = ({
  valeur,
  etiquette,
  exemple,
  surChange,
  focus = false,
  liste,
  fort = false,
  aLaLigne = false,
  aide,
  className = '',
}: {
  valeur: string;
  etiquette: string;
  exemple: string;
  surChange: (v: string) => void;
  focus?: boolean;
  liste?: string;
  fort?: boolean;
  /** Passe à la ligne plutôt que d'être rogné quand la place manque (320 px, texte espacé : RGAA 10.11, 10.12). */
  aLaLigne?: boolean;
  /** L'identifiant du texte qui complète l'étiquette pour un lecteur d'écran. */
  aide?: string | undefined;
  className?: string;
}) =>
  aLaLigne ? (
    <textarea
      rows={1}
      aria-describedby={aide}
      className={`blanc w-full ${fort ? 'font-semibold' : ''} ${className}`}
      value={valeur}
      aria-label={etiquette}
      placeholder={exemple}
      autoFocus={focus}
      // Une seule ligne de sens : Entrée passe au champ suivant (l'atelier s'en charge), Maj+Entrée ne coupe rien.
      onKeyDown={(e) => e.key === 'Enter' && e.shiftKey && e.preventDefault()}
      onChange={(e) => surChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
    />
  ) : (
  <input
    className={`blanc max-w-full ${fort ? 'font-semibold' : ''} ${className}`}
    value={valeur}
    aria-label={etiquette}
    placeholder={exemple}
    size={Math.max(exemple.length, valeur.length) + 1}
    autoFocus={focus}
    list={liste}
    onChange={(e) => surChange(e.target.value)}
  />
  );

/**
 * Avec qui l'on échange un message, hors du processus : « à : Le fournisseur », « de la part de : Le client ».
 * Le schéma dessine ce partenaire dans sa propre piscine, reliée à l'enveloppe par un flux de message.
 */
const LePartenaire = ({ emis, valeur, surChange, t }: { emis: boolean; valeur: string | undefined; surChange: (v: string) => void; t: Textes }) => (
  <p data-partenaire className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-encre-douce">
    <span>{emis ? t.recit.envoyeA : t.recit.recuDe}</span>
    <Blanc
      valeur={valeur ?? ''}
      etiquette={emis ? t.recit.aQuiEtiquette : t.recit.deQuiEtiquette}
      exemple={t.recit.partenaireExemple}
      liste="partenaires-connus"
      className="font-medium text-encre"
      surChange={surChange}
    />
  </p>
);

/**
 * Un blanc qui passe à la ligne : ce que fait une étape, la question qu'on se pose. Il n'est jamais coupé,
 * quelle que soit la largeur du panneau. Entrée passe au champ suivant, comme partout ; un libellé tient
 * sur une seule ligne logique, sans retour forcé.
 */
export const Texte = ({
  valeur,
  etiquette,
  exemple,
  surChange,
  focus = false,
  className = '',
}: {
  valeur: string;
  etiquette: string;
  exemple: string;
  surChange: (v: string) => void;
  focus?: boolean;
  className?: string;
}) => (
  <textarea
    rows={1}
    className={`blanc w-full ${className}`}
    value={valeur}
    aria-label={etiquette}
    placeholder={exemple}
    autoFocus={focus}
    onKeyDown={(e) => e.key === 'Enter' && e.shiftKey && e.preventDefault()}
    onChange={(e) => surChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
  />
);

/** Où la perle est posée sur le fil, dans sa ligne : le trait s'arrête juste avant et repart juste après. */
/**
 * Le focus vient-il du clavier ? Choisir une étape déplie ses conseils au-dessus de ce qu'on vise : fait à l'appui
 * de la souris, ce dépliement déplace le bouton avant qu'on le relâche, et le clic se perd. À la souris, l'étape se
 * choisit donc au clic, une fois le geste fait ; au clavier, dès le focus. Un champ où l'on écrit se dit toujours
 * « focus-visible », même à la souris : tant que le bouton y est enfoncé, on attend le clic aussi.
 */
let appuiDansUnChamp = false;
const suivreLAppui = (e: Event): void => {
  appuiDansUnChamp = e.type === 'mousedown' && e.target instanceof Element && e.target.matches('input, textarea');
};
const GESTES_SUIVIS = ['mousedown', 'mouseup', 'dragend', 'keydown'] as const;
const parLeClavier = (cible: EventTarget): boolean => {
  if (appuiDansUnChamp) return false;
  try {
    return !(cible instanceof Element) || cible.matches(':focus-visible');
  } catch {
    return true;
  }
};

const perle = (haut: number, taille: number): CSSProperties => ({ '--haut': `${haut}px`, '--taille': `${taille}px` }) as CSSProperties;

/** La gouttière du fil et la colonne du texte : toutes les lignes du récit s'alignent dessus. */
const GRILLE = 'grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2.5';
/** Ce qui se raconte sous une étape (chemins, imprévus) commence sous son texte, pas sous son symbole. */
const SOUS = 'ml-[2.875rem]';

/** Le symbole de chaque geste dans le menu : celui de son mot le plus courant. */
const GENRE_DU_GESTE: Readonly<Record<Geste, GenreDeNoeud>> = {
  faire: 'activite',
  attendre: 'attente-echeance',
  prevenir: 'envoi-message',
  separer: 'aiguillage',
  recommencer: 'controle-reprise',
  regrouper: 'debut-du-sous-processus',
};

const GENRE_DU_MOT: Readonly<Record<Mot, GenreDeNoeud>> = {
  ...GENRE_DE_L_ACTIVITE,
  echeance: 'attente-echeance',
  message: 'attente-message',
  condition: 'attente-condition',
  premier: 'ouverture-evenements',
  envoyer: 'activite-envoi',
  recevoir: 'activite-reception',
  envoi: 'envoi-message',
  escalade: 'escalade',
  jalon: 'jalon',
  'un-seul': 'aiguillage',
  tous: 'ouverture-parallele',
  plusieurs: 'ouverture-inclusive',
  reprise: 'controle-reprise',
  'sur-place': 'debut-du-sous-processus',
  ailleurs: 'appel',
};

/**
 * Six gestes, et pas un de plus : un symbole nouveau est un mot de plus dans l'un d'eux. `budget-de-choix.test.tsx` y
 * veille. `dedans` : on raconte déjà l'intérieur d'un sous-processus, on n'y en ouvre pas un second.
 */
const Menu = ({
  surChoix,
  dedans = false,
  nom,
  empechements = {},
  recherche,
}: {
  surChoix: (geste: Geste) => void;
  dedans?: boolean;
  nom?: string;
  /** Les gestes qu'on ne peut pas choisir ici, et pourquoi. Ils restent à leur place. */
  empechements?: Partial<Record<Geste, string>>;
  /** Sous les gestes : dire ce qui se passe avec ses mots. */
  recherche?: ReactNode;
}) => {
  const t = useTextes();
  return (
    <div className="apparait mt-2 min-w-0 rounded-2xl border border-trait bg-feuille p-1.5 shadow-feuille">
      <ul className="grid min-w-0 gap-0.5" aria-label={nom ?? t.recit.menu}>
        {GESTES.map((geste) => {
          const appelSeul = dedans && geste === 'regrouper';
          const [titre, aide] = appelSeul ? t.recit.gesteReutiliser : t.recit.gestes[geste];
          return (
            <li key={geste}>
              <button
                type="button"
                data-geste={geste}
                disabled={empechements[geste] !== undefined}
                onClick={() => surChoix(geste)}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-accent-doux disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
              >
                <Vignette genre={appelSeul ? 'appel' : GENRE_DU_GESTE[geste]} taille={34} boucle={geste === 'recommencer'} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium text-encre">{titre}</span>
                  <span className="block text-[13px] text-encre-douce">{empechements[geste] ?? aide}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {recherche}
    </div>
  );
};

/**
 * Le seul geste pour continuer le récit : il s'ouvre sur six gestes dits en clair, chacun avec son symbole.
 * Au bout d'un fil, c'est une perle vide : la place de l'étape qui vient. Sous une étape choisie, un bouton.
 */
const Ensuite = ({
  invite,
  surChoix,
  auBoutDuFil = false,
  avant,
  ctx,
}: {
  invite: string;
  surChoix: (geste: Geste, mot?: Mot) => void;
  auBoutDuFil?: boolean;
  /** L'étape qui précède : « si ça traîne » se dit sous elle, pas dans une étape de plus. */
  avant: Etape | undefined;
  ctx: Contexte;
}) => {
  const t = useTextes();
  const [ouvert, ouvrir] = useState(false);
  const dedans = ctx.chez !== undefined;
  const choisir = (geste: Geste, mot?: Mot) => {
    ouvrir(false);
    surChoix(geste, mot);
  };
  const refermer = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !ouvert) return;
    e.currentTarget.querySelector('button')?.focus();
    ouvrir(false);
  };
  const recherche = <Recherche trouver={(texte) => trouver(texte, { avant, ctx, surChoix: choisir, surPose: () => ouvrir(false) })} surPlanche={ctx.surPlanche} />;
  if (auBoutDuFil)
    return (
      <div onKeyDown={refermer}>
        <button type="button" data-guide="ensuite" aria-expanded={ouvert} onClick={() => ouvrir(!ouvert)} className={`group/suite ${GRILLE} w-full items-center text-left`}>
          <span className="grid justify-center">
            <span
              className={`grid h-7 w-7 place-items-center rounded-full border-[1.5px] border-dashed text-[15px] leading-none transition-all ${
                ouvert
                  ? 'border-accent bg-accent text-feuille'
                  : 'border-trait-fort bg-papier text-encre-douce group-hover/suite:border-accent group-hover/suite:bg-accent-doux group-hover/suite:text-accent'
              }`}
            >
              {ouvert ? '−' : '+'}
            </span>
          </span>{' '}
          <span className={`text-[14px] font-medium transition-colors ${ouvert ? 'text-encre' : 'text-accent group-hover/suite:underline group-hover/suite:underline-offset-2'}`}>
            {ouvert ? t.recit.fermer : invite}
          </span>
        </button>
        {ouvert && (
          <div className={SOUS}>
            <Menu surChoix={choisir} dedans={dedans} recherche={recherche} />
          </div>
        )}
      </div>
    );
  return (
    <div onKeyDown={refermer}>
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => ouvrir(!ouvert)}
        className="inline-flex items-center gap-1.5 rounded-full bg-feuille px-3 py-1 text-[13px] font-medium text-accent ring-1 ring-trait transition-colors hover:bg-accent-doux hover:ring-accent/50"
      >
        {ouvert ? t.recit.fermer : `+ ${invite}`}
      </button>
      {ouvert && <Menu surChoix={choisir} dedans={dedans} recherche={recherche} />}
    </div>
  );
};

/** `ouvert` : l'outil déplie un panneau sous l'étape. */
const Outil = ({ nom, signe, surClic, inactif = false, ouvert }: { nom: string; signe: NomDIcone; surClic: () => void; inactif?: boolean; ouvert?: boolean }) => (
  <button
    type="button"
    title={nom}
    aria-label={nom}
    {...(ouvert === undefined ? {} : { 'aria-expanded': ouvert, 'data-changer': true })}
    disabled={inactif}
    onClick={(e) => {
      e.stopPropagation();
      surClic();
    }}
    className="grid h-7 w-7 place-items-center rounded-lg text-[13px] text-encre-douce transition-colors hover:bg-creux hover:text-encre disabled:opacity-45 disabled:hover:bg-transparent"
  >
    <Icone nom={signe} taille={15} />
  </button>
);

const acteurDe = (etape: Etape | undefined): string => (etape && etape.type !== 'parallele' ? etape.acteur : '');

const genreDe = (etape: Etape, escaladeFinit = false): GenreDeNoeud => {
  if (etape.type === 'escalade') return genreDeLEscalade(escaladeFinit);
  if (etape.type === 'decision') return 'aiguillage';
  if (etape.type === 'course') return 'ouverture-evenements';
  if (etape.type === 'parallele') return 'ouverture-parallele';
  if (etape.type === 'inclusive') return 'ouverture-inclusive';
  if (etape.type === 'reprise') return 'controle-reprise';
  if (etape.type === 'attente') return `attente-${etape.nature}`;
  if (etape.type === 'activite') return GENRE_DE_L_ACTIVITE[etape.executant];
  if (etape.type === 'envoi') return 'envoi-message';
  if (etape.type === 'sous-processus') return etape.replie ? 'sous-processus' : 'debut-du-sous-processus';
  return etape.type;
};

const Pastille = ({ teinte }: { teinte: string }) => <span aria-hidden="true" className="pastille" style={{ color: teinte, background: 'currentColor' }} />;

/** Qui fait : un nom court, précédé de la couleur de son couloir. */
const Qui = ({ etape, ctx }: { etape: Exclude<Etape, { type: 'parallele' }>; ctx: Contexte }) => {
  // Pour une activité faite par un logiciel, le couloir porte le nom du logiciel.
  const qui = etape.type === 'activite' && etape.executant === 'logiciel' ? ctx.t.recit.quelLogiciel : ctx.t.recit.qui;
  // Dans un sous-processus, l'acteur est celui du sous-processus : on le montre, on ne le demande pas.
  if (ctx.chez !== undefined)
    return (
      <span className="inline-flex min-w-0 max-w-full items-center gap-2 text-[13px] font-semibold tracking-[0.005em] text-encre" title={ctx.t.recit.chez(ctx.chez)}>
        <Pastille teinte={teinteDe(ctx.teintes, ctx.chez)} />
        <span className="min-w-0 truncate">{ctx.chez.trim() || qui}</span>
      </span>
    );
  return (
    <span className="rappel inline-flex min-w-0 max-w-full items-center gap-2" data-question={etape.acteur ? qui : undefined}>
      <Pastille teinte={teinteDe(ctx.teintes, etape.acteur)} />
      <Blanc
        valeur={etape.acteur}
        etiquette={qui}
        exemple={qui}
        liste="acteurs-connus"
        fort
        className="text-[13px] tracking-[0.005em]"
        surChange={(acteur) => ctx.gestes.reformuler(etape.id, { acteur })}
      />
    </span>
  );
};

/** La ligne du dessus : qui, puis le mot qui lie (« se demande », « attend »). */
const Chapeau = ({ children }: { children: ReactNode }) => (
  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-encre-douce">{children}</div>
);

/** Assez loin de la ligne du dessus pour que le contour du champ actif ne recouvre pas le trait du nom. */
const ACTION = 'mt-1.5 text-[15px] font-medium text-encre';

const Phrase = ({ etape, ctx }: { etape: Etape; ctx: Contexte }) => {
  const focus = ctx.nouvelle === etape.id;
  const { gestes, t } = ctx;
  switch (etape.type) {
    case 'activite':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span data-fait={etape.executant}>{t.recit.fait[etape.executant]}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.faitQuoiEtiquette}
            exemple={t.recit.faitQuoi}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
          {estUnEchange(etape) && <LePartenaire emis={etape.executant === 'envoi'} valeur={etape.partenaire} surChange={(partenaire) => gestes.reformuler(etape.id, { partenaire })} t={t} />}
        </>
      );
    case 'decision':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.seDemande}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.questionEtiquette}
            exemple={t.recit.question}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
        </>
      );
    case 'inclusive':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.regardeCeQuiSApplique}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.inclusiveQuestionEtiquette}
            exemple={t.recit.inclusiveQuestion}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
        </>
      );
    case 'attente':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            {etape.nature === 'condition' ? (
              <span>{t.recit.attendQue}</span>
            ) : (
              <>
                <span>{t.recit.attend}</span>
                <span>{etape.nature === 'message' ? t.recit.message : t.recit.echeance}</span>
              </>
            )}
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.attendQuoiEtiquette}
            exemple={etape.nature === 'condition' ? t.recit.attendQueExemple : t.recit.attendQuoi}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
          {etape.nature === 'message' && <LePartenaire emis={false} valeur={etape.partenaire} t={t} surChange={(partenaire) => gestes.reformuler(etape.id, { partenaire })} />}
        </>
      );
    case 'envoi':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.envoie}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.envoiQuoiEtiquette}
            exemple={t.recit.envoiQuoi}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
          <LePartenaire emis valeur={etape.partenaire} t={t} surChange={(partenaire) => gestes.reformuler(etape.id, { partenaire })} />
        </>
      );
    case 'jalon':
      return (
        <>
          <Chapeau>
            <span>{t.recit.chezQui}</span>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.auFranchir}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.jalonEtiquette}
            exemple={t.recit.jalonExemple}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
        </>
      );
    case 'escalade':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{ctx.escaladeFinit ? t.recit.faitRemonterEtArrete : t.recit.faitRemonter}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.escaladeQuoiEtiquette}
            exemple={t.recit.escaladeQuoi}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
        </>
      );
    case 'appel': {
      const autres = Object.values(ctx.atelier.processus).filter((p) => p.id !== ctx.processus.id);
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.lance}</span>
          </Chapeau>
          <select
            aria-label={t.recit.appele}
            value={etape.processusId ?? ''}
            autoFocus={focus}
            onChange={(e) => gestes.choisirAppel(etape.id, e.target.value || null)}
            className={`blanc w-full max-w-full cursor-pointer truncate [field-sizing:fixed] ${ACTION}`}
          >
            <option value="">{autres.length ? t.recit.lequel : t.recit.aucunAutre}</option>
            {autres.map((p) => (
              <option key={p.id} value={p.id} disabled={atteint(ctx.atelier, p.id, ctx.processus.id)}>
                {p.nom.trim() || t.sansNom}
                {p.service.trim() ? ` (${p.service.trim()})` : ''}
              </option>
            ))}
          </select>
        </>
      );
    }
    case 'course':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
          </Chapeau>
          <p className={ACTION}>{t.recit.attendLePremier}</p>
        </>
      );
    case 'sous-processus':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.mene}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.sousProcessusEtiquette}
            exemple={t.recit.sousProcessus}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
        </>
      );
    case 'parallele':
      return <p className="pt-1 text-[15px] font-semibold text-encre">{t.recit.enMemeTemps}</p>;
    case 'reprise':
      return <p className="pt-1 text-[15px] font-semibold leading-snug text-encre">{t.recit.aRefaire}</p>;
  }
};

/** L'en-tête d'une branche : ce qui la fait prendre, et de quoi la retirer. */
const EnteteDeBranche = ({ children, retirer }: { children: ReactNode; retirer?: ReactNode }) => (
  <div className="flex min-w-0 items-center gap-1.5 px-1.5 text-[13px] text-encre-douce">
    <Icone nom="corner-down-right" taille={14} className="opacity-70" />
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">{children}</div>
    {retirer}
  </div>
);

const BRANCHE = 'min-w-0 rounded-2xl px-1.5 pt-2 pb-2';
const NEUTRE = 'bg-creux/80';
const CHAUD = 'bg-chaud-doux';

/**
 * Une reprise se raconte dans l'ordre où elle se vit : ce qu'on fait, le contrôle, la réponse
 * qui poursuit, celle qui fait corriger puis recommencer, et les autres, qui sortent de la boucle.
 */
const LaReprise = ({ etape, ctx }: { etape: Extract<Etape, { type: 'reprise' }>; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const [corps, correction] = etape.chemins;
  if (!corps || !correction) return null;
  return (
    <div className={`${SOUS} mt-2 grid min-w-0 gap-2`}>
      <div data-bloc className={`${BRANCHE} ${NEUTRE}`}>
        <EnteteDeBranche>{t.recit.onFait}</EnteteDeBranche>
        <Liste etapes={corps.etapes} conteneur={corps.id} ctx={ctx} invite={corps.etapes.length ? t.recit.ensuite : t.recit.queFaitOn} heritage={etape.acteur} />
      </div>
      <div className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-x-2 px-1.5 py-1">
        <span className="grid justify-center pt-0.5">
          <Vignette genre="aiguillage" taille={24} />
        </span>
        <div className="min-w-0">
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.verifie}</span>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.controleEtiquette}
            exemple={t.recit.controle}
            focus={ctx.nouvelle === etape.id}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 rounded-2xl bg-accent-doux/70 px-3 py-2 text-[13px] text-encre-douce">
        <Icone nom="check" taille={14} className="text-accent" />
        <span>{t.recit.siReponse}</span>
        <Blanc valeur={etape.sortie} etiquette={t.recit.reponseSortie} exemple={t.recit.reponseExemple} fort className="text-encre" surChange={(sortie) => gestes.reformuler(etape.id, { sortie })} />
        <span>{t.recit.onPoursuit}</span>
      </div>
      <div data-bloc className={`${BRANCHE} ${CHAUD}`}>
        <EnteteDeBranche>
          <span>{t.recit.siReponse}</span>
          <Blanc valeur={etape.retour} etiquette={t.recit.reponseRetour} exemple={t.recit.reponseExemple} fort className="text-encre" surChange={(retour) => gestes.reformuler(etape.id, { retour })} />
          <span>{t.recit.onCorrige}</span>
        </EnteteDeBranche>
        <Liste etapes={correction.etapes} conteneur={correction.id} ctx={ctx} invite={correction.etapes.length ? t.recit.ensuite : t.recit.quelleCorrection} heritage={etape.acteur} />
        <p className="mt-1 flex items-center gap-1.5 px-1.5 text-[13px] font-medium text-chaud">
          <Icone nom="rotate-ccw" taille={14} />
          {t.recit.onRecommence}
        </p>
      </div>
      <LesChemins etape={etape} chemins={autresReponses(etape)} depuis={2} invite={t.recit.autreReponse} ctx={ctx} />
    </div>
  );
};

/**
 * Un sous-processus se raconte comme un récit dans le récit : ses étapes, toutes chez le même acteur,
 * dans un cadre. On choisit ensuite comment le schéma le montre : déplié, ou replié en un rectangle « + ».
 */
const LeSousProcessus = ({ etape, ctx }: { etape: Extract<Etape, { type: 'sous-processus' }>; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const [contenu] = etape.chemins;
  if (!contenu) return null;
  return (
    <div className={`${SOUS} mt-2 grid min-w-0 gap-1`}>
      <div data-bloc data-sous-processus={etape.id} className={`${BRANCHE} ${NEUTRE}`}>
        <EnteteDeBranche>{t.recit.dedans(etape.acteur)}</EnteteDeBranche>
        <Liste
          etapes={contenu.etapes}
          conteneur={contenu.id}
          ctx={{ ...ctx, chez: etape.acteur, escaladeFinit: escaladeArrete(etape) }}
          invite={contenu.etapes.length ? t.recit.ensuite : t.recit.queContient}
          heritage=""
        />
      </div>
      <div className="px-1.5">
        <ChoixDeBorne
          nom={`replie-${etape.id}`}
          legende={t.recit.dansLeSchema}
          actuelle={etape.replie ? 'replie' : 'deplie'}
          choix={[
            { valeur: 'deplie', genre: 'debut-du-sous-processus', texte: t.recit.deplie },
            { valeur: 'replie', genre: 'sous-processus', texte: t.recit.replie },
          ]}
          surChoix={(valeur) => gestes.reformuler(etape.id, { replie: valeur === 'replie' })}
        />
      </div>
    </div>
  );
};

/**
 * « Sinon » : l'interrupteur du chemin par défaut, celui qu'on suit quand aucun autre ne convient. Un seul par étape :
 * l'appuyer sur un chemin le relève sur les autres.
 */
const Sinon = ({ actif, t, surChange }: { actif: boolean; t: Textes; surChange: (actif: boolean) => void }) => (
  <button
    type="button"
    aria-pressed={actif}
    title={actif ? t.recit.sinonRetirer : t.recit.sinonAide}
    onClick={() => surChange(!actif)}
    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[13px] ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
      actif ? 'bg-accent-doux font-medium text-accent ring-accent' : 'text-encre-douce ring-trait hover:bg-feuille hover:text-encre'
    }`}
  >
    <VignetteParDefaut taille={15} />
    {t.recit.sinon}
  </button>
);

/** Ce qu'un chemin de « l'un ou l'autre » peut attendre, le plus courant d'abord. */
const NATURES_D_ATTENTE = ['message', 'echeance', 'condition'] as const satisfies readonly NatureDAttente[];

const LeChemin = ({ etape, chemin, rang, ctx }: { etape: Etape; chemin: Chemin; rang: number; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const deDecision = 'reponse' in chemin;
  const deCourse = etape.type === 'course' ? (chemin as CheminDeCourse) : null;
  const inclusif = 'condition' in chemin ? chemin : null;
  const parDefaut = (deDecision || inclusif !== null) && (chemin as CheminDeDecision | CheminInclusif).parDefaut === true;
  const seul = (etape.type === 'decision' || etape.type === 'parallele' || etape.type === 'inclusive' || etape.type === 'course') && etape.chemins.length <= 2;
  return (
    <li data-bloc data-chemin={chemin.id} className={`${BRANCHE} ${NEUTRE}`}>
      <EnteteDeBranche
        retirer={
          <>
            {/* Au contrôle d'une boucle, « sinon » ne se dit pas : la réponse qui poursuit tient déjà ce rôle. */}
            {(deDecision || inclusif) && etape.type !== 'reprise' && <Sinon actif={parDefaut} t={t} surChange={(actif) => gestes.reformulerChemin(chemin.id, { parDefaut: actif })} />}
            <Outil nom={t.recit.retirerChemin} signe="x" inactif={seul} surClic={() => gestes.retirerChemin(chemin.id)} />
          </>
        }
      >
        {deCourse ? (
          <>
            {/* Le symbole est une liste : une réponse (enveloppe), une date ou un délai (horloge), une condition (feuille lignée). */}
            <span className="relative inline-flex shrink-0 items-center rounded-lg transition-colors hover:bg-feuille has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
              <Vignette genre={`attente-${deCourse.nature}`} taille={24} />
              <Icone nom="chevron-down" taille={12} className="text-encre-douce" />
              <select
                aria-label={t.recit.natureDeLEvenement}
                title={t.recit.natureAide(t.recit.mots[deCourse.nature])}
                value={deCourse.nature}
                onChange={(e) => gestes.reformulerChemin(chemin.id, { nature: e.target.value as NatureDAttente })}
                className="absolute inset-0 w-full cursor-pointer text-encre opacity-0"
              >
                {NATURES_D_ATTENTE.map((nature) => (
                  <option key={nature} value={nature}>
                    {t.recit.mots[nature]}
                  </option>
                ))}
              </select>
            </span>
            <span>{t.recit.si}</span>
            <Blanc
              valeur={deCourse.libelle}
              etiquette={t.recit.evenementEtiquette}
              exemple={{ message: t.recit.evenementMessage, echeance: t.recit.evenementDelai, condition: t.recit.evenementCondition }[deCourse.nature]}
              fort
              className="text-encre"
              surChange={(libelle) => gestes.reformulerChemin(chemin.id, { libelle })}
            />
            <span>{deCourse.nature === 'condition' ? t.recit.vraiEnPremier : t.recit.arriveEnPremier}</span>
          </>
        ) : inclusif ? (
          <>
            <span>{parDefaut ? t.recit.autresCas : t.recit.si}</span>
            <Blanc valeur={inclusif.condition} etiquette={t.recit.condition} exemple={parDefaut ? t.recit.autresCasExemple : t.recit.conditionExemple} fort className="text-encre" surChange={(condition) => gestes.reformulerChemin(chemin.id, { condition })} />
          </>
        ) : deDecision ? (
          <>
            <span>{parDefaut ? t.recit.autresCas : t.recit.siReponse}</span>
            <Blanc valeur={chemin.reponse} etiquette={t.recit.reponse} exemple={parDefaut ? t.recit.autresCasExemple : t.recit.reponseExemple} fort className="text-encre" surChange={(reponse) => gestes.reformulerChemin(chemin.id, { reponse })} />
          </>
        ) : (
          <span>{rang === 0 ? t.recit.dUnCote : t.recit.deLAutre}</span>
        )}
      </EnteteDeBranche>
      {deCourse?.nature === 'message' && (
        <div className="pl-7">
          <LePartenaire emis={false} valeur={deCourse.partenaire} t={t} surChange={(partenaire) => gestes.reformulerChemin(chemin.id, { partenaire })} />
        </div>
      )}
      <Liste
        etapes={chemin.etapes}
        conteneur={chemin.id}
        ctx={etape.type === 'parallele' || etape.type === 'inclusive' ? { ...ctx, enMemeTemps: true } : ctx}
        invite={chemin.etapes.length ? t.recit.ensuite : t.recit.surCeChemin}
        heritage={acteurDe(etape)}
      />
      {deDecision && <Issue chemin={chemin} ctx={ctx} />}
      {deCourse && <Issue chemin={deCourse} ctx={ctx} />}
    </li>
  );
};

/** Des chemins l'un sous l'autre, et de quoi en ajouter un. `depuis` : le rang du premier dans son étape. */
const LesChemins = ({ etape, chemins, depuis = 0, invite, ctx }: { etape: Etape; chemins: readonly Chemin[]; depuis?: number; invite: string; ctx: Contexte }) => (
  <div className="min-w-0">
    {chemins.length > 0 && (
      <ul className="mb-2 grid min-w-0 gap-2">
        {chemins.map((chemin, i) => (
          <LeChemin key={chemin.id} etape={etape} chemin={chemin} rang={depuis + i} ctx={ctx} />
        ))}
      </ul>
    )}
    <button
      type="button"
      onClick={() => ctx.gestes.ajouterChemin(etape.id)}
      className="rounded-full px-2 py-0.5 text-[13px] font-medium text-accent transition-colors hover:bg-accent-doux"
    >
      {invite}
    </button>
  </div>
);

/** Ce qui se passe au bout d'un chemin : on reprend la suite, le processus se termine sur une issue nommée, ou, pour une question, une course ou le contrôle d'une boucle, on rejoint une étape écrite ailleurs. */
const Issue = ({ chemin, ctx }: { chemin: Extract<Chemin, { reponse: string }> | Imprevu | CheminDeCourse; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const nom = `issue-${chemin.id}`;
  // « On rejoint » ne s'écrit dans le récit qu'une fois l'étape choisie : d'ici là, le chemin garde ce qu'il avait.
  const [enChoix, setEnChoix] = useState(false);
  const possibles = useMemo(() => etapesARejoindre(ctx.processus, chemin.id), [ctx.processus, chemin.id]);
  const visee = estUnRenvoi(chemin.fin) ? chemin.fin.rejoint : null;
  const rejoint = enChoix || visee !== null;
  const rejoindre = (id: string): void => {
    setEnChoix(false);
    gestes.reformulerChemin(chemin.id, { fin: { rejoint: id } });
  };
  const changerLaFin = (nouvelle: Fin | null): void => {
    setEnChoix(false);
    if (nouvelle !== null || chemin.fin !== null) gestes.reformulerChemin(chemin.id, { fin: nouvelle });
  };
  const fin = enChoix ? null : finNommee(chemin.fin);
  const termine = fin !== null;
  // Rangées par chemin : deux étapes du même nom se distinguent par l'endroit où elles sont écrites.
  const rejoignables = new Set(possibles.map((p) => p.etape.id));
  const parChemin = new Map<string, Etape[]>();
  for (const { etape, chemin: ou, porteur } of rejoint ? possibles : []) {
    const reponse = ou && ('reponse' in ou ? ou.reponse : 'libelle' in ou ? ou.libelle : '').trim();
    const titre = porteur ? [nommerLEtape(t, porteur), reponse].filter(Boolean).join(' → ') : t.recit.dansLaSuite;
    parChemin.set(titre, [...(parChemin.get(titre) ?? []), etape]);
  }
  const dedans = ctx.chez !== undefined;
  // Dans un sous-processus, une fin ordinaire n'arrêterait que lui (BPMN) : on ne la propose pas, on laisse défaire celle qui y serait.
  // On y propose à la place l'échec : le sous-processus s'arrête, et son cadre le rattrape au-dehors.
  const finPossible = !dedans || (termine && fin?.echec !== true);
  const echecPossible = (dedans && !ctx.aToutMoment) || fin?.echec === true;
  const echoue = fin?.echec === true;
  // Dans une branche menée en même temps que d'autres, une fin arrête tout d'office : la jonction n'attend plus personne.
  const nouvelle: Fin = ctx.enMemeTemps ? { libelle: '', arreteTout: true } : { libelle: '' };
  const option = 'flex cursor-pointer whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent';
  return (
    <fieldset className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 px-1.5 text-[13px]">
      <legend className="float-left mr-0.5 text-encre-douce">{'reponse' in chemin
          ? chemin.parDefaut && !chemin.reponse.trim()
            ? t.recit.apresLesAutresCas
            : t.recit.apres(chemin.reponse)
          : chemin.nature === 'echeance' || chemin.nature === 'message' || chemin.nature === 'condition'
            ? t.recit.apresEvenement(chemin.libelle)
            : t.recit.apresSecours}</legend>
      <span className="inline-flex max-w-full flex-wrap rounded-2xl bg-feuille p-0.5 ring-1 ring-trait">
        <label className={`${option} ${termine || rejoint ? 'text-encre-douce hover:text-encre' : 'bg-accent-doux font-medium text-accent'}`}>
          <input type="radio" name={nom} className="sr-only" checked={!termine && !rejoint} onChange={() => changerLaFin(null)} />
          <Icone nom="arrow-down" taille={13} />
          {t.recit.onReprend}
        </label>
        {finPossible && (
          <label className={`${option} ${termine && !echoue ? 'bg-chaud-doux font-medium text-chaud' : 'text-encre-douce hover:text-encre'}`}>
            <input type="radio" name={nom} className="sr-only" checked={termine && !echoue} onChange={() => (!termine || echoue) && changerLaFin(nouvelle)} />
            <Vignette genre={(fin ?? nouvelle).arreteTout ? 'fin-arret' : 'fin'} taille={15} />
            {t.recit.onTermine}
          </label>
        )}
        {echecPossible && (
          <label data-echoue className={`${option} ${echoue ? 'bg-chaud-doux font-medium text-chaud' : 'text-encre-douce hover:text-encre'}`}>
            <input type="radio" name={nom} className="sr-only" checked={echoue} onChange={() => !echoue && changerLaFin({ libelle: fin?.libelle ?? '', echec: true })} />
            <Vignette genre="fin-erreur" taille={15} />
            {t.recit.onEchoue}
          </label>
        )}
        {(rejoint || possibles.length > 0) && (
          <label data-rejoint className={`${option} ${rejoint ? 'bg-accent-doux font-medium text-accent' : 'text-encre-douce hover:text-encre'}`}>
            <input
              type="radio"
              name={nom}
              className="sr-only"
              checked={rejoint}
              onChange={() => {
                const [seule, autre] = possibles;
                if (seule && !autre) rejoindre(seule.etape.id);
                else setEnChoix(true);
              }}
            />
            <Vignette genre="jonction-aiguillage" taille={15} />
            {t.recit.onRejoint}
          </label>
        )}
      </span>
      {rejoint && (
        <select
          aria-label={t.recit.etapeRejointe}
          value={visee !== null && rejoignables.has(visee) ? visee : ''}
          autoFocus={enChoix}
          onChange={(e) => e.target.value && rejoindre(e.target.value)}
          className="blanc max-w-full min-w-0 cursor-pointer truncate pr-1 text-[14px] font-medium text-encre"
        >
          <option value="">{t.recit.rejoindreLaquelle}</option>
          {[...parChemin].map(([ou, etapes]) => (
            <optgroup key={ou} label={ou}>
              {etapes.map((etape) => (
                <option key={etape.id} value={etape.id}>
                  {nommerLEtape(t, etape)}
                  {acteurDe(etape).trim() ? ` (${acteurDe(etape).trim()})` : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}
      {fin !== null && (
        <Blanc
          valeur={fin.libelle}
          etiquette={echoue ? t.recit.echecDuCadreEtiquette : t.recit.issue}
          exemple={echoue ? t.recit.echecDuCadreExemple : t.recit.issueExemple}
          fort
          className="text-[14px] text-encre"
          surChange={(libelle) => gestes.reformulerChemin(chemin.id, { fin: { ...fin, libelle } })}
        />
      )}
      {fin !== null && echoue && <p data-echec-rattrape className="basis-full text-encre-douce">{t.recit.echecRattrapeAuBord}</p>}
      {fin !== null &&
        !echoue &&
        (ctx.enMemeTemps && fin.arreteTout ? (
          <p data-arret-d-office className="basis-full text-encre-douce">{t.recit.arretDansUnParallele}</p>
        ) : (
          <div className="basis-full">
            <ChoixDeBorne
              nom={`arret-${chemin.id}`}
              legende={t.recit.enCoursAilleurs}
              actuelle={fin.arreteTout ? 'arrete' : 'finit'}
              choix={(['finit', 'arrete'] as const).map((valeur) => ({ valeur, genre: valeur === 'arrete' ? 'fin-arret' : 'fin', texte: t.recit.resteEnCours[valeur] }))}
              surChoix={(valeur) => {
                const { arreteTout: _, ...simple } = fin;
                gestes.reformulerChemin(chemin.id, { fin: valeur === 'arrete' ? { ...simple, arreteTout: true } : simple });
              }}
            />
          </div>
        ))}
    </fieldset>
  );
};

/** Les mots de chaque imprévu : ce qui arrive, ce qu'on fait alors. */
const motsDeLImprevu = (nature: NatureDImprevu, t: Textes) =>
  ({
    delai: { si: t.recit.siTropLong, etiquette: t.recit.delaiEtiquette, exemple: t.recit.delaiExemple, alors: t.recit.onLaisse, invite: t.recit.quelSecours, retirer: t.recit.retirerImprevu },
    echec: { si: t.recit.siEchec, etiquette: t.recit.echecEtiquette, exemple: t.recit.echecExemple, alors: t.recit.onLaisse, invite: t.recit.quelSecours, retirer: t.recit.retirerImprevu },
    relance: { si: t.recit.siPasFini, etiquette: t.recit.relanceEtiquette, exemple: t.recit.relanceExemple, alors: t.recit.onRelance, invite: t.recit.commentRelancer, retirer: t.recit.retirerRelance },
    escalade: { si: t.recit.siRemonte, etiquette: t.recit.escaladeEtiquette, exemple: t.recit.escaladeExemple, alors: t.recit.onEscalade, invite: t.recit.quiTraite, retirer: t.recit.retirerEscalade },
    message: { si: t.recit.siMessage, etiquette: t.recit.messageEtiquette, exemple: t.recit.messageExemple, alors: t.recit.onLaisse, invite: t.recit.queFaitOnDuMessage, retirer: t.recit.retirerMessage },
    condition: { si: t.recit.siCondition, etiquette: t.recit.conditionDuBordEtiquette, exemple: t.recit.attendQueExemple, alors: t.recit.onLaisse, invite: t.recit.queFaitOnAlors, retirer: t.recit.retirerCondition },
  })[nature];

/** Les mots qui changent sous un sous-processus : ce n'est plus un travail qu'on laisse ou qu'on relance, mais toutes ses étapes. */
const motsDuCadre = (nature: NatureDImprevu, t: Textes): Partial<ReturnType<typeof motsDeLImprevu>> =>
  nature === 'echec' ? { si: t.recit.siLeSousProcessusEchoue, alors: t.recit.onArreteLeSousProcessus, retirer: t.recit.retirerEchecDuCadre }
  : nature === 'delai' ? { si: t.recit.siLeCadreEstTropLong, alors: t.recit.onArreteLeSousProcessus, retirer: t.recit.retirerDelaiDuCadre }
  : nature === 'relance' ? { si: t.recit.siLeCadreTraine, alors: t.recit.onRelanceLeCadre }
  : nature === 'message' ? { etiquette: t.recit.messageDuCadreEtiquette, alors: t.recit.onArreteLeSousProcessus }
  : nature === 'condition' ? { etiquette: t.recit.conditionDuCadreEtiquette, alors: t.recit.onArreteLeSousProcessus }
  : {};

/** Les mots qui changent sous un appel : ce n'est pas un travail qui échoue ou qui traîne, mais tout un autre processus. */
const motsDeLAppel = (nature: NatureDImprevu, t: Textes): Partial<ReturnType<typeof motsDeLImprevu>> =>
  nature === 'delai' ? { si: t.recit.siLAppeleEstTropLong, alors: t.recit.onArreteLeSousProcessus }
  : nature === 'relance' ? { si: t.recit.siLAppeleTraine, alors: t.recit.onRelanceLAppele }
  : nature === 'message' ? { etiquette: t.recit.messageDeLAppelEtiquette, alors: t.recit.onArreteLAppelePourLeMessage }
  : { si: t.recit.siLAppeleEchoue, alors: t.recit.onArreteLAppele };

/**
 * Un imprévu se raconte sous l'activité qu'il interrompt : ce qui arrive, ce qu'on fait à la place,
 * puis si l'on reprend la suite ou si le processus s'arrête là. Une relance n'interrompt rien :
 * on y dit ce qu'on fait en attendant, et elle s'achève d'elle-même, sans choix d'issue.
 * L'escalade d'un sous-processus dit qui traite le problème qui remonte, hors du cadre, et si le sous-processus s'arrête ou continue.
 * Un message qui arrive pendant le travail dit qui l'envoie, et s'il arrête le travail ou se traite à côté ; une condition
 * qui devient vraie aussi, sans personne pour l'envoyer.
 */
const LImprevu = ({ etape, imprevu, ctx }: { etape: EtapeABords; imprevu: Imprevu; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const duCadre = etape.type === 'sous-processus';
  const deLAppel = etape.type === 'appel';
  const mots = { ...motsDeLImprevu(imprevu.nature, t), ...(duCadre ? motsDuCadre(imprevu.nature, t) : deLAppel ? motsDeLAppel(imprevu.nature, t) : {}) };
  // Le temps qui passe : le délai et la relance sont le même mot, seul l'effet change. Si les deux sont prévus, chacun garde le sien.
  const duTemps = imprevu.nature === 'delai' || imprevu.nature === 'relance';
  const autreEffet = duTemps && !(etape.imprevus ?? []).some((i) => i !== imprevu && (i.nature === 'delai' || i.nature === 'relance'));
  const aCote = !interrompt(imprevu);
  return (
    <li data-bloc data-chemin={imprevu.id} className={`${BRANCHE} ${CHAUD}`} data-imprevu={imprevu.nature}>
      <div className="flex min-w-0 items-start gap-1.5 px-1.5 text-[13px] text-encre-douce">
        <Vignette genre={genreDuBord(imprevu)} taille={22} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
          <span>{mots.si}</span>
          <Blanc
            valeur={imprevu.libelle}
            etiquette={mots.etiquette}
            exemple={mots.exemple}
            focus={ctx.nouvelle === imprevu.id}
            fort
            className="text-encre"
            surChange={(libelle) => gestes.reformulerChemin(imprevu.id, { libelle })}
          />
          <span>{imprevu.nature === 'escalade' && !aCote ? t.recit.onArretePourLEscalade : !aCote || !arreteOuPas(imprevu.nature) ? mots.alors : imprevu.nature === 'condition' ? (duCadre ? t.recit.onSEnOccupeACoteDuCadre : t.recit.onSEnOccupeACote) : duCadre ? t.recit.onTraiteACoteDuCadre : deLAppel ? t.recit.onTraiteACoteDeLAppel : t.recit.onTraiteACote}</span>
        </div>
        <Outil nom={mots.retirer} signe="x" surClic={() => gestes.retirerChemin(imprevu.id)} />
      </div>
      {autreEffet && (
        <div className="px-1.5">
          <ChoixDeBorne
            nom={`effet-${imprevu.id}`}
            legende={duCadre ? t.recit.leSousProcessus : deLAppel ? t.recit.ceProcessus : t.recit.ceTravail}
            actuelle={aCote ? 'continue' : 'arrete'}
            choix={(['arrete', 'continue'] as const).map((valeur) => ({ valeur, genre: valeur === 'arrete' ? 'bordure-delai' : 'bordure-relance', texte: t.recit.effetDuTemps[valeur] }))}
            surChoix={(valeur) => gestes.reformulerChemin(imprevu.id, { sansInterrompre: valeur === 'continue' })}
          />
        </div>
      )}
      {imprevu.nature === 'relance' && (
        <div className="px-1.5">
          <ChoixDeBorne
            nom={`repetition-${imprevu.id}`}
            legende={t.recit.onRelanceQuand}
            actuelle={imprevu.repete ? 'chaque' : 'une'}
            choix={(['une', 'chaque'] as const).map((valeur) => ({ valeur, texte: t.recit.relances[valeur] }))}
            surChoix={(valeur) => gestes.reformulerChemin(imprevu.id, { repete: valeur === 'chaque' })}
          />
        </div>
      )}
      {(arreteOuPas(imprevu.nature) || imprevu.nature === 'escalade') && (
        <div className="px-1.5">
          {imprevu.nature === 'message' && <LePartenaire emis={false} valeur={imprevu.partenaire} t={t} surChange={(partenaire) => gestes.reformulerChemin(imprevu.id, { partenaire })} />}
          <ChoixDeBorne
            nom={`interruption-${imprevu.id}`}
            legende={duCadre ? t.recit.leSousProcessus : deLAppel ? t.recit.ceProcessus : t.recit.ceTravail}
            actuelle={aCote ? 'continue' : 'arrete'}
            choix={(['arrete', 'continue'] as const).map((valeur) => ({ valeur, texte: t.recit.arretOuPas[valeur] }))}
            surChoix={(valeur) => gestes.reformulerChemin(imprevu.id, { sansInterrompre: valeur === 'continue' })}
          />
        </div>
      )}
      <Liste etapes={imprevu.etapes} conteneur={imprevu.id} ctx={ctx} invite={imprevu.etapes.length ? t.recit.ensuite : mots.invite} heritage={etape.acteur} />
      {aCote ? (
        <p data-relance-faite className="mt-1.5 flex items-center gap-1.5 px-1.5 text-[13px] text-encre-douce">
          <Vignette genre="fin" taille={15} />
          {imprevu.nature === 'escalade'
            ? t.recit.escaladeTraitee
            : imprevu.nature === 'message'
              ? duCadre ? t.recit.messageDuCadreTraite : deLAppel ? t.recit.messageDeLAppelTraite : t.recit.messageTraite
            : imprevu.nature === 'condition'
              ? duCadre ? t.recit.conditionDuCadreTraitee : t.recit.conditionTraitee
              : imprevu.repete
                ? duCadre ? t.recit.relanceRepeteeDuCadreFaite : deLAppel ? t.recit.relanceRepeteeDeLAppelFaite : t.recit.relanceRepeteeFaite
                : duCadre ? t.recit.relanceDuCadreFaite : deLAppel ? t.recit.relanceDeLAppelFaite : t.recit.relanceFaite}
        </p>
      ) : (
        <Issue chemin={imprevu} ctx={ctx} />
      )}
    </li>
  );
};

/**
 * « Pour chaque ligne de la commande, tous en même temps, puis on poursuit. » La phrase dit ce que
 * les trois barres du rectangle diront : sur quoi le travail est refait, et dans quel ordre. « On recommence tant que le
 * client n'a pas validé, puis on poursuit » : c'est alors une flèche en boucle.
 */
const PourChaque = ({ etape, repetition, ctx }: { etape: Extract<Etape, { type: 'activite' | 'sous-processus' | 'appel' }>; repetition: Repetition; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  // Sur un sous-processus, la phrase précède ses étapes : ce sont elles toutes qu'on refait.
  const duCadre = etape.type === 'sous-processus';
  const tantQue = repetition.mode === 'tant-que';
  return (
    <div data-pour-chaque className={`${SOUS} mt-2 flex min-w-0 items-start gap-1.5 rounded-2xl bg-accent-doux/70 px-3 py-2 text-[13px] text-encre-douce`}>
      <Vignette genre={etape.type === 'activite' ? 'activite' : genreDe(etape)} repetition={repetition.mode} taille={22} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
        <span>{tantQue ? (duCadre ? t.recit.tantQueDuCadre : t.recit.tantQue) : t.recit.pourChaque}</span>
        <Blanc
          valeur={repetition.quoi}
          etiquette={tantQue ? t.recit.tantQueEtiquette : t.recit.pourChaqueEtiquette}
          exemple={tantQue ? t.recit.tantQueExemple : etape.type === 'activite' ? t.recit.pourChaqueExemple : t.recit.pourChaqueExempleDuCadre}
          focus={ctx.nouvelle === `${etape.id}:pour-chaque`}
          fort
          className="text-encre"
          surChange={(quoi) => gestes.repeter(etape.id, { ...repetition, quoi })}
        />
        {!tantQue && (
        <select
          aria-label={t.recit.modeDeRepetition}
          value={repetition.mode}
          onChange={(e) => gestes.repeter(etape.id, { ...repetition, mode: e.target.value === 'a-la-suite' ? 'a-la-suite' : 'en-meme-temps' })}
          className="blanc cursor-pointer pr-1 text-encre"
        >
          <option value="en-meme-temps">{t.recit.enMemeTempsTous}</option>
          <option value="a-la-suite">{t.recit.lUnApresLAutre}</option>
        </select>
        )}
        <span>{duCadre && !tantQue ? t.recit.onRefaitLeCadre : t.recit.onPoursuitQuandTous}</span>
      </div>
      <Outil nom={t.recit.retirerRepetition} signe="x" surClic={() => gestes.repeter(etape.id, null)} />
    </div>
  );
};

/** « On s'appuie sur le bon de commande », « on consulte le fichier clients » : une ligne par pièce, sous l'activité, avec sa feuille ou son cylindre. */
const LesDocuments = ({ documents, ctx }: { documents: readonly DocumentDEtape[]; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  return (
    <ul data-documents className={`${SOUS} mt-2 grid min-w-0 gap-1`}>
      {documents.map((doc) => {
        const base = doc.nature === 'base';
        const mots = base
          ? { sens: t.recit.baseSens, lu: t.recit.baseLue, produit: t.recit.baseMiseAJour, etiquette: t.recit.baseEtiquette, exemple: t.recit.baseExemple, retirer: t.recit.retirerBase }
          : { sens: t.recit.documentSens, lu: t.recit.documentLu, produit: t.recit.documentProduit, etiquette: t.recit.documentEtiquette, exemple: t.recit.documentExemple, retirer: t.recit.retirerDocument };
        return (
          <li key={doc.id} data-document={doc.id} className="flex min-w-0 items-start gap-1.5 rounded-2xl bg-feuille px-3 py-1.5 text-[13px] text-encre-douce ring-1 ring-trait">
            {base ? <VignetteDeBase taille={22} /> : <VignetteDeDocument taille={22} />}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
              <select
                aria-label={mots.sens}
                value={doc.sens}
                onChange={(e) => gestes.reformulerDocument(doc.id, { sens: e.target.value === 'produit' ? 'produit' : 'lu' })}
                className="blanc cursor-pointer pr-1 text-encre"
              >
                <option value="lu">{mots.lu}</option>
                <option value="produit">{mots.produit}</option>
              </select>
              <Blanc
                valeur={doc.nom}
                etiquette={mots.etiquette}
                exemple={mots.exemple}
                focus={ctx.nouvelle === doc.id}
                liste={base ? 'bases-connues' : 'documents-connus'}
                fort
                className="text-encre"
                surChange={(nom) => gestes.reformulerDocument(doc.id, { nom })}
              />
            </div>
            <Outil nom={mots.retirer} signe="x" surClic={() => gestes.retirerDocument(doc.id)} />
          </li>
        );
      })}
    </ul>
  );
};

/** « Au-delà de 5 000 €, double signature. » Une ligne par note, sous l'étape, avec son crochet. */
const LesNotes = ({ notes, ctx }: { notes: readonly NoteDEtape[]; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  return (
    <ul data-notes className={`${SOUS} mt-2 grid min-w-0 gap-1`}>
      {notes.map((note) => (
        <li key={note.id} data-note={note.id} className="flex min-w-0 items-start gap-1.5 rounded-2xl bg-feuille px-3 py-1.5 text-[13px] text-encre ring-1 ring-trait">
          <VignetteDeNote taille={22} />
          <div className="min-w-0 flex-1 pt-0.5">
            <Blanc
              valeur={note.texte}
              etiquette={t.recit.noteEtiquette}
              exemple={t.recit.noteExemple}
              focus={ctx.nouvelle === note.id}
              aLaLigne
              surChange={(texte) => gestes.reformulerNote(note.id, texte)}
            />
          </div>
          <Outil nom={t.recit.retirerNote} signe="x" surClic={() => gestes.retirerNote(note.id)} />
        </li>
      ))}
    </ul>
  );
};

/** Une pastille sous l'étape : une des questions, ou un des mots qui la précisent. */
const PASTILLE = 'inline-flex items-center gap-1.5 rounded-full bg-feuille py-1 pr-3 pl-1.5 text-[13px] font-medium ring-1 ring-trait transition-colors';
const TEINTES = {
  accent: 'text-accent hover:bg-accent-doux hover:ring-accent/40',
  chaud: 'text-chaud hover:bg-chaud-doux hover:ring-chaud/40',
  douce: 'text-encre-douce hover:text-encre hover:ring-encre/30',
} as const;

/** Un mot qui précise une question : il pose aussitôt ce qu'il dit, et le schéma le dessine. */
interface MotDeQuestion {
  readonly cle: string;
  readonly texte: string;
  readonly aide: string;
  readonly symbole: ReactNode;
  readonly poser: () => void;
}

/** Une question sous l'étape : elle ouvre ses mots, ou, quand elle n'en a qu'un, le pose directement. */
interface Question {
  readonly cle: 'et-si' | 'pour-chaque' | 'avec-quoi';
  readonly texte: string;
  readonly aide: string;
  readonly teinte: keyof typeof TEINTES;
  readonly symbole: ReactNode;
  readonly mots: readonly MotDeQuestion[];
  /** L'invite au-dessus des mots. Absente : la question n'a qu'une suite, et la pose sans rien demander. */
  readonly invite?: string;
}

/**
 * Les questions d'une étape, trois au plus, toujours dans le même ordre. Un symbole de plus est un mot de plus dans l'une
 * d'elles, jamais un bouton de plus sous l'étape : `budget-de-choix.test.tsx` tient ce budget.
 */
const questionsDe = (etape: Etape, ctx: Contexte): Question[] => {
  const { gestes, t } = ctx;
  const questions: Question[] = [];
  const duCadre = etape.type === 'sous-processus';
  if (aDesBords(etape)) {
    const prevues = new Set((etape.imprevus ?? []).map((i) => i.nature));
    // Le temps qui passe arrête le travail ou le laisse continuer : un seul mot, l'effet se choisit ensuite. Le mot reste
    // tant qu'un des deux manque, et pose celui-là.
    const duTemps: NatureDImprevu = prevues.has('delai') ? 'relance' : 'delai';
    const natures: readonly { nature: NatureDImprevu; texte: string; aide: string }[] = [
      { nature: duTemps, texte: t.recit.leTempsPasse, aide: duCadre ? t.recit.leTempsPasseAideDuCadre : etape.type === 'appel' ? t.recit.leTempsPasseAideDeLAppel : t.recit.leTempsPasseAide },
      { nature: 'echec', texte: t.recit.caEchoue, aide: duCadre ? t.recit.imprevuEchecDuCadreAide : etape.type === 'appel' ? t.recit.imprevuEchecDeLAppelAide : t.recit.imprevuEchecAide },
      { nature: 'message', texte: t.recit.unMessageArrive, aide: duCadre ? t.recit.imprevuMessageDuCadreAide : etape.type === 'appel' ? t.recit.imprevuMessageDeLAppelAide : t.recit.imprevuMessageAide },
      { nature: 'condition', texte: t.recit.uneConditionDevientVraie, aide: duCadre ? t.recit.imprevuConditionDuCadreAide : t.recit.imprevuConditionAide },
      ...(duCadre ? [{ nature: 'escalade', texte: t.recit.unProblemeRemonte, aide: t.recit.imprevuEscaladeAide } as const] : []),
    ];
    const mots = natures
      .filter((n) => accepteLImprevu(etape, n.nature) && !prevues.has(n.nature))
      .map(({ nature, texte, aide }) => ({ cle: nature, texte, aide, symbole: <Vignette genre={genreDuBord({ nature })} taille={18} />, poser: () => gestes.ajouterImprevu(etape.id, nature) }));
    if (mots.length)
      questions.push({ cle: 'et-si', texte: t.recit.etSi, aide: t.recit.etSiAide, teinte: 'chaud', symbole: <Vignette genre="bordure-delai" taille={18} />, invite: duCadre ? t.recit.pendantCesEtapes : etape.type === 'appel' ? t.recit.pendantLAppele : t.recit.pendantCeTravail, mots });
  }
  if ((etape.type === 'activite' || duCadre || etape.type === 'appel') && !etape.repetition) {
    const aide = duCadre ? t.recit.pourChaqueAideDuCadre : etape.type === 'appel' ? t.recit.pourChaqueAideDeLAppel : t.recit.pourChaqueAide;
    const mot = (cle: 'liste' | 'tant-que', mode: ModeDeRepetition, texte: string, aide: string): MotDeQuestion => ({
      cle,
      texte,
      aide,
      symbole: <Vignette genre={etape.type === 'activite' ? 'activite' : genreDe(etape)} repetition={mode} taille={18} />,
      poser: () => gestes.repeter(etape.id, { quoi: '', mode }),
    });
    const mots = [mot('liste', 'en-meme-temps', t.recit.pourChaqueElement, aide), mot('tant-que', 'tant-que', t.recit.tantQuePasFini, t.recit.tantQueAide)];
    questions.push({ cle: 'pour-chaque', texte: t.recit.plusieursFois, aide: t.recit.plusieursFoisAide, teinte: 'accent', symbole: mots[0]!.symbole, invite: t.recit.plusieursFoisInvite, mots });
  }
  // Une étape peut porter plusieurs documents et plusieurs notes : cette question reste toujours posée.
  const note: MotDeQuestion = { cle: 'note', texte: t.recit.unePrecision, aide: t.recit.noteAide, symbole: <VignetteDeNote taille={18} />, poser: () => gestes.ajouterNote(etape.id) };
  if (etape.type === 'activite')
    questions.push({
      cle: 'avec-quoi',
      texte: t.recit.avecQuoi,
      aide: t.recit.avecQuoiAide,
      teinte: 'douce',
      symbole: <VignetteDeDocument taille={18} />,
      invite: t.recit.onYJoint,
      mots: [
        ...(['lu', 'produit'] as const).map((sens) => ({
          cle: sens,
          texte: sens === 'lu' ? t.recit.unDocumentLu : t.recit.unDocumentProduit,
          aide: t.recit.documentAide,
          symbole: <VignetteDeDocument taille={18} />,
          poser: () => gestes.ajouterDocument(etape.id, sens),
        })),
        // Un seul mot pour la base : la ligne posée demande ensuite si on la consulte ou si on la met à jour.
        { cle: 'base', texte: t.recit.uneBase, aide: t.recit.baseAide, symbole: <VignetteDeBase taille={18} />, poser: () => gestes.ajouterBase(etape.id, 'lu') },
        note,
      ],
    });
  else questions.push({ cle: 'avec-quoi', texte: t.recit.noteQuestion, aide: t.recit.noteAide, teinte: 'douce', symbole: note.symbole, mots: [note] });
  return questions;
};

/** Une chose à dire sous une étape : sa question, et le mot qui la dit. */
const SOUS_L_ETAPE: Readonly<Record<SousLEtape, { question: Question['cle']; mot: keyof Pick<Textes['recit'], 'leTempsPasse' | 'pourChaqueElement' | 'tantQuePasFini' | 'caEchoue' | 'unMessageArrive' | 'uneConditionDevientVraie' | 'unProblemeRemonte' | 'unDocumentLu' | 'unDocumentProduit' | 'uneBase' | 'unePrecision'> | null; cle: string }>> = {
  temps: { question: 'et-si', mot: 'leTempsPasse', cle: 'delai' },
  relance: { question: 'et-si', mot: 'leTempsPasse', cle: 'relance' },
  echec: { question: 'et-si', mot: 'caEchoue', cle: 'echec' },
  message: { question: 'et-si', mot: 'unMessageArrive', cle: 'message' },
  condition: { question: 'et-si', mot: 'uneConditionDevientVraie', cle: 'condition' },
  escalade: { question: 'et-si', mot: 'unProblemeRemonte', cle: 'escalade' },
  liste: { question: 'pour-chaque', mot: 'pourChaqueElement', cle: 'liste' },
  'tant-que': { question: 'pour-chaque', mot: 'tantQuePasFini', cle: 'tant-que' },
  lu: { question: 'avec-quoi', mot: 'unDocumentLu', cle: 'lu' },
  produit: { question: 'avec-quoi', mot: 'unDocumentProduit', cle: 'produit' },
  base: { question: 'avec-quoi', mot: 'uneBase', cle: 'base' },
  'base-mise-a-jour': { question: 'avec-quoi', mot: 'uneBase', cle: 'base' },
  note: { question: 'avec-quoi', mot: 'unePrecision', cle: 'note' },
};

/**
 * Ce que des mots libres évoquent, prêt à montrer. Une étape se pose à la suite ; un imprévu, une répétition ou un
 * document se pose sous l'étape d'avant, nommée ; ce qui ne se pose pas d'ici dit où il se raconte.
 */
const trouver = (texte: string, { avant, ctx, surChoix, surPose }: { avant: Etape | undefined; ctx: Contexte; surChoix: (geste: Geste, mot: Mot) => void; surPose: () => void }): Trouvaille[] => {
  const { t, gestes } = ctx;
  const mots = t.recit.recherche;
  const dedans = ctx.chez !== undefined;
  return chercherUnGeste(texte, t.langue === 'en' ? 'en' : 'fr').flatMap((p): Trouvaille[] => {
    if (p.sorte === 'ailleurs') {
      const genre = ({ debut: 'debut', calendrier: 'debut-echeance', seuil: 'debut-condition', fin: 'fin', moment: 'moment-message' } as const)[p.ou as 'debut'];
      return [{ cle: p.ou, symbole: genre ? <Vignette genre={genre} taille={28} /> : <VignetteParDefaut taille={28} />, titre: mots.ailleurs[p.ou] }];
    }
    if (p.sorte === 'etape') {
      const symbole = <Vignette genre={GENRE_DU_MOT[p.mot]} taille={28} boucle={p.mot === 'reprise'} />;
      // Seul le bord d'un sous-processus rattrape une escalade ; et l'on n'ouvre pas un sous-processus dans un autre.
      if (p.mot === 'escalade' && ctx.aToutMoment) return [];
      if (p.mot === 'escalade' && !dedans) return [{ cle: p.mot, symbole, titre: mots.escaladeHorsDuCadre }];
      if (p.mot === 'sur-place' && dedans) return [];
      const titre = dedans && p.geste === 'regrouper' ? t.recit.gesteReutiliser[0]! : mots.geste(t.recit.gestes[p.geste][0]!, t.recit.mots[p.mot]);
      return [{ cle: p.mot, symbole, titre, poser: () => surChoix(p.geste, p.mot) }];
    }
    const { question, mot, cle } = SOUS_L_ETAPE[p.quoi];
    const intitule = question === 'et-si' ? t.recit.etSi : question === 'pour-chaque' ? t.recit.plusieursFois : t.recit.avecQuoi;
    const dite = p.quoi === 'relance' ? mots.relance : p.quoi === 'base-mise-a-jour' ? mots.baseMiseAJour : mot ? t.recit[mot] : null;
    const titre = dite ? mots.question(intitule, dite) : intitule;
    const possible = avant && questionsDe(avant, ctx).find((q) => q.cle === question)?.mots.find((m) => m.cle === cle);
    // « On relance » se pose directement, sans passer par le délai qui arrête, si l'étape n'en a pas déjà une.
    const relancer =
      p.quoi === 'relance' && avant && aDesBords(avant) && !avant.imprevus?.some((i) => i.nature === 'relance')
        ? () => gestes.ajouterImprevu(avant.id, 'relance')
        : undefined;
    // « On met à jour le stock » se pose dans le bon sens, sans passer par « on consulte ».
    const mettreAJour = p.quoi === 'base-mise-a-jour' && avant?.type === 'activite' ? () => gestes.ajouterBase(avant.id, 'produit') : undefined;
    const poser = relancer ?? mettreAJour ?? possible?.poser;
    const symbole =
      question === 'et-si' ? (
        <Vignette genre={genreDuBord({ nature: cle as NatureDImprevu })} taille={28} />
      ) : question === 'pour-chaque' ? (
        <Vignette genre="activite" repetition={p.quoi === 'tant-que' ? 'tant-que' : 'en-meme-temps'} taille={28} />
      ) : p.quoi === 'note' ? (
        <VignetteDeNote taille={28} />
      ) : p.quoi === 'base' || p.quoi === 'base-mise-a-jour' ? (
        <VignetteDeBase taille={28} />
      ) : (
        <VignetteDeDocument taille={28} />
      );
    if (!avant || !poser) return [{ cle: `sous-${p.quoi}`, symbole, titre, lieu: mots.sousLEtape }];
    const nom = 'libelle' in avant ? avant.libelle.trim() : '';
    return [
      {
        cle: `sous-${p.quoi}`,
        symbole,
        titre,
        lieu: nom ? mots.sous(nom) : mots.sousLaPrecedente,
        poser: () => {
          surPose();
          poser();
          ctx.surChoix(avant.id);
        },
      },
    ];
  });
};

/** Les questions sous l'étape choisie, et les mots de celle qu'on a ouverte. Échap la referme. */
const Questions = ({ etape, ctx }: { etape: Etape; ctx: Contexte }) => {
  const [ouverte, ouvrir] = useState<Question['cle'] | null>(null);
  const rangee = useRef<HTMLDivElement>(null);
  const questions = questionsDe(etape, ctx);
  const choisie = questions.find((q) => q.cle === ouverte && q.invite !== undefined);
  return (
    <div
      ref={rangee}
      data-questions
      className="mb-2"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !choisie) return;
        e.stopPropagation();
        rangee.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
        ouvrir(null);
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {questions.map((q) => (
          <button
            key={q.cle}
            type="button"
            data-question={q.cle}
            title={q.aide}
            {...(q.invite === undefined ? {} : { 'aria-expanded': q === choisie })}
            onClick={() => (q.invite === undefined ? (ouvrir(null), q.mots[0]?.poser()) : ouvrir(q === choisie ? null : q.cle))}
            className={`${PASTILLE} ${TEINTES[q.teinte]} ${q === choisie ? 'ring-2 ring-current' : ''}`}
          >
            {q.symbole}
            {q.texte}
          </button>
        ))}
      </div>
      {choisie && (
        <div role="group" aria-label={choisie.texte} data-mots className={`apparait mt-1.5 rounded-2xl px-2.5 py-2 ${choisie.teinte === 'chaud' ? 'bg-chaud-doux' : 'bg-creux'}`}>
          <p className="mb-1.5 text-[13px] text-encre-douce">{choisie.invite}</p>
          <div className="flex flex-wrap gap-1.5">
            {choisie.mots.map((mot) => (
              <button
                key={mot.cle}
                type="button"
                title={mot.aide}
                onClick={() => {
                  ouvrir(null);
                  mot.poser();
                }}
                className={`${PASTILLE} ${TEINTES[choisie.teinte]}`}
              >
                {mot.symbole}
                {mot.texte}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/** Ce qu'on perdrait, dit en clair, une ligne par perte. */
const direLaPerte = (perte: Perte, t: Textes): string => {
  const mots = t.recit.pertes;
  switch (perte.quoi) {
    case 'texte':
      return mots.texte(perte.texte);
    case 'entrees':
      return mots.entrees(perte.textes);
    case 'repetition':
      return mots.repetition(perte.texte, perte.mode === 'tant-que');
    case 'partenaire':
      return mots.partenaire(perte.texte);
    case 'appel':
      return mots.appel;
    case 'couloirs':
      return mots.couloirs(perte.noms, perte.vers);
    default:
      return mots[perte.quoi](perte.nombre);
  }
};

/** Des identifiants pour un essai qu'on ne garde pas : distincts, sinon le récit essayé paraîtrait mal formé. */
const identifiantsDEssai = () => {
  let n = 0;
  return (prefixe: string): string => `essai-${prefixe}-${++n}`;
};

/**
 * « Changer en… » : les six mêmes gestes, pour l'étape déjà racontée. Si rien ne se perd, le changement se fait aussitôt ;
 * sinon l'on dit d'abord ce qui serait retiré, et la personne tranche.
 */
const ChangerEn = ({ etape, ctx, acteurDAvant, fermer }: { etape: Etape; ctx: Contexte; acteurDAvant: string; fermer: () => void }) => {
  const { gestes, t } = ctx;
  const [aValider, demander] = useState<{ geste: Geste; pertes: readonly Perte[] } | null>(null);
  // La question remplace le menu : le focus la suit, pour qu'on la lise avant de trancher.
  const question = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (aValider) question.current?.focus();
  }, [aValider]);
  const dedans = ctx.chez !== undefined;
  const actuel = gesteDe(etape);
  const essais = new Map(GESTES.filter((g) => g !== actuel).map((g) => [g, changerDeGeste(ctx.processus, etape.id, creerParGeste(g, identifiantsDEssai(), acteurDAvant, dedans))]));
  const changer = (geste: Geste) => {
    fermer();
    gestes.changerDeGeste(etape.id, geste, acteurDAvant, dedans);
  };
  const empechements: Partial<Record<Geste, string>> = { [actuel]: t.recit.gesteActuel };
  for (const [g, essai] of essais) if (!essai.ok) empechements[g] = t.recit.gesteImpossible;
  if (aValider) {
    const titre = t.recit.changerTitre((dedans && aValider.geste === 'regrouper' ? t.recit.gesteReutiliser : t.recit.gestes[aValider.geste])[0] ?? '');
    return (
      <div role="group" aria-label={titre} tabIndex={-1} ref={question} data-pertes className="apparait mt-2 rounded-2xl bg-chaud-doux px-3 py-2.5 text-[13px] text-encre outline-none">
        <p className="font-medium">{titre}</p>
        <ul className="my-1.5 list-disc pl-4">
          {aValider.pertes.map((perte, i) => (
            <li key={i}>{direLaPerte(perte, t)}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => changer(aValider.geste)} className={BORDE_PETIT}>
            {t.recit.changerQuandMeme}
          </button>
          <button type="button" onClick={fermer} className={DISCRET_PETIT}>
            {t.recit.garderLEtape}
          </button>
        </div>
      </div>
    );
  }
  return (
    <Menu
      nom={t.recit.changerEn}
      dedans={dedans}
      empechements={empechements}
      surChoix={(geste) => {
        const essai = essais.get(geste);
        if (!essai?.ok) return;
        if (essai.valeur.pertes.length) demander({ geste, pertes: essai.valeur.pertes });
        else changer(geste);
      }}
    />
  );
};

/**
 * Le mot qui précise le geste : « on attend » une date, une réponse, ou le premier qui arrive. L'étape est déjà posée
 * avec le plus courant, et le mot se lit juste sous la phrase, avant les chemins et les conseils ; on ne touche au mot que s'il ne convient pas, et le symbole suit. Un mot qui effacerait ce qui
 * est raconté reste grisé, et l'on dit pourquoi. Un geste qui n'a qu'un mot ne demande rien.
 */
const LeMot = ({ etape, ctx, acteurDAvant }: { etape: Etape; ctx: Contexte; acteurDAvant: string }) => {
  const { gestes, t } = ctx;
  const geste = gesteDe(etape);
  const exact = motDe(etape);
  const actuel = motDeLaListe(exact);
  const dedans = ctx.chez !== undefined;
  // Seul le bord d'un sous-processus rattrape une escalade ; et l'on n'ouvre pas un sous-processus dans un autre.
  const mots = MOTS_DU_GESTE[geste].filter((mot) => mot === actuel || (mot === 'escalade' ? dedans && !ctx.aToutMoment : mot === 'sur-place' ? !dedans : true));
  const choix = mots.map((mot) => ({ valeur: mot, genre: GENRE_DU_MOT[mot], texte: t.recit.mots[mot], empeche: mot !== actuel && !peutSeDire(etape, mot) }));
  // Un message est un instant ou un vrai travail : la question ne vient que pour lui, sans allonger la liste.
  const precisions = instantOuTravail(actuel).map((mot) => ({ valeur: mot, genre: GENRE_DU_MOT[mot], texte: t.recit.instantOuTravail[mot as 'envoi'], empeche: !peutSeDire(etape, mot) }));
  if (mots.length < 2 && !precisions.length) return null;
  const dire = (mot: Mot, champ: HTMLElement) => {
    // À la souris, on écrit aussitôt la suite ; au clavier, le focus reste sur les mots, qu'on parcourt aux flèches.
    const ligne = parLeClavier(champ) ? null : champ.closest('[data-etape]');
    gestes.changerDeMot(etape.id, mot, acteurDAvant);
    if (ligne) requestAnimationFrame(() => ligne.querySelector<HTMLElement>('[data-phrase] textarea, [data-phrase] select')?.focus());
  };
  return (
    <div className="mt-1 mb-1.5">
      {mots.length > 1 && (
        <div data-mot={geste}>
          <ChoixDeBorne
            nom={`mot-${etape.id}`}
            legende={t.recit.motQuestion[geste]}
            actuelle={actuel}
            choix={choix}
            surChoix={dire}
          />
        </div>
      )}
      {precisions.length > 0 && (
        <div data-precision>
          <ChoixDeBorne nom={`precision-${etape.id}`} legende={t.recit.instantOuTravail.question} actuelle={exact} choix={precisions} surChoix={dire} />
        </div>
      )}
      {[...choix, ...precisions].some((c) => c.empeche) && <p className="mt-1 text-[12px] text-encre-douce">{t.recit.motEmpeche}</p>}
    </div>
  );
};

/**
 * Alt + ↓ / Alt + ↑ : l'étape suivante ou précédente, chemins compris, dans l'ordre de lecture.
 * Le focus va sur le premier champ de l'étape, ce qui la choisit et la montre dans le schéma.
 */
const allerALEtape = (depuis: HTMLElement, sens: 1 | -1): void => {
  const etapes = [...(depuis.closest('[data-recit]') ?? document).querySelectorAll<HTMLElement>('[data-etape]')];
  const cible = etapes[etapes.indexOf(depuis) + sens];
  cible?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
};

const Ligne = ({ etape, rang, total, conteneur, ctx, acteurDAvant }: { etape: Etape; rang: number; total: number; conteneur: Id | 'racine'; ctx: Contexte; acteurDAvant: string }) => {
  const { gestes, t } = ctx;
  const choisie = ctx.choisie === etape.id;
  const [change, changer] = useState(false);
  const outilChanger = useRef<HTMLDivElement>(null);
  const fermerLeChangement = () => {
    changer(false);
    outilChanger.current?.querySelector<HTMLElement>('[data-changer]')?.focus();
  };
  const chemins: readonly Chemin[] = etape.type === 'decision' || etape.type === 'parallele' || etape.type === 'inclusive' || etape.type === 'course' ? etape.chemins : [];
  const conseils = ctx.conseils.get(etape.id) ?? [];
  // Survoler un acteur dans l'en-tête voile ses étapes de sa couleur ; un « en même temps » n'a pas d'acteur.
  // Dans un sous-processus, l'étape est chez l'acteur du sous-processus, quoi qu'elle porte.
  const acteur = etape.type === 'parallele' ? '' : (ctx.chez ?? etape.acteur);
  const montre = etape.type !== 'parallele' && ctx.acteurMontre !== null && acteur.trim() === ctx.acteurMontre;
  return (
    <li
      data-etape={etape.id}
      data-bloc
      data-choisi={choisie || undefined}
      style={perle(10, 32)}
      onClick={(e) => {
        e.stopPropagation();
        ctx.surChoix(etape.id);
      }}
      onFocus={(e) => {
        e.stopPropagation();
        if (parLeClavier(e.target)) ctx.surChoix(etape.id);
      }}
      onKeyDown={(e) => {
        if (!e.altKey || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
        e.preventDefault();
        e.stopPropagation();
        allerALEtape(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1);
      }}
      className={`apparait group/ligne min-w-0 rounded-2xl py-2.5 pr-1.5 pl-1.5 transition-colors ${choisie ? 'bg-feuille' : 'hover:bg-feuille/70'}`}
    >
      <div
        data-tete
        data-montre={montre || undefined}
        style={montre ? ({ '--teinte': teinteDe(ctx.teintes, acteur) } as CSSProperties) : undefined}
        className={`${GRILLE} items-start`}
      >
        <div className="grid justify-center">
          <Vignette genre={genreDe(etape, ctx.escaladeFinit)} taille={32} choisi={choisie} boucle={etape.type === 'reprise'} repetition={etape.type === 'activite' || etape.type === 'sous-processus' || etape.type === 'appel' ? etape.repetition?.mode : undefined} />
        </div>
        <div className="flex min-w-0 gap-1">
          <div className="min-w-0 flex-1">
            <div data-phrase>
              <Phrase etape={etape} ctx={ctx} />
            </div>
            {choisie && change && (
              <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), fermerLeChangement())}>
                <ChangerEn etape={etape} ctx={ctx} acteurDAvant={acteurDAvant} fermer={fermerLeChangement} />
              </div>
            )}
            {choisie && !change && <LeMot etape={etape} ctx={ctx} acteurDAvant={acteurDAvant} />}
            {conseils.length > 0 && (
              <div className="mt-0.5">
                {conseils.map((c) => (
                  <Conseil key={`${c.regle}:${c.objet}`} conseil={c} deplie={choisie} surEcarter={ctx.surEcarter} />
                ))}
              </div>
            )}
          </div>
          <div ref={outilChanger} className={`-mt-0.5 flex shrink-0 self-start transition-opacity ${choisie ? 'opacity-100' : 'opacity-0 group-focus-within/ligne:opacity-100 group-hover/ligne:opacity-100'}`}>
            <Outil nom={t.recit.monter} signe="arrow-up" inactif={rang === 0} surClic={() => gestes.deplacer(etape.id, -1)} />
            <Outil nom={t.recit.descendre} signe="arrow-down" inactif={rang === total - 1} surClic={() => gestes.deplacer(etape.id, 1)} />
            <Outil
              nom={t.recit.changerEn}
              signe="replace"
              ouvert={change && choisie}
              surClic={() => {
                changer(!(change && choisie));
                ctx.surChoix(etape.id);
              }}
            />
            <Outil nom={t.recit.supprimerEtape} signe="x" surClic={() => gestes.retirer(etape.id)} />
          </div>
        </div>
      </div>
      {etape.type === 'reprise' && <LaReprise etape={etape} ctx={ctx} />}
      {(etape.type === 'activite' || etape.type === 'sous-processus' || etape.type === 'appel') && etape.repetition && <PourChaque etape={etape} repetition={etape.repetition} ctx={ctx} />}
      {etape.type === 'sous-processus' && <LeSousProcessus etape={etape} ctx={ctx} />}
      {etape.type === 'activite' && etape.documents && <LesDocuments documents={etape.documents} ctx={ctx} />}
      {etape.notes && <LesNotes notes={etape.notes} ctx={ctx} />}
      <EnPlus etape={etape.id} ctx={ctx} />
      {aDesBords(etape) && (etape.imprevus ?? []).length > 0 && (
        <ul className={`${SOUS} mt-2 grid min-w-0 gap-2`}>
          {(etape.imprevus ?? []).map((imprevu) => (
            <LImprevu key={imprevu.id} etape={etape} imprevu={imprevu} ctx={ctx} />
          ))}
        </ul>
      )}
      {chemins.length > 0 && (
        <div className={`${SOUS} mt-2 min-w-0`}>
          {etape.type === 'inclusive' && <p className="mb-1.5 px-1.5 text-[13px] leading-snug text-encre-douce">{t.recit.inclusiveAide}</p>}
          <LesChemins
            etape={etape}
            chemins={chemins}
            invite={etape.type === 'decision' ? t.recit.autreReponse : etape.type === 'course' ? t.recit.autreEvenement : etape.type === 'inclusive' ? t.recit.autreCondition : t.recit.autreTravail}
            ctx={ctx}
          />
        </div>
      )}
      {choisie && (
        <div className={`${SOUS} mt-2.5`} onClick={(e) => e.stopPropagation()}>
          <Questions etape={etape} ctx={ctx} />
          <Ensuite invite={t.recit.insererApres} avant={etape} ctx={ctx} surChoix={(geste, mot) => gestes.inserer(conteneur, rang + 1, geste, acteurDe(etape), ctx.chez !== undefined, mot)} />
        </div>
      )}
    </li>
  );
};

/** Ce qu'une page bâtie sur l'atelier ajoute sous l'étape : y cliquer ne change pas l'étape choisie. */
const EnPlus = ({ etape, ctx }: { etape: Id; ctx: Contexte }) =>
  ctx.sousLEtape ? (
    <div data-en-plus className={`${SOUS} mt-2 min-w-0 empty:hidden`} onClick={(e) => e.stopPropagation()} onFocus={(e) => e.stopPropagation()}>
      {ctx.sousLEtape(etape)}
    </div>
  ) : null;

/** Une suite d'étapes sur son fil, terminée par la perle vide de l'étape qui vient. */
const Liste = ({
  etapes,
  conteneur,
  ctx,
  invite,
  heritage,
  avant,
  apres,
}: {
  etapes: readonly Etape[];
  conteneur: Id | 'racine';
  ctx: Contexte;
  invite: string;
  heritage: string;
  avant?: ReactNode;
  apres?: ReactNode;
}) => (
  <ol className="fil mt-1 grid min-w-0">
    {avant}
    {etapes.map((etape, i) => (
      <Ligne key={etape.id} etape={etape} rang={i} total={etapes.length} conteneur={conteneur} ctx={ctx} acteurDAvant={acteurDe(etapes[i - 1]) || heritage} />
    ))}
    <li style={perle(8, 28)} className="py-2 pr-1.5 pl-1.5">
      <Ensuite auBoutDuFil invite={invite} avant={etapes.at(-1)} ctx={ctx} surChoix={(geste, mot) => ctx.gestes.inserer(conteneur, etapes.length, geste, acteurDe(etapes.at(-1)) || heritage, ctx.chez !== undefined, mot)} />
    </li>
    {apres}
  </ol>
);

/**
 * Le début et la fin du récit : les deux cercles du schéma, dits avec les mots du cadre. On lit le
 * processus d'un bout à l'autre, de ce qui le déclenche à ce qui fait dire qu'il a réussi.
 */
/** Les identifiants que le graphe de flux donne à ses deux cercles. */
const NOEUD_DE_LA_BORNE = { declencheur: 'debut', resultat: 'fin' } as const;

/** Le cercle de début selon ce qui le déclenche : trait fin seul, horloge, enveloppe, ou feuille lignée. */
const GENRE_DU_DEBUT = { aucune: 'debut', echeance: 'debut-echeance', message: 'debut-message', condition: 'debut-condition' } as const;

/** La fin du récit selon ce qu'elle fait en s'arrêtant : rien de plus, ou envoyer un message. */
const GENRE_DE_LA_FIN = { aucune: 'fin', message: 'fin-message', arret: 'fin-arret' } as const;

/** Un choix en pastilles sous une borne : chacun montre le cercle qu'il donnerait au schéma, s'il en change. */
const ChoixDeBorne = <N extends string>({
  nom,
  legende,
  actuelle,
  choix,
  surChoix,
}: {
  nom: string;
  legende: string;
  actuelle: N;
  choix: readonly { valeur: N; genre?: GenreDeNoeud; texte: string; empeche?: boolean }[];
  surChoix: (valeur: N, champ: HTMLElement) => void;
}) => {
  const option = 'flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent';
  return (
    <fieldset className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px]">
      <legend className="float-left mr-0.5 text-encre-douce">{legende}</legend>
      <span className="inline-flex flex-wrap rounded-2xl bg-feuille p-0.5 ring-1 ring-trait">
        {choix.map((c) => (
          <label key={c.valeur} className={`${option} ${actuelle === c.valeur ? 'bg-accent-doux font-medium text-accent' : c.empeche ? 'cursor-not-allowed text-encre-douce opacity-50' : 'text-encre-douce hover:text-encre'}`}>
            <input type="radio" name={nom} className="sr-only" checked={actuelle === c.valeur} disabled={c.empeche} onChange={(e) => surChoix(c.valeur, e.currentTarget)} />
            {c.genre && <Vignette genre={c.genre} taille={15} />}
            {c.texte}
          </label>
        ))}
      </span>
    </fieldset>
  );
};

/**
 * Ce qui déclenche le processus, en quatre choix : le cercle de début change avec lui. Une date ou un rythme y met
 * une horloge, un message reçu une enveloppe, une condition une feuille lignée ; sans précision, il reste un simple cercle.
 */
const NatureDuDebut = ({ ctx }: { ctx: Contexte }) => (
  <ChoixDeBorne
    nom="nature-du-declencheur"
    legende={ctx.t.cadre.declenchePar}
    actuelle={ctx.processus.natureDuDeclencheur ?? 'aucune'}
    choix={(['aucune', 'echeance', 'message', 'condition'] as const).map((valeur) => ({ valeur, genre: GENRE_DU_DEBUT[valeur], texte: ctx.t.cadre.natures[valeur] }))}
    surChoix={(nature) => ctx.surNatureDuDeclencheur(nature === 'aucune' ? null : nature)}
  />
);

/**
 * Ce que fait la fin en s'arrêtant : rien de plus, envoyer un message, le cercle prend alors une enveloppe pleine, ou
 * arrêter tout ce qui est encore en cours, un disque plein.
 */
const NatureDeLaFin = ({ ctx }: { ctx: Contexte }) => (
  <ChoixDeBorne
    nom="nature-du-resultat"
    legende={ctx.t.cadre.sAcheve}
    actuelle={ctx.processus.natureDuResultat ?? 'aucune'}
    choix={(['aucune', 'message', 'arret'] as const).map((valeur) => ({ valeur, genre: GENRE_DE_LA_FIN[valeur], texte: ctx.t.cadre.fins[valeur] }))}
    surChoix={(nature) => ctx.surNatureDuResultat(nature === 'aucune' ? null : nature)}
  />
);

const Borne = ({ champ, ctx }: { champ: 'declencheur' | 'resultat'; ctx: Contexte }) => {
  const [invite = '', exemple = ''] = ctx.t.cadre[champ];
  const conseils = ctx.conseilsDesBornes.filter((c) => c.cible.sorte === 'cadre' && c.cible.champ === champ);
  return (
    <li
      data-bloc
      data-borne={champ}
      data-choisi={ctx.borneChoisie === champ || undefined}
      style={perle(12, 32)}
      // Écrire dans une borne choisit son cercle dans le schéma, comme une étape choisit son symbole.
      onClick={(e) => {
        e.stopPropagation();
        ctx.surChoix(NOEUD_DE_LA_BORNE[champ]);
      }}
      onFocus={(e) => {
        e.stopPropagation();
        if (parLeClavier(e.target)) ctx.surChoix(NOEUD_DE_LA_BORNE[champ]);
      }}
      className={`rounded-2xl py-3 pr-1.5 pl-1.5 transition-colors ${ctx.borneChoisie === champ ? 'bg-feuille' : ''}`}
    >
      <div className={`${GRILLE} items-start`}>
        <div className="grid justify-center">
          <Vignette
            genre={champ === 'resultat' ? GENRE_DE_LA_FIN[ctx.processus.natureDuResultat ?? 'aucune'] : GENRE_DU_DEBUT[ctx.processus.natureDuDeclencheur ?? 'aucune']} taille={32} choisi={ctx.borneChoisie === champ} />
        </div>
        <div className="min-w-0">
          <p className={`text-[12px] font-semibold uppercase tracking-[0.07em] ${champ === 'declencheur' ? 'text-[var(--sym-debut)]' : 'text-[var(--sym-fin)]'}`}>{invite}</p>
          <Texte valeur={ctx.processus[champ]} etiquette={invite} exemple={exemple} className={ACTION} surChange={(v) => ctx.surCadre({ [champ]: v })} />
          {champ === 'declencheur' ? <NatureDuDebut ctx={ctx} /> : <NatureDeLaFin ctx={ctx} />}
          {(champ === 'declencheur' ? ctx.processus.natureDuDeclencheur === 'message' : ctx.processus.natureDuResultat === 'message') && (
            <LePartenaire
              emis={champ === 'resultat'}
              valeur={champ === 'declencheur' ? ctx.processus.partenaireDuDeclencheur : ctx.processus.partenaireDuResultat}
              t={ctx.t}
              surChange={(partenaire) => ctx.surPartenaire(champ, partenaire)}
            />
          )}
          {conseils.map((c) => (
            <Conseil key={`${c.regle}:${c.objet}`} conseil={c} deplie surEcarter={ctx.surEcarter} />
          ))}
        </div>
      </div>
    </li>
  );
};

/** Les trois façons dont un événement arrive, le plus courant d'abord. */
const NATURES_DU_MOMENT = ['message', 'echeance', 'condition'] as const satisfies readonly NatureDAttente[];

/**
 * « À tout moment, si le client annule, tout s'arrête, et : » Ce qui peut arriver où qu'en soit le processus se raconte
 * sous le récit, hors du fil : aucune flèche n'y mène. Ce qui arrive et ce que cela arrête se précisent une fois le bloc choisi.
 */
const LeMoment = ({ moment, ctx }: { moment: ATOutMoment; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const { nature, sansInterrompre, partenaire } = moment.evenement;
  const [contenu] = moment.chemins;
  const choisi = ctx.choisie === moment.id;
  const effet = sansInterrompre ? 'continue' : 'arrete';
  if (!contenu) return null;
  return (
    <li
      data-bloc
      data-etape={moment.id}
      data-a-tout-moment={nature}
      data-choisi={choisi || undefined}
      onClick={(e) => {
        e.stopPropagation();
        ctx.surChoix(moment.id);
      }}
      onFocus={(e) => {
        e.stopPropagation();
        if (parLeClavier(e.target)) ctx.surChoix(moment.id);
      }}
      className={`apparait group/ligne ${BRANCHE} ${choisi ? 'bg-feuille' : CHAUD}`}
    >
      <div className="flex min-w-0 items-start gap-1.5 px-1.5 text-[13px] text-encre-douce">
        <Vignette genre={genreDuMoment(moment.evenement)} taille={28} choisi={choisi} />
        <div data-phrase className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-1">
          <span>{t.recit.aToutMomentSi}</span>
          <Blanc
            valeur={moment.libelle}
            etiquette={t.recit.evenementDuMoment}
            exemple={t.recit.evenementsDuMoment[nature]}
            focus={ctx.nouvelle === moment.id}
            fort
            className="text-encre"
            surChange={(libelle) => gestes.reformuler(moment.id, { libelle })}
          />
          <span>{t.recit.alorsDuMoment[effet]}</span>
          <Qui etape={moment} ctx={ctx} />
        </div>
        <Outil nom={t.recit.retirerLeMoment} signe="x" surClic={() => gestes.retirer(moment.id)} />
      </div>
      <div className="px-1.5">
        {nature === 'message' && <LePartenaire emis={false} valeur={partenaire} t={t} surChange={(nom) => gestes.reformuler(moment.id, { partenaire: nom })} />}
        {choisi && (
          <>
            <ChoixDeBorne
              nom={`nature-${moment.id}`}
              legende={t.recit.ceQuiArrive}
              actuelle={nature}
              choix={NATURES_DU_MOMENT.map((valeur) => ({ valeur, genre: `debut-${valeur}` as const, texte: t.recit.naturesDuMoment[valeur] }))}
              surChoix={(valeur) => gestes.reformuler(moment.id, { nature: valeur })}
            />
            <ChoixDeBorne
              nom={`effet-${moment.id}`}
              legende={t.recit.leProcessus}
              actuelle={effet}
              choix={(['arrete', 'continue'] as const).map((valeur) => ({ valeur, texte: t.recit.arretDuMoment[valeur] }))}
              surChoix={(valeur) => gestes.reformuler(moment.id, { sansInterrompre: valeur === 'continue' })}
            />
          </>
        )}
        {(ctx.conseils.get(moment.id) ?? []).map((c) => (
          <Conseil key={`${c.regle}:${c.objet}`} conseil={c} deplie={choisi} surEcarter={ctx.surEcarter} />
        ))}
      </div>
      {moment.notes && <LesNotes notes={moment.notes} ctx={ctx} />}
      <EnPlus etape={moment.id} ctx={ctx} />
      <Liste
        etapes={contenu.etapes}
        conteneur={contenu.id}
        ctx={{ ...ctx, chez: moment.acteur, aToutMoment: true }}
        invite={contenu.etapes.length ? t.recit.ensuite : t.recit.queFaitOnSiCelaArrive}
        heritage=""
      />
      <p data-moment-fini className="mt-1.5 flex items-center gap-1.5 px-1.5 text-[13px] text-encre-douce">
        <Vignette genre="fin" taille={15} />
        {t.recit.momentFini[effet]}
      </p>
    </li>
  );
};

/** Sous le récit : ce qui peut arriver à tout moment, et de quoi en ajouter. Discret : la plupart des récits s'en passent. */
const CeQuiPeutArriver = ({ ctx }: { ctx: Contexte }) => {
  const moments = ctx.processus.aToutMoment ?? [];
  const bouton = ctx.processus.etapes.length > 0 || moments.length > 0;
  return (
    <>
      {moments.length > 0 && (
        <ul data-moments className="mt-3 grid min-w-0 gap-2">
          {moments.map((m) => (
            <LeMoment key={m.id} moment={m} ctx={ctx} />
          ))}
        </ul>
      )}
      {bouton && (
        <button type="button" data-ajouter-moment title={ctx.t.recit.aToutMomentAide} onClick={() => ctx.gestes.ajouterATOutMoment(acteurs(ctx.processus)[0] ?? '')} className={`mt-3 ml-1.5 ${PASTILLE} ${TEINTES.douce}`}>
          <Vignette genre="moment-message" taille={18} />
          {ctx.t.recit.aToutMoment}
        </button>
      )}
    </>
  );
};

/** Qui intervient : un nom par couloir, dans sa couleur. Le survol fait ressortir ses étapes, ici et dans le schéma. */
const Intervenants = ({ ctx }: { ctx: Contexte }) => {
  const { t } = ctx;
  // Le survol n'existe ni au toucher ni pour qui lit à l'écran : un clic épingle l'acteur, un autre le relâche.
  const [epingle, epingler] = useState<string | null>(null);
  const fixe = epingle !== null && ctx.teintes.has(epingle) ? epingle : null;
  const relacher = () => ctx.surMontrerActeur(fixe);
  if (!ctx.teintes.size) return null;
  return (
    <div className="mt-2 flex min-w-0 items-center gap-2">
      <Icone nom="users" taille={14} className="text-encre-douce" />
      <span className="sr-only">{t.recit.intervenants}</span>
      <ul aria-label={t.recit.intervenants} className="flex min-w-0 flex-wrap gap-1.5" onMouseLeave={relacher}>
        {[...ctx.teintes].map(([nom, teinte]) => (
          <li key={nom}>
            <button
              type="button"
              title={t.recit.reperer(nom)}
              aria-pressed={fixe === nom}
              onMouseEnter={() => ctx.surMontrerActeur(nom)}
              onFocus={() => ctx.surMontrerActeur(nom)}
              onBlur={relacher}
              onClick={(e) => {
                e.stopPropagation();
                epingler(fixe === nom ? null : nom);
                ctx.surMontrerActeur(fixe === nom ? null : nom);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium ring-1 transition-colors ${
                fixe === nom || ctx.acteurMontre === nom ? 'bg-feuille text-encre ring-trait-fort shadow-feuille' : 'bg-feuille/60 text-encre-douce ring-trait hover:text-encre'
              }`}
            >
              <Pastille teinte={teinte} />
              {nom}
            </button>
          </li>
        ))}
        {/* L'acteur épinglé se renomme d'ici, dans ce processus et dans les autres. */}
        {fixe !== null && (
          <li>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                ctx.surRenommer(fixe);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-left text-[13px] font-medium text-accent hover:bg-accent-doux"
            >
              <Icone nom="pencil" taille={12} />
              {t.renommer.ouvrirPour(t.cite(fixe))}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
};

export const Recit = (props: Proprietes) => {
  const t = useTextes();
  const ctx: Contexte = { ...props, t, teintes: teintesDuProcessus(props.processus) };
  const vide = ctx.processus.etapes.length === 0;
  // L'en-tête collant grandit avec le nombre d'acteurs : ce qu'on fait défiler jusqu'à l'écran s'arrête sous sa hauteur
  // réelle (styles.css, --entete), pour qu'un champ qui prend le focus au clavier ne reste pas caché dessous.
  const recit = useRef<HTMLDivElement>(null);
  const entete = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!entete.current || typeof ResizeObserver === 'undefined') return;
    const mesure = new ResizeObserver(([e]) => e && recit.current?.style.setProperty('--entete', `${Math.ceil(e.borderBoxSize[0]?.blockSize ?? 0)}px`));
    mesure.observe(entete.current);
    return () => mesure.disconnect();
  }, []);
  // Le récit sait aussi que la souris est enfoncée : il ne se laisse alors plus glisser par le navigateur (styles.css).
  useEffect(() => {
    const suivre = (e: Event) => {
      suivreLAppui(e);
      recit.current?.toggleAttribute('data-appui', e.type === 'mousedown');
    };
    for (const geste of GESTES_SUIVIS) document.addEventListener(geste, suivre, true);
    return () => {
      for (const geste of GESTES_SUIVIS) document.removeEventListener(geste, suivre, true);
      appuiDansUnChamp = false;
    };
  }, []);
  return (
    <div ref={recit} data-recit data-acteur-montre={ctx.acteurMontre ?? undefined}>
      <datalist id="acteurs-connus">
        {ctx.acteursConnus.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <datalist id="documents-connus">
        {ctx.documentsConnus.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <datalist id="bases-connues">
        {ctx.basesConnues.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <datalist id="partenaires-connus">
        {ctx.partenairesConnus.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <div ref={entete} className="entete-collante sticky top-0 z-20 -mx-5 mt-5 px-5 pt-3 pb-2.5">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{t.zones.titreRecit}</h2>
        <Intervenants ctx={ctx} />
      </div>
      {vide && <p className="mt-1 mb-1 max-w-prose rounded-2xl bg-accent-doux/60 px-4 py-3 text-[14px] leading-relaxed text-encre">{t.recit.accueil}</p>}
      <Liste
        etapes={ctx.processus.etapes}
        conteneur="racine"
        ctx={ctx}
        invite={vide ? t.recit.premiere : t.recit.ensuite}
        heritage=""
        avant={<Borne champ="declencheur" ctx={ctx} />}
        apres={<Borne champ="resultat" ctx={ctx} />}
      />
      <CeQuiPeutArriver ctx={ctx} />
      {ctx.processus.etapes.length > 1 && (
        <p className="mt-3 pl-1.5 text-[12px] text-encre-douce">
          <kbd className="rounded border border-trait bg-feuille px-1 font-sans text-[12px]">{t.recit.toucheAlt}</kbd> + <kbd className="rounded border border-trait bg-feuille px-1 font-sans text-[12px]">↑</kbd>
          <kbd className="ml-0.5 rounded border border-trait bg-feuille px-1 font-sans text-[12px]">↓</kbd> {t.recit.raccourci}
        </p>
      )}
    </div>
  );
};
