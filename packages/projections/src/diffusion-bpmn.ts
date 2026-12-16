/**
 * Projection : atelier → fichier BPMN 2.0 de diffusion (ADR « export BPMN de diffusion »).
 *
 * D1 — à sens unique : on écrit du BPMN, on n'en relit jamais.
 * D2 — valide ou pas proposé : identifiants uniques dans tout le fichier, activités en
 * `task`, processus appelés inclus. Les tests le vérifient sur des récits tirés au hasard.
 * D3 — stables : un élément garde son identifiant d'un export à l'autre, quoi qu'on ajoute, retire ou déplace autour de
 * lui. Il vient de l'identifiant de l'étape dans le récit, jamais d'un rang. Voir `planDe`.
 *
 * Le fichier réunit un participant par processus : le processus exporté, puis ceux qu'il
 * appelle, directement ou non. Chaque participant a un couloir par acteur, et la mise en page
 * reprend celle du schéma de l'atelier (même projection `disposer`), empilée de haut en bas.
 * Chaque partenaire nommé d'un processus y est un participant de plus, sans processus (une piscine
 * fermée), relié aux enveloppes par des flux de message.
 * Pur calcul : ni horloge, ni hasard, ni navigateur.
 */

import { appels, estUneBase, memeDocument, toutesLesEtapes, trouverEtape, type Atelier, type Id, type Processus, type Repetition } from '@atelier/domaine';
import { disposer, placeDuLibelleDuBord, MESURES, type Disposition } from './geometrie';
import { estUnBordACote, estUnMomentACote, ouvreUnCadre, pourChaqueMoment, projeterEnGrapheDeFlux, type GenreDeNoeud, type GrapheDeFlux, type Noeud } from './graphe-de-flux';
import type { Langue } from './lecture';

const MOTS: Record<
  Langue,
  { sansNom: string; aChoisir: string; acteurAPreciser: string; service: string; beneficiaire: string; aPreciser: string; pourChaque: (quoi: string) => string }
> = {
  fr: {
    sansNom: 'Processus sans nom',
    aChoisir: 'Processus à choisir',
    acteurAPreciser: 'Acteur à préciser',
    service: 'Service',
    beneficiaire: 'Bénéficiaire',
    aPreciser: 'élément à préciser',
    pourChaque: (q) => `Pour chaque : ${q}`,
  },
  en: {
    sansNom: 'Untitled process',
    aChoisir: 'Process to be chosen',
    acteurAPreciser: 'Actor to be named',
    service: 'Department',
    beneficiaire: 'Beneficiary',
    aPreciser: 'item to be specified',
    pourChaque: (q) => `For each: ${q}`,
  },
};

/**
 * Élément BPMN de chaque genre de nœud : une activité racontée devient une simple `task`, une `userTask` ou une
 * `manualTask` si l'on a dit comment la personne la fait, celle qu'un logiciel fait seul une `serviceTask`, sans rien
 * dire de la façon de l'appeler, et celle qu'une règle décide une `businessRuleTask`.
 */
const ELEMENT: Record<GenreDeNoeud, string> = {
  debut: 'startEvent',
  'debut-echeance': 'startEvent',
  'debut-message': 'startEvent',
  'debut-condition': 'startEvent',
  fin: 'endEvent',
  'fin-message': 'endEvent',
  'fin-arret': 'endEvent',
  'fin-erreur': 'endEvent',
  'fin-escalade': 'endEvent',
  activite: 'task',
  'activite-ecran': 'userTask',
  'activite-manuelle': 'manualTask',
  'activite-logicielle': 'serviceTask',
  'activite-reglee': 'businessRuleTask',
  'activite-envoi': 'sendTask',
  'activite-reception': 'receiveTask',
  appel: 'callActivity',
  'attente-echeance': 'intermediateCatchEvent',
  'attente-message': 'intermediateCatchEvent',
  'attente-condition': 'intermediateCatchEvent',
  'envoi-message': 'intermediateThrowEvent',
  escalade: 'intermediateThrowEvent',
  jalon: 'intermediateThrowEvent',
  aiguillage: 'exclusiveGateway',
  'jonction-aiguillage': 'exclusiveGateway',
  'ouverture-parallele': 'parallelGateway',
  'ouverture-evenements': 'eventBasedGateway',
  'jonction-parallele': 'parallelGateway',
  'ouverture-inclusive': 'inclusiveGateway',
  'jonction-inclusive': 'inclusiveGateway',
  'fusion-reprise': 'exclusiveGateway',
  'controle-reprise': 'exclusiveGateway',
  'bordure-delai': 'boundaryEvent',
  'bordure-erreur': 'boundaryEvent',
  'bordure-relance': 'boundaryEvent',
  'bordure-escalade': 'boundaryEvent',
  'bordure-escalade-arret': 'boundaryEvent',
  'bordure-message': 'boundaryEvent',
  'bordure-message-a-cote': 'boundaryEvent',
  'bordure-condition': 'boundaryEvent',
  'bordure-condition-a-cote': 'boundaryEvent',
  'sous-processus': 'subProcess',
  'debut-du-sous-processus': 'startEvent',
  'fin-du-sous-processus': 'endEvent',
  ...pourChaqueMoment(() => 'startEvent'),
};

const OUVERTURES: ReadonlySet<GenreDeNoeud> = new Set(['aiguillage', 'ouverture-parallele', 'ouverture-inclusive', 'ouverture-evenements', 'controle-reprise']);
const JONCTIONS: ReadonlySet<GenreDeNoeud> = new Set(['jonction-aiguillage', 'jonction-parallele', 'jonction-inclusive', 'fusion-reprise']);

/** Bande de titre du participant, puis début des couloirs. */
const X_PARTICIPANT = 40;
const X_COULOIRS = 70;
const ECART_ENTRE_PARTICIPANTS = 40;

/** Le processus exporté, puis ceux qu'il appelle, sans doublon, dans l'ordre où on les rencontre. */
export const processusDiffuses = (atelier: Atelier, id: Id): Processus[] => {
  const vus = new Set<Id>();
  const file: Id[] = [id];
  const resultat: Processus[] = [];
  while (file.length) {
    const courant = file.shift() as Id;
    const processus = atelier.processus[courant];
    if (vus.has(courant) || !processus) continue;
    vus.add(courant);
    resultat.push(processus);
    file.push(...appels(processus));
  }
  return resultat;
};

/** Texte sûr dans un attribut ou un élément XML 1.0 : caractères interdits retirés, réservés échappés. */
export const echapperXml = (texte: string): string =>
  texte
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const nom = (texte: string): string => (texte.trim() ? ` name="${echapperXml(texte.trim())}"` : '');
const n = (v: number): string => String(Math.round(v * 100) / 100);

/**
 * Une flèche du graphe telle que BPMN la voit : celle qui entre dans le cadre d'un sous-processus déplié part vers
 * le sous-processus lui-même, et non vers son début ; celle qui sort de sa fin part du sous-processus. `conteneur`
 * est le sous-processus déplié où elle se trouve, absent au niveau du processus.
 */
interface FluxBpmn {
  readonly id: string;
  readonly de: string;
  readonly vers: string;
  readonly libelle: string;
  readonly conteneur: Id | undefined;
}

/**
 * Un niveau du fichier : le graphe d'un processus, ou le contenu d'un sous-processus replié, que les outils
 * montrent sur un plan à part, ouvert d'un clic sur le « + ».
 */
interface Plan {
  readonly graphe: GrapheDeFlux;
  readonly disposition: Disposition;
  /** Identifiant BPMN de chaque nœud, de chaque arc et de chaque sous-processus déplié du graphe. */
  readonly ids: ReadonlyMap<string, string>;
  readonly flux: readonly FluxBpmn[];
  /** Le contenu de chaque sous-processus replié, par son nœud. */
  readonly replies: ReadonlyMap<string, Plan>;
  /** Un objet de données par document distinct du niveau : les mentions d'un même nom en sont des références. */
  readonly donnees: readonly { readonly id: string; readonly nom: string }[];
  /** L'objet de données, ou l'entrepôt, de chaque mention, par son identifiant ; une base sans nom n'en a pas. */
  readonly donneeDe: ReadonlyMap<string, string>;
}

interface Participant extends Plan {
  /** L'identifiant du processus, tel que le fichier l'écrit : de quoi nommer ce qui n'appartient qu'à lui. */
  readonly cle: string;
  readonly processus: Processus;
  /** Décalage vertical du participant dans le diagramme. */
  readonly dy: number;
}

/** Le sous-processus déplié `spId` entoure-t-il le nœud, de près ou de loin ? */
const entoure = (graphe: GrapheDeFlux, noeudId: string, spId: Id): boolean => {
  let dans = graphe.noeuds.find((n) => n.id === noeudId)?.dans;
  while (dans !== undefined) {
    if (dans === spId) return true;
    const courant: Id = dans;
    dans = graphe.sousProcessus.find((s) => s.id === courant)?.dans;
  }
  return false;
};

const fluxBpmn = (graphe: GrapheDeFlux): FluxBpmn[] => {
  const parId = new Map(graphe.noeuds.map((noeud) => [noeud.id, noeud]));
  const dansDe = (id: string): Id | undefined => parId.get(id)?.dans ?? graphe.sousProcessus.find((s) => s.id === id)?.dans;
  return graphe.arcs.map((arc) => {
    const source = parId.get(arc.de);
    const cible = parId.get(arc.vers);
    const de = source?.genre === 'fin-du-sous-processus' && source.dans !== undefined && !entoure(graphe, arc.vers, source.dans) ? source.dans : arc.de;
    const vers = cible?.genre === 'debut-du-sous-processus' && cible.dans !== undefined && !entoure(graphe, arc.de, cible.dans) ? cible.dans : arc.vers;
    return { id: arc.id, de, vers, libelle: arc.libelle, conteneur: dansDe(de) };
  });
};

/** Le contenu d'un sous-processus replié, raconté comme un processus à part : un début, ses étapes, une fin. */
const contenuReplie = (processus: Processus, etapeId: Id): Processus | null => {
  const etape = trouverEtape(toutesLesEtapes(processus), etapeId);
  if (etape?.type !== 'sous-processus') return null;
  return { id: etape.id, nom: etape.libelle, service: '', declencheur: '', resultat: '', beneficiaire: '', etapes: etape.chemins[0]?.etapes ?? [], rejeux: [] };
};

/**
 * Les bases nommées de tout le fichier, une fois chacune. Un objet de données vit dans son processus ; un entrepôt se
 * déclare hors de tous : deux processus qui nomment la même base en partagent un seul.
 */
type Entrepots = { readonly id: string; readonly nom: string }[];

/**
 * Un identifiant du récit, écrit comme XML l'admet. Ceux que tire l'atelier (`act-1a2b3c4d`) passent tels quels ; un
 * fichier écrit à la main peut en porter d'autres. Le `:` sépare une étape de ce que le graphe en tire (`dec-1:jonction`).
 */
const ecrire = (id: string): string => id.replace(/[^A-Za-z0-9.:-]/gu, (c) => `_x${(c.codePointAt(0) as number).toString(16)}_`).replaceAll(':', '_');

/**
 * Rend l'identifiant voulu, et le retient. Deux processus d'un même fichier ne partagent aucune étape ; si un fichier
 * écrit à la main en répète une, la seconde prend le nom de son processus, puis un numéro : le fichier reste valide.
 */
type Nommer = (genre: string, id: string, processus: string) => string;
const creerNommer = (): Nommer => {
  const pris = new Set<string>();
  return (genre, id, processus) => {
    const seul = `${genre}_${ecrire(id)}`;
    const avecSonProcessus = `${genre}_${processus}_${ecrire(id)}`;
    let choisi = pris.has(seul) ? avecSonProcessus : seul;
    for (let k = 2; pris.has(choisi); k += 1) choisi = `${avecSonProcessus}_${k}`;
    pris.add(choisi);
    return choisi;
  };
};

/**
 * Ce qui identifie une flèche. Celle qui ouvre un chemin (« Oui ») est ce chemin ; toute autre est la seule à sortir de
 * son nœud, elle est sa suite. Ajouter une étape après une autre ne renomme donc aucune flèche déjà là. Replier un
 * sous-processus non plus : ses flèches de bord disent la même chose dessinées sur le cadre ou dans la boîte.
 */
const cleDeLaFleche = (graphe: GrapheDeFlux, arc: GrapheDeFlux['arcs'][number]): string => {
  const source = graphe.noeuds.find((n) => n.id === arc.de);
  if (source?.genre === 'fin-du-sous-processus') return `${source.dans}:suite`;
  return arc.origine?.sorte === 'chemin' && !(source && ouvreUnCadre(source.genre)) ? `${arc.origine.cheminId}:chemin` : `${arc.de}:suite`;
};

/**
 * `cle` est l'identifiant du processus, déjà écrit. Le début et la fin d'un processus n'ont pas d'identifiant à eux dans
 * le graphe (`debut`, `fin`) : ils prennent le sien, ou celui du sous-processus replié dont on écrit le contenu, comme
 * s'il était déplié.
 */
const planDe = (processus: Processus, cle: string, nommer: Nommer, entrepots: Entrepots): Plan => {
  const graphe = projeterEnGrapheDeFlux(processus);
  const disposition = disposer(graphe);
  const ids = new Map<string, string>();
  const aLui = (id: string): string => (/^(debut|fin)(:|$)/.test(id) ? `${processus.id}:${id}` : id);
  for (const noeud of graphe.noeuds) ids.set(noeud.id, nommer('Element', aLui(noeud.id), cle));
  for (const arc of graphe.arcs) ids.set(arc.id, nommer('Flux', aLui(cleDeLaFleche(graphe, arc)), cle));
  for (const sp of graphe.sousProcessus) ids.set(sp.id, nommer('Element', sp.id, cle));
  for (const d of graphe.documents) ids.set(d.id, nommer('Document', d.id, cle));
  for (const a of graphe.annotations) ids.set(a.id, nommer('Note', a.cible, cle));
  // Un même nom, aux espaces et à la casse près, est un même document : un seul objet de données, plusieurs références.
  const donnees: { id: string; nom: string }[] = [];
  const donneeDe = new Map<string, string>();
  for (const d of graphe.documents) {
    if (estUneBase(d)) {
      if (!d.nom.trim()) continue;
      let base = entrepots.find((b) => memeDocument(b.nom, d.nom));
      if (!base) entrepots.push((base = { id: nommer('Base', d.id, cle), nom: d.nom.trim() }));
      donneeDe.set(d.id, base.id);
      continue;
    }
    const deja = d.nom.trim() ? donnees.find((o) => memeDocument(o.nom, d.nom)) : undefined;
    const objet = deja ?? { id: nommer('Donnee', d.id, cle), nom: d.nom.trim() };
    if (!deja) donnees.push(objet);
    donneeDe.set(d.id, objet.id);
  }
  const replies = new Map<string, Plan>();
  for (const noeud of graphe.noeuds) {
    const contenu = noeud.genre === 'sous-processus' && noeud.origine.sorte === 'etape' ? contenuReplie(processus, noeud.origine.etapeId) : null;
    if (contenu) replies.set(noeud.id, planDe(contenu, cle, nommer, entrepots));
  }
  return { graphe, disposition, ids, flux: fluxBpmn(graphe), replies, donnees, donneeDe };
};

const idDuProcessus = (cle: string): string => `Processus_${cle}`;
// Un partenaire et un couloir n'ont pas d'identifiant dans le récit, où ils ne sont qu'un nom : ils gardent un rang.
const idDuPartenaire = (cle: string, k: number): string => `Partenaire_${cle}_${k + 1}`;
const idDuCouloir = (cle: string, k: number): string => `Couloir_${cle}_${k + 1}`;
const idDuMessage = (enveloppe: string): string => `${enveloppe}_Message`;

/** Les participants fermés des partenaires d'un processus, puis ses flux de message, dans la collaboration. */
const collaborationDesPartenaires = (p: Participant): { participants: string[]; messages: string[] } => {
  const { piscines, flux } = p.disposition;
  const participants = piscines.map((piscine, k) => `    <bpmn:participant id="${idDuPartenaire(p.cle, k)}"${nom(piscine.partenaire)} />`);
  const messages = flux.map((f) => {
    const partenaire = idDuPartenaire(p.cle, piscines.findIndex((piscine) => piscine.partenaire === f.partenaire));
    const enveloppe = p.ids.get(f.noeud) as string;
    const [source, cible] = f.emis ? [enveloppe, partenaire] : [partenaire, enveloppe];
    return `    <bpmn:messageFlow id="${idDuMessage(enveloppe)}" sourceRef="${source}" targetRef="${cible}" />`;
  });
  return { participants, messages };
};

const preparer = (liste: readonly Processus[], nommer: Nommer, entrepots: Entrepots): Participant[] => {
  let dy = 0;
  return liste.map((processus) => {
    const cle = ecrire(processus.id);
    const participant = { ...planDe(processus, cle, nommer, entrepots), cle, processus, dy };
    dy += participant.disposition.hauteur + ECART_ENTRE_PARTICIPANTS;
    return participant;
  });
};

const titre = (processus: Processus, langue: Langue): string => processus.nom.trim() || MOTS[langue].sansNom;

const documentation = (processus: Processus, langue: Langue): string => {
  const m = MOTS[langue];
  const lignes = [
    processus.service.trim() && `${m.service} : ${processus.service.trim()}`,
    processus.beneficiaire.trim() && `${m.beneficiaire} : ${processus.beneficiaire.trim()}`,
  ].filter(Boolean);
  return lignes.length ? `\n    <bpmn:documentation>${echapperXml(lignes.join('\n'))}</bpmn:documentation>` : '';
};

/** Le rang dans le récit du chemin d'où part une flèche ; -1 si elle ne part pas d'un chemin. */
const rangDuChemin = (p: Plan, fluxId: string): number => {
  const origine = p.graphe.arcs.find((a) => a.id === fluxId)?.origine;
  return origine?.sorte === 'chemin' ? origine.rang : -1;
};

/**
 * Les flèches qui entrent dans un élément puis celles qui en sortent, telles que BPMN les rattache. Celles qui sortent
 * d'une ouverture suivent l'ordre des chemins du récit : BPMN n'y donne aucun sens, l'import y relit cet ordre.
 */
const fleches = (p: Plan, id: string): string =>
  [
    ...p.flux.filter((f) => f.vers === id).map((f) => `\n      <bpmn:incoming>${p.ids.get(f.id)}</bpmn:incoming>`),
    ...p.flux
      .filter((f) => f.de === id)
      .map((f, i) => ({ f, i, rang: rangDuChemin(p, f.id) }))
      .sort((a, b) => a.rang - b.rang || a.i - b.i)
      .map(({ f }) => `\n      <bpmn:outgoing>${p.ids.get(f.id)}</bpmn:outgoing>`),
  ].join('');

/**
 * Ce sur quoi porte la répétition, dans la documentation, et la boucle multi-instance qui la dit aux outils.
 * « Tant que » est une boucle standard : la norme y prévoit une place pour la condition, dite en clair comme le récit la dit.
 */
const boucleDe = (id: string, r: Repetition | undefined, langue: Langue): { pourChaque: string; boucle: string } =>
  r?.mode === 'tant-que'
    ? {
        pourChaque: '',
        boucle: r.quoi.trim()
          ? `\n      <bpmn:standardLoopCharacteristics id="${id}_Boucle">\n        <bpmn:loopCondition>${echapperXml(r.quoi.trim())}</bpmn:loopCondition>\n      </bpmn:standardLoopCharacteristics>`
          : `\n      <bpmn:standardLoopCharacteristics id="${id}_Boucle" />`,
      }
    : r
    ? {
        pourChaque: `\n      <bpmn:documentation>${echapperXml(MOTS[langue].pourChaque(r.quoi.trim() || MOTS[langue].aPreciser))}</bpmn:documentation>`,
        boucle: `\n      <bpmn:multiInstanceLoopCharacteristics id="${id}_Boucle" isSequential="${r.mode === 'a-la-suite'}" />`,
      }
    : { pourChaque: '', boucle: '' };

const elementDuNoeud = (
  noeud: Noeud,
  p: Plan,
  cleDe: ReadonlyMap<Id, string>,
  langue: Langue,
  atelier: Atelier,
): string => {
  const id = p.ids.get(noeud.id) as string;
  const balise = ELEMENT[noeud.genre];
  // Le début et la fin d'un sous-processus déplié portent son nom dans le graphe ; BPMN le donne au sous-processus seul.
  let attributs = noeud.genre === 'debut-du-sous-processus' || noeud.genre === 'fin-du-sous-processus' ? '' : nom(noeud.libelle);
  let definition = '';
  if (noeud.genre === 'appel') {
    const appele = noeud.processusId ? atelier.processus[noeud.processusId] : undefined;
    const cle = noeud.processusId ? cleDe.get(noeud.processusId) : undefined;
    attributs = nom(appele ? titre(appele, langue) : MOTS[langue].aChoisir);
    if (cle !== undefined) attributs += ` calledElement="${idDuProcessus(cle)}"`;
  }
  // Une ouverture distribue le flux, une jonction le rassemble.
  if (OUVERTURES.has(noeud.genre) || JONCTIONS.has(noeud.genre))
    attributs += ` gatewayDirection="${OUVERTURES.has(noeud.genre) ? 'Diverging' : 'Converging'}"`;
  // Le flux par défaut se dit sur la passerelle, qui nomme sa flèche : c'est à elle de savoir où aller quand rien ne convient.
  const defaut = p.graphe.arcs.find((a) => a.de === noeud.id && a.parDefaut);
  if (defaut) attributs += ` default="${p.ids.get(defaut.id)}"`;
  // Ce qui peut arriver à tout moment interrompt tout, sauf s'il le dit ; son cercle porte l'événement, comme son cadre.
  if (estUnMomentACote(noeud.genre)) attributs += ' isInterrupting="false"';
  if (noeud.genre === 'moment-echeance' || noeud.genre === 'moment-echeance-a-cote') definition = `\n      <bpmn:timerEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'moment-message' || noeud.genre === 'moment-message-a-cote') definition = `\n      <bpmn:messageEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'debut-echeance') definition = `\n      <bpmn:timerEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'debut-message') definition = `\n      <bpmn:messageEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'envoi-message' || noeud.genre === 'fin-message') definition = `\n      <bpmn:messageEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'fin-arret') definition = `\n      <bpmn:terminateEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'attente-echeance') definition = `\n      <bpmn:timerEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'attente-message') definition = `\n      <bpmn:messageEventDefinition id="${id}_Definition" />`;
  // Le schéma XML exige la condition dans sa définition : elle y est dite en clair, comme le récit la dit.
  if (noeud.genre === 'attente-condition' || noeud.genre === 'debut-condition' || noeud.genre === 'bordure-condition' || noeud.genre === 'bordure-condition-a-cote' || noeud.genre === 'moment-condition' || noeud.genre === 'moment-condition-a-cote')
    definition = `\n      <bpmn:conditionalEventDefinition id="${id}_Definition">\n        <bpmn:condition>${echapperXml(noeud.libelle)}</bpmn:condition>\n      </bpmn:conditionalEventDefinition>`;
  // Un imprévu est accroché à l'activité qui le porte ; il l'annule, sauf une relance, une escalade, un message ou une
  // condition traités à côté, qui la laissent continuer. L'escalade d'un sous-processus déplié est accrochée au sous-processus lui-même.
  if (noeud.accroche !== undefined)
    attributs += ` attachedToRef="${p.ids.get(noeud.accroche)}" cancelActivity="${!estUnBordACote(noeud.genre)}"`;
  if (noeud.genre === 'bordure-message' || noeud.genre === 'bordure-message-a-cote') definition = `\n      <bpmn:messageEventDefinition id="${id}_Definition" />`;
  // L'escalade émise nomme l'escalade qu'elle fait remonter, déclarée à part ; le bord, sans la nommer, les rattrape toutes.
  if (noeud.genre === 'escalade' || noeud.genre === 'fin-escalade') definition = `\n      <bpmn:escalationEventDefinition id="${id}_Definition" escalationRef="${id}_Escalade" />`;
  // L'échec d'un sous-processus nomme l'erreur qu'il lance, déclarée à part ; le bord, sans la nommer, les rattrape toutes.
  if (noeud.genre === 'fin-erreur') definition = `\n      <bpmn:errorEventDefinition id="${id}_Definition" errorRef="${id}_Erreur" />`;
  if (noeud.genre === 'bordure-escalade' || noeud.genre === 'bordure-escalade-arret') definition = `\n      <bpmn:escalationEventDefinition id="${id}_Definition" />`;
  if (noeud.genre === 'bordure-delai' || noeud.genre === 'bordure-relance') definition = `\n      <bpmn:timerEventDefinition id="${id}_Definition" />`;
  // À cycle, la minuterie dit son rythme : BPMN l'écrit dans timeCycle ; le récit le dit en clair, dans le libellé.
  if (noeud.cyclique)
    definition = `\n      <bpmn:timerEventDefinition id="${id}_Definition">\n        <bpmn:timeCycle>${echapperXml(noeud.libelle)}</bpmn:timeCycle>\n      </bpmn:timerEventDefinition>`;
  if (noeud.genre === 'bordure-erreur') definition = `\n      <bpmn:errorEventDefinition id="${id}_Definition" />`;
  // Refaite pour chaque élément d'une liste, ou tant qu'une condition est vraie : la boucle vient après les flèches,
  // et ce sur quoi elle porte se garde dans la documentation, que le schéma XML place en premier.
  const { pourChaque, boucle } = boucleDe(id, noeud.repetition, langue);
  if (boucle) definition = boucle;
  // Replié, le sous-processus garde tout son contenu dans le fichier : les outils l'ouvrent sur son propre plan.
  const replie = p.replies.get(noeud.id);
  const interieur = replie ? `\n${contenuDuNiveau(replie, undefined, cleDe, langue, atelier).map((l) => `  ${l}`).join('\n')}` : '';
  // Les documents d'une activité : ceux qu'elle lit entrent par une propriété, comme les outils l'écrivent ; ceux
  // qu'elle produit en sortent. Le schéma XML veut les propriétés, puis les entrées, puis les sorties, avant la boucle.
  const docs = p.graphe.documents.filter((d) => d.activite === noeud.id);
  const lus = docs.filter((d) => d.sens === 'lu');
  const donnees = [
    ...(lus.length ? [`\n      <bpmn:property id="${id}_Propriete" name="__targetRef_placeholder" />`] : []),
    ...lus.map((d) => {
      const ref = p.ids.get(d.id) as string;
      return `\n      <bpmn:dataInputAssociation id="${ref}_Association">\n        <bpmn:sourceRef>${ref}</bpmn:sourceRef>\n        <bpmn:targetRef>${id}_Propriete</bpmn:targetRef>\n      </bpmn:dataInputAssociation>`;
    }),
    ...docs
      .filter((d) => d.sens === 'produit')
      .map((d) => {
        const ref = p.ids.get(d.id) as string;
        return `\n      <bpmn:dataOutputAssociation id="${ref}_Association">\n        <bpmn:targetRef>${ref}</bpmn:targetRef>\n      </bpmn:dataOutputAssociation>`;
      }),
  ].join('');
  const contenu = pourChaque + fleches(p, noeud.id) + donnees + definition + interieur;
  return contenu
    ? `    <bpmn:${balise} id="${id}"${attributs}>${contenu}\n    </bpmn:${balise}>`
    : `    <bpmn:${balise} id="${id}"${attributs} />`;
};

/**
 * Les éléments d'un niveau, lignes à l'indentation du processus : ses nœuds, ses sous-processus dépliés avec leur
 * contenu emboîté, puis ses flèches. `conteneur` absent : le niveau du processus.
 */
const contenuDuNiveau = (p: Plan, conteneur: Id | undefined, cleDe: ReadonlyMap<Id, string>, langue: Langue, atelier: Atelier): string[] => [
  // Les objets de données se déclarent au niveau du plan : les références des sous-processus dépliés les voient.
  ...(conteneur === undefined ? p.donnees.map((o) => `    <bpmn:dataObject id="${o.id}"${nom(o.nom)} />`) : []),
  ...p.graphe.documents
    .filter((d) => p.graphe.noeuds.find((noeud) => noeud.id === d.activite)?.dans === conteneur)
    .map((d) => {
      const ref = p.donneeDe.get(d.id);
      return estUneBase(d)
        ? `    <bpmn:dataStoreReference id="${p.ids.get(d.id)}"${nom(d.nom)}${ref ? ` dataStoreRef="${ref}"` : ''} />`
        : `    <bpmn:dataObjectReference id="${p.ids.get(d.id)}"${nom(d.nom)} dataObjectRef="${ref}" />`;
    }),
  ...p.graphe.noeuds.filter((noeud) => noeud.dans === conteneur).flatMap((noeud) => elementDuNoeud(noeud, p, cleDe, langue, atelier).split('\n')),
  ...p.graphe.sousProcessus
    .filter((sp) => sp.dans === conteneur)
    .flatMap((sp) => {
      const id = p.ids.get(sp.id) as string;
      const { pourChaque, boucle } = boucleDe(id, sp.repetition, langue);
      return [
        ...`    <bpmn:subProcess id="${id}"${nom(sp.libelle)}${sp.aToutMoment ? ' triggeredByEvent="true"' : ''}>${pourChaque}${fleches(p, sp.id)}${boucle}`.split('\n'),
        ...contenuDuNiveau(p, sp.id, cleDe, langue, atelier).map((l) => `  ${l}`),
        '    </bpmn:subProcess>',
      ];
    }),
  ...p.flux
    .filter((f) => f.conteneur === conteneur)
    .map((f) => `    <bpmn:sequenceFlow id="${p.ids.get(f.id)}"${nom(f.libelle)} sourceRef="${p.ids.get(f.de)}" targetRef="${p.ids.get(f.vers)}" />`),
  // Les notes, artefacts du niveau de leur étape, après tous ses éléments de flux comme le veut le schéma XML : une
  // annotation par étape, une note par ligne, reliée à son élément par une association sans flèche.
  ...p.graphe.annotations
    .filter((a) => (p.graphe.noeuds.find((noeud) => noeud.id === a.cible)?.dans ?? p.graphe.sousProcessus.find((sp) => sp.id === a.cible)?.dans) === conteneur)
    .filter((a) => p.ids.has(a.cible))
    .flatMap((a) => {
      const id = p.ids.get(a.id) as string;
      const texte = a.notes.map((x) => x.texte.trim()).filter(Boolean).join('\n');
      return [
        `    <bpmn:textAnnotation id="${id}">`,
        `      <bpmn:text>${echapperXml(texte)}</bpmn:text>`,
        '    </bpmn:textAnnotation>',
        `    <bpmn:association id="${id}_Association" associationDirection="None" sourceRef="${p.ids.get(a.cible)}" targetRef="${id}" />`,
      ];
    }),
];

const processusXml = (p: Participant, cleDe: ReadonlyMap<Id, string>, langue: Langue, atelier: Atelier): string => {
  // Un couloir partage les éléments du processus lui-même : ce que contient un sous-processus déplié suit le sien.
  const couloirDe = (id: string): number | undefined => p.disposition.noeuds.find((place) => place.id === id)?.couloir;
  const elements = [
    ...p.graphe.noeuds.filter((noeud) => noeud.dans === undefined).map((noeud) => ({ id: noeud.id, couloir: couloirDe(noeud.id) })),
    ...p.graphe.sousProcessus.filter((sp) => sp.dans === undefined).map((sp) => ({ id: sp.id, couloir: couloirDe(`${sp.id}:debut`) })),
  ];
  const couloirs = p.disposition.couloirs.map((couloir, i) => {
    const refs = elements.filter((e) => e.couloir === i).map((e) => `\n        <bpmn:flowNodeRef>${p.ids.get(e.id)}</bpmn:flowNodeRef>`);
    const intitule = couloir.acteur.trim() || MOTS[langue].acteurAPreciser;
    return `      <bpmn:lane id="${idDuCouloir(p.cle, i)}"${nom(intitule)}>${refs.join('')}\n      </bpmn:lane>`;
  });
  return [
    `  <bpmn:process id="${idDuProcessus(p.cle)}"${nom(titre(p.processus, langue))} isExecutable="false">${documentation(p.processus, langue)}`,
    `    <bpmn:laneSet id="Couloirs_${p.cle}">`,
    ...couloirs,
    '    </bpmn:laneSet>',
    ...contenuDuNiveau(p, undefined, cleDe, langue, atelier),
    '  </bpmn:process>',
  ].join('\n');
};

const bornes = (x: number, y: number, largeur: number, hauteur: number): string =>
  `<dc:Bounds x="${n(x)}" y="${n(y)}" width="${n(largeur)}" height="${n(hauteur)}" />`;

/** Hauteur, dans le fichier BPMN, d'une tâche marquée : les outils centrent le texte, la marque du coin doit rester libre. */
const HAUTEUR_TACHE_MARQUEE = 84;
const MARQUEES = new Set<GenreDeNoeud | undefined>(['activite-ecran', 'activite-manuelle', 'activite-logicielle', 'activite-reglee', 'activite-envoi', 'activite-reception']);
/**
 * Cadre de l'étiquette d'une question, posée au-dessus ou au-dessous de son losange, sans sortir de sa rangée :
 * au-delà, elle chevaucherait le trait du couloir. Presque une colonne de large, pour tenir en deux lignes.
 */
const ETIQUETTE = { largeur: MESURES.colonne - 8, ecart: 4, bord: 2 } as const;

/** Cadre du nom d'un imprévu, sous son événement de bordure. */
const ETIQUETTE_DU_BORD = { largeur: 76, hauteur: 42 } as const;

/** Cadre du nom d'une enveloppe reliée à un partenaire, à droite du flux de message qui descend. */
const ETIQUETTE_DU_MESSAGE = { largeur: 92, hauteur: 42 } as const;

/**
 * Les formes d'un niveau : le cadre de chaque sous-processus déplié, sous ce qu'il contient, puis chaque symbole et
 * chaque flèche. `dy` décale le tout vers le bas, pour empiler les participants.
 */
const formesDuPlan = (p: Plan, dy: number): string[] => {
  const d = p.disposition;
  const formes: string[] = [];
  for (const cadre of d.cadres) {
    const id = p.ids.get(cadre.id) as string;
    formes.push(
      `      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}" isExpanded="true">`,
      `        ${bornes(cadre.x, cadre.y + dy, cadre.largeur, cadre.hauteur)}`,
      '      </bpmndi:BPMNShape>',
    );
  }
  for (const place of d.noeuds) {
    const id = p.ids.get(place.id) as string;
    const genre = p.graphe.noeuds.find((noeud) => noeud.id === place.id)?.genre;
    const marque = genre !== undefined && ELEMENT[genre] === 'exclusiveGateway' ? ' isMarkerVisible="true"' : '';
    const demiHauteur = MARQUEES.has(genre) ? Math.max(place.demiHauteur, HAUTEUR_TACHE_MARQUEE / 2) : place.demiHauteur;
    // La question d'un losange se pose du côté où aucun chemin ne part, comme dans l'atelier : sinon les outils
    // la mettent dessous, en travers du chemin qui descend.
    const question = genre === 'aiguillage' || genre === 'ouverture-inclusive' || genre === 'controle-reprise';
    const versLeHaut = d.arcs.some((t) => p.graphe.arcs.find((a) => a.id === t.id)?.de === place.id && (t.points[1]?.[1] ?? place.y) < place.y);
    const noeud = p.graphe.noeuds.find((x) => x.id === place.id);
    const bord = noeud?.accroche !== undefined;
    // Le nom d'un imprévu s'écrit sous le bord de l'activité, contre la verticale de son chemin, comme dans l'atelier.
    const surLeBord = noeud !== undefined && bord ? placeDuLibelleDuBord(p.graphe, noeud, place, d) : undefined;
    const etiquetteDuBord = surLeBord
      ? [
          '        <bpmndi:BPMNLabel>',
          `          ${bornes(surLeBord.aGauche ? place.x + surLeBord.dx - ETIQUETTE_DU_BORD.largeur : place.x + surLeBord.dx, place.y + surLeBord.dy - 9 + dy, ETIQUETTE_DU_BORD.largeur, ETIQUETTE_DU_BORD.hauteur)}`,
          '        </bpmndi:BPMNLabel>',
        ]
      : [];
    // Le nom d'une enveloppe reliée à un partenaire s'écrit à droite, comme dans l'atelier : le flux de message
    // descend sous elle.
    // Un message de bordure garde son étiquette de bord : une forme n'a qu'une étiquette.
    const relie = !bord && !MARQUEES.has(genre) && d.flux.some((f) => f.noeud === place.id);
    const etiquetteDuMessage = relie
      ? [
          '        <bpmndi:BPMNLabel>',
          `          ${bornes(place.x + 8, place.y + place.demiHauteur + 4 + dy, ETIQUETTE_DU_MESSAGE.largeur, ETIQUETTE_DU_MESSAGE.hauteur)}`,
          '        </bpmndi:BPMNLabel>',
        ]
      : [];
    const etiquette = question
      ? [
          '        <bpmndi:BPMNLabel>',
          `          ${bornes(
            place.x - ETIQUETTE.largeur / 2,
            (versLeHaut ? place.y + place.demiHauteur + ETIQUETTE.ecart : place.y - MESURES.rangee / 2 + ETIQUETTE.bord) + dy,
            ETIQUETTE.largeur,
            MESURES.rangee / 2 - place.demiHauteur - ETIQUETTE.ecart - ETIQUETTE.bord,
          )}`,
          '        </bpmndi:BPMNLabel>',
        ]
      : [];
    const plie = genre === 'sous-processus' ? ' isExpanded="false"' : '';
    formes.push(
      `      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"${marque}${plie}>`,
      `        ${bornes(place.x - place.demiLargeur, place.y - demiHauteur + dy, place.demiLargeur * 2, demiHauteur * 2)}`,
      ...etiquette,
      ...etiquetteDuBord,
      ...etiquetteDuMessage,
      '      </bpmndi:BPMNShape>',
    );
  }
  for (const note of d.notes) {
    const id = p.ids.get(note.id);
    if (!id || !p.ids.has(note.cible)) continue;
    formes.push(
      `      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}">`,
      `        ${bornes(note.x, note.y + dy, note.largeur, note.hauteur)}`,
      '      </bpmndi:BPMNShape>',
      `      <bpmndi:BPMNEdge id="${id}_Association_di" bpmnElement="${id}_Association">`,
      // L'association va de l'élément à la note : ses points se lisent dans ce sens.
      ...[...note.association].reverse().map(([x, y]) => `        <di:waypoint x="${n(x)}" y="${n(y + dy)}" />`),
      '      </bpmndi:BPMNEdge>',
    );
  }
  for (const doc of d.documents) {
    const id = p.ids.get(doc.id) as string;
    formes.push(
      `      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}">`,
      `        ${bornes(doc.x - doc.demiLargeur, doc.y - doc.demiHauteur + dy, 2 * doc.demiLargeur, 2 * doc.demiHauteur)}`,
      '      </bpmndi:BPMNShape>',
      `      <bpmndi:BPMNEdge id="${id}_Association_di" bpmnElement="${id}_Association">`,
      ...doc.association.map(([x, y]) => `        <di:waypoint x="${n(x)}" y="${n(y + dy)}" />`),
      '      </bpmndi:BPMNEdge>',
    );
  }
  for (const trace of d.arcs) {
    const id = p.ids.get(trace.id) as string;
    formes.push(
      `      <bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}">`,
      ...trace.points.map(([x, y]) => `        <di:waypoint x="${n(x)}" y="${n(y + dy)}" />`),
      '      </bpmndi:BPMNEdge>',
    );
  }
  return formes;
};

/** Le plan à part du contenu de chaque sous-processus replié, à toute profondeur : les outils l'ouvrent sur le « + ». */
const plansDesReplies = (p: Plan): string[] =>
  [...p.replies].flatMap(([noeudId, contenu]) => {
    const id = p.ids.get(noeudId) as string;
    return [
      `  <bpmndi:BPMNDiagram id="${id}_Diagramme">`,
      `    <bpmndi:BPMNPlane id="${id}_Plan" bpmnElement="${id}">`,
      ...formesDuPlan(contenu, 0),
      '    </bpmndi:BPMNPlane>',
      '  </bpmndi:BPMNDiagram>',
      ...plansDesReplies(contenu),
    ];
  });

const diagrammeXml = (participants: readonly Participant[]): string => {
  const formes: string[] = [];
  for (const p of participants) {
    const { disposition: d, dy } = p;
    const haut = (d.couloirs[0]?.y ?? 0) + dy;
    const hauteur = d.couloirs.reduce((total, c) => total + c.hauteur, 0);
    formes.push(
      `      <bpmndi:BPMNShape id="Participant_${p.cle}_di" bpmnElement="Participant_${p.cle}" isHorizontal="true">`,
      `        ${bornes(X_PARTICIPANT, haut, d.largeur - X_PARTICIPANT, hauteur)}`,
      '      </bpmndi:BPMNShape>',
    );
    d.couloirs.forEach((c, i) =>
      formes.push(
        `      <bpmndi:BPMNShape id="${idDuCouloir(p.cle, i)}_di" bpmnElement="${idDuCouloir(p.cle, i)}" isHorizontal="true">`,
        `        ${bornes(X_COULOIRS, c.y + dy, d.largeur - X_COULOIRS, c.hauteur)}`,
        '      </bpmndi:BPMNShape>',
      ),
    );
    formes.push(...formesDuPlan(p, dy));
    d.piscines.forEach((piscine, k) =>
      formes.push(
        `      <bpmndi:BPMNShape id="${idDuPartenaire(p.cle, k)}_di" bpmnElement="${idDuPartenaire(p.cle, k)}" isHorizontal="true">`,
        `        ${bornes(X_PARTICIPANT, piscine.y + dy, d.largeur - X_PARTICIPANT, piscine.hauteur)}`,
        '      </bpmndi:BPMNShape>',
      ),
    );
    // Une tâche marquée est plus haute dans le fichier : le flux qui part de son bas, ou y arrive, s'arrête à son bord.
    const auBord = (f: (typeof d.flux)[number]): readonly (readonly [number, number])[] => {
      const place = d.noeuds.find((x) => x.id === f.noeud);
      if (!place || !MARQUEES.has(p.graphe.noeuds.find((x) => x.id === f.noeud)?.genre)) return f.points;
      return f.points.map(([x, y]) => [x, y === place.y + place.demiHauteur ? place.y + HAUTEUR_TACHE_MARQUEE / 2 : y]);
    };
    d.flux.forEach((f) =>
      formes.push(
        `      <bpmndi:BPMNEdge id="${idDuMessage(p.ids.get(f.noeud) as string)}_di" bpmnElement="${idDuMessage(p.ids.get(f.noeud) as string)}">`,
        ...auBord(f).map(([x, y]) => `        <di:waypoint x="${n(x)}" y="${n(y + dy)}" />`),
        '      </bpmndi:BPMNEdge>',
      ),
    );
  }
  return [
    '  <bpmndi:BPMNDiagram id="Diagramme_1">',
    '    <bpmndi:BPMNPlane id="Diagramme_1_Plan" bpmnElement="Collaboration_1">',
    ...formes,
    '    </bpmndi:BPMNPlane>',
    '  </bpmndi:BPMNDiagram>',
    ...participants.flatMap(plansDesReplies),
  ].join('\n');
};

/**
 * Les escalades qu'un plan fait remonter, et les erreurs qu'y lancent les échecs de sous-processus, contenu des
 * sous-processus repliés compris : chacune est déclarée à part.
 */
const escaladesDe = (p: Plan): string[] => [
  ...p.graphe.noeuds.flatMap((n) => {
    const ref = p.ids.get(n.id) as string;
    if (n.genre === 'escalade' || n.genre === 'fin-escalade') return [`  <bpmn:escalation id="${ref}_Escalade"${nom(n.libelle)} escalationCode="${ref}_Escalade" />`];
    if (n.genre === 'fin-erreur') return [`  <bpmn:error id="${ref}_Erreur"${nom(n.libelle)} errorCode="${ref}_Erreur" />`];
    return [];
  }),
  ...[...p.replies.values()].flatMap(escaladesDe),
];

/**
 * Le fichier BPMN 2.0 d'un processus de l'atelier, processus appelés inclus.
 * Rend `null` si le processus n'existe pas : rien à proposer.
 */
export const exporterEnBpmn = (atelier: Atelier, processusId: Id, langue: Langue = 'fr'): string | null => {
  const liste = processusDiffuses(atelier, processusId);
  if (!liste.length) return null;
  const entrepots: Entrepots = [];
  const participants = preparer(liste, creerNommer(), entrepots);
  const cleDe = new Map(participants.map((p) => [p.processus.id, p.cle]));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"' +
      ' xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"' +
      ' xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"' +
      ' xmlns:di="http://www.omg.org/spec/DD/20100524/DI"' +
      ' id="Definitions_1" targetNamespace="urn:atelier-de-processus"' +
      ' exporter="candyBPM" exporterVersion="1">',
    '  <bpmn:collaboration id="Collaboration_1">',
    ...participants.map(
      (p) => `    <bpmn:participant id="Participant_${p.cle}"${nom(titre(p.processus, langue))} processRef="${idDuProcessus(p.cle)}" />`,
    ),
    // Le schéma XML veut tous les participants avant le premier flux de message.
    ...participants.flatMap((p) => collaborationDesPartenaires(p).participants),
    ...participants.flatMap((p) => collaborationDesPartenaires(p).messages),
    '  </bpmn:collaboration>',
    ...participants.flatMap(escaladesDe),
    ...entrepots.map((b) => `  <bpmn:dataStore id="${b.id}"${nom(b.nom)} />`),
    ...participants.map((p) => processusXml(p, cleDe, langue, atelier)),
    diagrammeXml(participants),
    '</bpmn:definitions>',
    '',
  ].join('\n');
};
