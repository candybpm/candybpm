/**
 * « Tout commence quand » : ce qui déclenche le processus, un événement quelconque, une date ou un rythme,
 * ou un message reçu. Récit, fichier, graphe, schéma, lecture, pas à pas, coach, procédure et BPMN.
 * Sur le schéma, ce sont les événements de début minuterie et message de la notation.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, definirNatureDuDeclencheur, lireFichier, versFichier, type Processus } from '@atelier/domaine';
import {
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLeDebut,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/** La clôture du mois : personne ne la lance, le calendrier s'en charge. */
const cloture = (): Processus => {
  const gen = compteur();
  const p = processusAvec(gen, [creerActivite(gen, 'Comptable', 'Rapprocher les relevés bancaires')], { nom: 'Clôturer le mois' });
  return definirNatureDuDeclencheur({ ...p, declencheur: 'Chaque dernier jour ouvré du mois' }, 'echeance');
};

describe('ce qui déclenche le processus : une date, un rythme, un message reçu', () => {
  it('se précise et se retire, sans laisser de trace quand on revient à un événement quelconque', () => {
    const p = cloture();
    expect(p.natureDuDeclencheur).toBe('echeance');
    expect(definirNatureDuDeclencheur(p, 'message').natureDuDeclencheur).toBe('message');
    const retire = definirNatureDuDeclencheur(p, null);
    expect('natureDuDeclencheur' in retire).toBe(false);
  });

  it('se relit depuis un fichier, et refuse une nature inconnue', () => {
    const p = cloture();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.natureDuDeclencheur).toBe('echeance');
    fichier.processus.natureDuDeclencheur = 'pigeon';
    expect(lireFichier(fichier).ok).toBe(false);
    delete fichier.processus.natureDuDeclencheur;
    const sans = lireFichier(fichier);
    expect(sans.ok && 'natureDuDeclencheur' in sans.fichier.processus).toBe(false);
  });

  it('change le cercle de début du schéma, qui reste le point de départ des jetons', () => {
    const p = cloture();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === 'debut')?.genre).toBe('debut-echeance');
    expect(projeterEnGrapheDeFlux(definirNatureDuDeclencheur(p, 'message')).noeuds.find((n) => n.id === 'debut')?.genre).toBe('debut-message');
    expect(projeterEnGrapheDeFlux(definirNatureDuDeclencheur(p, null)).noeuds.find((n) => n.id === 'debut')?.genre).toBe('debut');
    expect(jouerLesJetons(g).sain).toBe(true);
    // Le pas à pas part du cercle, quel qu'il soit.
    expect(situer(g, commencer(g)).pas).toHaveLength(1);
    expect(plat(raconterLeDebut(g))).toMatch(/^Tout commence : « Chaque dernier jour ouvré du mois »/);
    const d = disposer(g);
    const debut = d.noeuds.find((n) => n.id === 'debut')!;
    expect(debut.x).toBeLessThan(d.noeuds.find((n) => n.id !== 'debut')!.x);
  });

  it('se lit avec les mots du récit, et entre dans la légende en tête', () => {
    const g = projeterEnGrapheDeFlux(cloture());
    const debut = g.noeuds.find((n) => n.id === 'debut')!;
    expect(lire(debut, g).symbole).toBe('Événement de début minuterie');
    expect(plat(lire(debut, g).ici)).toBe('Tout commence à une date, ou selon un rythme : « Chaque dernier jour ouvré du mois ». Personne n’a à lancer le processus.');
    expect(lire(debut, g, null, 'en').symbole).toBe('Timer start event');
    const message = projeterEnGrapheDeFlux(definirNatureDuDeclencheur(cloture(), 'message'));
    const enveloppe = message.noeuds.find((n) => n.id === 'debut')!;
    expect(lire(enveloppe, message).symbole).toBe('Événement de début message');
    expect(plat(lire(enveloppe, message).ici)).toMatch(/^Tout commence quand ce message arrive/);
    expect(lire(enveloppe, message, null, 'en').ici).toMatch(/^It all starts when this message arrives/);
    expect(legende(g).map((e) => e.cle)).toEqual(['debut-echeance', 'activite', 'fin']);
  });

  it('fait remarquer au coach un déclencheur qui parle de calendrier sans le dire', () => {
    const p = definirNatureDuDeclencheur(cloture(), null);
    const conseil = coacher(p, projeterEnGrapheDeFlux(p)).find((c) => c.regle === 'declencheur-calendrier');
    expect(conseil).toMatchObject({ niveau: 'repere', cible: { sorte: 'cadre', champ: 'declencheur' } });
    expect(plat(conseil?.titre ?? '')).toBe('Est-ce le calendrier qui le lance ?');
    const anglais = { ...p, declencheur: 'Every Monday morning' };
    expect(coacher(anglais, projeterEnGrapheDeFlux(anglais), 'en').find((c) => c.regle === 'declencheur-calendrier')?.titre).toBe('Does the calendar start it?');
    // Marqué comme tel, ou sans mot du calendrier, le déclencheur ne suscite plus rien.
    const bon = cloture();
    expect(coacher(bon, projeterEnGrapheDeFlux(bon)).some((c) => c.regle === 'declencheur-calendrier')).toBe(false);
    const demande = { ...p, declencheur: 'Demande reçue' };
    expect(coacher(demande, projeterEnGrapheDeFlux(demande)).some((c) => c.regle === 'declencheur-calendrier')).toBe(false);
  });

  it('sort en startEvent minuterie ou message, et se dit dans la procédure', () => {
    const p = cloture();
    const atelier = { processus: { [p.id]: p } };
    expect(exporterEnBpmn(atelier, p.id)).toMatch(/<bpmn:startEvent id="[^"]+" name="Chaque dernier jour ouvré du mois">[\s\S]*?<bpmn:timerEventDefinition/);
    const m = definirNatureDuDeclencheur(p, 'message');
    expect(exporterEnBpmn({ processus: { [m.id]: m } }, m.id)).toMatch(/<bpmn:startEvent id="[^"]+" name="[^"]+">[\s\S]*?<bpmn:messageEventDefinition/);
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain('- **Tout commence quand** : Chaque dernier jour ouvré du mois (une date, un rythme : personne n’a à le lancer)');
    expect(exporterEnProcedure({ processus: { [m.id]: m } }, m.id, 'en')).toContain('(when this message arrives)');
  });
});
