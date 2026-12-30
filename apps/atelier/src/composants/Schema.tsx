import { bordsSerres, couper, estUneBoiteMarquee, estUnMoment, ligneDuLibelle, ouvreUnCadre, placeDeLaQuestion, placeDuLibelleDuBord, PONT, pontsDe, SIGNES_DU_MESSAGE, lire, texteDansLaBoite, type Disposition, type GrapheDeFlux, type Noeud, type Point, type Pont } from '@atelier/projections';
import { Fragment, useMemo, type ReactNode } from 'react';
import { useTextes } from '../textes/langue';
import { Barres, Crochet, Cylindre, Feuille, Symbole } from './Symbole';
import { teinteDe, type Teintes } from './teintes';

interface Props {
  readonly graphe: GrapheDeFlux;
  readonly disposition: Disposition;
  readonly choisi: string | null;
  readonly surChoix: (noeudId: string | null) => void;
  /** Nom du processus appelé, par identifiant de nœud d'appel. */
  readonly nomsAppeles: ReadonlyMap<string, string>;
  /** Les nœuds que la légende désigne : entourés, sans être choisis. */
  readonly designes?: ReadonlySet<string>;
  /** Pendant un déroulement : les jetons posés sur chaque flèche, par identifiant d'arc. */
  readonly jetons?: Readonly<Record<string, number>>;
  /** La couleur de chaque acteur, la même que dans le récit. */
  readonly teintes?: Teintes;
  /** L'acteur survolé dans le récit : son couloir s'éclaire de sa couleur. */
  readonly acteurMontre?: string | null;
  /** Ce qu'une page bâtie sur l'atelier pose au coin du symbole d'une étape, en haut à droite. */
  readonly auCoin?: (etape: string) => ReactNode;
  /** Pour une image, qui ne défile pas : les noms des acteurs sont écrits dans le même dessin que leurs bandes. */
  readonly nomsDansLesBandes?: boolean;
}

/** Où dessiner le jeton d'une flèche : juste avant sa pointe, devant le symbole qu'il attend. */
const placeDuJeton = (points: readonly Point[]): Point => {
  const q = points.at(-1) ?? [0, 0];
  const p = points.at(-2) ?? q;
  const longueur = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const recul = Math.min(18, longueur / 2);
  return [q[0] - ((q[0] - p[0]) / longueur) * recul, q[1] - ((q[1] - p[1]) / longueur) * recul];
};

/** Un nom écrit sur une seule ligne, rogné d'une ellipse s'il dépasse : le nom entier se lit dans l'explication. */
const rogner = (texte: string, signes: number): string => {
  const net = texte.trim().replace(/\s+/g, ' ');
  return net.length <= signes ? net : `${net.slice(0, Math.max(1, signes - 1)).trimEnd()}…`;
};

/** Un trait droit jusqu'à `fin`, qui passe par-dessus les flèches qu'il croise. Un pont monte toujours, quel que soit le sens. */
const droitAvecPonts = (debut: Point, fin: Point, ponts: readonly Pont[]): string => {
  const versLaDroite = fin[0] > debut[0];
  const siens = debut[1] === fin[1] ? ponts.filter((p) => p.y === fin[1] && p.de > Math.min(debut[0], fin[0]) && p.a < Math.max(debut[0], fin[0])) : [];
  const { portee, hauteur } = PONT;
  const arc = (x: number, y: number): string => ` A${portee},${hauteur} 0 0 ${versLaDroite ? 1 : 0} ${x},${y}`;
  const passages = [...siens]
    .sort((a, b) => (versLaDroite ? a.de - b.de : b.de - a.de))
    .map(({ y, de, a }) => {
      const [entree, sortie, pas] = versLaDroite ? [de, a, portee] : [a, de, -portee];
      return ` L${entree},${y}${arc(entree + pas, y - hauteur)} L${sortie - pas},${y - hauteur}${arc(sortie, y)}`;
    });
  return `${passages.join('')} L${fin[0]},${fin[1]}`;
};

/** Un tracé à angles droits, coins adoucis. */
const tracer = (points: readonly Point[], rayon = 9, ponts: readonly Pont[] = []): string => {
  const [premier, ...suite] = points;
  if (!premier) return '';
  let d = `M${premier[0]},${premier[1]}`;
  let ici: Point = premier;
  suite.forEach((p, i) => {
    const apres = suite[i + 1];
    const avant = i === 0 ? premier : (suite[i - 1] as Point);
    if (!apres) {
      d += droitAvecPonts(ici, p, ponts);
      return;
    }
    const r = Math.min(rayon, Math.hypot(p[0] - avant[0], p[1] - avant[1]) / 2, Math.hypot(apres[0] - p[0], apres[1] - p[1]) / 2);
    const vers = (a: Point, b: Point): Point => {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [a[0] + ((b[0] - a[0]) / n) * r, a[1] + ((b[1] - a[1]) / n) * r];
    };
    const [entree, sortie] = [vers(p, avant), vers(p, apres)];
    d += `${droitAvecPonts(ici, entree, ponts)} Q${p[0]},${p[1]} ${sortie[0]},${sortie[1]}`;
    ici = sortie;
  });
  return d;
};

const Lignes = ({ lignes, x, y, pas = 15, ...reste }: { lignes: string[]; x: number; y: number; pas?: number } & React.SVGProps<SVGTextElement>) => (
  <text x={x} y={y} textAnchor="middle" {...reste}>
    {lignes.map((ligne, i) => (
      <tspan key={i} x={x} dy={i === 0 ? 0 : pas}>
        {/* Une espace entre deux lignes : lu d'une traite, « bon de » et « commande » ne se collent pas. */}
        {ligne.endsWith('…') ? (
          <>
            {ligne.slice(0, -1)}
            <tspan aria-hidden="true">…</tspan>
          </>
        ) : (
          ligne
        )}
        {i < lignes.length - 1 ? ' ' : null}
      </tspan>
    ))}
  </text>
);

const BANDE = 104;

/** Un nom coupé finit par « … » : la souris le lit alors en entier, dans l'infobulle de sa bande. */
const estTronque = (lignes: readonly string[]): boolean => lignes.at(-1)?.endsWith('…') ?? false;

/** Une bande de la colonne de gauche : le couloir d'un acteur, ou la piscine d'un partenaire. */
interface Bande {
  readonly cle: string;
  readonly nom: string;
  readonly y: number;
  readonly hauteur: number;
  readonly lignes: string[];
  /** Le couloir d'un acteur nommé porte sa pastille de couleur. */
  readonly teinte: string | null;
  readonly montre: boolean;
  readonly partenaire: boolean;
}

const bandesDe = (disposition: Disposition, teintes: Teintes, acteurMontre: string | null, aPreciser: string): Bande[] => [
  ...disposition.couloirs.map(({ acteur, y, hauteur }, i) => ({
    cle: acteur || `sans-${i}`,
    nom: acteur || aPreciser,
    y,
    hauteur,
    lignes: couper(acteur || aPreciser, 13, 3),
    teinte: acteur ? teinteDe(teintes, acteur) : null,
    montre: acteurMontre !== null && acteur.trim() === acteurMontre,
    partenaire: false,
  })),
  ...disposition.piscines.map(({ partenaire, y, hauteur }) => ({ cle: `piscine-${partenaire}`, nom: partenaire, y, hauteur, lignes: couper(partenaire, 13, 2), teinte: null, montre: false, partenaire: true })),
];

/** Le nom d'une bande, centré sur `milieu`, avec sa pastille ou sa mention. */
const NomDeLaBande = ({ bande, milieu }: { bande: Bande; milieu: number }) => {
  const t = useTextes();
  const { lignes, teinte, partenaire } = bande;
  const x = 12 + BANDE / 2;
  const haut = milieu - (lignes.length - 1) * 7.5 + (partenaire ? -2 : 4);
  const nomme = partenaire || teinte !== null;
  return (
    <>
      {teinte && <circle cx={x} cy={haut - 21} r={4} fill={teinte} stroke={`color-mix(in srgb, ${teinte} 22%, transparent)`} strokeWidth={5} paintOrder="stroke" />}
      <Lignes lignes={lignes} x={x} y={haut} fontSize={12.5} fontWeight={600} fontStyle={nomme ? 'normal' : 'italic'} fill={nomme ? 'var(--encre, #000)' : 'var(--encre-douce, #000)'} />
      {partenaire && (
        <text x={x} y={haut + (lignes.length - 1) * 15 + 15} textAnchor="middle" fontSize={10.5} fill="var(--encre-douce, #000)">
          {t.schema.horsDuProcessus}
        </text>
      )}
    </>
  );
};

/**
 * Les bandes des acteurs, dans une colonne qui reste visible quand on fait défiler le schéma vers la droite.
 * Collée au bord intérieur de la zone, pas à son bord : l'ombre pleine, couleur du fond, masque la marge
 * de gauche, sans quoi le schéma défilerait visiblement dans cette fente.
 */
const Acteurs = ({ bandes, hauteur, avecNoms }: { bandes: readonly Bande[]; hauteur: number; avecNoms: boolean }) => (
  <svg width={12 + BANDE} height={hauteur} aria-hidden="true" className="pointer-events-none sticky left-0 z-10 shadow-[calc(-24px/var(--zoom,1))_0_0_0_var(--fond)] [grid-area:1/1]">
    <rect x={0} y={0} width={12} height={hauteur} fill="var(--fond, #fff)" />
    {bandes.map((bande) => {
      const tronque = estTronque(bande.lignes);
      return (
        <g key={bande.cle} data-bande={bande.nom} className={tronque ? 'pointer-events-auto' : undefined}>
          {tronque && <title>{bande.nom}</title>}
          <rect
            x={12}
            y={bande.y}
            width={BANDE}
            height={bande.hauteur}
            fill={bande.montre && bande.teinte ? `color-mix(in srgb, ${bande.teinte} 16%, var(--bande, #fff))` : 'var(--bande, #fff)'}
            stroke={bande.partenaire ? 'var(--encre-douce, #000)' : 'var(--trait, #000)'}
            strokeWidth={bande.partenaire ? 1.25 : undefined}
            style={{ transition: 'fill 180ms ease' }}
          />
          {avecNoms && <NomDeLaBande bande={bande} milieu={bande.y + bande.hauteur / 2} />}
        </g>
      );
    })}
  </svg>
);

/** La place laissée au-dessus et au-dessous des lignes d'un nom : la pastille tient dans celle du haut. */
const MARGE_DU_NOM = 26;

/**
 * Les noms des bandes : au milieu de la leur, et, quand elle dépasse du cadre, au plus près de ce milieu dans la part
 * qu'on en voit. Le navigateur s'en charge seul (`sticky`), sans suivre le défilement : le nom ne tremble pas.
 */
const NomsDesBandes = ({ bandes }: { bandes: readonly Bande[] }) => (
  <div aria-hidden="true" className="pointer-events-none sticky left-0 z-10 [grid-area:1/1]" style={{ width: 12 + BANDE }}>
    {bandes.map((bande) => {
      const hauteur = bande.lignes.length * 15 + 2 * MARGE_DU_NOM;
      return (
        <div key={bande.cle} className="absolute inset-x-0 flex items-center" style={{ top: bande.y, height: bande.hauteur }}>
          <svg data-nom-de-bande={bande.nom} width={12 + BANDE} height={hauteur} className="sticky top-0 bottom-0 shrink-0">
            <NomDeLaBande bande={bande} milieu={hauteur / 2} />
          </svg>
        </div>
      );
    })}
  </div>
);

export const Schema = ({ graphe, disposition, choisi, surChoix, nomsAppeles, designes, jetons, teintes = new Map(), acteurMontre = null, auCoin, nomsDansLesBandes = false }: Props) => {
  const t = useTextes();
  const bandes = bandesDe(disposition, teintes, acteurMontre, t.schema.acteurAPreciser);
  const places = new Map(disposition.noeuds.map((n) => [n.id, n]));
  const arcs = new Map(graphe.arcs.map((a) => [a.id, a]));
  const ponts = useMemo(() => pontsDe(disposition), [disposition]);
  const titre = (noeud: Noeud): string =>
    noeud.genre === 'appel' ? (nomsAppeles.get(noeud.id) ?? t.schema.aChoisir) : noeud.libelle;

  return (
    <div className="grid w-max">
    <Acteurs bandes={bandes} hauteur={disposition.hauteur} avecNoms={nomsDansLesBandes} />
    {!nomsDansLesBandes && <NomsDesBandes bandes={bandes} />}
    <svg
      width={disposition.largeur}
      height={disposition.hauteur}
      viewBox={`0 0 ${disposition.largeur} ${disposition.hauteur}`}
      role="group"
      aria-label={t.schema.zone}
      className="block select-none [grid-area:1/1]"
      onClick={() => surChoix(null)}
    >
      <defs>
        <marker id="pointe" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,1 L9,5 L0,9 z" fill="var(--encre-douce, #000)" />
        </marker>
        {/* Le flux de message de la notation : un petit cercle à son départ, une pointe creuse à son arrivée. */}
        <marker id="depart-du-message" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8">
          <circle cx={5} cy={5} r={3.5} fill="var(--feuille, #fff)" stroke="var(--encre-douce, #000)" strokeWidth={1.4} />
        </marker>
        <marker id="pointe-du-message" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto">
          <path d="M1,1.5 L9,5 L1,8.5 z" fill="var(--feuille, #fff)" stroke="var(--encre-douce, #000)" strokeWidth={1.3} strokeLinejoin="round" />
        </marker>
        {/* L'association de données de la notation : des pointillés fins, une pointe ouverte à son arrivée. */}
        <marker id="pointe-du-document" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
          <path d="M1,1.5 L9,5 L1,8.5" fill="none" stroke="var(--encre-douce, #000)" strokeWidth={1.4} strokeLinejoin="round" />
        </marker>
      </defs>

      {disposition.couloirs.map((couloir, i) => (
        <rect
          key={couloir.acteur || `sans-${i}`}
          x={12}
          y={couloir.y}
          width={disposition.largeur - 24}
          height={couloir.hauteur}
          fill={
            acteurMontre !== null && couloir.acteur.trim() === acteurMontre
              ? `color-mix(in srgb, ${teinteDe(teintes, couloir.acteur)} 9%, var(--feuille, #fff))`
              : i % 2
                ? 'var(--fond, #fff)'
                : 'var(--feuille, #fff)'
          }
          stroke="var(--trait, #000)"
          style={{ transition: 'fill 180ms ease' }}
        />
      ))}

      {disposition.piscines.map((piscine) => (
        <rect
          key={`piscine-${piscine.partenaire}`}
          data-piscine={piscine.partenaire}
          role="img"
          aria-label={t.schema.piscine(piscine.partenaire)}
          x={12}
          y={piscine.y}
          width={disposition.largeur - 24}
          height={piscine.hauteur}
          fill="var(--feuille, #fff)"
          stroke="var(--encre-douce, #000)"
          strokeWidth={1.25}
        />
      ))}

      {/*
        Le cadre d'un sous-processus déplié : ses étapes dedans, son nom en haut à gauche. Il est dessiné sous elles,
        donc avant elles dans la page : le clic sur son bord, son titre ou son fond le choisit. Pour le clavier et la
        lecture, un arrêt à sa taille, posé plus loin dans la page, le porte à sa place dans le fil : juste avant son
        cercle de début.
      */}
      {disposition.cadres.map((cadre) => {
        const sp = graphe.sousProcessus.find((s) => s.id === cadre.id);
        const nom = sp?.libelle.trim() ?? '';
        const debut = graphe.noeuds.find((n) => ouvreUnCadre(n.genre) && n.dans === cadre.id);
        if (!debut) return null;
        const estChoisi = choisi === debut.id;
        return (
          <g
            key={`cadre-${cadre.id}`}
            data-cadre={cadre.id}
            aria-hidden="true"
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              surChoix(debut.id);
            }}
          >
            <rect
              x={cadre.x}
              y={cadre.y}
              width={cadre.largeur}
              height={cadre.hauteur}
              rx={14}
              fill="var(--feuille, #fff)"
              fillOpacity={0.7}
              stroke={estChoisi ? 'var(--accent, #000)' : 'var(--encre-douce, #000)'}
              strokeWidth={estChoisi ? 2 : sp?.aToutMoment ? 1.6 : 1.2}
              // Les pointillés de la notation : ce cadre n'est dans aucune suite, il s'ouvre quand son événement arrive.
              {...(sp?.aToutMoment ? { strokeDasharray: '0.1 4', strokeLinecap: 'round' as const } : {})}
            />
            <text x={cadre.x + 12} y={cadre.y + 17} fontSize={11.5} fontWeight={600} fill="var(--encre, #000)">
              {couper(sp?.aToutMoment ? t.schema.aToutMoment(nom || t.schema.aDecrire) : nom || t.schema.aDecrire, Math.max(8, Math.floor((cadre.largeur - 24) / 6.5)), 1)[0]}
            </text>
            {sp?.repetition && cadre.barres && (
              <Barres mode={sp.repetition.mode} x={cadre.barres[0]} y={cadre.barres[1]} c={5} trait={estChoisi ? 'var(--accent, #000)' : 'var(--sym-trait, #000)'} />
            )}
          </g>
        );
      })}

      {disposition.arcs.map((trace) => (
        <path key={trace.id} d={tracer(trace.points, 9, ponts.get(trace.id))} fill="none" stroke="var(--encre-douce, #000)" strokeWidth={1.5} markerEnd="url(#pointe)" />
      ))}
      {/* Le flux par défaut : un petit trait en travers de la flèche. Décoratif ici, la lecture du losange le dit. */}
      {disposition.arcs.map(
        ({ id, barre }) =>
          barre && (
            <path key={`defaut-${id}`} data-par-defaut={id} aria-hidden="true" d={`M ${barre[0].join(' ')} L ${barre[1].join(' ')}`} fill="none" stroke="var(--encre, #000)" strokeWidth={1.8} strokeLinecap="round" />
          ),
      )}
      {disposition.flux.map((flux) => (
        <path
          key={flux.id}
          data-flux={flux.noeud}
          d={tracer(flux.points, 6, ponts.get(flux.id))}
          fill="none"
          stroke="var(--encre-douce, #000)"
          strokeWidth={1.3}
          strokeDasharray="6 4"
          markerStart="url(#depart-du-message)"
          markerEnd="url(#pointe-du-message)"
        />
      ))}
      {/* Les documents et les bases : décoratifs ici, la lecture de leur activité les dit en entier. */}
      {disposition.documents.map((place) => {
        const doc = graphe.documents.find((d) => d.id === place.id);
        const nom = doc?.nom.trim() ?? '';
        const base = doc?.nature === 'base';
        const choisie = doc !== undefined && choisi === doc.activite;
        return (
          <g key={place.id} data-document={place.id} aria-hidden="true">
            <path d={tracer(place.association)} fill="none" stroke="var(--encre-douce, #000)" strokeWidth={1.3} strokeDasharray="2 3" markerEnd="url(#pointe-du-document)" />
            <g transform={`translate(${place.x} ${place.y})`}>
              {base ? <Cylindre l={place.demiLargeur} h={place.demiHauteur} choisi={choisie} /> : <Feuille l={place.demiLargeur} h={place.demiHauteur} choisi={choisie} />}
            </g>
            {place.largeurDuNom >= 24 && (
              <text x={place.x + place.demiLargeur + 4} y={place.y + 4} fontSize={10.5} fill={nom ? 'var(--encre, #000)' : 'var(--encre-douce, #000)'} fontStyle={nom ? undefined : 'italic'}>
                {rogner(nom || (base ? t.schema.baseANommer : t.schema.documentANommer), Math.floor(place.largeurDuNom / 5.6))}
              </text>
            )}
          </g>
        );
      })}
      {/* Les notes : décoratives ici aussi, la lecture de leur étape les dit en entier. */}
      {disposition.notes.map((note) => {
        const choisie = choisi === note.cible || choisi === `${note.cible}:debut`;
        let y = note.y + 7 + 10;
        const lignes = note.paragraphes.flatMap((paragraphe, k) => {
          const depart = y + (k > 0 ? 5 : 0);
          const vide = paragraphe.length === 0;
          const sortie = (vide ? [t.schema.noteVide] : paragraphe).map((ligne, i) => ({ ligne, y: depart + i * 14, vide, cle: `${k}-${i}` }));
          y = depart + Math.max(1, paragraphe.length) * 14;
          return sortie;
        });
        return (
          <g key={note.id} data-note={note.id} aria-hidden="true">
            <path d={`M ${note.association.map(([px, py]) => `${px} ${py}`).join(' L ')}`} fill="none" stroke="var(--encre-douce, #000)" strokeWidth={1.3} strokeDasharray="2 3" />
            <rect x={note.x} y={note.y} width={note.largeur} height={note.hauteur} fill="var(--feuille, #fff)" fillOpacity={0.85} />
            <g transform={`translate(${note.x} ${note.y})`}>
              <Crochet h={note.hauteur} choisi={choisie} />
            </g>
            {lignes.map(({ ligne, y: ly, vide, cle }) => (
              <text key={cle} x={note.x + 8} y={ly} fontSize={11} fill={vide ? 'var(--encre-douce, #000)' : 'var(--encre, #000)'} fontStyle={vide ? 'italic' : undefined}>
                {ligne}
              </text>
            ))}
          </g>
        );
      })}
      {disposition.arcs.map((trace) => {
        const libelle = arcs.get(trace.id)?.libelle.trim();
        return libelle ? (
          <text
            key={trace.id}
            x={trace.ancre[0]}
            y={trace.ancre[1]}
            textAnchor={trace.avant ? 'end' : undefined}
            fontSize={11.5}
            fontWeight={600}
            fill="var(--accent, #000)"
            stroke="var(--feuille, #fff)"
            strokeWidth={4}
            paintOrder="stroke"
          >
            {ligneDuLibelle(libelle, trace.signes)}
          </text>
        ) : null;
      })}

      {graphe.noeuds.map((noeud) => {
        const place = places.get(noeud.id);
        if (!place) return null;
        const estChoisi = choisi === noeud.id;
        const estDesigne = !estChoisi && (designes?.has(noeud.id) ?? false);
        const lecture = lire(noeud, graphe, nomsAppeles.get(noeud.id) ?? null, t.langue === 'en' ? 'en' : 'fr');
        // La marque d'une tâche (personnage, main, engrenage, table) occupe le coin gauche : le texte se resserre et se décale à droite.
        const marque = estUneBoiteMarquee(noeud.genre);
        const dansLaBoite = noeud.genre === 'activite' || marque || noeud.genre === 'appel' || noeud.genre === 'sous-processus';
        // Le début et la fin d'un sous-processus déplié sont muets : son nom est écrit sur le cadre.
        const muet = ouvreUnCadre(noeud.genre) || noeud.genre === 'fin-du-sous-processus';
        // La question d'une décision se pose du côté où aucun chemin ne part, ou à côté de celui qui descend.
        const question = noeud.genre === 'aiguillage' || noeud.genre === 'ouverture-inclusive' || noeud.genre === 'controle-reprise';
        const texte = titre(noeud);
        const laQuestion = question ? placeDeLaQuestion(graphe, noeud.id, texte, place, disposition.arcs) : undefined;
        // Cinq événements sur le bord d'un sous-processus replié : son « + » passe au-dessus d'eux, et son nom se serre.
        const serre = bordsSerres(graphe, noeud);
        const avecPlus = noeud.genre === 'appel' || noeud.genre === 'sous-processus';
        // Le nom d'un imprévu s'écrit sous le bord de l'activité, contre la verticale de son chemin de secours.
        const bord = noeud.accroche !== undefined;
        const surLeBord = bord ? placeDuLibelleDuBord(graphe, noeud, place, disposition) : undefined;
        const aGauche = surLeBord?.aGauche ?? false;
        // Une enveloppe reliée à un partenaire écrit son nom à droite : le flux de message descend sous elle.
        const relie = noeud.partenaire !== undefined && disposition.flux.some((f) => f.noeud === noeud.id);
        const cadre = ouvreUnCadre(noeud.genre) ? disposition.cadres.find((c) => c.id === noeud.dans) : undefined;
        const nomDuCadre = cadre ? graphe.sousProcessus.find((sp) => sp.id === cadre.id)?.libelle.trim() || t.schema.aDecrire : '';
        const lignes = muet ? [] : dansLaBoite ? texteDansLaBoite(graphe, noeud, texte).lignes : surLeBord && noeud.libelle.trim() ? surLeBord.lignes : bord ? couper(texte, 12, 3) : relie ? couper(texte, SIGNES_DU_MESSAGE, 3) : laQuestion ? laQuestion.lignes : couper(texte, 20, 2);
        const lAppui = {
          role: 'button',
          tabIndex: 0,
          'aria-pressed': estChoisi,
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            surChoix(noeud.id);
          },
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              surChoix(noeud.id);
            }
          },
        } as const;
        return (
          <Fragment key={noeud.id}>
          {cadre && (
            // Le sous-processus entier, au clavier : son halo épouse le cadre, sans le couvrir ni prendre le clic.
            <g
              data-arret-du-cadre={cadre.id}
              {...lAppui}
              aria-label={`${lecture.symbole}. ${lecture.ici}`}
              className="pointer-events-none outline-none [&:focus-visible>.halo]:opacity-100 [&:focus-visible>.halo]:transition-none"
              onFocus={(e) => e.currentTarget.querySelector('.titre-du-cadre')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })}
            >
              <rect
                className="halo transition-opacity duration-150"
                opacity={0}
                x={cadre.x - 5}
                y={cadre.y - 5}
                width={cadre.largeur + 10}
                height={cadre.hauteur + 10}
                rx={18}
                fill="none"
                stroke="var(--accent, #000)"
                strokeWidth={2.5}
              />
              <rect className="titre-du-cadre" x={cadre.x} y={cadre.y} width={Math.min(cadre.largeur, 240)} height={Math.min(cadre.hauteur, 60)} fill="none" />
            </g>
          )}
          <g
            data-noeud={noeud.id}
            transform={`translate(${place.x} ${place.y})`}
            {...lAppui}
            aria-label={cadre ? (estUnMoment(noeud.genre) ? t.schema.debutDuMoment : t.schema.debutDuCadre)(nomDuCadre) : `${lecture.symbole}. ${lecture.ici}`}
            className="cursor-pointer outline-none [&:focus-visible>.halo]:opacity-100 [&:focus-visible>.halo]:transition-none [&:focus-visible>.halo]:[stroke-width:2.5] [&:hover>.halo]:opacity-60"
            onFocus={(e) => {
              // Chromium ne fait défiler qu'à moitié un groupe SVG qui prend le focus : on ramène tout le symbole,
              // halo compris, dans la vue, pour qu'il ne reste pas à demi caché au bord du schéma (WCAG 2.4.11).
              e.currentTarget.querySelector('.halo')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
            }}
          >
            <rect
              className={`halo transition-opacity duration-150 ${estDesigne ? 'designe' : ''}`}
              opacity={estChoisi || estDesigne ? 1 : 0}
              x={-place.demiLargeur - 7}
              y={-place.demiHauteur - 7}
              width={2 * place.demiLargeur + 14}
              height={2 * place.demiHauteur + 14}
              rx={dansLaBoite ? 16 : place.demiHauteur + 7}
              fill="var(--accent-doux, #fff)"
              stroke="var(--accent, #000)"
              strokeWidth={1}
              strokeDasharray={estChoisi ? undefined : '3 3'}
            />
            <Symbole genre={noeud.genre} l={place.demiLargeur} h={place.demiHauteur} choisi={estChoisi} repetition={noeud.repetition?.mode} releve={serre ? 13 : 0} />
            {dansLaBoite ? (
              <Lignes
                lignes={lignes.length ? lignes : [t.schema.aDecrire]}
                x={marque ? 9 : 0}
                // Trois lignes au-dessus d'un « + » se serrent un peu, pour ne pas le toucher.
                y={serre || (avecPlus && lignes.length > 2) ? (lignes.length > 1 ? -19 : -13) : -(Math.max(1, lignes.length) - 1) * 7.5 + 4 - (noeud.repetition ? 7 : avecPlus ? 5 : 0)}
                pas={serre || (avecPlus && lignes.length > 2) ? 13 : 15}
                fontSize={12.5}
                fill={lignes.length ? 'var(--encre, #000)' : 'var(--encre-douce, #000)'}
                fontStyle={lignes.length ? 'normal' : 'italic'}
              />
            ) : bord || relie ? (
              <Lignes
                lignes={lignes}
                x={surLeBord?.dx ?? 8}
                y={surLeBord?.dy ?? place.demiHauteur + 13}
                pas={13}
                textAnchor={aGauche ? 'end' : 'start'}
                fontSize={11}
                fill="var(--encre, #000)"
                stroke="var(--feuille, #fff)"
                strokeWidth={4}
                paintOrder="stroke"
              />
            ) : (
              <Lignes
                lignes={lignes}
                x={laQuestion?.dx ?? 0}
                y={laQuestion?.dy ?? place.demiHauteur + 17}
                pas={laQuestion?.pas ?? 14}
                {...(laQuestion?.aCote ? { textAnchor: 'start' as const } : {})}
                fontSize={11.5}
                fill="var(--encre, #000)"
                stroke="var(--feuille, #fff)"
                strokeWidth={4}
                paintOrder="stroke"
              />
            )}
          </g>
          </Fragment>
        );
      })}
      {auCoin &&
        graphe.noeuds.map((noeud) => {
          const { origine } = noeud;
          const place = places.get(noeud.id);
          // Une étape a un seul symbole à son nom ; un sous-processus déplié est montré par son cadre.
          const cadre = ouvreUnCadre(noeud.genre) ? disposition.cadres.find((c) => c.id === noeud.dans) : undefined;
          if (!place || origine.sorte !== 'etape' || (!cadre && noeud.id !== origine.etapeId)) return null;
          const [x, y] = cadre ? [cadre.x + cadre.largeur, cadre.y] : [place.x + place.demiLargeur, place.y - place.demiHauteur];
          return (
            <g key={`coin-${noeud.id}`} data-coin={origine.etapeId} className="pointer-events-none" transform={`translate(${x} ${y})`}>
              {auCoin(origine.etapeId)}
            </g>
          );
        })}
      {jetons &&
        disposition.arcs.map((trace) => {
          const n = jetons[trace.id] ?? 0;
          if (n <= 0) return null;
          const [x, y] = placeDuJeton(trace.points);
          return (
            <g key={`jeton-${trace.id}`} className="jeton pointer-events-none" data-jeton={trace.id}>
              <circle cx={x} cy={y} r={7.5} fill="var(--accent, #000)" stroke="var(--feuille, #fff)" strokeWidth={2.5} />
              {n > 1 && (
                <text x={x} y={y + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--feuille, #fff)">
                  {n}
                </text>
              )}
            </g>
          );
        })}
    </svg>
    </div>
  );
};
