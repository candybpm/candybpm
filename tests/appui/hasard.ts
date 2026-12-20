/** Récits tirés au hasard pour les tests par propriétés. */
import fc from 'fast-check';
import { avecCheminsChanges, creerATOutMoment, parcourir, reecrire, reformulerChemin, verifierBonneFormation, type ATOutMoment, type CheminDeDecision, type Etape, type GenerateurId, type Id, type Imprevu, type ModeDeRepetition, type NatureDAttente, type Processus } from '@atelier/domaine';
import { compteur, processusAvec } from './recits';

/** Forme d'un récit sans identifiants : ils sont posés ensuite, de façon déterministe. */
type Forme =
  | { t: 'activite' }
  | { t: 'echange'; executant: 'envoi' | 'reception' }
  | { t: 'repetee'; mode: 'a-la-suite' | 'en-meme-temps' }
  | { t: 'documentee'; documents: { sens: 'lu' | 'produit'; nom: string; base: boolean }[] }
  | { t: 'imprevue'; executant: 'personne' | 'envoi' | 'reception'; imprevus: { nature: 'delai' | 'echec' | 'relance' | 'message' | 'condition'; etapes: Forme[]; fin: boolean; variante: 0 | 1 | 2 }[] }
  | { t: 'attente' }
  | { t: 'envoi' }
  | { t: 'jalon' }
  | { t: 'escalade' }
  | { t: 'appel'; repete?: true | undefined; echec?: { etapes: Forme[]; fin: boolean } | null; delai?: { etapes: Forme[]; fin: boolean } | null; relance?: Forme[] | null; message?: { etapes: Forme[]; fin: boolean; aCote: boolean; relie: boolean } | null }
  | { t: 'decision'; chemins: { etapes: Forme[]; fin: boolean }[]; defaut: number }
  | { t: 'course'; chemins: { nature: NatureDAttente; etapes: Forme[]; fin: boolean }[] }
  | { t: 'parallele'; chemins: Forme[][] }
  | { t: 'inclusive'; chemins: Forme[][]; defaut: number }
  | { t: 'reprise'; corps: Forme[]; correction: Forme[] }
  | { t: 'sous-processus'; replie: boolean; repete: 'en-meme-temps' | 'a-la-suite' | null; etapes: Forme[]; escalade: Forme[] | null; echec: { etapes: Forme[]; fin: boolean } | null; relance: Forme[] | null; delai: { etapes: Forme[]; fin: boolean } | null; message: { etapes: Forme[]; fin: boolean; variante: 0 | 1 | 2 } | null; condition: { etapes: Forme[]; fin: boolean; aCote: boolean } | null };

/** Le rang du chemin par défaut, celui qu'on suit quand aucun autre ne convient ; au-delà du dernier, il n'y en a pas. */
const defaut = fc.nat({ max: 5 });
const parDefaut = (oui: boolean): { parDefaut?: true } => (oui ? { parDefaut: true } : {});

const formes = fc.letrec<{ etape: Forme; suite: Forme[] }>((lien) => ({
  suite: fc.array(lien('etape'), { maxLength: 3 }),
  etape: fc.oneof(
    { maxDepth: 3, withCrossShrink: true },
    fc.constantFrom<Forme>({ t: 'activite' }, { t: 'echange', executant: 'envoi' }, { t: 'echange', executant: 'reception' }, { t: 'attente' }, { t: 'envoi' }, { t: 'jalon' }, { t: 'escalade' }, { t: 'appel' }, { t: 'appel', repete: true }, { t: 'repetee', mode: 'en-meme-temps' }, { t: 'repetee', mode: 'a-la-suite' }),
    fc.record({
      t: fc.constant('decision' as const),
      chemins: fc.array(fc.record({ etapes: lien('suite'), fin: fc.boolean() }), { minLength: 1, maxLength: 3 }),
      defaut,
    }),
    // Un appel qui échoue, tarde ou traîne, ou pendant lequel un message arrive, répété ou non.
    fc.record({ t: fc.constant('appel' as const), repete: fc.constantFrom<true | undefined>(undefined, true),
      echec: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean() }), { nil: null }),
      delai: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean() }), { nil: null }),
      relance: fc.option(lien('suite'), { nil: null }),
      message: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean(), aCote: fc.boolean(), relie: fc.boolean() }), { nil: null }),
    }),
    // Plusieurs événements attendus ; le premier arrivé choisit le chemin.
    fc.record({
      t: fc.constant('course' as const),
      chemins: fc.array(fc.record({ nature: fc.constantFrom<NatureDAttente>('echeance', 'message', 'condition'), etapes: lien('suite'), fin: fc.boolean() }), { minLength: 2, maxLength: 3 }),
    }),
    // Une activité qui lit ou laisse des documents, consulte ou met à jour des bases ; des noms qui ne diffèrent que par la casse sont un même document.
    fc.record({
      t: fc.constant('documentee' as const),
      documents: fc.array(fc.record({ sens: fc.constantFrom<'lu' | 'produit'>('lu', 'produit'), nom: fc.constantFrom('Facture', 'facture ', 'Bon de commande', ''), base: fc.boolean() }), { minLength: 1, maxLength: 3 }),
    }),
    fc.record({ t: fc.constant('parallele' as const), chemins: fc.array(lien('suite'), { minLength: 1, maxLength: 3 }) }),
    // Selon le cas, un chemin, plusieurs ou tous : la jonction n'attend que ceux qui ont été pris.
    fc.record({ t: fc.constant('inclusive' as const), chemins: fc.array(lien('suite'), { minLength: 1, maxLength: 3 }), defaut }),
    fc.record({ t: fc.constant('reprise' as const), corps: lien('suite'), correction: lien('suite') }),
    // Des étapes rangées sous un nom, chez un autre acteur que leurs voisines : le sous-processus impose le sien.
    // Son bord rattrape parfois les escalades : leur chemin, hors du cadre, a ses propres acteurs.
    // Il rattrape parfois son échec : ses chemins qui s'arrêtent le font alors échouer, et le chemin de son bord reprend
    // la suite ou s'arrête sur une issue.
    fc.record({
      t: fc.constant('sous-processus' as const),
      replie: fc.boolean(),
      repete: fc.constantFrom<'en-meme-temps' | 'a-la-suite' | null>(null, 'en-meme-temps', 'a-la-suite'),
      etapes: lien('suite'),
      escalade: fc.option(lien('suite'), { nil: null }),
      echec: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean() }), { nil: null }),
      // Le temps, pour toutes ses étapes : une relance à côté, un délai qui les arrête.
      relance: fc.option(lien('suite'), { nil: null }),
      delai: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean() }), { nil: null }),
      // Un message pendant n'importe laquelle : 0 les arrête, 1 se traite à côté, 2 les arrête sans dire qui l'envoie.
      message: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean(), variante: fc.constantFrom<0 | 1 | 2>(0, 1, 2) }), { nil: null }),
      // Une condition surveillée pendant toutes ses étapes : elle les arrête, ou se traite à côté.
      condition: fc.option(fc.record({ etapes: lien('suite'), fin: fc.boolean(), aCote: fc.boolean() }), { nil: null }),
    }),
    // Une activité qui porte un ou deux imprévus, au plus un de chaque nature.
    fc.record({
      t: fc.constant('imprevue' as const),
      // Un envoi ou une réception se fait avec quelqu'un : son flux de message contourne les événements de son bord.
      executant: fc.constantFrom<'personne' | 'envoi' | 'reception'>('personne', 'envoi', 'reception'),
      imprevus: fc.uniqueArray(
        fc.record({
          nature: fc.constantFrom<'delai' | 'echec' | 'relance' | 'message' | 'condition'>('delai', 'echec', 'relance', 'message', 'condition'),
          etapes: lien('suite'),
          fin: fc.boolean(),
          // Pour un message ou une condition : 0 l'arrête, 1 se traite à côté, 2 l'arrête sans dire qui l'envoie.
          variante: fc.constantFrom<0 | 1 | 2>(0, 1, 2),
        }),
        { minLength: 1, maxLength: 5, selector: (i) => i.nature },
      ),
    }),
  ),
}));

/**
 * Une répétition à la suite devient « tant que » une fois sur deux, selon le rang de l'étape : le marqueur tient la même
 * place, et le tirage reste celui des graines déjà éprouvées.
 */
const modeDe = (mode: 'a-la-suite' | 'en-meme-temps', id: Id): ModeDeRepetition => (mode === 'a-la-suite' && Number(/\d+$/.exec(id)?.[0]) % 2 ? 'tant-que' : mode);

/**
 * `dedans` : dans un sous-processus. Aucun chemin n'y termine le processus (en BPMN, la fin n'arrêterait que le
 * sous-processus, et la bonne formation le signale), et l'on n'y ouvre pas un second sous-processus. S'il rattrape son
 * échec (`'echec'`), un chemin qui s'arrête le fait échouer, même dans une branche menée en même temps que d'autres.
 *
 * `ensemble` : dans une branche menée en même temps que d'autres. Une fin n'y est permise que si elle arrête tout.
 * Ailleurs, certaines fins arrêtent tout aussi : le second chemin d'une décision, et la fin d'un échec.
 *
 * `'moment'` : dans ce qui peut arriver à tout moment. Comme dans un sous-processus, mais sans bord pour rattraper une escalade.
 */
const batir = (forme: Forme, gen: GenerateurId, dedans: boolean | 'echec' | 'moment' = false, ensemble = false): Etape => {
  const id = gen('e');
  const suite = (formes: readonly Forme[], dansUnEnsemble = ensemble): Etape[] => formes.map((f) => batir(f, gen, dedans, dansUnEnsemble));
  const fin = (oui: boolean, arret = false) =>
    !oui ? null : dedans === 'echec' ? { libelle: 'Pièces manquantes', echec: true as const } : dedans ? null : arret || ensemble ? { libelle: 'Arrêt', arreteTout: true as const } : { libelle: 'Arrêt' };
  switch (forme.t) {
    case 'activite':
      return { id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: 'personne' };
    case 'echange':
      return { id, type: 'activite', libelle: 'Échanger', acteur: 'A', executant: forme.executant, partenaire: 'Client' };
    case 'repetee':
      return { id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: 'personne', repetition: { quoi: 'ligne', mode: modeDe(forme.mode, id) } };
    case 'documentee':
      return { id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: 'personne', documents: forme.documents.map(({ base, ...d }) => ({ id: gen('doc'), ...d, ...(base ? { nature: 'base' as const } : {}) })) };
    case 'imprevue':
      return {
        id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: forme.executant, ...(forme.executant === 'personne' ? {} : { partenaire: 'Livreur' }),
        imprevus: forme.imprevus.map((i) => ({
          id: gen('c'), nature: i.nature, libelle: { delai: 'Trop long', echec: 'Échec', relance: 'Relance', message: 'Annulation', condition: 'Stock bas' }[i.nature], etapes: suite(i.etapes),
          fin: fin(i.fin && i.nature !== 'relance' && !((i.nature === 'message' || i.nature === 'condition') && i.variante === 1), i.nature === 'echec'),
          // Pour une relance, le même tirage dit si elle se répète : elle n'a pas d'issue à choisir.
          ...(i.fin && i.nature === 'relance' ? { repete: true as const } : {}),
          ...((i.nature === 'message' || i.nature === 'condition') && i.variante === 1 ? { sansInterrompre: true as const } : {}),
          ...(i.nature === 'message' && i.variante !== 2 ? { partenaire: 'Client' } : {}),
        })),
      };
    case 'attente':
      return { id, type: 'attente', nature: 'echeance', libelle: 'Attendre', acteur: 'A' };
    case 'envoi':
      // Un envoi part vers un partenaire : sa piscine et le flux de message entrent dans les propriétés.
      return { id, type: 'envoi', libelle: 'Prévenir', acteur: 'A', partenaire: 'Client' };
    case 'jalon':
      return { id, type: 'jalon', libelle: 'Commande validée', acteur: 'A' };
    case 'escalade':
      // On ne fait remonter un problème que d'un sous-processus : ailleurs, la bonne formation le refuserait.
      return dedans && dedans !== 'moment' ? { id, type: 'escalade', libelle: 'Faire remonter', acteur: '' } : { id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: 'personne' };
    case 'appel': {
      const imprevus: Imprevu[] = [
        ...(forme.echec ? [{ id: gen('c'), nature: 'echec' as const, libelle: 'Refus', etapes: suite(forme.echec.etapes), fin: fin(forme.echec.fin) }] : []),
        ...(forme.delai ? [{ id: gen('c'), nature: 'delai' as const, libelle: 'Trop long', etapes: suite(forme.delai.etapes), fin: fin(forme.delai.fin) }] : []),
        ...(forme.relance ? [{ id: gen('c'), nature: 'relance' as const, libelle: 'Relance', etapes: suite(forme.relance), fin: null }] : []),
        ...(forme.message ? [{ id: gen('c'), nature: 'message' as const, libelle: 'Annulation', etapes: suite(forme.message.etapes), fin: forme.message.aCote ? null : fin(forme.message.fin),
          ...(forme.message.aCote ? { sansInterrompre: true as const } : {}), ...(forme.message.relie ? { partenaire: 'Client' } : {}) }] : []),
      ];
      return { id, type: 'appel', processusId: null, acteur: 'A', ...(forme.repete ? { repetition: { quoi: 'établissement', mode: modeDe('a-la-suite', id) } } : {}), ...(imprevus.length ? { imprevus } : {}) };
    }
    case 'decision':
      return {
        id, type: 'decision', libelle: 'Question ?', acteur: 'A',
        chemins: forme.chemins.map((c, i): CheminDeDecision => ({
          id: gen('c'), reponse: `R${i}`, etapes: suite(c.etapes), fin: fin(c.fin, i === 1), ...parDefaut(i === forme.defaut),
        })),
      };
    case 'course':
      return {
        id, type: 'course', acteur: 'A',
        chemins: forme.chemins.map((c, i) => ({
          id: gen('c'), nature: c.nature, libelle: `E${i}`, etapes: suite(c.etapes), fin: fin(c.fin),
          ...(c.nature === 'message' ? { partenaire: 'Fournisseur' } : {}),
        })),
      };
    case 'parallele':
      return { id, type: 'parallele', chemins: forme.chemins.map((c) => ({ id: gen('c'), etapes: suite(c, true) })) };
    case 'inclusive':
      return { id, type: 'inclusive', libelle: 'Qu’implique le dossier ?', acteur: 'A', chemins: forme.chemins.map((c, i) => ({ id: gen('c'), condition: `S${i}`, etapes: suite(c, true), ...parDefaut(i === forme.defaut) })) };
    case 'reprise':
      return {
        id, type: 'reprise', libelle: 'Est-ce bon ?', acteur: 'A', sortie: 'Oui', retour: 'Non',
        chemins: [forme.corps, forme.correction].map((c) => ({ id: gen('c'), etapes: suite(c) })),
      };
    case 'sous-processus':
      if (dedans) return { id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: 'personne' };
    {
      const contenu = forme.etapes.map((f) => batir(f, gen, forme.echec ? 'echec' : true));
      const imprevus = [
        ...(forme.escalade ? [{ id: gen('c'), nature: 'escalade' as const, libelle: 'Escalade', etapes: forme.escalade.map((f) => withActeur(batir(f, gen), 'C')), fin: null }] : []),
        ...(forme.relance ? [{ id: gen('c'), nature: 'relance' as const, libelle: 'Relance', etapes: forme.relance.map((f) => withActeur(batir(f, gen), 'C')), fin: null }] : []),
        ...(forme.message
          ? [{
              id: gen('c'), nature: 'message' as const, libelle: 'Annulation', etapes: forme.message.etapes.map((f) => withActeur(batir(f, gen, false, ensemble && forme.message?.variante !== 1), 'D')),
              fin: fin(forme.message.fin && forme.message.variante !== 1),
              ...(forme.message.variante === 1 ? { sansInterrompre: true as const } : {}),
              ...(forme.message.variante === 2 ? {} : { partenaire: 'Client' }),
            }]
          : []),
        ...(forme.condition
          ? [{
              id: gen('c'), nature: 'condition' as const, libelle: 'Stock bas', etapes: forme.condition.etapes.map((f) => withActeur(batir(f, gen, false, ensemble && !forme.condition?.aCote), 'C')),
              fin: fin(forme.condition.fin && !forme.condition.aCote),
              ...(forme.condition.aCote ? { sansInterrompre: true as const } : {}),
            }]
          : []),
        ...(forme.delai
          ? [{ id: gen('c'), nature: 'delai' as const, libelle: 'Trop long', etapes: forme.delai.etapes.map((f) => withActeur(batir(f, gen, false, ensemble), 'D')), fin: fin(forme.delai.fin) }]
          : []),
        ...(forme.echec
          ? [{ id: gen('c'), nature: 'echec' as const, libelle: 'Dossier incomplet', etapes: forme.echec.etapes.map((f) => withActeur(batir(f, gen, false, ensemble), 'D')), fin: fin(forme.echec.fin) }]
          : []),
      ];
      return {
        id, type: 'sous-processus', libelle: 'Préparer', acteur: 'B',
        chemins: [{ id: gen('c'), etapes: contenu }],
        ...(forme.replie ? { replie: true as const } : {}),
        ...(forme.repete ? { repetition: { quoi: 'établissement', mode: modeDe(forme.repete, id) } } : {}),
        ...(imprevus.length ? { imprevus } : {}),
      };
    }
  }
};

/** Le chemin d'une escalade part chez celui qui tranche : un autre couloir que le sous-processus. */
const withActeur = (etape: Etape, acteur: string): Etape => (etape.type === 'parallele' || etape.type === 'sous-processus' ? etape : { ...etape, acteur });

/** Des notes de toutes tailles : vide, courte, longue, un mot qui ne tient pas sur une ligne, plusieurs paragraphes. */
const TEXTES_DE_NOTE = [
  '',
  'Double signature',
  'Au-delà de 5 000 €, la direction financière signe aussi le bon de commande avant tout envoi.',
  'https://intranet.exemple/procedures/achats/seuils-et-delegations',
  'Délai légal de paiement : 30 jours à compter de la réception de la facture, sauf accord écrit plus court avec le fournisseur, et jamais plus de 60 jours.',
];

/** Des notes posées au hasard sur les étapes, chemins compris : un tirage dit sur quelle étape, l'autre quel texte. */
const notesAuHasard = fc.array(fc.tuple(fc.nat(), fc.nat({ max: TEXTES_DE_NOTE.length - 1 })), { maxLength: 5 });

/**
 * Les mêmes récits, aux libellés longs : questions, attentes, imprévus, réponses et fins sur deux ou trois lignes. Ce
 * sont eux qui descendent le plus loin sous leur symbole, ou montent au-dessus d'un losange.
 */
const allonger = (etapes: readonly Etape[]): Etape[] =>
  etapes.map((e): Etape => {
    const long = avecCheminsChanges(e, (c) => {
      const avec: Record<string, unknown> = { ...c, etapes: allonger(c.etapes) };
      if ('reponse' in avec) avec.reponse = `${String(avec.reponse)}, au-delà du seuil fixé`;
      if ('libelle' in avec) avec.libelle = '15 jours sans réponse du fournisseur';
      if ('fin' in avec && avec.fin) avec.fin = { ...avec.fin, libelle: 'Demande abandonnée faute de réponse' };
      return avec as unknown as typeof c;
    });
    if (long.type === 'attente' || long.type === 'envoi' || long.type === 'escalade') return { ...long, libelle: 'Attendre la réponse écrite du fournisseur' };
    if (long.type === 'decision' || long.type === 'inclusive' || long.type === 'reprise') return { ...long, libelle: 'Le montant dépasse-t-il le seuil de délégation du service ?' };
    return long;
  });

export const recitsAuHasard: fc.Arbitrary<Processus> = fc.tuple(formes.suite, notesAuHasard, fc.boolean()).map(([suite, tirages, longs]) => {
  const gen = compteur();
  const brut = suite.map((f) => batir(f, gen));
  const sans = processusAvec(gen, longs ? allonger(brut) : brut);
  const ids: string[] = [];
  parcourir(sans.etapes, (e) => ids.push(e.id));
  if (!ids.length || !tirages.length) return sans;
  const notes = new Map<string, { id: string; texte: string }[]>();
  for (const [quelle, texte] of tirages) {
    const id = ids[quelle % ids.length] as string;
    notes.set(id, [...(notes.get(id) ?? []), { id: gen('note'), texte: TEXTES_DE_NOTE[texte] ?? '' }]);
  }
  return { ...sans, etapes: reecrire(sans.etapes, 'racine', (liste) => liste.map((e): Etape => (notes.has(e.id) ? ({ ...e, notes: notes.get(e.id) ?? [] } as Etape) : e))) as Etape[] };
});

/**
 * Les mêmes récits, avec un à trois événements qui peuvent arriver à tout moment. Un tirage à part : celui des récits
 * ordinaires, et les graines déjà éprouvées, n'en bougent pas.
 */
export const recitsAToutMoment: fc.Arbitrary<Processus> = fc
  .tuple(
    recitsAuHasard,
    fc.array(
      fc.record({
        nature: fc.constantFrom<NatureDAttente>('message', 'echeance', 'condition'),
        aCote: fc.boolean(),
        relie: fc.boolean(),
        note: fc.boolean(),
        // Chez quelqu'un du processus, chez un autre, ou chez personne encore.
        acteur: fc.constantFrom('A', 'D', ''),
        etapes: formes.suite,
      }),
      { minLength: 1, maxLength: 3 },
    ),
  )
  .map(([p, moments]) => {
    const gen = compteur();
    const apart: GenerateurId = (prefixe) => gen(`m${prefixe}`);
    return {
      ...p,
      aToutMoment: moments.map((m): ATOutMoment => ({
        ...creerATOutMoment(apart, m.acteur, 'Le client annule', { nature: m.nature, ...(m.aCote ? { sansInterrompre: true as const } : {}), ...(m.relie && m.nature === 'message' ? { partenaire: 'Client' } : {}) }, m.etapes.map((f) => batir(f, apart, 'moment'))),
        ...(m.note ? { notes: [{ id: apart('note'), texte: TEXTES_DE_NOTE[2]! }] } : {}),
      })),
    };
  });

/** Dans un sous-processus qu'un problème qui remonte arrête, rien ne suit l'étape qui le fait remonter. */
const finirParLEscalade = (etapes: readonly Etape[]): Etape[] => {
  const coupe = etapes.findIndex((e) => e.type === 'escalade');
  return (coupe < 0 ? etapes : etapes.slice(0, coupe + 1)).map((e) => avecCheminsChanges(e, (c) => ({ ...c, etapes: finirParLEscalade(c.etapes) })));
};

/**
 * Les mêmes récits, où tout problème qui remonte arrête son sous-processus, précédés d'un sous-processus qui en fait
 * remonter un à coup sûr. Un tirage à part, pour la même raison : les graines déjà éprouvées n'en bougent pas.
 */
export const recitsQuUneEscaladeArrete: fc.Arbitrary<Processus> = fc
  .tuple(
    recitsAuHasard,
    fc.record({ ensemble: fc.boolean(), replie: fc.boolean(), autre: formes.suite, secours: formes.suite, fin: fc.boolean(), delai: fc.boolean() }),
  )
  .map(([p, t]) => {
    const gen = compteur();
    const apart: GenerateurId = (prefixe) => gen(`x${prefixe}`);
    const choix: Etape = {
      id: apart('e'), type: 'decision', libelle: 'Au-delà de ma délégation ?', acteur: '',
      chemins: [
        { id: apart('c'), reponse: 'Oui', etapes: [{ id: apart('e'), type: 'escalade', libelle: 'Trop cher', acteur: '' }], fin: null },
        { id: apart('c'), reponse: 'Non', etapes: finirParLEscalade(t.autre.map((f) => batir(f, apart, true))), fin: null },
      ],
    };
    const arret = t.fin ? { libelle: 'Refusé' } : null;
    const premier: Etape = {
      id: apart('e'), type: 'sous-processus', libelle: 'Chiffrer', acteur: 'B', ...(t.replie ? { replie: true as const } : {}),
      chemins: [{ id: apart('c'), etapes: t.ensemble ? [{ id: apart('e'), type: 'parallele', chemins: [{ id: apart('c'), etapes: [choix] }, { id: apart('c'), etapes: [batir({ t: 'activite' }, apart, true)] }] }] : [choix] }],
      imprevus: [
        { id: apart('c'), nature: 'escalade', libelle: 'À trancher', etapes: t.secours.map((f) => withActeur(batir(f, apart), 'C')), arrete: true, fin: arret },
        ...(t.delai ? [{ id: apart('c'), nature: 'delai' as const, libelle: 'Trop long', etapes: [], fin: { libelle: 'Trop tard' } }] : []),
      ],
    };
    const arreter = (etapes: readonly Etape[]): Etape[] =>
      etapes.map((e): Etape => {
        const change = avecCheminsChanges(e, (c) => ({ ...c, etapes: arreter(c.etapes) }));
        if (change.type !== 'sous-processus' || !change.imprevus?.some((i) => i.nature === 'escalade')) return change;
        return {
          ...change,
          chemins: change.chemins.map((c) => ({ ...c, etapes: finirParLEscalade(c.etapes) })),
          imprevus: change.imprevus.map((i): Imprevu => (i.nature === 'escalade' ? { ...i, arrete: true } : i)),
        };
      });
    return { ...p, etapes: [premier, ...arreter(p.etapes)] };
  });

/** Des récits au hasard, où un à quatre chemins de question ou de course rejoignent une étape tirée au hasard. */
export const avecDesRenvois = fc.tuple(recitsAuHasard, fc.array(fc.tuple(fc.nat(), fc.nat()), { minLength: 1, maxLength: 4 })).map(([p, tirages]): Processus => {
  const etapes: string[] = [];
  const chemins: string[] = [];
  parcourir(p.etapes, (e) => {
    etapes.push(e.id);
    if (e.type === 'decision' || e.type === 'course') chemins.push(...e.chemins.map((c) => c.id));
  });
  if (!chemins.length) return p;
  const vers = new Map(tirages.map(([c, e]) => [chemins[c % chemins.length]!, etapes[e % etapes.length]!]));
  const poser = (liste: readonly Etape[]): Etape[] =>
    liste.map((e) => avecCheminsChanges(e, (c) => ({ ...c, etapes: poser(c.etapes), ...(vers.has(c.id) ? { fin: { rejoint: vers.get(c.id)! } } : {}) })));
  return { ...p, etapes: poser(p.etapes) };
});

const renvoyer = (p: Processus, cheminId: Id, rejoint: Id): Processus => {
  const r = reformulerChemin(p, cheminId, { fin: { rejoint } });
  return r.ok ? r.valeur : p;
};

/** Les mêmes, en cherchant pour chaque chemin une étape qu'il peut vraiment rejoindre : des renvois suivis, en nombre. */
export const avecDesRenvoisPossibles = fc.tuple(recitsAuHasard.filter((p) => verifierBonneFormation(p).length === 0), fc.array(fc.tuple(fc.nat(), fc.nat()), { minLength: 2, maxLength: 5 })).map(([p, tirages]): Processus => {
  const etapes: string[] = [];
  const chemins: string[] = [];
  parcourir(p.etapes, (e) => {
    etapes.push(e.id);
    if (e.type === 'decision' || e.type === 'course') chemins.push(...e.chemins.map((c) => c.id));
  });
  if (!chemins.length) return p;
  return tirages.reduce((recit, [c, e]) => {
    for (let k = 0; k < etapes.length; k += 1) {
      const essai = renvoyer(recit, chemins[c % chemins.length]!, etapes[(e + k) % etapes.length]!);
      if (!verifierBonneFormation(essai).length) return essai;
    }
    return recit;
  }, p);
});

/**
 * Les mêmes récits, où les contrôles de boucle ont une ou deux autres réponses : elles reprennent la suite, s'arrêtent,
 * ou rejoignent une étape. Leurs étapes sont simples : le reste des récits éprouve déjà les formes emboîtées.
 */
export const avecDAutresReponses = fc
  .tuple(fc.oneof(recitsAuHasard, avecDesRenvoisPossibles), fc.array(fc.record({ nombre: fc.integer({ min: 1, max: 2 }), etapes: fc.nat({ max: 2 }), issue: fc.nat({ max: 3 }), cible: fc.nat() }), { minLength: 1, maxLength: 4 }))
  .map(([p, tirages]): Processus => {
    const suivant = compteur();
    // Des identifiants à part : ceux du récit tiré sont déjà pris.
    const gen: GenerateurId = (prefixe) => suivant(`autre-${prefixe}`);
    const siennes: Id[] = [];
    let rang = 0;
    const poser = (liste: readonly Etape[], dedans: boolean): Etape[] =>
      liste.map((e): Etape => {
        const change = avecCheminsChanges(e, (c) => ({ ...c, etapes: poser(c.etapes, dedans || e.type === 'sous-processus') }));
        if (change.type !== 'reprise') return change;
        const tirage = tirages[rang++ % tirages.length]!;
        const autres = Array.from({ length: tirage.nombre }, (_, i): CheminDeDecision => {
          const id = gen('c');
          siennes.push(id);
          const etapes = Array.from({ length: (tirage.etapes + i) % 3 }, (): Etape => ({ id: gen('e'), type: 'activite', libelle: 'Clore', acteur: i ? 'B' : 'A', executant: 'personne' }));
          return { id, reponse: `Autre ${i}`, etapes, fin: (tirage.issue + i) % 3 === 1 && !dedans ? { libelle: 'Abandon' } : null };
        });
        return { ...change, chemins: [...change.chemins, ...autres] };
      });
    const q = { ...p, etapes: poser(p.etapes, false) };
    const cibles: Id[] = [];
    parcourir(q.etapes, (e) => cibles.push(e.id));
    // Une sur deux rejoint, si elle le peut, une étape écrite ailleurs.
    return siennes.reduce<Processus>((recit, id, i) => {
      const { cible, issue } = tirages[i % tirages.length]!;
      if (issue < 2) return recit;
      for (let k = 0; k < cibles.length; k += 1) {
        const essai = renvoyer(recit, id, cibles[(cible + k) % cibles.length]!);
        if (verifierBonneFormation(essai).length <= verifierBonneFormation(recit).length) return essai;
      }
      return recit;
    }, q);
  });
