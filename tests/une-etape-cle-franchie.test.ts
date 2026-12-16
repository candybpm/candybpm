/** « Une étape clé est franchie » : l'événement intermédiaire simple de BPMN. Il nomme ce qui est acquis, et rien de plus. */
import { describe, expect, it } from 'vitest';
import { changerDeMot, creerEnvoi, creerJalon, gesteDe, lireFichier, motDe, versFichier, type Etape, type Mot } from '@atelier/domaine';
import {
  chercherUnGeste, coacher, commencer, exporterEnBpmn, exporterEnProcedure, franchir, importerBpmn, intitulerLePas, legende, lire, projeterEnGrapheDeFlux, raconterLePas, situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');

const exemple = (libelle = 'Commande validée') => {
  const gen = compteur();
  const etape = creerJalon(gen, 'Vendeur', libelle);
  const p = processusAvec(gen, [etape], { nom: 'Vendre' });
  return { gen, etape, p, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};
const dire = (etape: Etape, mot: Mot): Etape | null => {
  const gen = compteur();
  const r = changerDeMot(processusAvec(gen, [etape]), etape.id, mot, gen);
  return r.ok ? r.valeur.etapes[0]! : null;
};

describe('« Une étape clé est franchie »', () => {
  it('se relit depuis un fichier', () => {
    const { p, atelier } = exemple();
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(relu.ok && relu.fichier.processus.etapes).toEqual(p.etapes);
  });

  it('se dit du message, et y revient en gardant tout ; un message qui nomme quelqu’un le garde', () => {
    const { etape, gen } = exemple();
    expect([motDe(etape), gesteDe(etape)]).toEqual(['jalon', 'prevenir']);
    const note = { ...etape, notes: [{ id: 'n', texte: 'Avant midi' }] };
    for (const mot of ['envoi', 'escalade'] as const) {
      expect(dire(note, mot)).toEqual({ ...note, type: mot });
      expect(dire(dire(note, mot)!, 'jalon')).toEqual(note);
    }
    expect(dire(note, 'envoyer')).toMatchObject({ type: 'activite', executant: 'envoi', libelle: 'Commande validée' });
    expect(dire({ ...creerEnvoi(gen, 'Vendeur', 'Devis'), partenaire: 'Client' }, 'jalon')).toBeNull();
  });

  it('se dessine et se lit', () => {
    const { etape, g } = exemple();
    const n = g.noeuds.find((x) => x.id === etape.id)!;
    expect(n).toMatchObject({ genre: 'jalon', acteur: 'Vendeur' });
    expect(lire(n, g).symbole).toBe('Événement intermédiaire simple');
    expect(plat(lire(n, g).ici)).toBe('Une étape clé est franchie : « Commande validée ». Rien ne se fait ici : le processus continue aussitôt.');
    expect(lire(n, g, null, 'en')).toMatchObject({ symbole: 'Intermediate none event', ici: 'A milestone is reached: “Commande validée”. Nothing is done here: the process goes on at once.' });
    expect(legende(g).map((e) => e.cle)).toContain('jalon');
  });

  it('se joue pas à pas et s’écrit dans la procédure', () => {
    const { p, g, atelier } = exemple();
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    expect(plat(intitulerLePas(g, pas))).toBe('Étape clé franchie : « Commande validée »');
    expect(intitulerLePas(g, pas, 'en')).toBe('Milestone reached: “Commande validée”');
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toMatch(/^Une étape clé est franchie : « Commande validée »\./);
    expect(raconterLePas(g, pas, franchir(m, pas), 'en')).toMatch(/^A milestone is reached/);
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain('Étape clé franchie : **Commande validée**.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('Milestone reached: **Commande validée**.');
  });

  it('part en intermediateThrowEvent sans définition, et en revient', () => {
    const { p, atelier } = exemple();
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(/<bpmn:intermediateThrowEvent id="[^"]+" name="Commande validée">([\s\S]*?)<\/bpmn:intermediateThrowEvent>/.exec(xml)?.[1]).not.toContain('EventDefinition');
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(r.processus[0]!.etapes).toMatchObject([{ type: 'jalon', libelle: 'Commande validée', acteur: 'Vendeur' }]);
  });

  it('le coach demande son nom, et doute d’une étape clé dite comme un travail', () => {
    const regles = (libelle: string, langue: 'fr' | 'en' = 'fr') => {
      const { p, g } = exemple(libelle);
      return coacher(p, g, langue).map((c) => c.regle).filter((r) => r.startsWith('jalon'));
    };
    for (const langue of ['fr', 'en'] as const) expect(regles('', langue)).toEqual(['jalon-sans-nom']);
    expect(regles('Valider la commande')).toEqual(['jalon-ou-travail']);
    for (const t of ['Commande validée', 'Dossier complet']) expect(regles(t), t).toEqual([]);
  });

  it.each([
    ['une étape clé est franchie', 'fr'],
    ['marquer un jalon', 'fr'],
    ['we reach a milestone', 'en'],
  ] as const)('« %s » se trouve', (texte, langue) => expect(chercherUnGeste(texte, langue)[0]).toMatchObject({ sorte: 'etape', geste: 'prevenir', mot: 'jalon' }));
});
