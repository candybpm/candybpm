import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  atteint,
  type Atelier,
  type Cadre as CadreDuProcessus,
  type Chemin,
  type CheminDeCourse,
  type Fin,
  type Etape,
  type Id,
  type Imprevu,
  type NatureDImprevu,
  type NatureDuDeclencheur,
  type NatureDuResultat,
  type Processus,
  type Repetition,
  type DocumentDEtape,
  type NoteDEtape,
  type SensDuDocument,
} from '@atelier/domaine';
import type { Conseil as ConseilDuCoach, GenreDeNoeud } from '@atelier/projections';
import { Conseil } from './Conseil';
import { Icone } from './Icone';
import { useTextes } from '../textes/langue';
import type { Textes } from '../textes/fr';
import { Vignette, VignetteDeDocument, VignetteDeNote } from './Symbole';
import type { NomDIcone } from './icones-lucide';
import { teinteDe, teintesDuProcessus, type Teintes } from './teintes';

/** Ce qu'on peut raconter : un type d'étape, ou une activité faite par un logiciel. */
export type SorteDEtape = Etape['type'] | 'logiciel';

export interface Gestes {
  readonly inserer: (conteneur: Id | 'racine', rang: number, sorte: SorteDEtape, acteur: string) => void;
  readonly retirer: (etapeId: Id) => void;
  readonly deplacer: (etapeId: Id, sens: -1 | 1) => void;
  readonly reformuler: (
    etapeId: Id,
    mots: { libelle?: string; acteur?: string; nature?: 'echeance' | 'message'; executant?: 'personne' | 'logiciel'; sortie?: string; retour?: string; partenaire?: string; replie?: boolean },
  ) => void;
  readonly ajouterChemin: (etapeId: Id) => void;
  readonly retirerChemin: (cheminId: Id) => void;
  readonly reformulerChemin: (
    cheminId: Id,
    mots: { reponse?: string; condition?: string; libelle?: string; nature?: 'echeance' | 'message'; fin?: Fin | null; repete?: boolean; sansInterrompre?: boolean; partenaire?: string },
  ) => void;
  /** Prévoit ce qu'on fait si une activité prend trop de temps ou échoue. */
  readonly ajouterImprevu: (etapeId: Id, nature: NatureDImprevu) => void;
  /** L'activité est refaite pour chaque élément d'une liste ; `null` : elle n'est faite qu'une fois. */
  readonly repeter: (etapeId: Id, repetition: Repetition | null) => void;
  /** Un document que l'activité lit ou laisse : une feuille au coin plié, au-dessus d'elle dans le schéma. */
  readonly ajouterDocument: (etapeId: Id, sens: SensDuDocument) => void;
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
  /** Les partenaires déjà nommés, hors du processus : les proposer évite deux piscines pour le même. */
  readonly partenairesConnus: readonly string[];
  /** Les documents déjà nommés : les proposer évite deux feuilles pour la même pièce. */
  readonly documentsConnus: readonly string[];
  /** Qui envoie le message qui déclenche le processus, ou à qui part celui qui l'achève ; vide : personne. */
  readonly surPartenaire: (borne: 'declencheur' | 'resultat', partenaire: string) => void;
  /** Les conseils du coach, par étape. */
  readonly conseils: ReadonlyMap<Id, readonly ConseilDuCoach[]>;
  /** Le début et la fin du récit sont deux lignes du cadre : ce qui déclenche, ce qui fait dire que c'est réussi. */
  readonly surCadre: (cadre: CadreDuProcessus) => void;
  /** Ce qui déclenche le processus : un événement quelconque (`null`), une date ou un rythme, un message reçu. */
  readonly surNatureDuDeclencheur: (nature: NatureDuDeclencheur | null) => void;
  /** Ce que fait la fin du processus en s'arrêtant : rien de plus (`null`), ou envoyer un message. */
  readonly surNatureDuResultat: (nature: NatureDuResultat | null) => void;
  /** Les conseils du coach qui portent sur le déclencheur ou le résultat. */
  readonly conseilsDesBornes: readonly ConseilDuCoach[];
  /** L'acteur survolé dans l'en-tête, que le schéma montre aussi sur son couloir. */
  readonly acteurMontre: string | null;
  readonly surMontrerActeur: (acteur: string | null) => void;
}

interface Contexte extends Proprietes {
  readonly t: Textes;
  readonly teintes: Teintes;
  /** Dans un sous-processus : l'acteur qui le mène, et donc chacune de ses étapes (un seul couloir). */
  readonly chez?: string;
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
  className?: string;
}) =>
  aLaLigne ? (
    <textarea
      rows={1}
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
  <p data-partenaire className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] text-encre-douce">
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
 * choisit donc au clic, une fois le geste fait ; au clavier (et dans un champ, où l'on écrit), dès le focus.
 */
const parLeClavier = (cible: EventTarget): boolean => {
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

const CHOIX: readonly { sorte: SorteDEtape; genre: GenreDeNoeud }[] = [
  { sorte: 'activite', genre: 'activite' },
  { sorte: 'logiciel', genre: 'activite-logicielle' },
  { sorte: 'decision', genre: 'aiguillage' },
  { sorte: 'parallele', genre: 'ouverture-parallele' },
  { sorte: 'inclusive', genre: 'ouverture-inclusive' },
  { sorte: 'reprise', genre: 'controle-reprise' },
  { sorte: 'attente', genre: 'attente-echeance' },
  { sorte: 'envoi', genre: 'envoi-message' },
  { sorte: 'escalade', genre: 'escalade' },
  { sorte: 'course', genre: 'ouverture-evenements' },
  { sorte: 'appel', genre: 'appel' },
  { sorte: 'sous-processus', genre: 'debut-du-sous-processus' },
];

/**
 * `dedans` : on raconte déjà l'intérieur d'un sous-processus, on n'y en ouvre pas un second. On ne fait remonter un
 * problème que de là : seul le bord d'un sous-processus rattrape une escalade.
 */
const Menu = ({ surChoix, dedans = false }: { surChoix: (sorte: SorteDEtape) => void; dedans?: boolean }) => {
  const t = useTextes();
  return (
    <ul className="apparait mt-2 grid min-w-0 gap-0.5 rounded-2xl border border-trait bg-feuille p-1.5 shadow-feuille" aria-label={t.recit.menu}>
      {CHOIX.filter((choix) => (dedans ? choix.sorte !== 'sous-processus' : choix.sorte !== 'escalade')).map((choix) => (
        <li key={choix.sorte}>
          <button
            type="button"
            onClick={() => surChoix(choix.sorte)}
            className="flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-accent-doux"
          >
            <Vignette genre={choix.genre} taille={34} boucle={choix.sorte === 'reprise'} />
            <span className="min-w-0">
              <span className="block text-[14px] font-medium text-encre">{t.recit.choix[choix.sorte][0]}</span>
              <span className="block text-[12.5px] text-encre-douce">{t.recit.choix[choix.sorte][1]}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

/**
 * Le seul geste pour continuer le récit : il s'ouvre sur huit choix dits en clair, chacun avec son symbole.
 * Au bout d'un fil, c'est une perle vide : la place de l'étape qui vient. Sous une étape choisie, un bouton.
 */
const Ensuite = ({
  invite,
  surChoix,
  auBoutDuFil = false,
  dedans = false,
}: {
  invite: string;
  surChoix: (sorte: SorteDEtape) => void;
  auBoutDuFil?: boolean;
  dedans?: boolean;
}) => {
  const t = useTextes();
  const [ouvert, ouvrir] = useState(false);
  const choisir = (sorte: SorteDEtape) => {
    ouvrir(false);
    surChoix(sorte);
  };
  if (auBoutDuFil)
    return (
      <div onKeyDown={(e) => e.key === 'Escape' && ouvrir(false)}>
        <button type="button" aria-expanded={ouvert} onClick={() => ouvrir(!ouvert)} className={`group/suite ${GRILLE} w-full items-center text-left`}>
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
          <span className={`text-[13.5px] font-medium transition-colors ${ouvert ? 'text-encre' : 'text-accent group-hover/suite:underline group-hover/suite:underline-offset-2'}`}>
            {ouvert ? t.recit.fermer : invite}
          </span>
        </button>
        {ouvert && (
          <div className={SOUS}>
            <Menu surChoix={choisir} dedans={dedans} />
          </div>
        )}
      </div>
    );
  return (
    <div onKeyDown={(e) => e.key === 'Escape' && ouvrir(false)}>
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => ouvrir(!ouvert)}
        className="inline-flex items-center gap-1.5 rounded-full bg-feuille px-3 py-1 text-[12.5px] font-medium text-accent ring-1 ring-trait transition-colors hover:bg-accent-doux hover:ring-accent/50"
      >
        {ouvert ? t.recit.fermer : `+ ${invite}`}
      </button>
      {ouvert && <Menu surChoix={choisir} dedans={dedans} />}
    </div>
  );
};

const Outil = ({ nom, signe, surClic, inactif = false }: { nom: string; signe: NomDIcone; surClic: () => void; inactif?: boolean }) => (
  <button
    type="button"
    title={nom}
    aria-label={nom}
    disabled={inactif}
    onClick={(e) => {
      e.stopPropagation();
      surClic();
    }}
    className="grid h-7 w-7 place-items-center rounded-lg text-[13px] text-encre-douce transition-colors hover:bg-creux hover:text-encre disabled:opacity-30 disabled:hover:bg-transparent"
  >
    <Icone nom={signe} taille={15} />
  </button>
);

const acteurDe = (etape: Etape | undefined): string => (etape && etape.type !== 'parallele' ? etape.acteur : '');

const genreDe = (etape: Etape): GenreDeNoeud => {
  if (etape.type === 'decision') return 'aiguillage';
  if (etape.type === 'course') return 'ouverture-evenements';
  if (etape.type === 'parallele') return 'ouverture-parallele';
  if (etape.type === 'inclusive') return 'ouverture-inclusive';
  if (etape.type === 'reprise') return 'controle-reprise';
  if (etape.type === 'attente') return etape.nature === 'message' ? 'attente-message' : 'attente-echeance';
  if (etape.type === 'activite') return etape.executant === 'logiciel' ? 'activite-logicielle' : 'activite';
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
    <span className="inline-flex min-w-0 max-w-full items-center gap-2">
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

const ACTION = 'mt-0.5 text-[15px] font-medium text-encre';

const Phrase = ({ etape, ctx }: { etape: Etape; ctx: Contexte }) => {
  const focus = ctx.nouvelle === etape.id;
  const { gestes, t } = ctx;
  switch (etape.type) {
    case 'activite':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.faitQuoiEtiquette}
            exemple={t.recit.faitQuoi}
            focus={focus}
            className={ACTION}
            surChange={(libelle) => gestes.reformuler(etape.id, { libelle })}
          />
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
            <span>{t.recit.attend}</span>
            <select
              aria-label={t.recit.attenteNature}
              value={etape.nature}
              onChange={(e) => gestes.reformuler(etape.id, { nature: e.target.value === 'message' ? 'message' : 'echeance' })}
              className="blanc cursor-pointer pr-1 text-encre"
            >
              <option value="echeance">{t.recit.echeance}</option>
              <option value="message">{t.recit.message}</option>
            </select>
          </Chapeau>
          <Texte
            valeur={etape.libelle}
            etiquette={t.recit.attendQuoiEtiquette}
            exemple={t.recit.attendQuoi}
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
    case 'escalade':
      return (
        <>
          <Chapeau>
            <Qui etape={etape} ctx={ctx} />
            <span>{t.recit.faitRemonter}</span>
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
 * qui poursuit, et celle qui fait corriger puis recommencer.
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
        <p className="mt-1 flex items-center gap-1.5 px-1.5 text-[12.5px] font-medium text-chaud">
          <Icone nom="rotate-ccw" taille={14} />
          {t.recit.onRecommence}
        </p>
      </div>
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
          ctx={{ ...ctx, chez: etape.acteur }}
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

const LeChemin = ({ etape, chemin, rang, ctx }: { etape: Etape; chemin: Chemin; rang: number; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const deDecision = 'reponse' in chemin;
  const deCourse = etape.type === 'course' ? (chemin as CheminDeCourse) : null;
  const inclusif = 'condition' in chemin ? chemin : null;
  const seul = (etape.type === 'decision' || etape.type === 'parallele' || etape.type === 'inclusive' || etape.type === 'course') && etape.chemins.length <= 2;
  return (
    <li data-bloc data-chemin={chemin.id} className={`${BRANCHE} ${NEUTRE}`}>
      <EnteteDeBranche retirer={<Outil nom={t.recit.retirerChemin} signe="x" inactif={seul} surClic={() => gestes.retirerChemin(chemin.id)} />}>
        {deCourse ? (
          <>
            {/* Le symbole est l'interrupteur : une réponse venue d'ailleurs (enveloppe), ou une date, un délai (horloge). */}
            <button
              type="button"
              aria-label={t.recit.natureDeLEvenement}
              title={deCourse.nature === 'message' ? t.recit.versEcheance : t.recit.versMessage}
              onClick={() => gestes.reformulerChemin(chemin.id, { nature: deCourse.nature === 'message' ? 'echeance' : 'message' })}
              className="shrink-0 rounded-md transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Vignette genre={`attente-${deCourse.nature}`} taille={22} />
            </button>
            <span>{t.recit.si}</span>
            <Blanc
              valeur={deCourse.libelle}
              etiquette={t.recit.evenementEtiquette}
              exemple={deCourse.nature === 'message' ? t.recit.evenementMessage : t.recit.evenementDelai}
              fort
              className="text-encre"
              surChange={(libelle) => gestes.reformulerChemin(chemin.id, { libelle })}
            />
            <span>{t.recit.arriveEnPremier}</span>
          </>
        ) : inclusif ? (
          <>
            <span>{t.recit.si}</span>
            <Blanc valeur={inclusif.condition} etiquette={t.recit.condition} exemple={t.recit.conditionExemple} fort className="text-encre" surChange={(condition) => gestes.reformulerChemin(chemin.id, { condition })} />
          </>
        ) : deDecision ? (
          <>
            <span>{t.recit.siReponse}</span>
            <Blanc valeur={chemin.reponse} etiquette={t.recit.reponse} exemple={t.recit.reponseExemple} fort className="text-encre" surChange={(reponse) => gestes.reformulerChemin(chemin.id, { reponse })} />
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

/** Ce qui se passe au bout d'un chemin de décision ou d'un secours : on reprend la suite, ou le processus se termine sur une issue nommée. */
const Issue = ({ chemin, ctx }: { chemin: Extract<Chemin, { reponse: string }> | Imprevu | CheminDeCourse; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const nom = `issue-${chemin.id}`;
  const termine = chemin.fin !== null;
  const fin = chemin.fin;
  const dedans = ctx.chez !== undefined;
  // Dans un sous-processus, une fin ordinaire n'arrêterait que lui (BPMN) : on ne la propose pas, on laisse défaire celle qui y serait.
  // On y propose à la place l'échec : le sous-processus s'arrête, et son cadre le rattrape au-dehors.
  const finPossible = !dedans || (termine && fin?.echec !== true);
  const echecPossible = dedans || fin?.echec === true;
  const echoue = fin?.echec === true;
  // Dans une branche menée en même temps que d'autres, une fin arrête tout d'office : la jonction n'attend plus personne.
  const nouvelle: Fin = ctx.enMemeTemps ? { libelle: '', arreteTout: true } : { libelle: '' };
  const option = 'flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent';
  return (
    <fieldset className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 px-1.5 text-[12.5px]">
      <legend className="float-left mr-0.5 text-encre-douce">{'reponse' in chemin
          ? t.recit.apres(chemin.reponse)
          : chemin.nature === 'echeance' || chemin.nature === 'message'
            ? t.recit.apresEvenement(chemin.libelle)
            : t.recit.apresSecours}</legend>
      <span className="inline-flex rounded-full bg-feuille p-0.5 ring-1 ring-trait">
        <label className={`${option} ${termine ? 'text-encre-douce hover:text-encre' : 'bg-accent-doux font-medium text-accent'}`}>
          <input type="radio" name={nom} className="sr-only" checked={!termine} onChange={() => gestes.reformulerChemin(chemin.id, { fin: null })} />
          <Icone nom="arrow-down" taille={13} />
          {t.recit.onReprend}
        </label>
        {finPossible && (
          <label className={`${option} ${termine && !echoue ? 'bg-chaud-doux font-medium text-chaud' : 'text-encre-douce hover:text-encre'}`}>
            <input type="radio" name={nom} className="sr-only" checked={termine && !echoue} onChange={() => (!termine || echoue) && gestes.reformulerChemin(chemin.id, { fin: nouvelle })} />
            <Vignette genre={(fin ?? nouvelle).arreteTout ? 'fin-arret' : 'fin'} taille={15} />
            {t.recit.onTermine}
          </label>
        )}
        {echecPossible && (
          <label data-echoue className={`${option} ${echoue ? 'bg-chaud-doux font-medium text-chaud' : 'text-encre-douce hover:text-encre'}`}>
            <input type="radio" name={nom} className="sr-only" checked={echoue} onChange={() => !echoue && gestes.reformulerChemin(chemin.id, { fin: { libelle: fin?.libelle ?? '', echec: true } })} />
            <Vignette genre="fin-erreur" taille={15} />
            {t.recit.onEchoue}
          </label>
        )}
      </span>
      {fin !== null && (
        <Blanc
          valeur={fin.libelle}
          etiquette={echoue ? t.recit.echecDuCadreEtiquette : t.recit.issue}
          exemple={echoue ? t.recit.echecDuCadreExemple : t.recit.issueExemple}
          fort
          className="text-[13.5px] text-encre"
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

/** Le symbole posé sur le bord du rectangle, selon ce qui peut arriver au travail. */
const BORD: Record<NatureDImprevu, GenreDeNoeud> = { delai: 'bordure-delai', echec: 'bordure-erreur', relance: 'bordure-relance', escalade: 'bordure-escalade', message: 'bordure-message' };
const bordDe = (imprevu: Imprevu): GenreDeNoeud => (imprevu.nature === 'message' && imprevu.sansInterrompre ? 'bordure-message-a-cote' : BORD[imprevu.nature]);

/** Les mots de chaque imprévu : ce qui arrive, ce qu'on fait alors. */
const motsDeLImprevu = (nature: NatureDImprevu, t: Textes) =>
  ({
    delai: { si: t.recit.siTropLong, etiquette: t.recit.delaiEtiquette, exemple: t.recit.delaiExemple, alors: t.recit.onLaisse, invite: t.recit.quelSecours, retirer: t.recit.retirerImprevu },
    echec: { si: t.recit.siEchec, etiquette: t.recit.echecEtiquette, exemple: t.recit.echecExemple, alors: t.recit.onLaisse, invite: t.recit.quelSecours, retirer: t.recit.retirerImprevu },
    relance: { si: t.recit.siPasFini, etiquette: t.recit.relanceEtiquette, exemple: t.recit.relanceExemple, alors: t.recit.onRelance, invite: t.recit.commentRelancer, retirer: t.recit.retirerRelance },
    escalade: { si: t.recit.siRemonte, etiquette: t.recit.escaladeEtiquette, exemple: t.recit.escaladeExemple, alors: t.recit.onEscalade, invite: t.recit.quiTraite, retirer: t.recit.retirerEscalade },
    message: { si: t.recit.siMessage, etiquette: t.recit.messageEtiquette, exemple: t.recit.messageExemple, alors: t.recit.onLaisse, invite: t.recit.queFaitOnDuMessage, retirer: t.recit.retirerMessage },
  })[nature];

/**
 * Un imprévu se raconte sous l'activité qu'il interrompt : ce qui arrive, ce qu'on fait à la place,
 * puis si l'on reprend la suite ou si le processus s'arrête là. Une relance n'interrompt rien :
 * on y dit ce qu'on fait en attendant, et elle s'achève d'elle-même, sans choix d'issue.
 * L'escalade d'un sous-processus non plus : on y dit qui traite le problème qui remonte, hors du cadre.
 * Un message qui arrive pendant le travail dit qui l'envoie, et s'il arrête le travail ou se traite à côté.
 */
const LImprevu = ({ etape, imprevu, ctx }: { etape: Extract<Etape, { type: 'activite' | 'sous-processus' }>; imprevu: Imprevu; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const duCadre = etape.type === 'sous-processus' && imprevu.nature === 'echec';
  const mots = duCadre
    ? { ...motsDeLImprevu('echec', t), si: t.recit.siLeSousProcessusEchoue, alors: t.recit.onArreteLeSousProcessus, retirer: t.recit.retirerEchecDuCadre }
    : motsDeLImprevu(imprevu.nature, t);
  const aCote = imprevu.nature === 'relance' || imprevu.nature === 'escalade' || (imprevu.nature === 'message' && imprevu.sansInterrompre === true);
  return (
    <li data-bloc data-chemin={imprevu.id} className={`${BRANCHE} ${CHAUD}`} data-imprevu={imprevu.nature}>
      <div className="flex min-w-0 items-start gap-1.5 px-1.5 text-[13px] text-encre-douce">
        <Vignette genre={bordDe(imprevu)} taille={22} />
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
          <span>{imprevu.nature === 'message' && aCote ? t.recit.onTraiteACote : mots.alors}</span>
        </div>
        <Outil nom={mots.retirer} signe="x" surClic={() => gestes.retirerChemin(imprevu.id)} />
      </div>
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
      {imprevu.nature === 'message' && (
        <div className="px-1.5">
          <LePartenaire emis={false} valeur={imprevu.partenaire} t={t} surChange={(partenaire) => gestes.reformulerChemin(imprevu.id, { partenaire })} />
          <ChoixDeBorne
            nom={`interruption-${imprevu.id}`}
            legende={t.recit.ceTravail}
            actuelle={aCote ? 'continue' : 'arrete'}
            choix={(['arrete', 'continue'] as const).map((valeur) => ({ valeur, texte: t.recit.arretOuPas[valeur] }))}
            surChoix={(valeur) => gestes.reformulerChemin(imprevu.id, { sansInterrompre: valeur === 'continue' })}
          />
        </div>
      )}
      <Liste etapes={imprevu.etapes} conteneur={imprevu.id} ctx={ctx} invite={imprevu.etapes.length ? t.recit.ensuite : mots.invite} heritage={etape.acteur} />
      {aCote ? (
        <p data-relance-faite className="mt-1.5 flex items-center gap-1.5 px-1.5 text-[12.5px] text-encre-douce">
          <Vignette genre="fin" taille={15} />
          {imprevu.nature === 'escalade'
            ? t.recit.escaladeTraitee
            : imprevu.nature === 'message'
              ? t.recit.messageTraite
              : imprevu.repete
                ? t.recit.relanceRepeteeFaite
                : t.recit.relanceFaite}
        </p>
      ) : (
        <Issue chemin={imprevu} ctx={ctx} />
      )}
    </li>
  );
};

/**
 * « Pour chaque ligne de la commande, tous en même temps, puis on poursuit. » La phrase dit ce que
 * les trois barres du rectangle diront : sur quoi le travail est refait, et dans quel ordre.
 */
const PourChaque = ({ etape, repetition, ctx }: { etape: Extract<Etape, { type: 'activite' }>; repetition: Repetition; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  return (
    <div data-pour-chaque className={`${SOUS} mt-2 flex min-w-0 items-start gap-1.5 rounded-2xl bg-accent-doux/70 px-3 py-2 text-[13px] text-encre-douce`}>
      <Vignette genre="activite" repetition={repetition.mode} taille={22} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
        <span>{t.recit.pourChaque}</span>
        <Blanc
          valeur={repetition.quoi}
          etiquette={t.recit.pourChaqueEtiquette}
          exemple={t.recit.pourChaqueExemple}
          focus={ctx.nouvelle === `${etape.id}:pour-chaque`}
          fort
          className="text-encre"
          surChange={(quoi) => gestes.repeter(etape.id, { ...repetition, quoi })}
        />
        <select
          aria-label={t.recit.modeDeRepetition}
          value={repetition.mode}
          onChange={(e) => gestes.repeter(etape.id, { ...repetition, mode: e.target.value === 'a-la-suite' ? 'a-la-suite' : 'en-meme-temps' })}
          className="blanc cursor-pointer pr-1 text-encre"
        >
          <option value="en-meme-temps">{t.recit.enMemeTempsTous}</option>
          <option value="a-la-suite">{t.recit.lUnApresLAutre}</option>
        </select>
        <span>{t.recit.onPoursuitQuandTous}</span>
      </div>
      <Outil nom={t.recit.retirerRepetition} signe="x" surClic={() => gestes.repeter(etape.id, null)} />
    </div>
  );
};

/** « On s'appuie sur le bon de commande. » Une ligne par document, sous l'activité, avec sa feuille. */
const LesDocuments = ({ documents, ctx }: { documents: readonly DocumentDEtape[]; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  return (
    <ul data-documents className={`${SOUS} mt-2 grid min-w-0 gap-1`}>
      {documents.map((doc) => (
        <li key={doc.id} data-document={doc.id} className="flex min-w-0 items-start gap-1.5 rounded-2xl bg-feuille px-3 py-1.5 text-[13px] text-encre-douce ring-1 ring-trait">
          <VignetteDeDocument taille={22} />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
            <select
              aria-label={t.recit.documentSens}
              value={doc.sens}
              onChange={(e) => gestes.reformulerDocument(doc.id, { sens: e.target.value === 'produit' ? 'produit' : 'lu' })}
              className="blanc cursor-pointer pr-1 text-encre"
            >
              <option value="lu">{t.recit.documentLu}</option>
              <option value="produit">{t.recit.documentProduit}</option>
            </select>
            <Blanc
              valeur={doc.nom}
              etiquette={t.recit.documentEtiquette}
              exemple={t.recit.documentExemple}
              focus={ctx.nouvelle === doc.id}
              liste="documents-connus"
              fort
              className="text-encre"
              surChange={(nom) => gestes.reformulerDocument(doc.id, { nom })}
            />
          </div>
          <Outil nom={t.recit.retirerDocument} signe="x" surClic={() => gestes.retirerDocument(doc.id)} />
        </li>
      ))}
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

/** « Une précision ? » : toute étape peut porter des notes ; la question reste toujours posée. */
const BoutonDeNote = ({ etapeId, ctx }: { etapeId: Id; ctx: Contexte }) => (
  <button
    type="button"
    title={ctx.t.recit.noteAide}
    onClick={() => ctx.gestes.ajouterNote(etapeId)}
    className="inline-flex items-center gap-1.5 rounded-full bg-feuille py-1 pr-3 pl-1.5 text-[12.5px] font-medium text-encre-douce ring-1 ring-trait transition-colors hover:text-encre hover:ring-encre/30"
  >
    <VignetteDeNote taille={18} />
    {ctx.t.recit.noteQuestion}
  </button>
);

/** Les questions qui enrichissent une activité : pour chaque élément d'une liste, trop de temps, une relance, un échec. Chacune disparaît une fois qu'on y a répondu. */
const QuestionsDImprevu = ({ etape, ctx }: { etape: Extract<Etape, { type: 'activite' }>; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const prevues = new Set((etape.imprevus ?? []).map((i) => i.nature));
  const questions: readonly { nature: NatureDImprevu; texte: string; aide: string }[] = [
    { nature: 'delai', texte: t.recit.imprevuDelai, aide: t.recit.imprevuDelaiAide },
    { nature: 'relance', texte: t.recit.imprevuRelance, aide: t.recit.imprevuRelanceAide },
    { nature: 'echec', texte: t.recit.imprevuEchec, aide: t.recit.imprevuEchecAide },
    { nature: 'message', texte: t.recit.imprevuMessage, aide: t.recit.imprevuMessageAide },
  ];
  const restantes = questions.filter((q) => !prevues.has(q.nature));
  const question = 'inline-flex items-center gap-1.5 rounded-full bg-feuille py-1 pr-3 pl-1.5 text-[12.5px] font-medium ring-1 ring-trait transition-colors';
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {!etape.repetition && (
        <button
          type="button"
          title={t.recit.pourChaqueAide}
          onClick={() => gestes.repeter(etape.id, { quoi: '', mode: 'en-meme-temps' })}
          className={`${question} text-accent hover:bg-accent-doux hover:ring-accent/40`}
        >
          <Vignette genre="activite" repetition="en-meme-temps" taille={18} />
          {t.recit.pourChaqueQuestion}
        </button>
      )}
      {restantes.map((q) => (
        <button
          key={q.nature}
          type="button"
          title={q.aide}
          onClick={() => gestes.ajouterImprevu(etape.id, q.nature)}
          className={`${question} text-chaud hover:bg-chaud-doux hover:ring-chaud/40`}
        >
          <Vignette genre={BORD[q.nature]} taille={18} />
          {q.texte}
        </button>
      ))}
      {/* Une activité peut lire ou laisser plusieurs documents : ces deux questions restent toujours posées. */}
      {(['lu', 'produit'] as const).map((sens) => (
        <button
          key={sens}
          type="button"
          title={t.recit.documentAide}
          onClick={() => gestes.ajouterDocument(etape.id, sens)}
          className={`${question} text-encre-douce hover:bg-feuille hover:text-encre hover:ring-encre/30`}
        >
          <VignetteDeDocument taille={18} />
          {sens === 'lu' ? t.recit.documentLuQuestion : t.recit.documentProduitQuestion}
        </button>
      ))}
      <BoutonDeNote etapeId={etape.id} ctx={ctx} />
    </div>
  );
};

/**
 * Sous un sous-processus choisi : ce qu'on fait quand une de ses étapes fait remonter un problème,
 * et ce qu'on fait quand il échoue. Chaque question disparaît une fois prévue.
 */
const QuestionsDuCadre = ({ etape, ctx }: { etape: Extract<Etape, { type: 'sous-processus' }>; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const prevues = new Set((etape.imprevus ?? []).map((i) => i.nature));
  const questions = [
    { nature: 'escalade' as const, texte: t.recit.imprevuEscalade, aide: t.recit.imprevuEscaladeAide },
    { nature: 'echec' as const, texte: t.recit.imprevuEchec, aide: t.recit.imprevuEchecDuCadreAide },
  ].filter((q) => !prevues.has(q.nature));
  if (!questions.length) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {questions.map((q) => (
        <button
          key={q.nature}
          type="button"
          title={q.aide}
          onClick={() => gestes.ajouterImprevu(etape.id, q.nature)}
          className="inline-flex items-center gap-1.5 rounded-full bg-feuille py-1 pr-3 pl-1.5 text-[12.5px] font-medium text-chaud ring-1 ring-trait transition-colors hover:bg-chaud-doux hover:ring-chaud/40"
        >
          <Vignette genre={BORD[q.nature]} taille={18} />
          {q.texte}
        </button>
      ))}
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

const Ligne = ({ etape, rang, total, conteneur, ctx }: { etape: Etape; rang: number; total: number; conteneur: Id | 'racine'; ctx: Contexte }) => {
  const { gestes, t } = ctx;
  const choisie = ctx.choisie === etape.id;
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
          {etape.type === 'activite' ? (
            // Le symbole d'une activité est aussi son interrupteur : à la main, ou automatiquement par un logiciel.
            <button
              type="button"
              role="switch"
              aria-checked={etape.executant === 'logiciel'}
              aria-label={t.recit.executant}
              title={etape.executant === 'logiciel' ? t.recit.versPersonne : t.recit.versLogiciel}
              onClick={(e) => {
                e.stopPropagation();
                ctx.gestes.reformuler(etape.id, { executant: etape.executant === 'logiciel' ? 'personne' : 'logiciel' });
              }}
              className="rounded-md transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Vignette genre={genreDe(etape)} taille={32} choisi={choisie} repetition={etape.repetition?.mode} />
            </button>
          ) : (
            <Vignette genre={genreDe(etape)} taille={32} choisi={choisie} boucle={etape.type === 'reprise'} />
          )}
        </div>
        <div className="flex min-w-0 gap-1">
          <div className="min-w-0 flex-1">
            <Phrase etape={etape} ctx={ctx} />
            {conseils.length > 0 && (
              <div className="mt-0.5">
                {conseils.map((c) => (
                  <Conseil key={c.regle} conseil={c} deplie={choisie} />
                ))}
              </div>
            )}
          </div>
          <div className={`-mt-0.5 flex shrink-0 self-start transition-opacity ${choisie ? 'opacity-100' : 'opacity-0 group-focus-within/ligne:opacity-100 group-hover/ligne:opacity-100'}`}>
            <Outil nom={t.recit.monter} signe="arrow-up" inactif={rang === 0} surClic={() => gestes.deplacer(etape.id, -1)} />
            <Outil nom={t.recit.descendre} signe="arrow-down" inactif={rang === total - 1} surClic={() => gestes.deplacer(etape.id, 1)} />
            <Outil nom={t.recit.supprimerEtape} signe="x" surClic={() => gestes.retirer(etape.id)} />
          </div>
        </div>
      </div>
      {etape.type === 'reprise' && <LaReprise etape={etape} ctx={ctx} />}
      {etape.type === 'sous-processus' && <LeSousProcessus etape={etape} ctx={ctx} />}
      {etape.type === 'activite' && etape.repetition && <PourChaque etape={etape} repetition={etape.repetition} ctx={ctx} />}
      {etape.type === 'activite' && etape.documents && <LesDocuments documents={etape.documents} ctx={ctx} />}
      {etape.notes && <LesNotes notes={etape.notes} ctx={ctx} />}
      {(etape.type === 'activite' || etape.type === 'sous-processus') && (etape.imprevus ?? []).length > 0 && (
        <ul className={`${SOUS} mt-2 grid min-w-0 gap-2`}>
          {(etape.imprevus ?? []).map((imprevu) => (
            <LImprevu key={imprevu.id} etape={etape} imprevu={imprevu} ctx={ctx} />
          ))}
        </ul>
      )}
      {chemins.length > 0 && (
        <div className={`${SOUS} mt-2 min-w-0`}>
          {etape.type === 'inclusive' && <p className="mb-1.5 px-1.5 text-[12.5px] leading-snug text-encre-douce">{t.recit.inclusiveAide}</p>}
          <ul className="grid min-w-0 gap-2">
            {chemins.map((chemin, i) => (
              <LeChemin key={chemin.id} etape={etape} chemin={chemin} rang={i} ctx={ctx} />
            ))}
          </ul>
          <button
            type="button"
            onClick={() => gestes.ajouterChemin(etape.id)}
            className="mt-2 rounded-full px-2 py-0.5 text-[12.5px] font-medium text-accent transition-colors hover:bg-accent-doux"
          >
            {etape.type === 'decision' ? t.recit.autreReponse : etape.type === 'course' ? t.recit.autreEvenement : etape.type === 'inclusive' ? t.recit.autreCondition : t.recit.autreTravail}
          </button>
        </div>
      )}
      {choisie && (
        <div className={`${SOUS} mt-2.5`} onClick={(e) => e.stopPropagation()}>
          {etape.type === 'activite' && <QuestionsDImprevu etape={etape} ctx={ctx} />}
          {etape.type !== 'activite' && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              <BoutonDeNote etapeId={etape.id} ctx={ctx} />
            </div>
          )}
          {etape.type === 'sous-processus' && <QuestionsDuCadre etape={etape} ctx={ctx} />}
          <Ensuite invite={t.recit.insererApres} dedans={ctx.chez !== undefined} surChoix={(sorte) => gestes.inserer(conteneur, rang + 1, sorte, acteurDe(etape))} />
        </div>
      )}
    </li>
  );
};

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
      <Ligne key={etape.id} etape={etape} rang={i} total={etapes.length} conteneur={conteneur} ctx={ctx} />
    ))}
    <li style={perle(8, 28)} className="py-2 pr-1.5 pl-1.5">
      <Ensuite auBoutDuFil invite={invite} dedans={ctx.chez !== undefined} surChoix={(sorte) => ctx.gestes.inserer(conteneur, etapes.length, sorte, acteurDe(etapes.at(-1)) || heritage)} />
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

/** Le cercle de début selon ce qui le déclenche : trait fin seul, horloge, ou enveloppe. */
const GENRE_DU_DEBUT = { aucune: 'debut', echeance: 'debut-echeance', message: 'debut-message' } as const;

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
  choix: readonly { valeur: N; genre?: GenreDeNoeud; texte: string }[];
  surChoix: (valeur: N) => void;
}) => {
  const option = 'flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent';
  return (
    <fieldset className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px]">
      <legend className="float-left mr-0.5 text-encre-douce">{legende}</legend>
      <span className="inline-flex flex-wrap rounded-full bg-feuille p-0.5 ring-1 ring-trait">
        {choix.map((c) => (
          <label key={c.valeur} className={`${option} ${actuelle === c.valeur ? 'bg-accent-doux font-medium text-accent' : 'text-encre-douce hover:text-encre'}`}>
            <input type="radio" name={nom} className="sr-only" checked={actuelle === c.valeur} onChange={() => surChoix(c.valeur)} />
            {c.genre && <Vignette genre={c.genre} taille={15} />}
            {c.texte}
          </label>
        ))}
      </span>
    </fieldset>
  );
};

/**
 * Ce qui déclenche le processus, en trois choix : le cercle de début change avec lui. Une date ou un rythme
 * y met une horloge, un message reçu une enveloppe ; sans précision, il reste un simple cercle.
 */
const NatureDuDebut = ({ ctx }: { ctx: Contexte }) => (
  <ChoixDeBorne
    nom="nature-du-declencheur"
    legende={ctx.t.cadre.declenchePar}
    actuelle={ctx.processus.natureDuDeclencheur ?? 'aucune'}
    choix={(['aucune', 'echeance', 'message'] as const).map((valeur) => ({ valeur, genre: GENRE_DU_DEBUT[valeur], texte: ctx.t.cadre.natures[valeur] }))}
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
          <p className={`text-[11.5px] font-semibold uppercase tracking-[0.07em] ${champ === 'declencheur' ? 'text-[var(--sym-debut)]' : 'text-[var(--sym-fin)]'}`}>{invite}</p>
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
            <Conseil key={c.regle} conseil={c} deplie />
          ))}
        </div>
      </div>
    </li>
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
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-medium ring-1 transition-colors ${
                fixe === nom || ctx.acteurMontre === nom ? 'bg-feuille text-encre ring-trait-fort shadow-feuille' : 'bg-feuille/60 text-encre-douce ring-trait hover:text-encre'
              }`}
            >
              <Pastille teinte={teinte} />
              {nom}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const Recit = (props: Proprietes) => {
  const t = useTextes();
  const ctx: Contexte = { ...props, t, teintes: teintesDuProcessus(props.processus) };
  const vide = ctx.processus.etapes.length === 0;
  return (
    <div data-recit data-acteur-montre={ctx.acteurMontre ?? undefined}>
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
      <datalist id="partenaires-connus">
        {ctx.partenairesConnus.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <div className="entete-collante sticky top-0 z-20 -mx-5 mt-5 px-5 pt-3 pb-2.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{t.zones.titreRecit}</h2>
        <Intervenants ctx={ctx} />
      </div>
      {vide && <p className="mt-1 mb-1 max-w-prose rounded-2xl bg-accent-doux/60 px-4 py-3 text-[13.5px] leading-relaxed text-encre">{t.recit.accueil}</p>}
      <Liste
        etapes={ctx.processus.etapes}
        conteneur="racine"
        ctx={ctx}
        invite={vide ? t.recit.premiere : t.recit.ensuite}
        heritage=""
        avant={<Borne champ="declencheur" ctx={ctx} />}
        apres={<Borne champ="resultat" ctx={ctx} />}
      />
      {ctx.processus.etapes.length > 1 && (
        <p className="mt-3 pl-1.5 text-[12px] text-encre-douce">
          <kbd className="rounded border border-trait bg-feuille px-1 font-sans text-[11px]">{t.recit.toucheAlt}</kbd> + <kbd className="rounded border border-trait bg-feuille px-1 font-sans text-[11px]">↑</kbd>
          <kbd className="ml-0.5 rounded border border-trait bg-feuille px-1 font-sans text-[11px]">↓</kbd> {t.recit.raccourci}
        </p>
      )}
    </div>
  );
};
