import type { ModeDeRepetition } from '@atelier/domaine';
import type { CleDeLegende, GenreDeNoeud } from '@atelier/projections';

interface Props {
  readonly genre: GenreDeNoeud;
  /** Demi-largeur et demi-hauteur du symbole, centré sur l'origine. */
  readonly l: number;
  readonly h: number;
  readonly choisi?: boolean;
  /** Pour une activité refaite pour chaque élément d'une liste : les trois barres du marqueur multi-instance. */
  readonly repetition?: ModeDeRepetition | undefined;
}

const croix = (t: number) => (
  <>
    <line x1={-t} y1={-t} x2={t} y2={t} />
    <line x1={-t} y1={t} x2={t} y2={-t} />
  </>
);
const plus = (t: number) => (
  <>
    <line x1={-t} y1={0} x2={t} y2={0} />
    <line x1={0} y1={-t} x2={0} y2={t} />
  </>
);

/** L'engrenage de la tâche de service : huit dents autour d'un moyeu, de rayon extérieur `r`. */
const engrenage = (r: number): string => {
  const points: string[] = [];
  for (let i = 0; i < 32; i++) {
    // Chaque dent occupe un quart de son secteur en haut, un quart en bas, avec deux flancs entre les deux.
    const rayon = i % 4 < 2 ? r : r * 0.74;
    const angle = ((i - 0.5) * Math.PI) / 16;
    points.push(`${(rayon * Math.cos(angle)).toFixed(2)},${(rayon * Math.sin(angle)).toFixed(2)}`);
  }
  return points.join(' ');
};

/**
 * Le marqueur multi-instance, centré en bas du rectangle : trois barres debout quand les éléments
 * sont traités en même temps, couchées quand ils le sont l'un après l'autre.
 */
const barres = (mode: ModeDeRepetition, h: number, e: number, trait: string) => {
  // Dans une vignette, les barres grossissent pour rester lisibles ; sur le schéma, elles restent discrètes.
  const c = h < 14 ? h * 0.42 : Math.min(h * 0.2, 5);
  const debout = mode === 'en-meme-temps';
  return (
    <g data-repetition={mode} transform={`translate(0 ${h - c - e * 2})`} stroke={trait} strokeWidth={Math.max(1.3, c * 0.36)} strokeLinecap="round">
      {[-1, 0, 1].map((i) =>
        debout ? <line key={i} x1={i * c * 0.8} y1={-c} x2={i * c * 0.8} y2={c} /> : <line key={i} x1={-c} y1={i * c * 0.8} x2={c} y2={i * c * 0.8} />,
      )}
    </g>
  );
};

/** L'éclair de la notation : un trait brisé, la pointe en haut à droite ; plein sur une fin, qui lance l'erreur. */
const Eclair = ({ h, plein }: { readonly h: number; readonly plein?: string }) => (
  <polygon
    fill={plein ?? 'none'}
    strokeWidth={plein ? 0 : undefined}
    points={[[-0.42, 0.46], [-0.16, -0.42], [0.1, 0.06], [0.42, -0.46], [0.16, 0.42], [-0.1, -0.06]].map(([x, y]) => `${((x ?? 0) * h).toFixed(2)},${((y ?? 0) * h).toFixed(2)}`).join(' ')}
  />
);

/** Dessine un symbole de la notation BPMN. Le même dessin sert au schéma, au menu et au panneau de lecture. */
/** Chaque famille de la notation a sa teinte : événements de début et de fin, attentes, passerelles, activités. */
const famille = (genre: GenreDeNoeud): readonly [string, string] => {
  if (genre === 'debut' || genre === 'debut-echeance' || genre === 'debut-message' || genre === 'debut-du-sous-processus') return ['var(--sym-debut, #000)', 'var(--sym-debut-fond, #fff)'];
  if (genre === 'fin' || genre === 'fin-message' || genre === 'fin-arret' || genre === 'fin-erreur' || genre === 'fin-du-sous-processus') return ['var(--sym-fin, #000)', 'var(--sym-fin-fond, #fff)'];
  if (genre === 'attente-echeance' || genre === 'attente-message' || genre === 'envoi-message' || genre === 'escalade' || genre === 'bordure-delai' || genre === 'bordure-relance' || genre === 'bordure-escalade' || genre === 'bordure-message' || genre === 'bordure-message-a-cote') return ['var(--sym-attente, #000)', 'var(--sym-attente-fond, #fff)'];
  // L'échec prend la teinte de la fin : ce qui était prévu ne se fera pas.
  if (genre === 'bordure-erreur') return ['var(--sym-fin, #000)', 'var(--sym-fin-fond, #fff)'];
  if (genre === 'activite' || genre === 'activite-logicielle' || genre === 'appel' || genre === 'sous-processus') return ['var(--sym-trait, #000)', 'var(--feuille, #fff)'];
  return ['var(--sym-passerelle, #000)', 'var(--sym-passerelle-fond, #fff)'];
};

export const Symbole = ({ genre, l, h, choisi = false, repetition }: Props) => {
  const [teinte, teinteFond] = famille(genre);
  const trait = choisi ? 'var(--accent, #000)' : teinte;
  const fond = choisi ? 'var(--accent-doux, #fff)' : teinteFond;
  const e = Math.max(1.2, h / 12);
  const forme = dessin(genre, l, h, e, trait, fond);
  if (!repetition) return forme;
  return (
    <g>
      {forme}
      {barres(repetition, h, e, trait)}
    </g>
  );
};

/** L'horloge de la notation : le temps qui passe, une date, un rythme. */
const Horloge = ({ h }: { h: number }) => (
  <g fill="none">
    <circle r={h * 0.46} />
    <polyline points={`0,${-h * 0.3} 0,0 ${h * 0.22},${h * 0.12}`} />
  </g>
);

/**
 * L'enveloppe de la notation : un message. Vide, il arrive ; pleine (`pleine` : la couleur du trait, `creux` : celle
 * du fond, pour le rabat), il part.
 */
const Enveloppe = ({ h, pleine, creux }: { h: number; pleine?: string; creux?: string }) => (
  <g fill={pleine ?? 'none'}>
    <rect x={-h * 0.48} y={-h * 0.32} width={h * 0.96} height={h * 0.64} rx={1} />
    <polyline fill="none" {...(pleine && creux ? { stroke: creux } : {})} points={`${-h * 0.48},${-h * 0.32} 0,${h * 0.06} ${h * 0.48},${-h * 0.32}`} />
  </g>
);

/**
 * La pointe de l'escalade : une flèche tournée vers le haut, échancrée en bas. Pleine (`pleine` : la couleur du trait),
 * l'escalade part ; creuse, elle est attendue sur un bord.
 */
const Pointe = ({ h, pleine }: { h: number; pleine?: string }) => (
  <polygon
    fill={pleine ?? 'none'}
    points={[[0, -0.5], [0.36, 0.42], [0, 0.14], [-0.36, 0.42]].map(([x, y]) => `${((x ?? 0) * h).toFixed(2)},${((y ?? 0) * h).toFixed(2)}`).join(' ')}
  />
);

const dessin = (genre: GenreDeNoeud, l: number, h: number, e: number, trait: string, fond: string) => {
  switch (genre) {
    case 'debut':
    case 'debut-du-sous-processus':
      return <circle r={h} fill={fond} stroke={trait} strokeWidth={e} />;
    case 'debut-echeance':
    case 'debut-message':
      // Le trait fin du début, et au centre ce qui le déclenche : l'horloge du temps, ou l'enveloppe d'un message.
      return (
        <g fill={fond} stroke={trait} strokeWidth={e} strokeLinecap="round" strokeLinejoin="round">
          <circle r={h} />
          {genre === 'debut-echeance' ? <Horloge h={h} /> : <Enveloppe h={h} />}
        </g>
      );
    case 'fin-message':
      // Le trait épais de la fin, et l'enveloppe pleine du message qui part en même temps.
      return (
        <g fill={fond} stroke={trait} strokeLinecap="round" strokeLinejoin="round">
          <circle r={h - e} strokeWidth={e * 2.6} />
          <g strokeWidth={e}>
            <Enveloppe h={h * 0.86} pleine={trait} creux={fond} />
          </g>
        </g>
      );
    case 'envoi-message':
      return (
        <g fill={fond} stroke={trait} strokeWidth={e} strokeLinecap="round" strokeLinejoin="round">
          <circle r={h} />
          <circle r={h * 0.8} />
          <Enveloppe h={h} pleine={trait} creux={fond} />
        </g>
      );
    case 'fin':
    case 'fin-du-sous-processus':
      return <circle r={h - e} fill={fond} stroke={trait} strokeWidth={e * 2.6} />;
    case 'fin-arret':
      // Le trait épais de la fin, et le disque plein : tout ce qui est encore en cours s'arrête avec elle.
      return (
        <g stroke={trait}>
          <circle r={h - e} fill={fond} strokeWidth={e * 2.6} />
          <circle r={h * 0.5} fill={trait} strokeWidth={0} />
        </g>
      );
    case 'fin-erreur':
      // Le trait épais de la fin, et l'éclair plein : le sous-processus échoue, son bord prend la suite.
      return (
        <g stroke={trait}>
          <circle r={h - e} fill={fond} strokeWidth={e * 2.6} />
          <Eclair h={h * 0.85} plein={trait} />
        </g>
      );
    case 'escalade':
    case 'bordure-escalade': {
      // Le double cercle d'un événement en cours de route ; en pointillés sur un bord, il n'interrompt rien.
      const pointilles = genre === 'bordure-escalade' ? { strokeDasharray: `${(h * 0.32).toFixed(2)} ${(h * 0.2).toFixed(2)}`, strokeLinecap: 'butt' as const } : {};
      return (
        <g fill={fond} stroke={trait} strokeWidth={e} strokeLinecap="round" strokeLinejoin="round">
          <circle r={h} {...pointilles} />
          <circle r={h * 0.8} {...pointilles} />
          <Pointe h={h} {...(genre === 'escalade' ? { pleine: trait } : {})} />
        </g>
      );
    }
    case 'bordure-erreur':
      return (
        <g fill={fond} stroke={trait} strokeWidth={e} strokeLinecap="round" strokeLinejoin="round">
          <circle r={h} />
          <circle r={h * 0.8} />
          <Eclair h={h} />
        </g>
      );
    case 'bordure-delai':
    case 'bordure-relance':
    case 'bordure-message':
    case 'bordure-message-a-cote':
    case 'attente-echeance':
    case 'attente-message': {
      // Les pointillés de la notation : l'événement n'interrompt pas le travail sur le bord duquel il est posé.
      const pointilles = genre === 'bordure-relance' || genre === 'bordure-message-a-cote' ? { strokeDasharray: `${(h * 0.32).toFixed(2)} ${(h * 0.2).toFixed(2)}`, strokeLinecap: 'butt' as const } : {};
      return (
        <g fill={fond} stroke={trait} strokeWidth={e} strokeLinecap="round" strokeLinejoin="round">
          <circle r={h} {...pointilles} />
          <circle r={h * 0.8} {...pointilles} />
          {genre === 'attente-message' || genre === 'bordure-message' || genre === 'bordure-message-a-cote' ? <Enveloppe h={h} /> : <Horloge h={h} />}
        </g>
      );
    }
    case 'activite':
      return <rect x={-l} y={-h} width={2 * l} height={2 * h} rx={Math.min(11, h / 2.6)} fill={fond} stroke={trait} strokeWidth={e * 0.9} />;
    case 'activite-logicielle': {
      // Le marqueur de la notation : un engrenage dans le coin supérieur gauche.
      // Dans une vignette, l'engrenage grossit pour rester lisible ; sur le schéma, il reste un marqueur discret.
      const r = h < 14 ? h * 0.5 : Math.min(h * 0.32, 9);
      return (
        <g stroke={trait} strokeLinejoin="round">
          <rect x={-l} y={-h} width={2 * l} height={2 * h} rx={Math.min(11, h / 2.6)} fill={fond} strokeWidth={e * 0.9} />
          <g transform={`translate(${-l + r + e * 2.2} ${-h + r + e * 2.2})`} fill={fond} strokeWidth={Math.max(0.9, e * 0.7)}>
            <polygon points={engrenage(r)} />
            <circle r={r * 0.34} />
          </g>
        </g>
      );
    }
    case 'appel':
    case 'sous-processus': {
      // Le même « + » en bas : épais, le bord dit un processus décrit ailleurs ; fin, des étapes rangées ici même.
      const c = Math.max(4, h / 4.2);
      return (
        <g stroke={trait} strokeLinecap="round">
          <rect x={-l} y={-h} width={2 * l} height={2 * h} rx={Math.min(11, h / 2.6)} fill={fond} strokeWidth={genre === 'appel' ? e * 2 : e * 0.9} />
          <g transform={`translate(0 ${h - c - e * 1.6})`} strokeWidth={e * 0.8}>
            <rect x={-c} y={-c} width={2 * c} height={2 * c} rx={1.5} fill={fond} />
            {plus(c * 0.55)}
          </g>
        </g>
      );
    }
    case 'ouverture-evenements': {
      // La notation : un losange, et dedans un double cercle autour d'un pentagone, l'événement « multiple ».
      const pentagone = [0, 1, 2, 3, 4]
        .map((i) => {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
          return `${(h * 0.26 * Math.cos(a)).toFixed(2)},${(h * 0.26 * Math.sin(a) + h * 0.03).toFixed(2)}`;
        })
        .join(' ');
      return (
        <g stroke={trait} strokeLinejoin="round">
          <polygon points={`0,${-h} ${l},0 0,${h} ${-l},0`} fill={fond} strokeWidth={e * 0.9} />
          <g fill="none" strokeWidth={e * 0.7}>
            <circle r={h * 0.52} />
            <circle r={h * 0.43} />
            <polygon points={pentagone} />
          </g>
        </g>
      );
    }
    case 'ouverture-inclusive':
    case 'jonction-inclusive':
      // La notation : un losange marqué d'un rond épais. Un, plusieurs ou tous les chemins.
      return (
        <g stroke={trait} strokeLinejoin="round">
          <polygon points={`0,${-h} ${l},0 0,${h} ${-l},0`} fill={fond} strokeWidth={e * 0.9} />
          <circle r={h * 0.4} fill="none" strokeWidth={e * 1.5} />
        </g>
      );
    default: {
      const exclusif = genre !== 'ouverture-parallele' && genre !== 'jonction-parallele';
      return (
        <g stroke={trait} strokeLinecap="round" strokeLinejoin="round">
          <polygon points={`0,${-h} ${l},0 0,${h} ${-l},0`} fill={fond} strokeWidth={e * 0.9} />
          <g strokeWidth={e * 1.5}>{exclusif ? croix(h * 0.3) : plus(h * 0.42)}</g>
        </g>
      );
    }
  }
};

const GABARITS: Record<GenreDeNoeud, readonly [number, number]> = {
  debut: [10, 10],
  'debut-echeance': [10, 10],
  'debut-message': [10, 10],
  fin: [10, 10],
  'fin-message': [10, 10],
  'fin-arret': [10, 10],
  'fin-erreur': [10, 10],
  'envoi-message': [11, 11],
  escalade: [11, 11],
  activite: [15, 10],
  'activite-logicielle': [15, 10],
  appel: [15, 10],
  'attente-echeance': [11, 11],
  'attente-message': [11, 11],
  aiguillage: [12, 12],
  'jonction-aiguillage': [12, 12],
  'ouverture-parallele': [12, 12],
  'ouverture-evenements': [12, 12],
  'jonction-parallele': [12, 12],
  'ouverture-inclusive': [12, 12],
  'jonction-inclusive': [12, 12],
  'fusion-reprise': [12, 12],
  'controle-reprise': [12, 12],
  'bordure-delai': [11, 11],
  'bordure-erreur': [11, 11],
  'bordure-relance': [11, 11],
  'bordure-escalade': [11, 11],
  'bordure-message': [11, 11],
  'bordure-message-a-cote': [11, 11],
  'sous-processus': [15, 10],
  'debut-du-sous-processus': [10, 10],
  'fin-du-sous-processus': [10, 10],
};

/** Le symbole en vignette, pour une ligne du récit ou un choix de menu. Purement décoratif. */
export const Vignette = ({
  genre,
  taille = 32,
  choisi = false,
  boucle = false,
  repetition,
}: {
  genre: GenreDeNoeud;
  taille?: number;
  choisi?: boolean;
  boucle?: boolean;
  repetition?: ModeDeRepetition | undefined;
}) => {
  const [l, h] = GABARITS[genre];
  if (boucle)
    // Dans le récit, une reprise se reconnaît à sa boucle ; sur le schéma et dans la légende, ce sont deux losanges à croix.
    return (
      <svg width={taille} height={taille} viewBox="-17 -17 34 34" aria-hidden="true" className="shrink-0">
        <g fill="none" stroke={choisi ? 'var(--accent, #000)' : 'var(--sym-passerelle, #000)'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M 9 -6 A 11 11 0 1 0 11 3" />
          <path d="M 4 -7 L 10 -6 L 11 -12" />
        </g>
      </svg>
    );
  if (genre === 'debut-du-sous-processus')
    // Déplié, le sous-processus se reconnaît à son cadre : un rectangle arrondi, un début et une fin dedans.
    return (
      <svg width={taille} height={taille} viewBox="-17 -17 34 34" aria-hidden="true" className="shrink-0">
        <g fill="var(--feuille, #fff)" strokeWidth={1.4}>
          <rect x={-16} y={-11} width={32} height={22} rx={4} stroke={choisi ? 'var(--accent, #000)' : 'var(--sym-trait, #000)'} />
          <circle cx={-8.5} cy={1.5} r={4} stroke={choisi ? 'var(--accent, #000)' : 'var(--sym-debut, #000)'} />
          <line x1={-4} y1={1.5} x2={4} y2={1.5} stroke={choisi ? 'var(--accent, #000)' : 'var(--sym-trait, #000)'} />
          <circle cx={8.5} cy={1.5} r={3.4} strokeWidth={2.2} stroke={choisi ? 'var(--accent, #000)' : 'var(--sym-fin, #000)'} />
        </g>
      </svg>
    );
  return (
    <svg width={taille} height={taille} viewBox="-17 -17 34 34" aria-hidden="true" className="shrink-0">
      <Symbole genre={genre} l={l} h={h} choisi={choisi} repetition={repetition} />
    </svg>
  );
};

/**
 * Ce qui relie le processus à un partenaire, en vignette : sa piscine, une bande fermée au bord marqué ;
 * le flux de message, des pointillés entre un petit cercle et une pointe creuse.
 */
const VignetteDeCollaboration = ({ cle, taille = 32, choisi = false }: { cle: 'piscine' | 'flux-de-message'; taille?: number; choisi?: boolean }) => {
  const trait = choisi ? 'var(--accent, #000)' : 'var(--encre-douce, #000)';
  return (
    <svg width={taille} height={taille} viewBox="-17 -17 34 34" aria-hidden="true" className="shrink-0">
      {cle === 'piscine' ? (
        <g fill="var(--feuille, #fff)" stroke={trait} strokeWidth={1.6}>
          <rect x={-15} y={-9} width={30} height={18} rx={1.5} />
          <line x1={-9} y1={-9} x2={-9} y2={9} />
        </g>
      ) : (
        <g fill="none" stroke={trait} strokeWidth={1.6} strokeLinejoin="round">
          <line x1={-9} y1={0} x2={8} y2={0} strokeDasharray="3.5 2.5" />
          <circle cx={-11.5} cy={0} r={2.6} fill="var(--feuille, #fff)" />
          <path d="M 8 -4.5 L 15 0 L 8 4.5 z" fill="var(--feuille, #fff)" />
        </g>
      )}
    </svg>
  );
};

/**
 * Un document, l'objet de données de BPMN : une feuille au coin plié, centrée sur l'origine. Le même dessin sert au
 * schéma, à la légende et au récit.
 */
export const Feuille = ({ l, h, choisi = false }: { l: number; h: number; choisi?: boolean }) => {
  const pli = Math.min(l, h) * 0.7;
  const trait = choisi ? 'var(--accent, #000)' : 'var(--sym-trait, #000)';
  return (
    <g stroke={trait} strokeWidth={1.3} strokeLinejoin="round" fill={choisi ? 'var(--accent-doux, #fff)' : 'var(--feuille, #fff)'}>
      <path d={`M ${-l} ${-h} L ${l - pli} ${-h} L ${l} ${-h + pli} L ${l} ${h} L ${-l} ${h} Z`} />
      <path d={`M ${l - pli} ${-h} L ${l - pli} ${-h + pli} L ${l} ${-h + pli}`} fill="none" />
    </g>
  );
};

/** La vignette d'un document : la feuille, et la pointe des pointillés vers l'activité qui la lit. */
export const VignetteDeDocument = ({ taille = 32, choisi = false }: { taille?: number; choisi?: boolean }) => (
  <svg width={taille} height={taille} viewBox="-17 -17 34 34" aria-hidden="true" className="shrink-0">
    <g transform="translate(0 -1)">
      <Feuille l={9} h={12} choisi={choisi} />
    </g>
  </svg>
);

/** Le crochet ouvert d'une annotation, de `h` de haut, son coin en haut à gauche à l'origine. */
export const Crochet = ({ h, choisi = false }: { h: number; choisi?: boolean }) => (
  <path d={`M 10 0 L 0 0 L 0 ${h} L 10 ${h}`} fill="none" stroke={choisi ? 'var(--accent, #000)' : 'var(--sym-trait, #000)'} strokeWidth={1.4} strokeLinejoin="round" />
);

/** La vignette d'une note : le crochet, et deux lignes de texte esquissées. */
export const VignetteDeNote = ({ taille = 32, choisi = false }: { taille?: number; choisi?: boolean }) => (
  <svg width={taille} height={taille} viewBox="-17 -17 34 34" aria-hidden="true" className="shrink-0">
    <g transform="translate(-10 -11)">
      <Crochet h={22} choisi={choisi} />
      <path d="M 5 7 L 21 7 M 5 15 L 16 15" stroke="var(--encre-douce, #000)" strokeWidth={1.6} strokeLinecap="round" />
    </g>
  </svg>
);

/** La vignette d'une entrée de légende : un symbole, le rectangle qui porte un marqueur, ou une piscine, un flux de message. */
export const VignetteDeCle = ({ cle, taille, choisi }: { cle: CleDeLegende; taille?: number; choisi?: boolean }) =>
  cle === 'document' ? (
    <VignetteDeDocument {...(taille ? { taille } : {})} {...(choisi ? { choisi } : {})} />
  ) : cle === 'annotation' ? (
    <VignetteDeNote {...(taille ? { taille } : {})} {...(choisi ? { choisi } : {})} />
  ) : cle === 'piscine' || cle === 'flux-de-message' ? (
    <VignetteDeCollaboration cle={cle} {...(taille ? { taille } : {})} {...(choisi ? { choisi } : {})} />
  ) : cle === 'repetition-en-meme-temps' || cle === 'repetition-a-la-suite' ? (
    <Vignette genre="activite" repetition={cle === 'repetition-a-la-suite' ? 'a-la-suite' : 'en-meme-temps'} {...(taille ? { taille } : {})} {...(choisi ? { choisi } : {})} />
  ) : (
    <Vignette genre={cle} {...(taille ? { taille } : {})} {...(choisi ? { choisi } : {})} />
  );
