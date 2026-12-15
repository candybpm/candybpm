/**
 * « Pour chaque… » : une activité refaite pour chaque élément d'une liste, de bout en bout.
 * Récit, fichier, graphe, schéma, lecture, légende, pas à pas, coach, procédure et BPMN.
 * Sur le schéma, c'est l'activité multi-instance de la notation : trois barres en bas du rectangle.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, lireFichier, reformulerEtape, versFichier, type Activite } from '@atelier/domaine';
import {
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  intitulerLePas,
  jouerLesJetons,
  legende,
  lire,
  porteLaCle,
  projeterEnGrapheDeFlux,
  raconterLePas,
  franchir,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/ /g, ' ');

const exemple = () => {
  const gen = compteur();
  const verifier: Activite = { ...creerActivite(gen, 'Magasinier', 'Vérifier le stock'), repetition: { quoi: 'ligne de la commande', mode: 'en-meme-temps' } };
  const relancer: Activite = { ...creerActivite(gen, 'Acheteur', 'Relancer le fournisseur'), repetition: { quoi: 'article manquant', mode: 'a-la-suite' } };
  const p = processusAvec(gen, [verifier, relancer, creerActivite(gen, 'Magasinier', 'Expédier')], { nom: 'Préparer une commande' });
  return { gen, p, verifier, relancer };
};

describe('« Pour chaque… », une activité multi-instance', () => {
  it('se pose, change de mode et se retire sans laisser de trace', () => {
    const { p, verifier } = exemple();
    const seule = creerActivite(compteur(), 'Magasinier', 'Vérifier le stock');
    const nue = reformulerEtape(p, verifier.id, { repetition: null });
    expect(nue.ok && 'repetition' in nue.valeur.etapes[0]!).toBe(false);
    const serie = reformulerEtape(p, verifier.id, { repetition: { quoi: 'ligne', mode: 'a-la-suite' } });
    expect(serie.ok && (serie.valeur.etapes[0] as Activite).repetition).toEqual({ quoi: 'ligne', mode: 'a-la-suite' });
    // Reformuler autre chose garde la répétition.
    const renomme = reformulerEtape(p, verifier.id, { libelle: 'Contrôler le stock' });
    expect(renomme.ok && (renomme.valeur.etapes[0] as Activite).repetition).toEqual(verifier.repetition);
    expect('repetition' in seule).toBe(false);
  });

  it('se relit depuis un fichier ; un fichier d’avant se relit à l’identique, un mode inconnu est refusé', () => {
    const { p, verifier } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(verifier);
    expect(relu.ok && 'repetition' in relu.fichier.processus.etapes[2]!).toBe(false);
    fichier.processus.etapes[0].repetition.mode = 'parfois';
    expect(lireFichier(fichier).ok).toBe(false);
    fichier.processus.etapes[0].repetition = { mode: 'a-la-suite' };
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('marque le nœud de l’activité, sans rien changer au flux ni aux jetons', () => {
    const { p, verifier, relancer } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === verifier.id)).toMatchObject({ genre: 'activite', repetition: { mode: 'en-meme-temps' } });
    expect(g.noeuds.find((n) => n.libelle === 'Expédier')?.repetition).toBeUndefined();
    expect(g.arcs).toHaveLength(4);
    expect(jouerLesJetons(g).sain).toBe(true);
    expect(porteLaCle(g.noeuds.find((n) => n.id === relancer.id)!, 'repetition-a-la-suite')).toBe(true);
  });

  it('se lit avec les mots du récit et entre dans la légende, juste après les activités', () => {
    const { p, verifier, relancer } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const n = g.noeuds.find((x) => x.id === verifier.id)!;
    const l = lire(n, g);
    expect(l.symbole).toBe('Activité multi-instance, en parallèle');
    expect(l.forme).toBe('Un rectangle marqué de trois barres verticales');
    expect(plat(l.ici)).toBe('Magasinier fait ce travail : « Vérifier le stock ». Il est refait pour chaque « ligne de la commande », tous en même temps ; on poursuit quand tous sont faits.');
    expect(lire(g.noeuds.find((x) => x.id === relancer.id)!, g, null, 'en').symbole).toBe('Sequential multi-instance task');
    const sansQuoi = { ...n, repetition: { quoi: ' ', mode: 'a-la-suite' as const } };
    expect(plat(lire(sansQuoi, g).ici)).toContain('pour chaque élément (à préciser), l’un après l’autre');
    const entrees = legende(g);
    expect(entrees.map((e) => e.cle)).toEqual(['debut', 'activite', 'repetition-en-meme-temps', 'repetition-a-la-suite', 'fin']);
    expect(entrees.find((e) => e.cle === 'repetition-en-meme-temps')?.noeuds).toEqual([verifier.id]);
    expect(legende(g, 'en').find((e) => e.cle === 'repetition-a-la-suite')?.symbole).toBe('Sequential multi-instance task');
  });

  it('se joue en un seul pas, qui dit sur quoi porte le travail', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    expect(plat(intitulerLePas(g, pas))).toBe('Magasinier, pour chaque « ligne de la commande » : « Vérifier le stock »');
    expect(intitulerLePas(g, pas, 'en')).toBe('Magasinier, for each “ligne de la commande”: “Vérifier le stock”');
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toMatch(/tous en même temps : le jeton n’est reparti qu’une fois le dernier fini\./);
    const m2 = franchir(m, pas);
    const pas2 = situer(g, m2).pas[0]!;
    expect(raconterLePas(g, pas2, franchir(m2, pas2), 'en')).toMatch(/one after the other: the token moved on only after the last one\./);
  });

  it('demande au coach sur quoi porte la répétition', () => {
    const gen = compteur();
    const travail: Activite = { ...creerActivite(gen, 'A', 'Vérifier'), repetition: { quoi: '', mode: 'a-la-suite' } };
    const p = processusAvec(gen, [travail]);
    expect(coacher(p, projeterEnGrapheDeFlux(p)).map((c) => plat(c.titre))).toContain('Pour chaque quoi ?');
    expect(coacher(p, projeterEnGrapheDeFlux(p), 'en').map((c) => c.titre)).toContain('For each what?');
  });

  it('sort en boucle multi-instance dans le BPMN, et se lit sous l’activité dans la procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:task id="[^"]+" name="Vérifier le stock">\s*<bpmn:documentation>Pour chaque : ligne de la commande<\/bpmn:documentation>\s*<bpmn:incoming>[\s\S]*?<bpmn:multiInstanceLoopCharacteristics id="[^"]+_Boucle" isSequential="false" \/>\s*<\/bpmn:task>/);
    expect(xml).toMatch(/name="Relancer le fournisseur">[\s\S]*?isSequential="true"/);
    expect(exporterEnBpmn(atelier, p.id, 'en')).toContain('For each: article manquant');
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('- Pour chaque ligne de la commande, tous en même temps ; on poursuit quand tous sont faits.');
    expect(procedure).toContain('- Pour chaque article manquant, l’un après l’autre ; on poursuit quand tous sont faits.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('- For each ligne de la commande, all at the same time; go on when all are done.');
  });
});
