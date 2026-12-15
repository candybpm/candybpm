/**
 * « On fait remonter un problème » : dans un sous-processus, une étape fait remonter un problème à qui en répond,
 * sans tout arrêter ; le bord du sous-processus le rattrape et lance, à côté, ce qu'on fait alors.
 * Récit, fichier, bonne formation, graphe, schéma, lecture, pas à pas, jetons, coach, procédure et BPMN.
 * Sur le schéma : l'événement intermédiaire d'escalade émis, et l'escalade de bordure non interruptive.
 */
import { describe, expect, it } from 'vitest';
import {
  acteurs,
  ajouterImprevu,
  creerActivite,
  creerEscalade,
  creerImprevu,
  creerSousProcessus,
  interrompt,
  lireFichier,
  reformulerChemin,
  reformulerEtape,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Imprevu,
  type Processus,
  type SousProcessus,
} from '@atelier/domaine';
import {
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  intitulerLePas,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/**
 * On justifie les comptes ; en rapprochant les relevés, le comptable fait remonter un écart qui dépasse sa délégation,
 * et continue. Le bord du sous-processus le rattrape : le directeur financier arbitre l'écart, à côté.
 */
const exemple = (replie = false): { p: Processus; sp: SousProcessus; escalade: Imprevu; leve: string } => {
  const gen = compteur();
  const leve = creerEscalade(gen, '', 'Le montant dépasse ma délégation');
  const escalade = creerImprevu(gen, 'escalade', 'Écart à arbitrer', [creerActivite(gen, 'Directeur financier', 'Arbitrer l’écart')]);
  const sp: SousProcessus = {
    ...creerSousProcessus(gen, 'Comptable', 'Justifier les comptes', [creerActivite(gen, '', 'Rapprocher les relevés'), leve, creerActivite(gen, '', 'Passer les écritures')]),
    imprevus: [escalade],
    ...(replie ? { replie: true as const } : {}),
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Comptable', 'Éditer la balance'), sp], { nom: 'Clôturer le mois' });
  return { p, sp, escalade, leve: leve.id };
};

/** Franchit le pas qui passe par ce symbole. */
const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string): Marquage => {
  const pas = situer(g, m).pas.find((p) => p.noeudId === noeudId);
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};

describe('« On fait remonter un problème », l’escalade d’un sous-processus', () => {
  it('se rattrape sur le bord d’un sous-processus seulement, au plus une fois, sans issue à choisir', () => {
    const gen = compteur();
    const activite = creerActivite(gen, 'A', 'Traiter');
    const sp = creerSousProcessus(gen, 'B', 'Préparer', [creerEscalade(gen, '', 'Trop cher')]);
    const p = processusAvec(gen, [activite, sp]);
    const escalade = creerImprevu(gen, 'escalade', '', [], { libelle: 'ignorée' });
    expect(escalade.fin).toBeNull();
    expect(interrompt(escalade)).toBe(false);
    // Une activité ne rattrape pas d'escalade ; un sous-processus ne prévoit rien d'autre sur son bord.
    expect(ajouterImprevu(p, activite.id, escalade)).toMatchObject({ ok: false, refus: { motif: 'pas-un-sous-processus' } });
    expect(ajouterImprevu(p, sp.id, creerImprevu(gen, 'delai'))).toMatchObject({ ok: false, refus: { motif: 'pas-une-activite' } });
    const pose = ajouterImprevu(p, sp.id, { ...escalade, fin: { libelle: 'forcée' } });
    expect(pose.ok && (pose.valeur.etapes[1] as SousProcessus).imprevus).toEqual([escalade]);
    const encore = pose.ok ? ajouterImprevu(pose.valeur, sp.id, creerImprevu(gen, 'escalade')) : null;
    expect(encore).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'escalade' } });
    // On la nomme, sans issue : elle s'achève toujours sur sa propre fin.
    const dit = pose.ok ? reformulerChemin(pose.valeur, escalade.id, { libelle: 'Écart', fin: { libelle: 'Arrêt' } }) : null;
    expect(dit?.ok && (dit.valeur.etapes[1] as SousProcessus).imprevus?.[0]).toMatchObject({ libelle: 'Écart', fin: null });
    // Retirée, le sous-processus redevient exactement ce qu'il était ; son contenu, lui, ne se retire pas.
    const retire = dit?.ok ? retirerChemin(dit.valeur, escalade.id) : null;
    expect(retire?.ok && retire.valeur.etapes[1]).toEqual(sp);
    expect(retirerChemin(p, sp.chemins[0]!.id)).toMatchObject({ ok: false, refus: { motif: 'chemins-fixes' } });
    // L'étape qui fait remonter se reformule comme une autre.
    const reformule = reformulerEtape(p, sp.chemins[0]!.etapes[0]!.id, { libelle: 'Hors budget' });
    expect(reformule.ok && (reformule.valeur.etapes[1] as SousProcessus).chemins[0]?.etapes[0]).toMatchObject({ type: 'escalade', libelle: 'Hors budget' });
  });

  it('se relit à l’identique dans un fichier, et un fichier qui la mettrait ailleurs est refusé', () => {
    const { p } = exemple();
    const fichier = versFichier({ processus: { [p.id]: p } }, p.id);
    expect(fichier).not.toBeNull();
    if (!fichier) return;
    const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    const brut = JSON.parse(JSON.stringify(fichier));
    // Sur une activité, une escalade est un fichier mal formé.
    brut.processus.etapes[0].imprevus = [{ id: 'x', nature: 'escalade', libelle: '', etapes: [], fin: null }];
    expect(lireFichier(brut).ok).toBe(false);
    // Avec une issue, aussi : elle s'achève toujours sur sa propre fin.
    const issue = JSON.parse(JSON.stringify(fichier));
    issue.processus.etapes[1].imprevus[0].fin = { libelle: 'Arrêt' };
    expect(lireFichier(issue).ok).toBe(false);
  });

  it('ne se fait remonter que d’un sous-processus, qui doit en faire remonter une s’il la rattrape', () => {
    const gen = compteur();
    const dehors = creerEscalade(gen, 'A', 'Perdue');
    expect(verifierBonneFormation(processusAvec(gen, [dehors]))).toEqual([{ code: 'escalade-hors-sous-processus', etapeId: dehors.id }]);
    const sourd: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]), imprevus: [creerImprevu(gen, 'escalade')] };
    expect(verifierBonneFormation(processusAvec(gen, [sourd]))).toEqual([{ code: 'escalade-jamais-lancee', etapeId: sourd.id }]);
    // Le chemin du bord est hors du cadre : il peut arrêter le processus, ce que son contenu ne peut pas.
    expect(verifierBonneFormation(exemple().p)).toEqual([]);
  });

  it('donne au graphe une escalade émise dans le cadre, et sur son bord un chemin qui sort, chez qui tranche', () => {
    const { p, sp, escalade, leve } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    expect(parId.get(leve)).toMatchObject({ genre: 'escalade', acteur: 'Comptable', dans: sp.id });
    const bord = parId.get(escalade.id);
    expect(bord).toMatchObject({ genre: 'bordure-escalade', accroche: sp.id, libelle: 'Écart à arbitrer' });
    expect(bord?.dans).toBeUndefined();
    const arbitrer = g.noeuds.find((n) => n.libelle === 'Arbitrer l’écart');
    expect(arbitrer).toMatchObject({ acteur: 'Directeur financier' });
    expect(arbitrer?.dans).toBeUndefined();
    expect(parId.get(`${escalade.id}:fin`)).toMatchObject({ genre: 'fin', finDEscalade: true });
    // Aucune flèche n'arrive sur le bord ; le chemin qui en part ne rejoint pas la suite.
    expect(g.arcs.some((a) => a.vers === escalade.id)).toBe(false);
    expect(acteurs(p)).toEqual(['Comptable', 'Directeur financier']);
    // Replié, le sous-processus est une boîte : l'escalade se pose sur elle.
    const replie = projeterEnGrapheDeFlux(exemple(true).p);
    expect(replie.noeuds.find((n) => n.genre === 'bordure-escalade')).toMatchObject({ accroche: sp.id });
    expect(replie.noeuds.some((n) => n.id === sp.id && n.genre === 'sous-processus')).toBe(true);
  });

  it('se dessine sur le bas du cadre, et son chemin passe dessous puis sort par la droite', () => {
    const { p, sp, escalade } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    const cadre = d.cadres.find((c) => c.id === sp.id)!;
    const bord = d.noeuds.find((n) => n.id === escalade.id)!;
    expect(bord.y).toBe(cadre.y + cadre.hauteur);
    expect(bord.x).toBeGreaterThan(cadre.x + cadre.largeur / 2);
    expect(bord.x).toBeLessThan(cadre.x + cadre.largeur);
    const chemin = d.arcs.find((a) => g.arcs.find((arc) => arc.id === a.id)?.de === escalade.id)!;
    // Aucun point du chemin n'est dans le cadre, une fois sorti du cercle.
    for (const [x, y] of chemin.points.slice(1)) expect(x > cadre.x && x < cadre.x + cadre.largeur && y < cadre.y + cadre.hauteur, `${x},${y}`).toBe(false);
    expect(Math.max(...chemin.points.map(([x]) => x))).toBeGreaterThan(cadre.x + cadre.largeur);
    // Le directeur financier a son couloir, sous celui du comptable.
    expect(d.couloirs.map((c) => c.acteur)).toEqual(['Comptable', 'Directeur financier']);
  });

  it('se lit : la pointe pleine dit qu’on fait remonter, la pointe creuse en pointillés qu’on rattrape sans interrompre', () => {
    const { p, escalade, leve } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    const lu = lire(parId.get(leve)!, g);
    expect(lu.symbole).toBe('Événement intermédiaire d’escalade émis');
    expect(plat(lu.ici)).toContain('fait remonter ce problème : « Le montant dépasse ma délégation »');
    expect(plat(lu.ici)).toContain('Le bord du sous-processus la rattrape');
    const bord = lire(parId.get(escalade.id)!, g);
    expect(bord.symbole).toBe('Escalade de bordure non interruptive');
    expect(plat(bord.ici)).toContain('« Justifier les comptes »');
    expect(plat(lire(parId.get(`${escalade.id}:fin`)!, g).ici)).toContain('Le problème remonté est traité');
    expect(lire(parId.get(leve)!, g, null, 'en').symbole).toBe('Intermediate throwing escalation event');
    // Non rattrapée, elle le dit : personne ne traite le problème.
    const sansBord = exemple();
    const nu = { ...sansBord.p, etapes: sansBord.p.etapes.map((e) => (e.type === 'sous-processus' ? { ...e, imprevus: [] } : e)) };
    const gNu = projeterEnGrapheDeFlux(nu);
    expect(plat(lire(gNu.noeuds.find((n) => n.genre === 'escalade')!, gNu).ici)).toContain('personne ne traite ce problème');
    const cles = legende(g).map((e) => e.cle);
    expect(cles).toContain('escalade');
    expect(cles).toContain('bordure-escalade');
  });

  it('se déroule : l’escalade laisse passer le jeton et en lance un second sur le chemin du bord', () => {
    const { p, escalade, leve } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = passer(g, m, g.noeuds.find((n) => n.libelle === 'Éditer la balance')!.id);
    m = passer(g, m, `${p.etapes[1]!.id}:debut`);
    m = passer(g, m, g.noeuds.find((n) => n.libelle === 'Rapprocher les relevés')!.id);
    const pas = situer(g, m).pas.find((x) => x.noeudId === leve)!;
    expect(pas.poses).toHaveLength(2);
    expect(plat(intitulerLePas(g, pas))).toBe('Comptable fait remonter : « Le montant dépasse ma délégation »');
    m = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, m))).toContain('un second jeton part, à côté');
    // Le bord n'est pas un pas à part : son chemin a déjà son jeton.
    expect(situer(g, m).pas.some((x) => x.noeudId === escalade.id)).toBe(false);
    const ouverts = situer(g, m).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)?.libelle);
    expect(ouverts).toEqual(expect.arrayContaining(['Passer les écritures', 'Arbitrer l’écart']));
    // Le jeu complet des jetons est sain : rien ne se bloque, tout sert.
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
    expect(jouerLesJetons(projeterEnGrapheDeFlux(exemple(true).p))).toMatchObject({ sain: true, complet: true });
  });

  it('se conseille : dire le problème, prévoir qui le traite, et ce qu’il fait', () => {
    const gen = compteur();
    const sp = creerSousProcessus(gen, 'B', 'Préparer', [creerEscalade(gen, '', '')]);
    const regles = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    expect(regles(processusAvec(gen, [sp]))).toEqual(expect.arrayContaining(['escalade-sans-objet', 'escalade-non-rattrapee']));
    const rattrape: SousProcessus = { ...sp, imprevus: [creerImprevu(gen, 'escalade')] };
    const r = regles(processusAvec(gen, [rattrape]));
    expect(r).toContain('escalade-sans-geste');
    expect(r).not.toContain('escalade-non-rattrapee');
    expect(regles(exemple().p).filter((x) => x.startsWith('escalade'))).toEqual([]);
  });

  it('s’écrit dans la procédure, et s’exporte en BPMN avec une escalade déclarée et un bord qui n’annule rien', () => {
    const { p, sp, escalade } = exemple();
    const procedure = plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id));
    expect(procedure).toContain('**Comptable** fait remonter un problème, et l’on continue sans attendre : Le montant dépasse ma délégation.');
    expect(procedure).toContain('Quand une étape fait remonter un problème (Écart à arbitrer), on le traite à côté');
    expect(procedure).toContain('**Directeur financier**');
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(xml).toMatch(/<bpmn:escalation id="([^"]+)_Escalade" name="Le montant dépasse ma délégation" escalationCode="\1_Escalade" \/>/);
    expect(xml).toMatch(/<bpmn:intermediateThrowEvent [^>]*name="Le montant dépasse ma délégation">[\s\S]*?<bpmn:escalationEventDefinition id="[^"]+" escalationRef="[^"]+_Escalade" \/>/);
    const bord = xml.match(/<bpmn:boundaryEvent [^>]*name="Écart à arbitrer"[^>]*>/)?.[0] ?? '';
    expect(bord).toContain('cancelActivity="false"');
    const idDuSousProcessus = xml.match(/<bpmn:subProcess id="([^"]+)" name="Justifier les comptes"/)?.[1];
    expect(bord).toContain(`attachedToRef="${idDuSousProcessus}"`);
    expect(xml).toMatch(/<bpmn:boundaryEvent [^>]*name="Écart à arbitrer"[^>]*>[\s\S]*?<bpmn:escalationEventDefinition id="[^"]+" \/>/);
    void sp;
    void escalade;
  });
});
