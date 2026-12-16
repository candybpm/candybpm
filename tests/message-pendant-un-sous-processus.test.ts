/**
 * Un message arrive pendant tout un sous-processus : à n'importe quelle étape, il l'arrête, ou se traite à côté pendant
 * qu'il continue. Récit, fichier, graphe, schéma et flux du partenaire, lecture, pas à pas, jetons, coach, procédure,
 * BPMN et retour d'import.
 * Sur le schéma : l'enveloppe de bordure, interruptive ou non, posée sur le cadre.
 */
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerCheminParallele,
  creerEscalade,
  creerImprevu,
  creerParallele,
  creerSousProcessus,
  lireFichier,
  partenaires,
  reformulerChemin,
  verifierBonneFormation,
  versFichier,
  type Imprevu,
  type NatureDImprevu,
  type Processus,
  type SousProcessus,
} from '@atelier/domaine';
import {
  bordsSerres,
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  intitulerLePas,
  jetonsSurLesFleches,
  jouerLesJetons,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  segmentDansBoite,
  situer,
  type GrapheDeFlux,
  type Marquage,
  type Point,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

interface Options {
  readonly aCote?: boolean;
  readonly replie?: boolean;
  readonly issue?: string;
  readonly partenaire?: string;
  readonly avec?: readonly NatureDImprevu[];
  readonly vide?: boolean;
}

/** On prépare une commande en trois étapes, deux en même temps ; le client peut l'annuler à tout moment. */
const exemple = ({ aCote, replie, issue, partenaire = 'Client', avec = [], vide }: Options = {}) => {
  const gen = compteur();
  const message: Imprevu = {
    ...creerImprevu(gen, 'message', 'Annulation du client', [creerActivite(gen, 'Comptable', 'Rembourser')], issue === undefined ? null : { libelle: issue }),
    ...(aCote ? { sansInterrompre: true as const } : {}),
    ...(partenaire ? { partenaire } : {}),
  };
  const autres = avec.map((n) => creerImprevu(gen, n, `Cas ${n}`, [creerActivite(gen, 'Chef', `Traiter ${n}`)]));
  const dedans = [
    { ...creerParallele(gen), chemins: ['Emballer', 'Éditer le bon'].map((l) => ({ ...creerCheminParallele(gen), etapes: [creerActivite(gen, '', l)] })) },
    ...(avec.includes('escalade') ? [creerEscalade(gen, '', 'Cas escalade')] : []),
    creerActivite(gen, '', 'Étiqueter'),
  ];
  const ordre: readonly NatureDImprevu[] = ['escalade', 'relance', 'message', 'delai', 'echec'];
  const sp: SousProcessus = {
    ...creerSousProcessus(gen, 'Magasinier', 'Préparer la commande', vide ? [] : dedans),
    imprevus: [message, ...autres].sort((a, b) => ordre.indexOf(a.nature) - ordre.indexOf(b.nature)),
    ...(replie ? { replie: true as const } : {}),
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Vendeur', 'Enregistrer'), sp, creerActivite(gen, 'Vendeur', 'Expédier')], { nom: 'Servir une commande' });
  return { p, sp, message };
};
const LES_AUTRES: readonly NatureDImprevu[] = ['escalade', 'relance', 'delai', 'echec'];

const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string): Marquage => {
  const pas = situer(g, m).pas.find((x) => x.noeudId === noeudId);
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};
const parLibelle = (g: GrapheDeFlux, libelle: string): string => g.noeuds.find((n) => n.libelle === libelle)!.id;
const offerts = (g: GrapheDeFlux, m: Marquage): string[] => situer(g, m).pas.map((x) => x.noeudId);
/** Dans le sous-processus, ses deux branches ouvertes. */
const dansLeCadreOuvert = (g: GrapheDeFlux, sp: SousProcessus): Marquage =>
  [parLibelle(g, 'Enregistrer'), `${sp.id}:debut`, g.noeuds.find((n) => n.genre === 'ouverture-parallele')!.id].reduce((m, id) => passer(g, m, id), commencer(g));

describe('Un message pendant tout un sous-processus', () => {
  it('se raconte, change d’effet, nomme son partenaire, et se relit à l’identique', () => {
    const { p, sp, message } = exemple({ avec: LES_AUTRES, issue: 'Commande annulée' });
    expect(sp.imprevus!.map((i) => i.nature)).toEqual(['escalade', 'relance', 'message', 'delai', 'echec']);
    expect(partenaires(p)).toEqual(['Client']);
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id))));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    const aCote = reformulerChemin(p, message.id, { sansInterrompre: true });
    if (!aCote.ok) throw new Error('refusé');
    const change = (aCote.valeur.etapes[1] as SousProcessus).imprevus!.find((i) => i.id === message.id)!;
    expect(change).toMatchObject({ sansInterrompre: true, partenaire: 'Client', fin: null });
  });

  it('se lit : il arrête toutes les étapes, ou les laisse continuer, déplié comme replié', () => {
    for (const replie of [false, true])
      for (const aCote of [false, true]) {
        const { p, message } = exemple({ replie, aCote });
        const g = projeterEnGrapheDeFlux(p);
        const n = g.noeuds.find((x) => x.id === message.id)!;
        expect(n.genre).toBe(aCote ? 'bordure-message-a-cote' : 'bordure-message');
        const [fr, en] = (['fr', 'en'] as const).map((l) => plat(lire(n, g, null, l).ici)) as [string, string];
        expect(fr).toContain('Si ce message arrive pendant le sous-processus « Préparer la commande », « Annulation du client »');
        expect(fr).toContain(aCote ? 'sans arrêter le sous-processus : ses étapes continuent en même temps' : 'on l’arrête, quelle que soit l’étape atteinte');
        expect(fr).toContain('Client');
        expect(en).toContain(aCote ? 'without stopping the sub-process' : 'the sub-process is stopped, whatever step it has reached');
        if (aCote) expect(g.noeuds.find((x) => x.id === `${message.id}:fin`)).toMatchObject({ finDuMessage: true });
      }
  });

  it('se déroule : il arrive tant qu’un jeton est dans le cadre, et arrête tous ceux qui y sont', () => {
    const { p, sp, message } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(offerts(g, commencer(g))).not.toContain(message.id);
    const m = dansLeCadreOuvert(g, sp);
    const pas = situer(g, m).pas.find((x) => x.noeudId === message.id)!;
    expect(pas.arretDuCadre?.arretes).toBe(2);
    expect(plat(intitulerLePas(g, pas))).toBe('Le message arrive et arrête le sous-processus : « Annulation du client »');
    expect(intitulerLePas(g, pas, 'en')).toContain('stops the sub-process');
    const apres = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, apres))).toContain('L’enveloppe posée sur le bord du cadre l’interrompt tout entier : les 2 jetons qui y étaient en cours s’arrêtent');
    expect(raconterLePas(g, pas, apres, 'en')).toContain('the 2 tokens under way in it stop');
    expect(offerts(g, apres)).toEqual([parLibelle(g, 'Rembourser')]);
  });

  it('se déroule : traité à côté, il laisse les jetons du cadre, ne part qu’une fois, et n’arrive plus une fois sorti', () => {
    const { p, sp, message } = exemple({ aCote: true });
    const g = projeterEnGrapheDeFlux(p);
    let m = dansLeCadreOuvert(g, sp);
    const avant = jetonsSurLesFleches(g, m);
    const pas = situer(g, m).pas.find((x) => x.noeudId === message.id)!;
    m = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, m))).toContain('ce qui est en cours dans le cadre y reste, et un autre jeton part traiter le message');
    expect(raconterLePas(g, pas, m, 'en')).toContain('what is under way in the frame stays there');
    expect(jetonsSurLesFleches(g, m)).toMatchObject(avant);
    expect(offerts(g, m)).not.toContain(message.id);
    for (const id of ['Emballer', 'Éditer le bon'].map((l) => parLibelle(g, l))) m = passer(g, m, id);
    m = passer(g, m, g.noeuds.find((n) => n.genre === 'jonction-parallele')!.id);
    m = passer(g, m, parLibelle(g, 'Étiqueter'));
    m = passer(g, m, `${sp.id}:fin`);
    expect(offerts(g, m)).toEqual(expect.arrayContaining([parLibelle(g, 'Expédier'), parLibelle(g, 'Rembourser')]));
    expect(offerts(g, m)).not.toContain(message.id);
  });

  it('donne un jeu de jetons sain dans tous les cas', () => {
    for (const aCote of [false, true])
      for (const replie of [false, true])
        for (const issue of aCote ? [undefined] : [undefined, 'Commande annulée']) {
          const { p } = exemple({ aCote, replie, ...(issue ? { issue } : {}), avec: ['relance', 'delai'] });
          expect(verifierBonneFormation(p)).toEqual([]);
          expect(jouerLesJetons(projeterEnGrapheDeFlux(p)), `${aCote} ${replie} ${issue}`).toMatchObject({ sain: true, complet: true });
        }
  });

  it('relie le cercle du cadre à la piscine du partenaire, sans traverser un symbole ; sans partenaire, aucun flux', () => {
    for (const replie of [false, true])
      for (const avec of [[], LES_AUTRES]) {
        const { p, message } = exemple({ replie, avec });
        const g = projeterEnGrapheDeFlux(p);
        const d = disposer(g);
        const cercle = d.noeuds.find((n) => n.id === message.id)!;
        const flux = d.flux.find((f) => f.noeud === message.id)!;
        expect(flux).toMatchObject({ partenaire: 'Client', emis: false });
        const bout = flux.points.at(-1)!;
        expect(Math.hypot(bout[0] - cercle.x, bout[1] - cercle.y)).toBeLessThan(17);
        for (const n of d.noeuds.filter((x) => x.id !== message.id))
          flux.points.slice(1).forEach((q, i) =>
            expect(segmentDansBoite(flux.points[i] as Point, q, { gauche: n.x - n.demiLargeur, droite: n.x + n.demiLargeur, haut: n.y - n.demiHauteur, bas: n.y + n.demiHauteur }), `${n.id} ${replie}`).toBe(false),
          );
      }
    expect(disposer(projeterEnGrapheDeFlux(exemple({ partenaire: '' }).p)).flux).toEqual([]);
  });

  it('se pose à cinq sur un même bord sans que deux cercles se touchent, replié, déplié ou vide ; replié, le « + » remonte', () => {
    for (const replie of [false, true])
      for (const vide of [false, true]) {
        const { p, sp } = exemple({ replie, vide, avec: LES_AUTRES });
        const g = projeterEnGrapheDeFlux(p);
        const d = disposer(g);
        const xs = d.noeuds.filter((n) => g.noeuds.find((x) => x.id === n.id)?.accroche === sp.id).map((n) => n.x).sort((a, b) => a - b);
        expect(xs).toHaveLength(5);
        for (const [i, x] of xs.slice(1).entries()) expect(x - (xs[i] as number), `${replie} ${vide}`).toBeGreaterThanOrEqual(30);
        const boite = g.noeuds.find((n) => n.id === sp.id);
        expect(boite ? bordsSerres(g, boite) : false).toBe(replie);
      }
    const seul = projeterEnGrapheDeFlux(exemple({ replie: true }).p);
    expect(seul.noeuds.some((n) => bordsSerres(seul, n))).toBe(false);
  });

  it('se conseille comme sur une activité : un nom, un partenaire, un geste', () => {
    const gen = compteur();
    const regles = (i: Imprevu): string[] => {
      const p = processusAvec(gen, [{ ...creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]), imprevus: [i] }]);
      return coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    };
    const nu = creerImprevu(gen, 'message');
    expect(regles(nu)).toEqual(expect.arrayContaining(['imprevu-sans-objet', 'message-sans-partenaire']));
    expect(regles(nu)).not.toContain('message-sans-geste');
    expect(regles({ ...nu, libelle: 'Annulation', partenaire: 'Client', sansInterrompre: true })).toContain('message-sans-geste');
  });

  it('s’écrit dans la procédure, s’exporte en BPMN, et revient tel quel', () => {
    for (const replie of [false, true])
      for (const aCote of [false, true]) {
        const { p } = exemple({ replie, aCote, ...(aCote ? {} : { issue: 'Commande annulée' }) });
        const atelier = { processus: { [p.id]: p } };
        const procedure = plat(exporterEnProcedure(atelier, p.id));
        expect(procedure).toContain('Si ce message arrive pendant le sous-processus (Annulation du client), envoyé par Client hors du processus, ');
        expect(procedure).toContain(aCote ? 'on le traite sans arrêter le sous-processus :' : 'on l’arrête, quelle que soit l’étape atteinte :');
        expect(procedure.includes('le message est traité ; le sous-processus, lui, continue.')).toBe(aCote);
        expect(exporterEnProcedure(atelier, p.id, 'en')).toContain(aCote ? 'handle it without stopping the sub-process:' : 'stop it, whatever step it has reached:');
        const xml = exporterEnBpmn(atelier, p.id)!;
        const id = xml.match(/<bpmn:subProcess id="([^"]+)"/)?.[1];
        const bord = xml.match(/<bpmn:boundaryEvent [^>]*name="Annulation du client"[^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/)?.[0] ?? '';
        expect(bord).toContain(`attachedToRef="${id}" cancelActivity="${!aCote}"`);
        expect(bord).toContain('<bpmn:messageEventDefinition');
        expect(xml).toMatch(new RegExp(`<bpmn:messageFlow [^>]*targetRef="${bord.match(/id="([^"]+)"/)?.[1]}"`));
        const relu = importerBpmn(xml, compteur());
        if (!relu.ok) throw new Error('refusé');
        const q = relu.processus.find((x) => x.id === relu.principal) as Processus;
        const sp = q.etapes.find((e): e is SousProcessus => e.type === 'sous-processus')!;
        expect(sp.imprevus).toHaveLength(1);
        expect(sp.imprevus![0]).toMatchObject({ nature: 'message', libelle: 'Annulation du client', partenaire: 'Client', fin: aCote ? null : { libelle: 'Commande annulée' } });
        expect(sp.imprevus![0]!.sansInterrompre).toBe(aCote ? true : undefined);
      }
  });
});
