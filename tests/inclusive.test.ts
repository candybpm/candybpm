/**
 * « Selon le cas, on fait l'un, l'autre ou les deux » : la passerelle inclusive. Chaque chemin a sa condition ; un seul,
 * plusieurs ou tous sont suivis, en même temps, et la jonction n'attend que ceux qui ont été pris.
 * Récit, fichier, bonne formation, graphe, schéma, lecture, pas à pas, jetons, coach, procédure et BPMN.
 * Sur le schéma : le losange marqué d'un rond, entre la croix (un seul chemin) et le « + » (tous).
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterChemin,
  creerActivite,
  creerCheminDeDecision,
  creerCheminInclusif,
  creerDecision,
  creerInclusive,
  lireFichier,
  reformulerChemin,
  reformulerEtape,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Etape,
  type Inclusive,
  type Processus,
} from '@atelier/domaine';
import {
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  intitulerLePas,
  jetonsSurLesFleches,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLAttente,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[\u00a0\u202f]/g, ' ');

/** À l'arrivée d'un collaborateur, selon le poste : un badge, un véhicule, ou les deux ; puis on l'accueille. */
const exemple = (): { p: Processus; inc: Inclusive } => {
  const gen = compteur();
  const inc: Inclusive = {
    ...creerInclusive(gen, 'Chargé RH', 'Que demande le poste ?'),
    chemins: [
      creerCheminInclusif(gen, 'Travail sur site', [creerActivite(gen, 'Services généraux', 'Commander le badge')]),
      creerCheminInclusif(gen, 'Déplacements fréquents', [creerActivite(gen, 'Services généraux', 'Attribuer un véhicule')]),
    ],
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Chargé RH', 'Créer le dossier'), inc, creerActivite(gen, 'Manager', 'Accueillir le collaborateur')], { nom: 'Accueillir' });
  return { p, inc };
};

/** Franchit le pas qui passe par ce symbole ; pour l'ouverture inclusive, celui qui prend exactement ces conditions. */
const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string, conditions?: readonly string[]): Marquage => {
  const pas = situer(g, m).pas.find((p) => p.noeudId === noeudId && (conditions === undefined || p.conditions?.join('|') === conditions.join('|')));
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};

const idDe = (g: GrapheDeFlux, libelle: string): string => g.noeuds.find((n) => n.libelle === libelle)!.id;

describe('« Selon le cas », la passerelle inclusive', () => {
  it('se raconte : une question, des chemins à condition, qu’on ajoute, nomme et retire, deux au moins', () => {
    const gen = compteur();
    const inc = creerInclusive(gen, 'A', 'Qu’implique le dossier ?');
    expect(inc.chemins.map((c) => c.condition)).toEqual(['', '']);
    const p = processusAvec(gen, [inc]);
    const plus = ajouterChemin(p, inc.id, gen);
    expect(plus.ok && (plus.valeur.etapes[0] as Inclusive).chemins).toHaveLength(3);
    const dit = reformulerChemin(p, inc.chemins[0]!.id, { condition: 'S’il faut un badge' });
    expect(dit.ok && (dit.valeur.etapes[0] as Inclusive).chemins[0]?.condition).toBe('S’il faut un badge');
    expect(retirerChemin(p, inc.chemins[0]!.id)).toMatchObject({ ok: false, refus: { motif: 'il-faut-deux-chemins' } });
    const moins = plus.ok ? retirerChemin(plus.valeur, inc.chemins[0]!.id) : null;
    expect(moins?.ok && (moins.valeur.etapes[0] as Inclusive).chemins).toHaveLength(2);
    const reformule = reformulerEtape(p, inc.id, { libelle: 'Que demande le poste ?', acteur: 'B' });
    expect(reformule.ok && reformule.valeur.etapes[0]).toMatchObject({ type: 'inclusive', libelle: 'Que demande le poste ?', acteur: 'B' });
  });

  it('se relit à l’identique dans un fichier, et un chemin sans condition y est refusé', () => {
    const { p } = exemple();
    const fichier = versFichier({ processus: { [p.id]: p } }, p.id);
    expect(fichier).not.toBeNull();
    if (!fichier) return;
    const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    const brut = JSON.parse(JSON.stringify(fichier));
    delete brut.processus.etapes[1].chemins[0].condition;
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('ne laisse aucun chemin arrêter le processus : sa jonction attendrait un chemin pris qui n’arrive jamais', () => {
    const gen = compteur();
    const question = { ...creerDecision(gen, 'A', 'Complet ?'), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Refusé' })] };
    const inc: Inclusive = { ...creerInclusive(gen, 'A', 'Quoi ?'), chemins: [creerCheminInclusif(gen, 'X', [question]), creerCheminInclusif(gen, 'Y', [creerActivite(gen, 'A', 'Faire')])] };
    expect(verifierBonneFormation(processusAvec(gen, [inc]))).toEqual([{ code: 'fin-dans-inclusive', cheminId: question.chemins[1]!.id, inclusiveId: inc.id }]);
    expect(verifierBonneFormation(exemple().p)).toEqual([]);
  });

  it('donne au graphe une ouverture et une jonction inclusives ; chaque flèche dit sa condition, ou le chemin qu’elle referme', () => {
    const { p, inc } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === inc.id)).toMatchObject({ genre: 'ouverture-inclusive', libelle: 'Que demande le poste ?', acteur: 'Chargé RH' });
    expect(g.noeuds.find((n) => n.id === `${inc.id}:jonction`)).toMatchObject({ genre: 'jonction-inclusive' });
    expect(g.arcs.filter((a) => a.de === inc.id).map((a) => a.libelle)).toEqual(['Travail sur site', 'Déplacements fréquents']);
    expect(g.arcs.filter((a) => a.vers === `${inc.id}:jonction`).map((a) => a.brin)).toEqual(inc.chemins.map((c) => c.id));
    // Sur le schéma, ses chemins ont chacun leur piste, entre l'ouverture et la jonction.
    const d = disposer(g);
    const [badge, vehicule] = [idDe(g, 'Commander le badge'), idDe(g, 'Attribuer un véhicule')].map((id) => d.noeuds.find((n) => n.id === id)!);
    const [ouverture, jonction] = [inc.id, `${inc.id}:jonction`].map((id) => d.noeuds.find((n) => n.id === id)!);
    expect(badge!.x).toBe(vehicule!.x);
    expect(badge!.y).not.toBe(vehicule!.y);
    expect(ouverture!.x).toBeLessThan(badge!.x);
    expect(jonction!.x).toBeGreaterThan(badge!.x);
  });

  it('écrit chaque condition à sa place, même quand une branche doit sortir par la droite faute de place dessous', () => {
    // Le cas de l'atelier : une fin posée sous le losange, dans sa colonne ; la seconde branche sort par la droite.
    const gen = compteur();
    const essai: Etape = { ...creerActivite(gen, 'A', 'Suivre l’essai'), imprevus: [{ id: 'trop-long', nature: 'delai', libelle: 'Trop long', etapes: [creerActivite(gen, 'A', 'Notifier')], fin: { libelle: 'Contrat rompu' } }] };
    const suite = creerActivite(gen, 'A', 'Confirmer');
    const inc: Inclusive = {
      ...creerInclusive(gen, 'A', 'Dossier ?'),
      chemins: [creerCheminInclusif(gen, 'Dossier blanc', [creerActivite(gen, 'A', 'Valider')]), creerCheminInclusif(gen, 'Dossier rouge', [creerActivite(gen, 'A', 'Envoyer au SI')])],
    };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen, 'A', 'Accueillir'), essai, suite, inc]));
    const d = disposer(g);
    const sortants = g.arcs.filter((a) => a.de === inc.id).map((a) => d.arcs.find((t) => t.id === a.id)!);
    expect(sortants).toHaveLength(2);
    const [blanc, rouge] = sortants as [(typeof sortants)[0], (typeof sortants)[0]];
    const losange = d.noeuds.find((n) => n.id === inc.id)!;
    // La seconde branche sort bien par la droite : c'est là que les libellés se recouvraient.
    expect(rouge.points[0]).toEqual([losange.x + losange.demiLargeur, losange.y]);
    expect(rouge.ancre).not.toEqual(blanc.ancre);
    expect(rouge.ancre[1]).toBeGreaterThan(losange.y);
  });

  it('se lit : le losange à rond suit chaque chemin dont la condition est vraie, et se distingue des deux autres', () => {
    const { p, inc } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    const lu = lire(parId.get(inc.id)!, g);
    expect(lu.symbole).toBe('Passerelle inclusive');
    expect(lu.forme).toBe('Un losange marqué d’un rond');
    expect(plat(lu.regle)).toContain('la croix n’en suit qu’un, le « + » les lance tous');
    expect(plat(lu.ici)).toContain('« Travail sur site », « Déplacements fréquents »');
    const jonction = lire(parId.get(`${inc.id}:jonction`)!, g);
    expect(jonction.symbole).toBe('Passerelle inclusive, en jonction');
    expect(plat(jonction.regle)).toContain('on attend les chemins qui ont été pris, et seulement eux');
    expect(lire(parId.get(inc.id)!, g, null, 'en').symbole).toBe('Inclusive gateway');
    expect(legende(g).map((e) => e.cle)).toEqual(expect.arrayContaining(['ouverture-inclusive', 'jonction-inclusive']));
  });

  it('se déroule : on choisit un chemin, plusieurs ou tous, et la jonction n’attend que ceux-là', () => {
    const { p, inc } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = passer(g, m, idDe(g, 'Créer le dossier'));
    const choix = situer(g, m).pas.filter((x) => x.noeudId === inc.id);
    expect(choix.map((x) => x.conditions)).toEqual([['Travail sur site'], ['Déplacements fréquents'], ['Travail sur site', 'Déplacements fréquents']]);
    expect(plat(intitulerLePas(g, choix[2]!))).toBe('Suivre « Travail sur site » et « Déplacements fréquents »');
    expect(plat(intitulerLePas(g, choix[0]!, 'en'))).toBe('Follow “Travail sur site”');

    // Un seul chemin pris : la jonction le laisse passer dès qu'il arrive, sans attendre l'autre.
    const seul = franchir(m, choix[0]!);
    expect(plat(raconterLePas(g, choix[0]!, seul))).toContain('seule la condition « Travail sur site » est vraie');
    // Ce que retient l'ouverture n'est pas un jeton : il ne se dessine pas.
    expect(Object.values(jetonsSurLesFleches(g, seul)).reduce((a, b) => a + b, 0)).toBe(1);
    const apresBadge = passer(g, seul, idDe(g, 'Commander le badge'));
    const joindre = situer(g, apresBadge).pas.find((x) => x.noeudId === `${inc.id}:jonction`)!;
    expect(joindre).toBeDefined();
    expect(plat(raconterLePas(g, joindre, franchir(apresBadge, joindre)))).toContain('Le seul chemin pris est terminé');

    // Les deux : la jonction attend le second, et le dit.
    let deux = passer(g, m, inc.id, ['Travail sur site', 'Déplacements fréquents']);
    deux = passer(g, deux, idDe(g, 'Commander le badge'));
    const s = situer(g, deux);
    expect(s.pas.some((x) => x.noeudId === `${inc.id}:jonction`)).toBe(false);
    expect(s.attentes).toEqual([{ noeudId: `${inc.id}:jonction`, arrives: 1, attendus: 2, inclusive: true }]);
    expect(plat(raconterLAttente(s.attentes[0]!))).toBe('La jonction inclusive attend : 1 chemin sur les 2 pris est arrivé. Elle n’attend que les chemins dont la condition était vraie.');
    deux = passer(g, deux, idDe(g, 'Attribuer un véhicule'));
    deux = passer(g, deux, `${inc.id}:jonction`);
    deux = passer(g, deux, idDe(g, 'Accueillir le collaborateur'));
    deux = passer(g, deux, 'fin');
    expect(situer(g, deux).termine).toBe(true);

    // Le jeu complet des jetons est sain : quel que soit le choix, rien ne se bloque, tout sert.
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
  });

  it('se conseille : poser la question, dire chaque condition, mettre quelque chose dans chaque chemin', () => {
    const gen = compteur();
    const regles = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    const vide = creerInclusive(gen, 'A', '');
    expect(regles(processusAvec(gen, [vide]))).toEqual(expect.arrayContaining(['decision-sans-question', 'inclusive-condition-absente', 'inclusive-chemin-vide']));
    expect(regles(exemple().p).filter((x) => x.startsWith('inclusive') || x === 'decision-sans-question')).toEqual(['inclusive-sans-defaut']);
  });

  it('s’écrit dans la procédure, et s’exporte en BPMN : une passerelle inclusive qui diverge, une qui converge', () => {
    const { p } = exemple();
    const procedure = plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id));
    expect(procedure).toContain('**Chargé RH** se demande : Que demande le poste ? On suit chaque chemin qui s’applique : un seul, plusieurs ou tous, en même temps.');
    expect(procedure).toContain('- Si « Travail sur site » :');
    expect(procedure).toContain('Une fois terminés les chemins suivis, on reprend la suite.');
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(xml).toMatch(/<bpmn:inclusiveGateway id="[^"]+" name="Que demande le poste \?" gatewayDirection="Diverging"/);
    expect(xml).toMatch(/<bpmn:inclusiveGateway id="[^"]+" gatewayDirection="Converging"/);
    expect(xml).toMatch(/<bpmn:sequenceFlow id="[^"]+" name="Travail sur site"/);
  });
});
