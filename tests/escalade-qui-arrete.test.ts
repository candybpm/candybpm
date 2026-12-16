/**
 * « Un problème remonte et arrête le sous-processus » : le même bord que l'escalade à côté, mais au trait plein. L'étape
 * qui fait remonter le problème devient la dernière de son chemin, sans que personne n'ait à le dire sur elle.
 * Sur le schéma : l'événement de fin escalade, et l'escalade de bordure interruptive.
 */
import fc from 'fast-check';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  ajouterProcessus,
  atelierVide,
  creerActivite,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerEscalade,
  creerImprevu,
  creerParallele,
  creerSousProcessus,
  escaladeArrete,
  escaladesDuCadre,
  interrompt,
  lireFichier,
  reformulerChemin,
  rendLaMain,
  verifierBonneFormation,
  versFichier,
  type Etape,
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
  importerBpmn,
  intitulerLePas,
  jouerLesJetons,
  legende,
  libellesDuSchema,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
} from '@atelier/projections';
import { recitsQuUneEscaladeArrete } from './appui/hasard';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');

/**
 * L'acheteur chiffre la commande ; au-delà de sa délégation, il fait remonter, et le chiffrage s'arrête. Le directeur
 * tranche, puis l'on reprend la suite, ou l'on s'arrête là (`issue`). `ensemble` : pendant ce temps, on consulte le stock.
 */
const exemple = (o: { replie?: boolean; issue?: string; ensemble?: boolean; continue?: boolean } = {}) => {
  const gen = compteur();
  const leve = creerEscalade(gen, '', 'Le montant dépasse ma délégation');
  const decision: Etape = { ...creerDecision(gen, '', 'Au-delà de 5 000 € ?'), chemins: [creerCheminDeDecision(gen, 'Oui', [leve]), creerCheminDeDecision(gen, 'Non')] };
  const dedans: Etape[] = o.ensemble
    ? [{ ...creerParallele(gen), chemins: [{ ...creerCheminParallele(gen), etapes: [decision] }, { ...creerCheminParallele(gen), etapes: [creerActivite(gen, '', 'Consulter le stock')] }] }]
    : [decision];
  const bord: Imprevu = {
    ...creerImprevu(gen, 'escalade', 'Montant à valider', [creerActivite(gen, 'Directeur', 'Trancher')]),
    ...(o.continue ? {} : { arrete: true as const, fin: o.issue === undefined ? null : { libelle: o.issue } }),
  };
  const sp: SousProcessus = {
    ...creerSousProcessus(gen, 'Acheteur', 'Chiffrer la commande', [...dedans, creerActivite(gen, '', 'Rédiger le bon')]),
    imprevus: [bord],
    ...(o.replie ? { replie: true as const } : {}),
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Acheteur', 'Recevoir la demande'), sp, creerActivite(gen, 'Acheteur', 'Passer la commande')], { nom: 'Acheter' });
  return { gen, p, sp, bord, leve };
};
const graphe = (o?: Parameters<typeof exemple>[0]) => projeterEnGrapheDeFlux(exemple(o).p);
const parLibelle = (g: GrapheDeFlux, libelle: string) => g.noeuds.find((n) => n.libelle === libelle)!;
const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string, reponse?: string): Marquage => {
  const pas = situer(g, m).pas.find((x) => x.noeudId === noeudId && (reponse === undefined || x.reponse === reponse));
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};
const imprevuDe = (r: { ok: true; valeur: Processus } | { ok: false }, rang = 1): Imprevu => {
  if (!r.ok) throw new Error('refus inattendu');
  return (r.valeur.etapes[rang] as SousProcessus).imprevus![0]!;
};

const XSD = join(dirname(createRequire(import.meta.url).resolve('bpmn-moddle/package.json')), 'resources/bpmn/xsd/BPMN20.xsd');

describe('« Un problème remonte », et il arrête le sous-processus', () => {
  it('se choisit d’un mot, s’arrête ou continue, et revient en arrière sans laisser de trace', () => {
    const { p, bord } = exemple({ continue: true });
    expect(interrompt(bord)).toBe(false);
    const arrete = reformulerChemin(p, bord.id, { sansInterrompre: false });
    expect(imprevuDe(arrete)).toEqual({ ...bord, arrete: true });
    expect(interrompt(imprevuDe(arrete))).toBe(true);
    if (!arrete.ok) return;
    // Il a maintenant une issue : on reprend la suite, ou le processus s'arrête là.
    const issue = reformulerChemin(arrete.valeur, bord.id, { fin: { libelle: 'Achat refusé' } });
    expect(imprevuDe(issue).fin).toEqual({ libelle: 'Achat refusé' });
    const nomme = issue.ok ? reformulerChemin(issue.valeur, bord.id, { libelle: 'Trop cher' }) : issue;
    expect(imprevuDe(nomme)).toMatchObject({ libelle: 'Trop cher', arrete: true, fin: { libelle: 'Achat refusé' } });
    const revenu = issue.ok ? reformulerChemin(issue.valeur, bord.id, { sansInterrompre: true }) : issue;
    expect(imprevuDe(revenu)).toEqual(bord);
  });

  it('se relit à l’identique, et la clé n’a de sens que sur une escalade', () => {
    const { p } = exemple({ issue: 'Achat refusé' });
    const fichier = JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id));
    const relu = lireFichier(JSON.parse(fichier));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    for (const faux of [{ arrete: false }, { arrete: 'oui' }, { nature: 'delai' }, { sansInterrompre: true }]) {
      const brut = JSON.parse(fichier);
      Object.assign(brut.processus.etapes[1].imprevus[0], faux);
      expect(lireFichier(brut).ok, JSON.stringify(faux)).toBe(false);
    }
  });

  it('fait de l’étape la dernière de son chemin : ce qui la suit n’est jamais atteint, et on dit pourquoi', () => {
    const gen = compteur();
    const leve = creerEscalade(gen, '', 'Trop cher');
    const apres = creerActivite(gen, '', 'Rédiger');
    const sp: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Chiffrer', [leve, apres]), imprevus: [creerImprevu(gen, 'escalade')] };
    expect(verifierBonneFormation(processusAvec(gen, [sp]))).toEqual([]);
    const arrete = { ...sp, imprevus: [{ ...sp.imprevus![0]!, arrete: true as const }] };
    expect(escaladeArrete(sp)).toBe(false);
    expect(escaladeArrete(arrete)).toBe(true);
    expect(rendLaMain(arrete)).toBe(false);
    expect(verifierBonneFormation(processusAvec(gen, [arrete]))).toEqual([{ code: 'etape-inatteignable', etapeId: apres.id, apresEscalade: true }]);
    // Le chemin du bord reprend la suite : ce qui vient après le sous-processus reste atteint.
    const suite = creerActivite(gen, 'A', 'Commander');
    const seul = { ...arrete, chemins: [{ ...arrete.chemins[0]!, etapes: [leve] }] };
    expect(verifierBonneFormation(processusAvec(gen, [seul, suite]))).toEqual([]);
    const fini = { ...seul, imprevus: [{ ...seul.imprevus[0]!, fin: { libelle: 'Refusé' } }] };
    expect(verifierBonneFormation(processusAvec(gen, [fini, suite]))).toEqual([{ code: 'etape-inatteignable', etapeId: suite.id }]);
  });

  it('peut se lancer d’une branche menée en même temps, pas d’une branche qui s’arrêterait à coup sûr', () => {
    expect(verifierBonneFormation(exemple({ ensemble: true }).p)).toEqual([]);
    const gen = compteur();
    const sure = { ...creerCheminParallele(gen), etapes: [creerEscalade(gen, '', 'Toujours')] };
    const bloc = { ...creerParallele(gen), chemins: [sure, { ...creerCheminParallele(gen), etapes: [creerActivite(gen, '', 'Autre')] }] };
    const sp: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Chiffrer', [bloc]), imprevus: [{ ...creerImprevu(gen, 'escalade'), arrete: true }] };
    expect(verifierBonneFormation(processusAvec(gen, [sp]))).toEqual([{ code: 'arret-certain-en-meme-temps', cheminId: sure.id, blocId: bloc.id }]);
  });

  it('ne remonte que jusqu’au cadre qui l’entoure : celle d’un sous-processus emboîté n’arrête que lui', () => {
    const gen = compteur();
    const leve = creerEscalade(gen, '', 'Dedans');
    const interieur: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Petit', [leve]), imprevus: [{ ...creerImprevu(gen, 'escalade'), arrete: true }] };
    const exterieur: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Grand', [interieur, creerActivite(gen, '', 'Suite')]), imprevus: [creerImprevu(gen, 'escalade')] };
    expect(escaladesDuCadre(interieur)).toEqual([leve]);
    expect(escaladesDuCadre(exterieur)).toEqual([]);
    expect(verifierBonneFormation(processusAvec(gen, [exterieur]))).toEqual([{ code: 'escalade-jamais-lancee', etapeId: exterieur.id }]);
    // Sur le chemin de secours du petit, elle est dans le grand, qui la rattrape sans s'arrêter.
    const secours: SousProcessus = { ...interieur, imprevus: [{ ...interieur.imprevus![0]!, etapes: [creerEscalade(gen, '', 'Plus haut')] }] };
    const p = processusAvec(gen, [{ ...exterieur, chemins: [{ ...exterieur.chemins[0]!, etapes: [secours, creerActivite(gen, '', 'Suite')] }] }]);
    expect(verifierBonneFormation(p)).toEqual([]);
    const g = projeterEnGrapheDeFlux(p);
    expect(parLibelle(g, 'Dedans').genre).toBe('fin-escalade');
    expect(parLibelle(g, 'Plus haut').genre).toBe('escalade');
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
  });

  it('se dessine : une fin au trait épais dans le cadre, une escalade au trait plein sur son bord', () => {
    const { p, sp, bord, leve } = exemple({ issue: 'Achat refusé' });
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === leve.id)).toMatchObject({ genre: 'fin-escalade', acteur: 'Acheteur', dans: sp.id });
    expect(g.arcs.some((a) => a.de === leve.id)).toBe(false);
    expect(g.noeuds.find((n) => n.id === bord.id)).toMatchObject({ genre: 'bordure-escalade-arret', accroche: sp.id });
    expect(g.noeuds.find((n) => n.id === `${bord.id}:fin`)).toMatchObject({ genre: 'fin', libelle: 'Achat refusé' });
    // Un seul chemin continue après la question : il n'y a rien à rejoindre, donc pas de losange de plus.
    expect(g.noeuds.filter((n) => n.genre === 'jonction-aiguillage')).toEqual([]);
    const d = disposer(g);
    const cadre = d.cadres.find((c) => c.id === sp.id)!;
    // Le cercle du bord ne couvre aucun libellé, même sur deux lignes, d'une fin escalade qui est la dernière du cadre.
    const gen = compteur();
    const court: SousProcessus = { ...creerSousProcessus(gen, 'A', 'Chiffrer', [creerActivite(gen, '', 'Calculer'), creerEscalade(gen, '', 'Le prix dépasse ma délégation')]), imprevus: [{ ...creerImprevu(gen, 'escalade'), arrete: true }] };
    for (const q of [p, processusAvec(gen, [court])]) {
      const gq = projeterEnGrapheDeFlux(q);
      const dq = disposer(gq);
      const cercle = dq.noeuds.find((n) => gq.noeuds.find((x) => x.id === n.id)!.genre === 'bordure-escalade-arret')!;
      const couverts = libellesDuSchema(gq, dq).filter(({ boite: b }) => b.gauche < cercle.x + 15 && b.droite > cercle.x - 15 && b.haut < cercle.y + 15 && b.bas > cercle.y - 15);
      expect(couverts).toEqual([]);
    }
    expect(d.noeuds.find((n) => n.id === bord.id)!.y).toBe(cadre.y + cadre.hauteur);
    expect(legende(g).map((s) => s.cle)).toEqual(expect.arrayContaining(['fin-escalade', 'bordure-escalade-arret']));
    // Dite « continue », la même histoire garde les deux symboles d'avant.
    expect(parLibelle(graphe({ continue: true }), leve.libelle).genre).toBe('escalade');
  });

  it('se lit, dans les deux langues', () => {
    const { p, bord, leve } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const [fin, sur] = [leve.id, bord.id].map((id) => g.noeuds.find((n) => n.id === id)!);
    expect(lire(fin!, g).symbole).toBe('Événement de fin escalade');
    expect(plat(lire(fin!, g).ici)).toContain('« Le montant dépasse ma délégation ». Le sous-processus s’arrête là');
    expect(lire(sur!, g).symbole).toBe('Escalade de bordure interruptive');
    expect(plat(lire(sur!, g).ici)).toContain('« Chiffrer la commande » fait remonter un problème, on l’arrête');
    expect(lire(fin!, g, null, 'en').symbole).toBe('Escalation end event');
    expect(lire(sur!, g, null, 'en').ici).toContain('it is stopped and the flow follows this path');
  });

  it('se déroule : le jeton quitte le cadre par son bord, et ce qui y était en cours s’arrête', () => {
    const { p, sp, bord, leve } = exemple({ ensemble: true });
    const g = projeterEnGrapheDeFlux(p);
    let m = passer(g, commencer(g), parLibelle(g, 'Recevoir la demande').id);
    m = passer(g, m, `${sp.id}:debut`);
    m = passer(g, m, g.noeuds.find((n) => n.genre === 'ouverture-parallele')!.id);
    m = passer(g, m, parLibelle(g, 'Au-delà de 5 000 € ?').id, 'Oui');
    const pas = situer(g, m).pas.find((x) => x.noeudId === leve.id)!;
    expect(pas.echec).toMatchObject({ emporte: 1, rattrape: true });
    expect(plat(intitulerLePas(g, pas))).toBe('Acheteur fait remonter, et le sous-processus s’arrête : « Le montant dépasse ma délégation »');
    expect(intitulerLePas(g, pas, 'en')).toContain('the sub-process stops');
    m = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, m))).toContain('ce qui y était encore en cours s’arrête avec lui (un autre jeton)');
    expect(raconterLePas(g, pas, m, 'en')).toContain('one other token');
    expect(situer(g, m).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)!.libelle)).toEqual(['Trancher']);
    expect(situer(g, m).pas.some((x) => x.noeudId === bord.id)).toBe(false);
    // On reprend la suite : la commande se passe, comme après un chiffrage ordinaire.
    m = passer(g, m, parLibelle(g, 'Trancher').id);
    m = passer(g, m, `${sp.id}:jonction`);
    expect(situer(g, m).pas.map((x) => x.noeudId)).toEqual([parLibelle(g, 'Passer la commande').id]);
    for (const o of [{}, { ensemble: true }, { issue: 'Refusé' }, { replie: true }, { replie: true, issue: 'Refusé' }]) expect(jouerLesJetons(graphe(o))).toMatchObject({ sain: true, complet: true });
  });

  it('replié, se pose sur la boîte, qu’il interrompt', () => {
    const { p, sp, bord } = exemple({ replie: true });
    const g = projeterEnGrapheDeFlux(p);
    const m = passer(g, commencer(g), parLibelle(g, 'Recevoir la demande').id);
    const pas = situer(g, m).pas.find((x) => x.noeudId === bord.id)!;
    expect(g.noeuds.find((n) => n.id === bord.id)).toMatchObject({ genre: 'bordure-escalade-arret', accroche: sp.id });
    expect(plat(intitulerLePas(g, pas))).toContain('arrête le sous-processus');
    expect(intitulerLePas(g, pas, 'en')).toContain('stops the sub-process');
    const apres = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, apres))).toContain('L’escalade au trait plein l’arrête');
    expect(raconterLePas(g, pas, apres, 'en')).toContain('The solid-line escalation stops it');
    expect(situer(g, apres).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)!.libelle)).toEqual(['Trancher']);
  });

  it('s’écrit dans la procédure, sans faire croire que l’on continue', () => {
    const { p } = exemple({ issue: 'Achat refusé' });
    const texte = plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id));
    expect(texte).toContain('**Acheteur** fait remonter un problème, et le sous-processus s’arrête là : Le montant dépasse ma délégation.');
    expect(texte).toContain('Quand une étape fait remonter un problème (Montant à valider), on arrête là le sous-processus :');
    expect(texte).toContain('Achat refusé');
    expect(texte).not.toContain('on continue sans attendre');
    expect(plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id, 'en'))).toContain('and the sub-process stops there');
    expect(coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle).filter((r) => r.startsWith('escalade'))).toEqual([]);
  });

  it('s’exporte en BPMN valide, et se relit tel quel', () => {
    const { p, bord } = exemple({ issue: 'Achat refusé' });
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(() => execFileSync('xmllint', ['--noout', '--schema', XSD, '-'], { input: xml, stdio: ['pipe', 'pipe', 'pipe'] })).not.toThrow();
    expect(xml).toMatch(/<bpmn:endEvent [^>]*name="Le montant dépasse ma délégation">[\s\S]*?<bpmn:escalationEventDefinition id="[^"]+" escalationRef="([^"]+_Escalade)" \/>/);
    expect(xml).toMatch(/<bpmn:escalation id="[^"]+_Escalade" name="Le montant dépasse ma délégation"/);
    expect(xml.match(/<bpmn:boundaryEvent [^>]*name="Montant à valider"[^>]*>/)?.[0]).toContain('cancelActivity="true"');
    const relu = importerBpmn(xml, compteur());
    if (!relu.ok) throw new Error(relu.pourquoi);
    expect(relu.remarques).toEqual([]);
    const sp = relu.processus[0]!.etapes[1] as SousProcessus;
    expect(sp.imprevus![0]).toMatchObject({ nature: 'escalade', arrete: true, libelle: bord.libelle, fin: { libelle: 'Achat refusé' } });
    expect(sp.chemins[0]!.etapes[0]).toMatchObject({ type: 'decision', chemins: [{ reponse: 'Oui', fin: null, etapes: [{ type: 'escalade', libelle: 'Le montant dépasse ma délégation' }] }, { reponse: 'Non', etapes: [] }] });
    expect(verifierBonneFormation(relu.processus[0]!)).toEqual([]);
  });

  it('se relit d’un autre outil : une fin escalade que son bord n’arrête pas laisse le sous-processus finir', () => {
    const fichier = (annule: boolean, hors = false) => `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d"><process id="p" name="Acheter">
      <startEvent id="s"/><sequenceFlow id="f1" sourceRef="s" targetRef="${hors ? 'e' : 'sp'}"/>
      ${hors ? '<endEvent id="e" name="Trop cher"><escalationEventDefinition id="x"/></endEvent>' : `<subProcess id="sp" name="Chiffrer"><startEvent id="s2"/><task id="t" name="Calculer"/><endEvent id="e2" name="Trop cher"><escalationEventDefinition id="x"/></endEvent><sequenceFlow id="g1" sourceRef="s2" targetRef="t"/><sequenceFlow id="g2" sourceRef="t" targetRef="e2"/></subProcess>
      <boundaryEvent id="b" name="À trancher" attachedToRef="sp" cancelActivity="${annule}"><escalationEventDefinition id="y"/></boundaryEvent><task id="u" name="Trancher"/><endEvent id="e3"/><endEvent id="e"/>
      <sequenceFlow id="f2" sourceRef="sp" targetRef="e"/><sequenceFlow id="f3" sourceRef="b" targetRef="u"/><sequenceFlow id="f4" sourceRef="u" targetRef="e3"/>`}</process></definitions>`;
    for (const annule of [true, false]) {
      const relu = importerBpmn(fichier(annule), compteur());
      if (!relu.ok) throw new Error(relu.pourquoi);
      const p = relu.processus[0]!;
      const sp = p.etapes[0] as SousProcessus;
      expect(relu.remarques).toEqual([]);
      expect(sp.chemins[0]!.etapes.map((e) => e.type)).toEqual(['activite', 'escalade']);
      expect(escaladeArrete(sp)).toBe(annule);
      expect(rendLaMain(sp)).toBe(!annule);
      expect(verifierBonneFormation(p)).toEqual([]);
    }
    // Hors de tout sous-processus, rien ne la rattrape : une fin ordinaire, et l'import le dit.
    const seule = importerBpmn(fichier(true, true), compteur());
    expect(seule.ok && seule.remarques.map((r) => r.code)).toEqual(['approche']);
  });

  it('ne se pose que sur un sous-processus, et garde son issue quand on l’ajoute', () => {
    const gen = compteur();
    const sp = creerSousProcessus(gen, 'B', 'Chiffrer', [creerEscalade(gen, '', 'Trop cher')]);
    const activite = creerActivite(gen, 'A', 'Faire');
    const p = processusAvec(gen, [activite, sp]);
    const bord: Imprevu = { ...creerImprevu(gen, 'escalade'), arrete: true, fin: { libelle: 'Refusé' } };
    expect(imprevuDe(ajouterImprevu(p, sp.id, bord))).toEqual(bord);
    expect(ajouterImprevu(p, activite.id, bord).ok).toBe(false);
  });

  it('un récit sans constat donne un schéma sain, et se relit sans remarque ni perte', () => {
    let vus = 0;
    fc.assert(
      fc.property(recitsQuUneEscaladeArrete, (p) => {
        fc.pre(verifierBonneFormation(p).length === 0);
        vus += 1;
        const bilan = jouerLesJetons(projeterEnGrapheDeFlux(p), 2000);
        if (bilan.complet) expect(bilan.defauts).toEqual([]);
        const r = ajouterProcessus(atelierVide(), p);
        if (!r.ok) throw new Error('refus inattendu');
        const relu = importerBpmn(exporterEnBpmn(r.valeur, p.id)!, compteur());
        if (!relu.ok) throw new Error(relu.pourquoi);
        expect(relu.remarques).toEqual([]);
        expect(verifierBonneFormation(relu.processus[0]!)).toEqual([]);
        const arrets = (q: Processus): number => q.etapes.filter((e) => e.type === 'sous-processus' && escaladeArrete(e)).length;
        expect(arrets(relu.processus[0]!)).toBe(arrets(p));
      }),
      { seed: 20261217, numRuns: 60 },
    );
    expect(vus).toBeGreaterThan(20);
  }, 180_000);
});
