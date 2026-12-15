/**
 * « Le sous-processus échoue » : dans un sous-processus, un chemin s'achève sur un échec nommé ; le bord du cadre
 * le rattrape, arrête tout ce qui y était en cours, et l'on suit le chemin qui en part : on reprend la suite,
 * ou le processus se termine sur une issue.
 * Récit, fichier, bonne formation, graphe, schéma, lecture, pas à pas, jetons, coach, procédure, BPMN et retour d'import.
 * Sur le schéma : l'événement de fin erreur dans le cadre, et l'erreur de bordure interruptive sur le cadre.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerImprevu,
  creerParallele,
  creerSousProcessus,
  echecsDuCadre,
  lireFichier,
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
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[\u00a0\u202f]/g, ' ');

/**
 * On instruit un dossier : on vérifie les pièces ; s'il en manque, l'instruction échoue. Le bord du cadre le rattrape :
 * l'accueil demande les pièces, puis on reprend la suite, ou le processus se termine, selon `issue`.
 */
const exemple = (options: { issue?: string; replie?: boolean; sansBord?: boolean; enMemeTemps?: boolean } = {}) => {
  const gen = compteur();
  const verifier = creerDecision(gen, '', 'Les pièces sont-elles complètes ?');
  const manque = creerCheminDeDecision(gen, 'Non', [], { libelle: 'Pièces manquantes', echec: true });
  const decision = { ...verifier, chemins: [creerCheminDeDecision(gen, 'Oui'), manque] };
  const dedans: Etape[] = options.enMemeTemps
    ? [{ ...creerParallele(gen), chemins: [{ ...creerCheminParallele(gen), etapes: [decision] }, { ...creerCheminParallele(gen), etapes: [creerActivite(gen, '', 'Consulter le service technique')] }] }]
    : [creerActivite(gen, '', 'Vérifier les pièces'), decision];
  const echec = creerImprevu(gen, 'echec', 'Dossier incomplet', [creerActivite(gen, 'Accueil', 'Demander les pièces')], options.issue === undefined ? null : { libelle: options.issue });
  const sp: SousProcessus = {
    ...creerSousProcessus(gen, 'Instructeur', 'Instruire le dossier', [...dedans, creerActivite(gen, '', 'Rédiger l’avis')]),
    ...(options.sansBord ? {} : { imprevus: [echec] }),
    ...(options.replie ? { replie: true as const } : {}),
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Accueil', 'Enregistrer la demande'), sp, creerActivite(gen, 'Accueil', 'Notifier la décision')], { nom: 'Instruire une demande' });
  return { p, sp, echec, manque };
};

/** Franchit le pas qui passe par ce symbole. */
const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string): Marquage => {
  const pas = situer(g, m).pas.find((p) => p.noeudId === noeudId);
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};
const parLibelle = (g: GrapheDeFlux, libelle: string): string => g.noeuds.find((n) => n.libelle === libelle)!.id;

const XSD = join(dirname(createRequire(import.meta.url).resolve('bpmn-moddle/package.json')), 'resources/bpmn/xsd/BPMN20.xsd');
const contreLesSchemas = (xml: string): string => {
  try {
    execFileSync('xmllint', ['--noout', '--schema', XSD, '-'], { input: xml, stdio: ['pipe', 'pipe', 'pipe'] });
    return '';
  } catch (e) {
    const erreur = e as { code?: string; stderr?: Buffer };
    if (erreur.code === 'ENOENT') throw new Error('xmllint est introuvable : installer libxml2-utils (la CI le fait).');
    return String(erreur.stderr);
  }
};

describe('« Le sous-processus échoue », l’erreur qui sort de son cadre', () => {
  it('se rattrape sur le bord d’un sous-processus, à côté de l’escalade, une fois au plus, et garde son issue', () => {
    const gen = compteur();
    const sp = creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]);
    const p = processusAvec(gen, [sp]);
    const echec = creerImprevu(gen, 'echec', 'Raté', [], { libelle: 'Abandon' });
    const escalade = creerImprevu(gen, 'escalade');
    const pose = ajouterImprevu(p, sp.id, echec);
    expect(pose.ok).toBe(true);
    if (!pose.ok) return;
    const deux = ajouterImprevu(pose.valeur, sp.id, escalade);
    // L'escalade passe devant : le bord se lit dans le même ordre que le récit.
    expect(deux.ok && (deux.valeur.etapes[0] as SousProcessus).imprevus).toEqual([escalade, echec]);
    expect(ajouterImprevu(pose.valeur, sp.id, creerImprevu(gen, 'echec'))).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'echec' } });
    expect(ajouterImprevu(p, sp.id, creerImprevu(gen, 'delai'))).toMatchObject({ ok: false, refus: { motif: 'pas-une-activite' } });
  });

  it('se relit à l’identique dans un fichier ; un échec qui serait aussi un arrêt de tout est refusé', () => {
    const { p } = exemple({ issue: 'Demande classée' });
    const fichier = versFichier({ processus: { [p.id]: p } }, p.id)!;
    const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    const brut = JSON.parse(JSON.stringify(fichier));
    brut.processus.etapes[1].chemins[0].etapes[1].chemins[1].fin = { libelle: 'x', echec: true, arreteTout: true };
    expect(lireFichier(brut).ok).toBe(false);
    const faux = JSON.parse(JSON.stringify(fichier));
    faux.processus.etapes[1].chemins[0].etapes[1].chemins[1].fin = { libelle: 'x', echec: 'oui' };
    expect(lireFichier(faux).ok).toBe(false);
  });

  it('n’échoue que dans un sous-processus, qui doit le rattraper, et un bord sans échec possible se signale', () => {
    const gen = compteur();
    const dehors = { ...creerDecision(gen, 'A', 'Complet ?') };
    const perdu = creerCheminDeDecision(gen, 'Non', [], { libelle: 'Perdu', echec: true });
    const p = processusAvec(gen, [{ ...dehors, chemins: [creerCheminDeDecision(gen, 'Oui'), perdu] }]);
    expect(verifierBonneFormation(p)).toEqual([{ code: 'echec-hors-sous-processus', cheminId: perdu.id }]);
    const { p: sourd, sp, manque } = exemple({ sansBord: true });
    expect(verifierBonneFormation(sourd)).toEqual([{ code: 'echec-non-rattrape', cheminId: manque.id, sousProcessusId: sp.id }]);
    const muet: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]), imprevus: [creerImprevu(gen, 'echec')] };
    expect(verifierBonneFormation(processusAvec(gen, [muet]))).toEqual([{ code: 'echec-jamais-lance', etapeId: muet.id }]);
    expect(verifierBonneFormation(exemple().p)).toEqual([]);
    expect(verifierBonneFormation(exemple({ issue: 'Demande classée' }).p)).toEqual([]);
    expect(verifierBonneFormation(exemple({ enMemeTemps: true }).p)).toEqual([]);
    expect(echecsDuCadre(exemple().sp).map((c) => c.id)).toEqual([exemple().manque.id]);
  });

  it('donne au graphe une fin à éclair dans le cadre, et sur son bord une erreur dont le chemin sort puis rejoint la suite', () => {
    const { p, sp, echec, manque } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    expect(parId.get(`${manque.id}:fin`)).toMatchObject({ genre: 'fin-erreur', libelle: 'Pièces manquantes', dans: sp.id });
    const bord = parId.get(echec.id);
    expect(bord).toMatchObject({ genre: 'bordure-erreur', accroche: sp.id, libelle: 'Dossier incomplet' });
    expect(bord?.dans).toBeUndefined();
    const demander = g.noeuds.find((n) => n.libelle === 'Demander les pièces')!;
    expect(demander).toMatchObject({ acteur: 'Accueil' });
    expect(demander.dans).toBeUndefined();
    // Le chemin du bord et la sortie du cadre se rejoignent avant « Notifier la décision ».
    const notifier = parLibelle(g, 'Notifier la décision');
    const avant = g.arcs.filter((a) => a.vers === notifier).map((a) => parId.get(a.de)?.genre);
    expect(avant).toHaveLength(1);
    expect(avant[0]).toMatch(/^jonction/);
    // Avec une issue, le chemin du bord s'arrête sur elle, hors du cadre.
    const termine = projeterEnGrapheDeFlux(exemple({ issue: 'Demande classée' }).p);
    const issue = termine.noeuds.find((n) => n.libelle === 'Demande classée');
    expect(issue).toMatchObject({ genre: 'fin' });
    expect(issue?.dans).toBeUndefined();
  });

  it('se dessine : l’éclair sur le bas du cadre, et son chemin passe dessous sans rien chevaucher', () => {
    for (const options of [{}, { issue: 'Demande classée' }, { replie: true }]) {
      const { p, sp, echec } = exemple(options);
      const g = projeterEnGrapheDeFlux(p);
      const d = disposer(g);
      const bord = d.noeuds.find((n) => n.id === echec.id)!;
      const cadre = d.cadres.find((c) => c.id === sp.id);
      const boite = d.noeuds.find((n) => n.id === sp.id);
      const [x, y, l, h] = cadre
        ? [cadre.x, cadre.y, cadre.largeur, cadre.hauteur]
        : [boite!.x - boite!.demiLargeur, boite!.y - boite!.demiHauteur, 2 * boite!.demiLargeur, 2 * boite!.demiHauteur];
      expect(bord.y).toBe(y + h);
      expect(bord.x).toBeGreaterThan(x);
      expect(bord.x).toBeLessThan(x + l);
      const chemin = d.arcs.find((a) => g.arcs.find((arc) => arc.id === a.id)?.de === echec.id)!;
      for (const [px, py] of chemin.points.slice(1)) expect(px > x && px < x + l && py < y + h, `${JSON.stringify(options)} ${px},${py}`).toBe(false);
    }
  });

  it('se lit : la fin à éclair dit l’échec, l’erreur du bord dit ce qu’elle rattrape, et l’oubli se dit aussi', () => {
    const { p, echec, manque } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    const fin = lire(parId.get(`${manque.id}:fin`)!, g);
    expect(fin.symbole).toBe('Événement de fin erreur');
    expect(plat(fin.ici)).toContain('Le sous-processus échoue sur ce chemin : « Pièces manquantes »');
    expect(plat(fin.ici)).toContain('L’erreur posée sur le bord du cadre rattrape cet échec');
    expect(lire(parId.get(`${manque.id}:fin`)!, g, null, 'en').symbole).toBe('Error end event');
    const bord = lire(parId.get(echec.id)!, g);
    expect(plat(bord.ici)).toContain('Si le sous-processus « Instruire le dossier » échoue');
    const nu = projeterEnGrapheDeFlux(exemple({ sansBord: true }).p);
    expect(plat(lire(nu.noeuds.find((n) => n.genre === 'fin-erreur')!, nu).ici)).toContain('personne ne le traite');
    const cles = legende(g).map((e) => e.cle);
    expect(cles).toContain('fin-erreur');
    expect(cles).toContain('bordure-erreur');
  });

  it('se déroule : le jeton arrive sur l’éclair, quitte le cadre par le bord, et ce qui y restait en cours s’arrête', () => {
    const { p, sp, echec, manque } = exemple({ enMemeTemps: true });
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = passer(g, m, parLibelle(g, 'Enregistrer la demande'));
    m = passer(g, m, `${sp.id}:debut`);
    const ouverture = situer(g, m).pas.find((x) => g.noeuds.find((n) => n.id === x.noeudId)?.genre === 'ouverture-parallele')!;
    m = franchir(m, ouverture);
    // La décision a deux pas, un par réponse : on prend « Non ».
    const decision = parLibelle(g, 'Les pièces sont-elles complètes ?');
    const non = situer(g, m).pas.find((x) => x.noeudId === decision && x.poses.some((a) => g.arcs.find((arc) => arc.id === a)?.libelle === 'Non'));
    expect(non).toBeDefined();
    m = franchir(m, non!);
    const pas = situer(g, m).pas.find((x) => x.noeudId === `${manque.id}:fin`)!;
    expect(pas.echec).toMatchObject({ emporte: 1, rattrape: true });
    expect(plat(intitulerLePas(g, pas))).toBe('Faire échouer le sous-processus : « Pièces manquantes »');
    m = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, m))).toContain('ce qui y était encore en cours s’arrête avec lui (un autre jeton)');
    // Le jeton posé sur le chemin de secours est la suite du même chemin, pas « un autre chemin encore en cours ».
    expect(plat(raconterLePas(g, pas, m))).not.toContain('D’autres chemins sont encore en cours');
    const ouverts = situer(g, m).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)?.libelle);
    expect(ouverts).toEqual(['Demander les pièces']);
    void echec;
    // Le jeu complet des jetons est sain : rien ne se bloque, tout sert, replié ou non, avec ou sans issue.
    for (const options of [{}, { enMemeTemps: true }, { issue: 'Demande classée' }, { replie: true }]) {
      expect(jouerLesJetons(projeterEnGrapheDeFlux(exemple(options).p)), JSON.stringify(options)).toMatchObject({ sain: true, complet: true });
    }
  });

  it('se conseille : nommer l’issue que prend le chemin du bord', () => {
    const { p, sp } = exemple({ issue: '' });
    const conseils = coacher(p, projeterEnGrapheDeFlux(p));
    expect(conseils.find((c) => c.regle === 'issue-sans-nom')).toMatchObject({ cible: { etapeId: sp.id } });
    expect(coacher(exemple().p, projeterEnGrapheDeFlux(exemple().p)).map((c) => c.regle)).not.toContain('escalade-sans-geste');
  });

  it('s’écrit dans la procédure, s’exporte en BPMN conforme, et revient tel quel d’un aller-retour', () => {
    const { p } = exemple({ issue: 'Demande classée' });
    const atelier = { processus: { [p.id]: p } };
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('Le sous-processus échoue : Pièces manquantes, et tout ce qui y est encore en cours s’arrête.');
    expect(procedure).toContain('S’il échoue (Dossier incomplet), on ne le poursuit pas :');
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(contreLesSchemas(xml)).toBe('');
    expect(xml).toMatch(/<bpmn:error id="([^"]+)_Erreur" name="Pièces manquantes" errorCode="\1_Erreur" \/>/);
    expect(xml).toMatch(/<bpmn:endEvent [^>]*name="Pièces manquantes">[\s\S]*?<bpmn:errorEventDefinition id="[^"]+" errorRef="[^"]+_Erreur" \/>/);
    const bord = xml.match(/<bpmn:boundaryEvent [^>]*name="Dossier incomplet"[^>]*>/)?.[0] ?? '';
    expect(bord).not.toContain('cancelActivity="false"');
    const idDuSousProcessus = xml.match(/<bpmn:subProcess id="([^"]+)" name="Instruire le dossier"/)?.[1];
    expect(bord).toContain(`attachedToRef="${idDuSousProcessus}"`);
    const relu = importerBpmn(xml, compteur());
    expect(relu.ok).toBe(true);
    if (!relu.ok) return;
    const sp = relu.processus.find((x) => x.id === relu.principal)!.etapes.find((e): e is SousProcessus => e.type === 'sous-processus')!;
    expect(sp.imprevus?.map((i: Imprevu) => [i.nature, i.libelle, i.fin])).toEqual([['echec', 'Dossier incomplet', { libelle: 'Demande classée' }]]);
    expect(echecsDuCadre(sp).map((c) => ('fin' in c ? c.fin : null))).toEqual([{ libelle: 'Pièces manquantes', echec: true }]);
    expect(verifierBonneFormation(relu.processus.find((x) => x.id === relu.principal)! as Processus)).toEqual([]);
  });
});
