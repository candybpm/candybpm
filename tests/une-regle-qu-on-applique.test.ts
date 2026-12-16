/**
 * « Une règle, qu'on applique » : la tâche de règle métier de BPMN. Un barème ou une grille donne le résultat.
 * Récit, fichier, schéma, lecture, pas à pas, coach, procédure, BPMN à l'aller et au retour, recherche.
 */
import { describe, expect, it } from 'vitest';
import { changerDeMot, creerActivite, creerDocument, creerNote, lireFichier, versFichier, type Activite } from '@atelier/domaine';
import {
  chercherUnGeste,
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  intitulerLePas,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');

const exemple = (changer: (a: Activite) => Activite = (a) => a) => {
  const gen = compteur();
  const etape = changer(creerActivite(gen, 'Vendeur', 'Calculer la remise', 'regle'));
  const p = processusAvec(gen, [etape], { nom: 'Vendre' });
  return { gen, etape, p, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};

describe('« Une règle, qu’on applique »', () => {
  it('se relit depuis un fichier', () => {
    const { p, atelier } = exemple();
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(relu.ok && relu.fichier.processus.etapes).toEqual(p.etapes);
  });

  it('se dessine et se lit, dans le couloir de qui l’applique', () => {
    const { etape, g } = exemple();
    const n = g.noeuds.find((x) => x.id === etape.id)!;
    expect(n).toMatchObject({ genre: 'activite-reglee', acteur: 'Vendeur' });
    expect(lire(n, g).symbole).toBe('Tâche de règle métier');
    expect(plat(lire(n, g).ici)).toBe('Vendeur applique une règle écrite, qui donne le résultat : « Calculer la remise ».');
    expect(lire(n, g, null, 'en')).toMatchObject({ symbole: 'Business rule task', ici: 'Vendeur applies a written rule, which gives the result: “Calculer la remise”.' });
    expect(legende(g).map((e) => e.cle)).toContain('activite-reglee');
  });

  it('se joue pas à pas et s’écrit dans la procédure', () => {
    const { p, g, atelier } = exemple();
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    expect(plat(intitulerLePas(g, pas))).toBe('Vendeur, selon la règle : « Calculer la remise »');
    expect(intitulerLePas(g, pas, 'en')).toBe('Vendeur, by the rule: “Calculer la remise”');
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toMatch(/^Vendeur a appliqué la règle : « Calculer la remise »\./);
    expect(raconterLePas(g, pas, franchir(m, pas), 'en')).toMatch(/^Vendeur applied the rule/);
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain('**Vendeur** (en appliquant la règle) : Calculer la remise.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('**Vendeur** (applying the rule): Calculer la remise.');
  });

  it('part en businessRuleTask, et en revient', () => {
    const { p, atelier } = exemple();
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:businessRuleTask id="[^"]+" name="Calculer la remise"/);
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(r.processus[0]!.etapes[0]).toMatchObject({ type: 'activite', executant: 'regle', libelle: 'Calculer la remise' });
  });

  it('une étape neuve garde la personne : c’est elle qui applique la règle', () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerActivite(gen, 'Vendeur')]);
    const r = changerDeMot(p, p.etapes[0]!.id, 'regle', gen, 'Vendeur');
    expect(r.ok && r.valeur.etapes[0]).toMatchObject({ executant: 'regle', acteur: 'Vendeur' });
  });

  it('le coach demande où la règle est écrite, jusqu’à ce qu’un document lu ou une précision le dise', () => {
    const gen = compteur();
    const doute = (changer?: (a: Activite) => Activite, langue: 'fr' | 'en' = 'fr'): boolean => {
      const { p, g } = exemple(changer);
      return coacher(p, g, langue).some((c) => c.regle === 'regle-a-situer' && c.niveau === 'repere');
    };
    expect(doute()).toBe(true);
    expect(doute(undefined, 'en')).toBe(true);
    expect(doute((a) => ({ ...a, documents: [creerDocument(gen, 'produit', 'Devis')] }))).toBe(true);
    expect(doute((a) => ({ ...a, documents: [creerDocument(gen, 'lu', 'Barème des remises')] }))).toBe(false);
    expect(doute((a) => ({ ...a, notes: [creerNote(gen, '5 % dès 1 000 €')] }))).toBe(false);
    expect(doute((a) => ({ ...a, libelle: '' }))).toBe(false);
    expect(doute((a) => ({ ...a, executant: 'personne' }))).toBe(false);
  });

  it.each([
    ['appliquer le barème des remises', 'regle', 'fr'],
    ['calculer la remise selon la grille', 'regle', 'fr'],
    ['calculate the discount by the pricing rules', 'regle', 'en'],
    ['calculer', 'personne', 'fr'],
  ] as const)('« %s » → %s', (texte, mot, langue) => expect(chercherUnGeste(texte, langue)[0]).toMatchObject({ sorte: 'etape', geste: 'faire', mot }));

  it('« régler la facture » n’est pas une règle', () => {
    for (const t of ['régler la facture', 'on règle la facture']) expect(chercherUnGeste(t).some((x) => x.sorte === 'etape' && x.mot === 'regle'), t).toBe(false);
  });
});
