/**
 * « Tout commence quand le stock passe sous 10 » : l'événement de début conditionnel de BPMN. Personne ne l'annonce.
 * Récit, fichier, schéma, lecture, pas à pas, coach, procédure, BPMN à l'aller et au retour, recherche.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, definirNatureDuDeclencheur, lireFichier, versFichier, type NatureDuDeclencheur, type Processus } from '@atelier/domaine';
import {
  chercherUnGeste,
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  importerBpmn,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLeDebut,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');

const exemple = (declencheur = 'Le stock passe sous 10', nature: NatureDuDeclencheur | null = 'condition'): Processus => {
  const gen = compteur();
  return definirNatureDuDeclencheur({ ...processusAvec(gen, [creerActivite(gen, 'Magasinier', 'Commander')], { nom: 'Réapprovisionner' }), declencheur }, nature);
};
const atelierDe = (p: Processus) => ({ processus: { [p.id]: p } });

describe('Le processus commence dès qu’une condition devient vraie', () => {
  it('se relit depuis un fichier', () => {
    const p = exemple();
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelierDe(p), p.id))));
    expect(relu.ok && relu.fichier.processus.natureDuDeclencheur).toBe('condition');
  });

  it('change le cercle de début, se lit et ouvre la légende', () => {
    const g = projeterEnGrapheDeFlux(exemple());
    const debut = g.noeuds.find((n) => n.id === 'debut')!;
    expect(debut.genre).toBe('debut-condition');
    expect(lire(debut, g).symbole).toBe('Événement de début conditionnel');
    expect(plat(lire(debut, g).ici)).toBe('Tout commence dès que cette condition devient vraie : « Le stock passe sous 10 ». Personne ne l’annonce : il faut la surveiller.');
    expect(lire(debut, g, null, 'en')).toMatchObject({ symbole: 'Conditional start event' });
    expect(lire(debut, g, null, 'en').ici).toContain('as soon as this condition becomes true: “Le stock passe sous 10”');
    expect(legende(g)[0]?.cle).toBe('debut-condition');
  });

  it('reste le point de départ du pas à pas', () => {
    const g = projeterEnGrapheDeFlux(exemple());
    expect(jouerLesJetons(g).sain).toBe(true);
    expect(situer(g, commencer(g)).pas).toHaveLength(1);
    expect(plat(raconterLeDebut(g))).toMatch(/^Tout commence : « Le stock passe sous 10 »/);
  });

  it('se dit dans la procédure', () => {
    const p = exemple();
    expect(plat(exporterEnProcedure(atelierDe(p), p.id))).toContain('Le stock passe sous 10 (une condition : il faut la surveiller)');
    expect(exporterEnProcedure(atelierDe(p), p.id, 'en')).toContain('(a condition: someone has to watch for it)');
  });

  it('part en startEvent conditionnel, avec sa condition, et en revient', () => {
    const p = exemple('Stock < 10');
    const xml = exporterEnBpmn(atelierDe(p), p.id)!;
    expect(xml).toMatch(/<bpmn:startEvent [^>]*>[\s\S]*?<bpmn:conditionalEventDefinition [^>]*>\s*<bpmn:condition>Stock &lt; 10<\/bpmn:condition>/);
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(r.processus[0]).toMatchObject({ natureDuDeclencheur: 'condition', declencheur: 'Stock < 10' });
  });

  it('venu d’un autre outil, un début sans nom garde la condition de sa définition', () => {
    const xml = (definition: string) =>
      `<definitions><process id="P" name="Commander"><startEvent id="d">${definition}</startEvent><sequenceFlow id="f" sourceRef="d" targetRef="t"/><task id="t" name="Commander"/><sequenceFlow id="g" sourceRef="t" targetRef="e"/><endEvent id="e"/></process></definitions>`;
    const r = importerBpmn(xml('<conditionalEventDefinition><condition>stock &lt; 10</condition></conditionalEventDefinition>'), compteur());
    expect(r.ok && r.processus[0]).toMatchObject({ natureDuDeclencheur: 'condition', declencheur: 'stock < 10' });
    expect(r.remarques).toEqual([]);
    // Un signal, l'atelier ne sait pas encore le dire : il le reprend sans précision, et le signale.
    const signal = importerBpmn(xml('<signalEventDefinition/>'), compteur());
    expect(signal.ok && 'natureDuDeclencheur' in signal.processus[0]!).toBe(false);
    expect(signal.remarques).toMatchObject([{ code: 'approche' }]);
  });

  const dits = (p: Processus, langue: 'fr' | 'en' = 'fr') =>
    coacher(p, projeterEnGrapheDeFlux(p), langue).filter((c) => c.cible.sorte === 'cadre' && c.cible.champ === 'declencheur').map((c) => [c.regle, c.objet, c.niveau]);

  it.each([
    ['Le stock passe sous 10', 'fr', true],
    ['La dépense dépasse 5 000 €', 'fr', true],
    ['Le seuil d’alerte est franchi', 'fr', true],
    ['The stock falls below 10', 'en', true],
    ['Demande reçue', 'fr', false],
    ['Un collaborateur arrive', 'fr', false],
  ] as const)('le coach reconnaît un seuil dans « %s »', (texte, langue, attendu) => {
    expect(dits(exemple(texte, null), langue)).toEqual(attendu ? [['declencheur-condition', '', 'repere']] : []);
  });

  it('marqué comme une condition, il ne dit plus rien, sauf si elle parle d’une date ou d’un message', () => {
    expect(dits(exemple())).toEqual([]);
    expect(dits(exemple('La facture est impayée depuis 30 jours'))).toEqual([]);
    expect(dits(exemple('Chaque lundi'))).toEqual([['condition-autrement-dite', 'date-au-debut', 'repere']]);
    expect(dits(exemple('Le client confirme'))).toEqual([['condition-autrement-dite', 'reponse-au-debut', 'repere']]);
    const conseil = coacher(exemple('Chaque lundi'), projeterEnGrapheDeFlux(exemple('Chaque lundi'))).find((c) => c.regle === 'condition-autrement-dite');
    expect(plat(conseil?.exemple)).toBe('Sous « Tout commence quand », choisissez « le calendrier ».');
  });

  it.each([
    ['ça démarre dès que le stock passe sous 10', 'fr', 'seuil'],
    ['se déclenche quand un seuil est dépassé', 'fr', 'seuil'],
    ['it starts as soon as the stock falls below 10', 'en', 'seuil'],
    ['le processus démarre quand', 'fr', 'debut'],
  ] as const)('« %s » dit où le raconter', (texte, langue, ou) => expect(chercherUnGeste(texte, langue)[0]).toEqual({ sorte: 'ailleurs', ou }));
});
