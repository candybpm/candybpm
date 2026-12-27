import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { parcourir, type Id, type Processus } from '@atelier/domaine';
import { HORS_CAPTURE } from '../adaptateurs/capture';
import { ETAPES_DU_GUIDE, ON_Y_ECRIT, acquise, type EtapeDuGuide, type EtatDuGuide, type MemoireDuGuide, type Releve } from '../etat/guide';
import { auMilieu, poser, type Boite, type Cote, type Pose } from '../etat/pose';
import { useTextes } from '../textes/langue';
import { DISCRET, GESTE, PLEIN } from './boutons';
import { Icone } from './Icone';
import { rendreLeFocusAuMenu } from './menu';
import { Entree } from './MenuDEnTete';

/**
 * Le guide, à la toute première visite et sous son bouton ensuite. Une fenêtre d'accueil dit ce qu'on va faire ; puis une
 * carte se pose à côté de ce qu'il faut toucher, et n'avance que lorsque le processus a réellement changé.
 * Rien n'est bloqué : toute la page reste utilisable, on peut passer une étape ou quitter à tout moment.
 */

/** Ce que la carte montre : la première cible présente à l'écran l'emporte, et donne sa consigne. */
interface Cible {
  /** La consigne à dire, dans les mots de l'étape (`texte` par défaut). */
  readonly id: string;
  readonly selecteur: string;
  /** Plusieurs éléments répondent : c'est le dernier qu'on veut (le bout du fil du récit). */
  readonly dernier?: true;
  readonly cotes: readonly Cote[];
}

const SEPARATIONS: ReadonlySet<string> = new Set(['decision', 'parallele', 'inclusive', 'course']);
const premiere = (processus: Processus | undefined, garde: (type: string) => boolean): Id | null => {
  let trouvee: Id | null = null;
  if (processus) parcourir(processus.etapes, (e) => void (trouvee === null && garde(e.type) && (trouvee = e.id)));
  return trouvee;
};
const ligne = (id: Id | null) => (id === null ? '[data-guide="rien"]' : `[data-recit] li[data-etape="${CSS.escape(id)}"]`);

const ciblesDe = (etape: EtapeDuGuide, processus: Processus | undefined): readonly Cible[] => {
  const activite = premiere(processus, (type) => type === 'activite');
  switch (etape) {
    case 'nom':
      return [{ id: 'texte', selecteur: '[data-guide="nom"]', cotes: ['droite', 'gauche', 'bas'] }];
    case 'etape':
      return [
        { id: 'geste', selecteur: '[data-recit] [data-geste="faire"]', cotes: ['droite', 'gauche'] },
        { id: 'saisie', selecteur: ligne(activite), cotes: ['droite', 'gauche', 'bas'] },
        { id: 'texte', selecteur: '[data-guide="ensuite"]', dernier: true, cotes: ['droite', 'gauche', 'haut'] },
      ];
    case 'schema':
      return [
        { id: 'texte', selecteur: activite === null ? '[data-guide="rien"]' : `#le-schema [data-noeud="${CSS.escape(activite)}"]`, cotes: ['bas', 'droite', 'haut'] },
        { id: 'attente', selecteur: '#le-schema svg[role="group"]', cotes: ['bas', 'droite'] },
      ];
    case 'question':
      return [
        { id: 'geste', selecteur: '[data-recit] [data-geste="separer"]', cotes: ['droite', 'gauche'] },
        { id: 'saisie', selecteur: ligne(premiere(processus, (type) => SEPARATIONS.has(type))), cotes: ['droite', 'gauche', 'bas'] },
        { id: 'texte', selecteur: '[data-guide="ensuite"]', dernier: true, cotes: ['droite', 'gauche', 'haut'] },
      ];
    case 'derouler':
      return [
        { id: 'pas', selecteur: '[data-guide="pas"]', cotes: ['haut', 'gauche'] },
        { id: 'texte', selecteur: '[data-guide="derouler"]', cotes: ['haut', 'gauche'] },
      ];
    case 'garder':
      return [
        { id: 'menu', selecteur: '[data-guide="exporter"][open] > div', cotes: ['droite', 'gauche', 'bas'] },
        { id: 'texte', selecteur: '[data-guide="garder"]', cotes: ['bas'] },
      ];
  }
};

const sansMouvement = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const croiser = (a: Boite, b: Boite): Boite | null => {
  const c = { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) };
  return c.right - c.left > 1 && c.bottom - c.top > 1 ? c : null;
};

/** Ce qu'on voit vraiment d'un élément : sa boîte, rognée par chaque zone qui défile autour de lui. */
const boiteVue = (element: Element): Boite | null => {
  let boite: Boite | null = element.getBoundingClientRect();
  if (boite.right - boite.left < 1 || boite.bottom - boite.top < 1) return null;
  for (let parent = element.parentElement; parent && boite; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowX !== 'visible' || overflowY !== 'visible') boite = croiser(boite, parent.getBoundingClientRect());
  }
  return boite;
};

const trouver = ({ selecteur, dernier }: Cible): Element | null => {
  const tous = [...document.querySelectorAll(selecteur)].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  return (dernier ? tous.at(-1) : tous[0]) ?? null;
};

interface Vue {
  /** La consigne de la cible trouvée ; `null` : rien à montrer à l'écran. */
  readonly cible: string | null;
  readonly halo: Boite | null;
  readonly pose: Pose;
}

const HALO = 6;

/** Suit, à chaque image, la première cible présente et la place qu'il y a autour d'elle. */
const useVue = (cibles: readonly Cible[], carte: React.RefObject<HTMLElement | null>, centree: boolean): Vue | null => {
  const [vue, voir] = useState<Vue | null>(null);
  const suivies = useRef(cibles);
  suivies.current = cibles;
  const cle = cibles.map((c) => `${c.id}:${c.selecteur}`).join('|');
  useEffect(() => {
    let image = 0;
    let derniere = '?';
    let signature = '?';
    const mesurer = () => {
      image = requestAnimationFrame(mesurer);
      if (!carte.current) return;
      let cible: Cible | null = null;
      let element: Element | null = null;
      for (const c of suivies.current) {
        element = trouver(c);
        if (element) {
          cible = c;
          break;
        }
      }
      // Une cible nouvelle et cachée par le défilement : on l'amène à l'écran, une fois, sans lutter ensuite avec la personne.
      const entiere = element?.getBoundingClientRect();
      let boite = element ? boiteVue(element) : null;
      const nom = cible ? `${cible.id}:${cible.selecteur}` : '';
      if (element && entiere && nom !== derniere && (!boite || boite.bottom - boite.top < Math.min(entiere.height, 48))) {
        element.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: sansMouvement() ? 'auto' : 'smooth' });
        boite = boiteVue(element);
      }
      derniere = nom;
      const halo = boite && { left: boite.left - HALO, top: boite.top - HALO, right: boite.right + HALO, bottom: boite.bottom + HALO };
      const taille = { l: carte.current.offsetWidth, h: carte.current.offsetHeight };
      const fenetre = { l: window.innerWidth, h: window.innerHeight };
      const plafond = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      const pose = centree ? auMilieu(taille, fenetre) : poser(halo, taille, fenetre, cible?.cotes, plafond);
      const suivante: Vue = { cible: boite ? (cible?.id ?? null) : null, halo, pose };
      const s = [suivante.cible, pose.x, pose.y, pose.cote, pose.bec, halo?.left, halo?.top, halo?.right, halo?.bottom].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join();
      if (s !== signature) {
        signature = s;
        voir(suivante);
      }
    };
    image = requestAnimationFrame(mesurer);
    return () => cancelAnimationFrame(image);
  }, [cle, carte, centree]);
  return vue;
};

/** Vrai tant que la personne écrit : le guide attend la fin de la phrase (un silence, ou le champ quitté). */
const useOnEcrit = (): boolean => {
  const [onEcrit, ecrire] = useState(false);
  useEffect(() => {
    let silence = 0;
    const frappe = () => {
      ecrire(true);
      clearTimeout(silence);
      silence = window.setTimeout(() => ecrire(false), 1600);
    };
    const quitte = () => {
      clearTimeout(silence);
      ecrire(false);
    };
    // En capture : la frappe doit être sue avant que le champ ne change le processus, sinon la première lettre suffirait.
    document.addEventListener('input', frappe, true);
    document.addEventListener('focusout', quitte);
    return () => {
      clearTimeout(silence);
      document.removeEventListener('input', frappe, true);
      document.removeEventListener('focusout', quitte);
    };
  }, []);
  return onEcrit;
};

const SUCRES = ['var(--sucre)', 'var(--sucre-second)', '#6d5cf0', '#f5b301', '#15a37a'];

/** Quelques confettis aux couleurs de candyBPM, là où le geste vient d'avoir lieu. Décor pur, muet et transparent aux clics. */
const Fete = ({ x, y, grande }: { x: number; y: number; grande: boolean }) => {
  const n = grande ? 64 : 16;
  return (
    <div aria-hidden="true" className="guide-fete" style={{ left: x, top: y }} {...{ [HORS_CAPTURE]: '' }}>
      {Array.from({ length: n }, (_, i) => {
        // Un éventail régulier, décalé d'un tour à l'autre : pas de hasard, le même bouquet à chaque fois.
        const angle = (i / n) * Math.PI * 2 + (i % 3) * 0.21;
        const portee = (grande ? 110 : 44) + ((i * 37) % (grande ? 170 : 46));
        const style = {
          '--x': `${Math.round(Math.cos(angle) * portee)}px`,
          '--y': `${Math.round(Math.sin(angle) * portee - (grande ? 60 : 0))}px`,
          '--r': `${(i * 67) % 360}deg`,
          '--c': SUCRES[i % SUCRES.length],
          animationDelay: `${(i % 5) * (grande ? 45 : 18)}ms`,
        } as CSSProperties;
        return <i key={i} className={i % 3 === 0 ? 'rond' : ''} style={style} />;
      })}
    </div>
  );
};

/** Le récit, à gauche, devient un schéma, à droite : toute l'idée de candyBPM, dessinée en trois secondes. */
const Dessin = ({ lignes }: { lignes: readonly string[] }) => (
  <svg aria-hidden="true" viewBox="0 0 440 124" className="guide-dessin block w-full">
    {lignes.slice(0, 3).map((phrase, i) => (
      <g key={i} className="phrase" style={{ '--d': `${200 + i * 850}ms` } as CSSProperties}>
        {i > 0 && <line x1={15} y1={26 + (i - 1) * 36 + 9} x2={15} y2={26 + i * 36 - 9} stroke="var(--trait-fort)" strokeWidth={2} strokeLinecap="round" />}
        <circle cx={15} cy={26 + i * 36} r={6.5} fill="var(--feuille)" stroke={i === 2 ? 'var(--sym-passerelle)' : 'var(--accent)'} strokeWidth={2} />
        <text x={30} y={30 + i * 36} fontSize={12.5} fill="var(--encre)">
          {phrase}
        </text>
      </g>
    ))}
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle className="trace" style={{ '--d': '350ms' } as CSSProperties} pathLength={1} cx={236} cy={62} r={10} stroke="var(--sym-debut)" strokeWidth={2} fill="var(--sym-debut-fond)" />
      <path className="trace" style={{ '--d': '600ms' } as CSSProperties} pathLength={1} d="M248 62 H266 m-5 -4 l5 4 l-5 4" stroke="var(--sym-trait)" strokeWidth={1.6} />
      <rect className="trace" style={{ '--d': '1050ms' } as CSSProperties} pathLength={1} x={268} y={45} width={58} height={34} rx={7} stroke="var(--sym-trait)" strokeWidth={2} fill="var(--feuille)" />
      <path className="trace" style={{ '--d': '1500ms' } as CSSProperties} pathLength={1} d="M328 62 H344 m-5 -4 l5 4 l-5 4" stroke="var(--sym-trait)" strokeWidth={1.6} />
      <path className="trace" style={{ '--d': '1900ms' } as CSSProperties} pathLength={1} d="M361 46 l16 16 l-16 16 l-16 -16 z" stroke="var(--sym-passerelle)" strokeWidth={2} fill="var(--sym-passerelle-fond)" />
      <path className="trace" style={{ '--d': '2350ms' } as CSSProperties} pathLength={1} d="M361 46 V30 H401 m-5 -4 l5 4 l-5 4" stroke="var(--sym-trait)" strokeWidth={1.6} />
      <path className="trace" style={{ '--d': '2350ms' } as CSSProperties} pathLength={1} d="M361 78 V94 H401 m-5 -4 l5 4 l-5 4" stroke="var(--sym-trait)" strokeWidth={1.6} />
      <circle className="trace" style={{ '--d': '2750ms' } as CSSProperties} pathLength={1} cx={414} cy={30} r={9} stroke="var(--sym-fin)" strokeWidth={3.2} fill="var(--sym-fin-fond)" />
      <circle className="trace" style={{ '--d': '2750ms' } as CSSProperties} pathLength={1} cx={414} cy={94} r={9} stroke="var(--sym-fin)" strokeWidth={3.2} fill="var(--sym-fin-fond)" />
    </g>
  </svg>
);


/** La fenêtre d'accueil : une idée, trois promesses, un bouton. Échap, « Plus tard » ou un clic à côté la referment. */
const Accueil = ({ enCours, surCommencer, surReprendre, surFermer }: { enCours: boolean; surCommencer: () => void; surReprendre: () => void; surFermer: () => void }) => {
  const t = useTextes();
  const idTitre = useId();
  const idTexte = useId();
  const cadre = useRef<HTMLDivElement>(null);
  const principal = useRef<HTMLButtonElement>(null);
  useEffect(() => principal.current?.focus(), []);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return surFermer();
      if (e.key !== 'Tab' || !cadre.current) return;
      // La tabulation tourne dans la fenêtre : la page derrière attend.
      const cibles = [...cadre.current.querySelectorAll<HTMLElement>('button')];
      const bout = e.shiftKey ? cibles[0] : cibles.at(-1);
      if (document.activeElement !== bout && cadre.current.contains(document.activeElement)) return;
      e.preventDefault();
      (e.shiftKey ? cibles.at(-1) : cibles[0])?.focus();
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [surFermer]);
  return (
    <div {...{ [HORS_CAPTURE]: '' }} className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-encre/40 p-4 backdrop-blur-[2px]" onClick={surFermer}>
      <div
        ref={cadre}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        aria-describedby={idTexte}
        onClick={(e) => e.stopPropagation()}
        className="guide-accueil relative w-full max-w-[33rem] overflow-hidden rounded-[20px] border border-trait bg-feuille shadow-feuille"
      >
        <div className="ruban-sucre h-1.5" />
        <button type="button" onClick={surFermer} aria-label={t.guide.accueil.fermer} title={t.guide.accueil.fermer} className="absolute right-3 top-4 grid h-8 w-8 place-items-center rounded-lg text-encre-douce hover:bg-creux hover:text-encre">
          <Icone nom="x" taille={17} />
        </button>
        <div className="px-6 pt-5 pb-5 sm:px-7">
          <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-encre-douce">{t.guide.accueil.surtitre}</p>
          <h2 id={idTitre} className="mt-1 pr-8 text-[24px] font-semibold leading-tight tracking-tight text-encre">
            {t.guide.accueil.titre}
          </h2>
          <div className="mt-4 rounded-2xl border border-trait bg-papier px-3 py-2">
            <Dessin lignes={t.guide.accueil.recit} />
          </div>
          <p id={idTexte} className="mt-4 text-[15px] leading-relaxed text-encre">
            {t.guide.accueil.texte}
          </p>
          <ol className="mt-3 grid gap-1.5">
            {t.guide.accueil.points.map((point, i) => (
              <li key={point} className="flex items-baseline gap-2.5 text-[14px] leading-snug text-encre">
                <span aria-hidden="true" className="guide-numero">
                  {i + 1}
                </span>
                {point}
              </li>
            ))}
          </ol>
          <p className="mt-3.5 text-[13px] leading-relaxed text-encre-douce">
            {t.guide.accueil.essai} {t.guide.accueil.retrouver}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-[13px] text-encre-douce">{t.guide.accueil.duree}</span>
            {enCours ? (
              <>
                <button type="button" onClick={surCommencer} className={DISCRET}>
                  {t.guide.accueil.recommencer}
                </button>
                <button ref={principal} type="button" onClick={surReprendre} className={PLEIN}>
                  {t.guide.accueil.reprendre}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={surFermer} className={DISCRET}>
                  {t.guide.accueil.plusTard}
                </button>
                <button ref={principal} type="button" onClick={surCommencer} className={PLEIN}>
                  {t.guide.accueil.commencer}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface PropsDuGuide {
  readonly memoire: MemoireDuGuide;
  /** Le processus ouvert, et ce que l'écran en relève. */
  readonly processus: Processus | undefined;
  readonly releve: Releve;
  /** Vrai : rien n'est à enregistrer soi-même, et le guide le dit autrement. */
  readonly enContinu?: boolean;
  /** Le nom d'un processus de l'atelier ; `null` s'il n'y est plus. */
  readonly nomDe: (id: Id) => string | null;
  /** Ouvre un processus d'essai, vide, et rend son identifiant. */
  readonly surCommencer: () => Id;
  readonly surRevenir: (id: Id) => void;
  /** Une étape commence : l'écran se met en état de la jouer. */
  readonly surEtape: (etape: EtapeDuGuide) => void;
}

/** L'entrée du menu, la fenêtre d'accueil et la carte qui suit les gestes. */
export const Guide = ({ memoire, processus, releve, enContinu = false, nomDe, surCommencer, surRevenir, surEtape }: PropsDuGuide) => {
  const t = useTextes();
  const [etat, changerSeul] = useState<EtatDuGuide>(memoire.relire);
  const [accueil, montrerLAccueil] = useState(etat.statut === 'neuf');
  // Un guide laissé en route à une visite précédente attend sous son bouton : il ne revient pas de lui-même.
  const [enAttente, mettreEnAttente] = useState(etat.statut === 'en-cours');
  const changer = useCallback(
    (suivant: EtatDuGuide) => {
      changerSeul(suivant);
      memoire.garder(suivant);
    },
    [memoire],
  );
  // Montré, c'est vu : même si on recharge ou ferme la page sans y répondre, l'accueil ne s'impose plus.
  useEffect(() => {
    if (etat.statut === 'neuf') changer({ statut: 'passe', etape: 0, processusId: null });
  }, [etat.statut, changer]);
  const bouton = useRef<HTMLButtonElement>(null);
  const carte = useRef<HTMLElement>(null);
  const [depart, noterLeDepart] = useState<{ cle: string; releve: Releve } | null>(null);
  const [fete, feter] = useState<{ x: number; y: number; grande: boolean; cle: number } | null>(null);
  const onEcrit = useOnEcrit();

  const enCours = etat.statut === 'en-cours';
  const essai = enCours && etat.processusId !== null ? nomDe(etat.processusId) : null;
  const suit = enCours && !enAttente && processus?.id === etat.processusId;
  const courante = enCours ? ETAPES_DU_GUIDE[etat.etape] : undefined;
  const bravo = enCours && !enAttente && courante === undefined;
  const cibles = courante && suit && !accueil ? ciblesDe(courante, processus) : [];
  const vue = useVue(cibles, carte, bravo);
  const total = ETAPES_DU_GUIDE.length;

  // Le processus d'essai a été supprimé : le guide n'a plus rien à suivre.
  useEffect(() => {
    if (enCours && essai === null) changer({ statut: 'passe', etape: 0, processusId: null });
  }, [enCours, essai, changer]);

  const ou = useRef(vue);
  ou.current = vue;
  const avancer = useCallback(
    (reussie: boolean) => {
      const suivante = etat.etape + 1;
      changer({ ...etat, etape: suivante });
      const etape = ETAPES_DU_GUIDE[suivante];
      if (etape) surEtape(etape);
      if (sansMouvement()) return;
      const fin = suivante >= ETAPES_DU_GUIDE.length;
      const halo = ou.current?.halo;
      if (fin) feter({ x: window.innerWidth / 2, y: window.innerHeight * 0.42, grande: true, cle: suivante });
      else if (reussie && halo) feter({ x: (halo.left + halo.right) / 2, y: (halo.top + halo.bottom) / 2, grande: false, cle: suivante });
    },
    [etat, changer, surEtape],
  );
  useEffect(() => {
    if (!fete) return;
    const fin = window.setTimeout(() => feter(null), fete.grande ? 2400 : 1000);
    return () => clearTimeout(fin);
  }, [fete]);

  // Une étape est acquise quand le processus a changé depuis le relevé de son début, pas sur un clic.
  const cle = `${etat.processusId}:${etat.etape}`;
  useEffect(() => {
    if (!courante || !suit || accueil) return;
    if (depart?.cle !== cle) return noterLeDepart({ cle, releve });
    if (!acquise(courante, depart.releve, releve)) return;
    if (ON_Y_ECRIT.has(courante) && onEcrit) return;
    avancer(true);
  }, [courante, suit, accueil, depart, cle, releve, onEcrit, avancer]);

  const commencer = () => {
    const processusId = surCommencer();
    montrerLAccueil(false);
    mettreEnAttente(false);
    noterLeDepart(null);
    changer({ statut: 'en-cours', etape: 0, processusId });
    surEtape('nom');
    // Le curseur attend déjà dans le nom : il n'y a plus qu'à écrire.
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-guide="nom"] :is(input, textarea)')?.focus());
  };
  const fermerLAccueil = () => {
    montrerLAccueil(false);
    rendreLeFocusAuMenu(bouton.current);
  };
  const quitter = (statut: 'fini' | 'passe') => {
    changer({ statut, etape: 0, processusId: null });
    rendreLeFocusAuMenu(bouton.current);
  };

  const mots = courante ? (t.guide.etapes[courante] as { titre: string; texte: string } & Record<string, string>) : null;
  const consigne = mots ? ((vue?.cible && vue.cible !== 'texte' ? mots[vue.cible] : undefined) ?? (enContinu ? mots.texteEnContinu : undefined) ?? mots.texte) : '';
  const pose = vue?.pose;

  return (
    <>
      <Entree refBouton={bouton} icone="compass" titre={t.guide.bouton} aide={t.guide.boutonAide} attributs={{ 'aria-haspopup': 'dialog', 'data-en-cours': enCours ? '' : undefined }} surClic={() => montrerLAccueil(true)} />
      {accueil &&
        createPortal(
          <Accueil
            enCours={courante !== undefined}
            surCommencer={commencer}
            surReprendre={() => {
              montrerLAccueil(false);
              mettreEnAttente(false);
              if (etat.processusId !== null && processus?.id !== etat.processusId) surRevenir(etat.processusId);
            }}
            surFermer={fermerLAccueil}
          />,
          document.body,
        )}
      {enCours &&
        !enAttente &&
        !accueil &&
        createPortal(
          <>
            {suit && courante && vue?.halo && (
              <div
                aria-hidden="true"
                {...{ [HORS_CAPTURE]: '' }}
                className="guide-halo"
                data-grand={vue.halo.right - vue.halo.left > 420 || vue.halo.bottom - vue.halo.top > 220 || undefined}
                style={{ left: vue.halo.left, top: vue.halo.top, width: vue.halo.right - vue.halo.left, height: vue.halo.bottom - vue.halo.top }}
              />
            )}
            <section
              ref={carte}
              aria-label={t.guide.zone}
              {...{ [HORS_CAPTURE]: '' }}
              className="guide-carte"
              data-pret={pose ? '' : undefined}
              data-cote={pose?.cote ?? undefined}
              style={pose ? { transform: `translate3d(${Math.round(pose.x)}px, ${Math.round(pose.y)}px, 0)` } : undefined}
            >
              {pose?.cote && <span aria-hidden="true" className="guide-bec" style={pose.cote === 'droite' || pose.cote === 'gauche' ? { top: pose.bec } : { left: pose.bec }} />}
              <div className="flex items-center gap-2">
                <span className="guide-pastille">
                  <Icone nom={bravo ? 'party-popper' : 'compass'} taille={14} />
                </span>
                <p className="text-[12px] font-semibold uppercase tracking-[0.09em] text-encre-douce">
                  {t.guide.zone}
                  {courante && <span className="font-medium normal-case tracking-normal"> · {t.guide.progression(etat.etape + 1, total)}</span>}
                </p>
                <button type="button" onClick={() => quitter(bravo ? 'fini' : 'passe')} title={t.guide.quitter} aria-label={t.guide.quitter} className="-mr-1.5 ml-auto grid h-7 w-7 place-items-center rounded-lg text-encre-douce hover:bg-creux hover:text-encre">
                  <Icone nom="x" taille={15} />
                </button>
              </div>
              <ol className="guide-perles" aria-hidden="true">
                {ETAPES_DU_GUIDE.map((e, i) => (
                  <li key={e} data-etat={i < etat.etape ? 'faite' : i === etat.etape ? 'ici' : undefined} />
                ))}
              </ol>
              {bravo ? (
                <div key="fin" className="apparait">
                  <h2 className="text-[17px] font-semibold leading-snug tracking-tight text-encre">{t.guide.fin.titre}</h2>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-encre">{t.guide.fin.texte}</p>
                  <div className="mt-3 flex justify-end">
                    <button type="button" onClick={() => quitter('fini')} className={PLEIN}>
                      {t.guide.fin.fermer}
                    </button>
                  </div>
                </div>
              ) : !suit ? (
                <div key="ailleurs" className="apparait">
                  <p className="text-[14px] leading-relaxed text-encre">{t.guide.ailleurs(t.cite(essai?.trim() || t.sansNom))}</p>
                  <div className="mt-3 flex justify-end">
                    <button type="button" onClick={() => etat.processusId !== null && surRevenir(etat.processusId)} className={PLEIN}>
                      {t.guide.revenir}
                    </button>
                  </div>
                </div>
              ) : (
                mots && (
                  <div key={courante} className="apparait">
                    <h2 className="text-[17px] font-semibold leading-snug tracking-tight text-encre">{mots.titre}</h2>
                    <p key={vue?.cible ?? ''} className="apparait mt-1.5 text-[14px] leading-relaxed text-encre">
                      {consigne}
                    </p>
                    <div className="mt-3 flex items-center justify-end gap-1">
                      {courante === 'garder' ? (
                        <button type="button" onClick={() => avancer(false)} className={PLEIN}>
                          {t.guide.terminer}
                        </button>
                      ) : (
                        <button type="button" onClick={() => avancer(false)} className={GESTE}>
                          {t.guide.passer}
                        </button>
                      )}
                    </div>
                  </div>
                )
              )}
              {/* Annoncé aux lecteurs d'écran quand une étape vient d'être acquise. */}
              <p className="sr-only" role="status">
                {bravo ? t.guide.fin.titre : mots && suit ? `${t.guide.progression(etat.etape + 1, total)} : ${mots.titre}` : ''}
              </p>
            </section>
            {fete && <Fete key={fete.cle} x={fete.x} y={fete.y} grande={fete.grande} />}
          </>,
          document.body,
        )}
    </>
  );
};
