/**
 * Le sous-processus déplié, de bout en bout : récit, fichier, bonne formation, graphe, mise en page, BPMN,
 * lecture, pas à pas, coach et procédure. Des étapes rangées sous un nom doivent se dessiner dans un cadre,
 * tenir dans le couloir de leur acteur, et se replier en un rectangle « + » sans rien perdre.
 */
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, it } from 'vitest';
import {
  ajouterProcessus,
  atelierVide,
  creerActivite,
  creerCheminDeDecision,
  creerDecision,
  creerSousProcessus,
  lireFichier,
  reformulerEtape,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Atelier,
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
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

/** Les espaces insécables sont vérifiées ailleurs ; ici, on lit le sens. */
const plat = (texte: string | null): string => (texte ?? '').replace(/ /g, ' ');

const exemple = (replie = false): { p: Processus; sp: SousProcessus; releves: string; regulariser: string; valider: string } => {
  const gen = compteur();
  // La seconde étape porte un autre acteur : le sous-processus impose le sien, un seul couloir.
  const releves = creerActivite(gen, '', 'Rapprocher les relevés bancaires');
  const regulariser = creerActivite(gen, 'Stagiaire', 'Passer les écritures de régularisation');
  const base = creerSousProcessus(gen, 'Comptable', 'Justifier les comptes', [releves, regulariser]);
  const sp: SousProcessus = replie ? { ...base, replie: true } : base;
  const valider = creerActivite(gen, 'Directeur financier', 'Valider la clôture');
  const p = processusAvec(gen, [creerActivite(gen, 'Logiciel comptable', 'Éditer la balance', 'logiciel'), sp, valider]);
  return { p, sp, releves: releves.id, regulariser: regulariser.id, valider: valider.id };
};

const atelierDe = (p: Processus): Atelier => {
  const r = ajouterProcessus(atelierVide(), p);
  if (!r.ok) throw new Error(r.refus.motif);
  return r.valeur;
};

describe('le sous-processus dans le récit', () => {
  it('se crée avec un seul chemin, celui de son contenu, que l’on ne retire pas', () => {
    const { p, sp } = exemple();
    expect(sp).toMatchObject({ type: 'sous-processus', acteur: 'Comptable', libelle: 'Justifier les comptes' });
    expect(sp.chemins).toHaveLength(1);
    expect(sp.replie).toBeUndefined();
    const r = retirerChemin(p, sp.chemins[0]!.id);
    expect(r.ok ? null : r.refus.motif).toBe('chemins-fixes');
  });

  it('se replie et se déplie ; déplié, il ne garde aucune trace du repli', () => {
    const { p, sp } = exemple();
    const replie = reformulerEtape(p, sp.id, { replie: true });
    if (!replie.ok) throw new Error(replie.refus.motif);
    expect(replie.valeur.etapes[1]).toMatchObject({ replie: true });
    const deplie = reformulerEtape(replie.valeur, sp.id, { replie: false });
    if (!deplie.ok) throw new Error(deplie.refus.motif);
    expect('replie' in (deplie.valeur.etapes[1] as object)).toBe(false);
  });

  it('passe par le fichier sans rien perdre, replié ou non ; un fichier mal formé est refusé', () => {
    for (const replie of [false, true]) {
      const { p } = exemple(replie);
      const fichier = versFichier(atelierDe(p), p.id);
      const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
      expect(relu.ok).toBe(true);
      if (relu.ok) expect(relu.fichier.processus).toEqual(p);
    }
    const { p, sp } = exemple();
    const casse = (modif: (e: Record<string, unknown>) => void) => {
      const fichier = JSON.parse(JSON.stringify(versFichier(atelierDe(p), p.id))) as { processus: { etapes: Record<string, unknown>[] } };
      const etape = fichier.processus.etapes.find((e) => e.id === sp.id)!;
      modif(etape);
      return lireFichier(fichier).ok;
    };
    expect(casse((e) => (e.replie = false))).toBe(false);
    expect(casse((e) => (e.chemins = []))).toBe(false);
    expect(casse((e) => (e.libelle = 3))).toBe(false);
  });

  it('les acteurs du processus ne comptent pas ceux que le sous-processus recouvre', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.some((n) => n.acteur === 'Stagiaire')).toBe(false);
  });
});

describe('la bonne formation', () => {
  it('signale un chemin qui terminerait le processus depuis un sous-processus : en BPMN, il n’arrêterait que lui', () => {
    const gen = compteur();
    const question = {
      ...creerDecision(gen, '', 'Les comptes sont-ils justifiés ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Clôture reportée' })],
    };
    const sp = creerSousProcessus(gen, 'Comptable', 'Justifier les comptes', [question]);
    const p = processusAvec(gen, [sp]);
    expect(verifierBonneFormation(p)).toContainEqual({ code: 'fin-dans-sous-processus', cheminId: question.chemins[1]!.id, sousProcessusId: sp.id });
  });

  it('un sous-processus bien raconté ne porte aucun constat et son graphe est sain', () => {
    for (const replie of [false, true]) {
      const { p } = exemple(replie);
      expect(verifierBonneFormation(p)).toEqual([]);
      expect(jouerLesJetons(projeterEnGrapheDeFlux(p)).defauts).toEqual([]);
    }
  });
});

describe('le sous-processus dans le graphe de flux', () => {
  it('déplié : un début et une fin à lui, ses étapes dedans, toutes dans le couloir de son acteur', () => {
    const { p, sp, releves, regulariser, valider } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.sousProcessus).toEqual([{ id: sp.id, libelle: 'Justifier les comptes', acteur: 'Comptable' }]);
    const debut = g.noeuds.find((n) => n.genre === 'debut-du-sous-processus')!;
    const fin = g.noeuds.find((n) => n.genre === 'fin-du-sous-processus')!;
    for (const n of [debut, fin, ...g.noeuds.filter((n) => n.id === releves || n.id === regulariser)]) {
      expect(n.dans).toBe(sp.id);
      expect(n.acteur).toBe('Comptable');
    }
    expect(g.arcs.filter((a) => a.de === debut.id).map((a) => a.vers)).toEqual([releves]);
    expect(g.arcs.filter((a) => a.de === regulariser).map((a) => a.vers)).toEqual([fin.id]);
    expect(g.arcs.filter((a) => a.de === fin.id).map((a) => a.vers)).toEqual([valider]);
    expect(g.noeuds.find((n) => n.id === valider)?.dans).toBeUndefined();
  });

  it('replié : un seul rectangle, et rien de son contenu dans le graphe', () => {
    const { p, sp, releves } = exemple(true);
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === sp.id)).toMatchObject({ genre: 'sous-processus', libelle: 'Justifier les comptes', acteur: 'Comptable' });
    expect(g.noeuds.some((n) => n.id === releves || n.dans !== undefined)).toBe(false);
    expect(g.sousProcessus).toEqual([]);
  });
});

describe('la mise en page', () => {
  it('le cadre entoure tout ce qu’il contient, et rien d’autre', () => {
    const { p, sp } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    expect(d.cadres).toHaveLength(1);
    const cadre = d.cadres[0]!;
    expect(cadre.id).toBe(sp.id);
    for (const place of d.noeuds) {
      const dedans = place.x >= cadre.x && place.x <= cadre.x + cadre.largeur && place.y >= cadre.y && place.y <= cadre.y + cadre.hauteur;
      const membre = g.noeuds.find((n) => n.id === place.id)?.dans === sp.id;
      expect(dedans, place.id).toBe(membre);
      if (membre) {
        expect(place.x - place.demiLargeur).toBeGreaterThan(cadre.x);
        expect(place.x + place.demiLargeur).toBeLessThan(cadre.x + cadre.largeur);
      }
    }
  });

  it('la flèche qui entre s’arrête sur le bord du cadre, celle qui sort part du bord opposé', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    const cadre = d.cadres[0]!;
    const debut = g.noeuds.find((n) => n.genre === 'debut-du-sous-processus')!.id;
    const fin = g.noeuds.find((n) => n.genre === 'fin-du-sous-processus')!.id;
    const entree = d.arcs.find((t) => g.arcs.find((a) => a.id === t.id)?.vers === debut)!;
    const sortie = d.arcs.find((t) => g.arcs.find((a) => a.id === t.id)?.de === fin)!;
    expect(entree.points.at(-1)?.[0]).toBe(cadre.x);
    expect(sortie.points[0]?.[0]).toBe(cadre.x + cadre.largeur);
    // La pointe ne colle pas au coude : le dernier trait, horizontal, se voit.
    const [avant, pointe] = entree.points.slice(-2) as [[number, number], [number, number]];
    expect(avant[1]).toBe(pointe[1]);
    expect(pointe[0] - avant[0]).toBeGreaterThanOrEqual(20);
  });

  it('replié, il n’y a pas de cadre', () => {
    expect(disposer(projeterEnGrapheDeFlux(exemple(true).p)).cadres).toEqual([]);
  });
});

describe('l’export BPMN', () => {
  type Element = { $type: string; id: string; name?: string; flowElements?: Element[]; sourceRef?: { id: string }; targetRef?: { id: string } };
  type Racine = { rootElements: { $type: string; flowElements?: Element[]; laneSets?: { lanes: { name: string; flowNodeRef?: { id: string }[] }[] }[] }[]; diagrams: { plane: { bpmnElement: { id: string }; planeElement: { bpmnElement: { id: string }; isExpanded?: boolean }[] } }[] };
  const relire = async (xml: string) => {
    const { rootElement, warnings } = await new BpmnModdle().fromXML(xml);
    return { racine: rootElement as unknown as Racine, warnings };
  };

  it('déplié : un subProcess qui contient ses étapes, relié par le bord, dessiné ouvert', async () => {
    const { p } = exemple();
    const xml = exporterEnBpmn(atelierDe(p), p.id)!;
    const { racine, warnings } = await relire(xml);
    expect(warnings).toEqual([]);
    const processus = racine.rootElements.find((e) => e.$type === 'bpmn:Process')!;
    const sp = processus.flowElements!.find((e) => e.$type === 'bpmn:SubProcess')!;
    expect(sp.name).toBe('Justifier les comptes');
    const dedans = sp.flowElements!.map((e) => e.$type);
    expect(dedans.filter((t) => t === 'bpmn:Task')).toHaveLength(2);
    expect(dedans).toContain('bpmn:StartEvent');
    expect(dedans).toContain('bpmn:EndEvent');
    // Les flèches du processus vont au sous-processus lui-même, jamais à son début ni depuis sa fin.
    const flux = processus.flowElements!.filter((e) => e.$type === 'bpmn:SequenceFlow');
    expect(flux.some((f) => f.targetRef?.id === sp.id)).toBe(true);
    expect(flux.some((f) => f.sourceRef?.id === sp.id)).toBe(true);
    // Le couloir du comptable porte le sous-processus, pas ce qu'il contient.
    const couloir = processus.laneSets![0]!.lanes.find((l) => l.name === 'Comptable')!;
    expect(couloir.flowNodeRef!.map((r) => r.id)).toEqual([sp.id]);
    const forme = racine.diagrams[0]!.plane.planeElement.find((e) => e.bpmnElement.id === sp.id)!;
    expect(forme.isExpanded).toBe(true);
  });

  it('replié : le contenu est gardé, dessiné sur un plan à lui, et le rectangle est fermé', async () => {
    const { p } = exemple(true);
    const xml = exporterEnBpmn(atelierDe(p), p.id)!;
    const { racine, warnings } = await relire(xml);
    expect(warnings).toEqual([]);
    const processus = racine.rootElements.find((e) => e.$type === 'bpmn:Process')!;
    const sp = processus.flowElements!.find((e) => e.$type === 'bpmn:SubProcess')!;
    expect(sp.flowElements!.filter((e) => e.$type === 'bpmn:Task').map((e) => e.name)).toEqual(['Rapprocher les relevés bancaires', 'Passer les écritures de régularisation']);
    expect(racine.diagrams.find((d) => d.plane.planeElement.some((e) => e.bpmnElement.id === sp.id))!.plane.planeElement.find((e) => e.bpmnElement.id === sp.id)!.isExpanded).toBe(false);
    expect(racine.diagrams.some((d) => d.plane.bpmnElement.id === sp.id)).toBe(true);
  });
});

describe('la lecture, la légende et le pas à pas', () => {
  it('le début du cadre se lit comme un sous-processus déplié ; une étape dedans dit à quel sous-processus elle appartient', () => {
    const { p, releves } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const debut = g.noeuds.find((n) => n.genre === 'debut-du-sous-processus')!;
    expect(lire(debut, g).symbole).toBe('Sous-processus déplié');
    expect(plat(lire(debut, g).regle)).toContain('un seul couloir');
    expect(lire(debut, g).ici).toContain('Justifier les comptes');
    expect(lire(g.noeuds.find((n) => n.id === releves)!, g).ici).toContain('Justifier les comptes');
    expect(lire(debut, g, null, 'en').symbole).not.toBe(lire(debut, g).symbole);
  });

  it('replié, le rectangle « + » se lit et entre dans la légende', () => {
    const { p, sp } = exemple(true);
    const g = projeterEnGrapheDeFlux(p);
    const lecture = lire(g.noeuds.find((n) => n.id === sp.id)!, g);
    expect(lecture.ici).toContain('Justifier les comptes');
    expect(legende(g).map((e) => e.cle)).toContain('sous-processus');
    expect(legende(projeterEnGrapheDeFlux(exemple().p)).map((e) => e.cle)).toContain('debut-du-sous-processus');
  });

  it('le pas à pas entre dans le sous-processus, le parcourt, puis en sort', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    const intitules: string[] = [];
    for (let i = 0; i < 20; i++) {
      const pas = situer(g, m).pas[0];
      if (!pas) break;
      intitules.push(plat(intitulerLePas(g, pas)));
      m = franchir(m, pas);
    }
    const entrer = intitules.findIndex((t) => t.includes('Entrer dans le sous-processus'));
    const sortir = intitules.findIndex((t) => t.includes('Sortir du sous-processus'));
    expect(entrer).toBeGreaterThanOrEqual(0);
    expect(sortir).toBeGreaterThan(entrer);
    expect(intitules.slice(entrer, sortir).some((t) => t.includes('Rapprocher les relevés bancaires'))).toBe(true);
  });
});

describe('le coach et la procédure', () => {
  it('le coach demande un nom, un contenu, et fait remarquer un sous-processus d’une seule étape', () => {
    const gen = compteur();
    const vide = creerSousProcessus(gen, 'Comptable');
    const seul = creerSousProcessus(gen, 'Comptable', 'Justifier', [creerActivite(gen, '', 'Rapprocher')]);
    const p = processusAvec(gen, [vide, seul]);
    const regles = coacher(p, projeterEnGrapheDeFlux(p)).map((c) => [c.regle, c.cible]);
    expect(regles).toContainEqual(['sous-processus-sans-nom', { sorte: 'etape', etapeId: vide.id }]);
    expect(regles).toContainEqual(['sous-processus-vide', { sorte: 'etape', etapeId: vide.id }]);
    expect(regles).toContainEqual(['sous-processus-d-une-etape', { sorte: 'etape', etapeId: seul.id }]);
    const bon = exemple().p;
    expect(coacher(bon, projeterEnGrapheDeFlux(bon)).map((c) => c.regle).filter((r) => r.startsWith('sous-processus'))).toEqual([]);
  });

  it('la procédure écrit le sous-processus, son contenu en retrait chez son acteur, puis reprend la suite', () => {
    const { p } = exemple();
    const texte = plat(exporterEnProcedure(atelierDe(p), p.id));
    const lignes = texte.split('\n');
    const mene = lignes.findIndex((l) => l.includes('Comptable') && l.includes('Justifier les comptes'));
    const releves = lignes.findIndex((l) => l.includes('Rapprocher les relevés bancaires'));
    const regulariser = lignes.find((l) => l.includes('Passer les écritures de régularisation'))!;
    const fin = lignes.findIndex((l) => l.includes('fin du sous-processus'));
    expect(mene).toBeGreaterThanOrEqual(0);
    expect(releves).toBeGreaterThan(mene);
    expect(fin).toBeGreaterThan(releves);
    expect(regulariser).toContain('Comptable');
    expect(regulariser).not.toContain('Stagiaire');
    expect(lignes[releves]!.search(/\S/)).toBeGreaterThan(lignes[mene]!.search(/\S/));
  });

  it('en anglais aussi, replié : la lecture dit où sont les étapes, la procédure le signale', () => {
    const { p, sp } = exemple(true);
    const g = projeterEnGrapheDeFlux(p);
    expect(lire(g.noeuds.find((n) => n.id === sp.id)!, g, null, 'en').ici).toContain('collapsed');
    const texte = plat(exporterEnProcedure(atelierDe(p), p.id, 'en'));
    expect(texte).toContain('runs the sub-process “Justifier les comptes”: (collapsed in the diagram)');
    expect(texte).toContain('Rapprocher les relevés bancaires');
  });
});
