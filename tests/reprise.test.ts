/**
 * La reprise, de bout en bout : graphe, jetons, mise en page, lecture, pas à pas, coach,
 * procédure et BPMN. Un récit qui recommence doit se dessiner, se lire et se jouer.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, creerReprise, garderRejeu, type Processus, type Reprise } from '@atelier/domaine';
import {
  coacher,
  commencer,
  disposer,
  exporterEnProcedure,
  franchir,
  intitulerLePas,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type Pas,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

/** Les espaces insécables sont vérifiées ailleurs ; ici, on lit le sens. */
const plat = (texte: string | null): string => (texte ?? '').replace(/\u00a0/g, ' ');

const exemple = (correction = true): { p: Processus; r: Reprise; suite: string; corriger: string } => {
  const gen = compteur();
  const base = creerReprise(gen, 'Gestionnaire', 'Le dossier est-il complet ?', [creerActivite(gen, 'Gestionnaire', 'Vérifier les pièces')]);
  const corrige = creerActivite(gen, 'Demandeur', 'Envoyer les pièces manquantes');
  const r: Reprise = { ...base, chemins: [base.chemins[0]!, { ...base.chemins[1]!, etapes: correction ? [corrige] : [] }] };
  const suite = creerActivite(gen, 'Gestionnaire', 'Instruire le dossier');
  return { p: processusAvec(gen, [creerActivite(gen, 'Accueil', 'Enregistrer la demande'), r, suite]), r, suite: suite.id, corriger: corrige.id };
};

describe('la reprise dans le graphe de flux', () => {
  it('donne une fusion, le corps, un contrôle ; la réponse de sortie poursuit, l’autre revient par les corrections', () => {
    const { p, r, suite, corriger } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const fusion = `${r.id}:fusion`;

    expect(g.noeuds.find((n) => n.id === fusion)?.genre).toBe('fusion-reprise');
    expect(g.noeuds.find((n) => n.id === r.id)).toMatchObject({ genre: 'controle-reprise', libelle: 'Le dossier est-il complet ?' });
    const depuisControle = g.arcs.filter((a) => a.de === r.id);
    expect(depuisControle.map((a) => [a.libelle, a.vers])).toEqual([['Non', corriger], ['Oui', suite]]);
    expect(g.arcs.filter((a) => a.vers === fusion).map((a) => a.de)).toEqual([g.arcs.find((a) => a.vers === fusion)!.de, corriger]);
  });

  it('sans correction, le contrôle revient tout droit à la fusion', () => {
    const { p, r } = exemple(false);
    const g = projeterEnGrapheDeFlux(p);

    expect(g.arcs.find((a) => a.de === r.id && a.libelle === 'Non')?.vers).toBe(`${r.id}:fusion`);
  });

  it('donne un graphe sain au jeu de jetons, boucle comprise', () => {
    for (const avec of [true, false]) expect(jouerLesJetons(projeterEnGrapheDeFlux(exemple(avec).p)).defauts).toEqual([]);
  });
});

describe('la reprise dessinée', () => {
  it('pose les corrections sous le contrôle, à sa droite, et trace le retour vers la gauche jusque sous la fusion', () => {
    const { p, r, corriger } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    const place = (id: string) => d.noeuds.find((n) => n.id === id)!;
    const fusion = place(`${r.id}:fusion`);
    const controle = place(r.id);
    const correction = place(corriger);

    expect(controle.y).toBe(fusion.y);
    expect(correction.x).toBeGreaterThan(controle.x);
    expect(correction.y).toBeGreaterThan(controle.y);
    const retour = d.arcs.find((a) => a.id === g.arcs.find((x) => x.de === corriger)!.id)!;
    const dernier = retour.points.at(-1)!;
    expect(dernier[0]).toBe(fusion.x);
    expect(dernier[1]).toBe(fusion.y + fusion.demiHauteur);
    expect(Math.min(...retour.points.map((pt) => pt[0]))).toBe(fusion.x);
  });

  it('écrit la réponse du retour près du contrôle quand il revient tout droit', () => {
    const { p, r } = exemple(false);
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    const arc = d.arcs.find((a) => a.id === g.arcs.find((x) => x.de === r.id && x.libelle === 'Non')!.id)!;
    const controle = d.noeuds.find((n) => n.id === r.id)!;

    expect(arc.ancre[0]).toBeLessThan(controle.x);
    expect(arc.ancre[0]).toBeGreaterThan(controle.x - 60);
  });
});

describe('la reprise expliquée', () => {
  it('lit la fusion et le contrôle avec les mots du récit, dans les deux langues', () => {
    const { p, r } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const controle = g.noeuds.find((n) => n.id === r.id)!;
    const fusion = g.noeuds.find((n) => n.id === `${r.id}:fusion`)!;

    expect(plat(lire(controle, g).ici)).toBe('Gestionnaire contrôle : « Le dossier est-il complet ? ». Sur « Oui », on poursuit ; sur « Non », on corrige s’il le faut et on recommence.');
    expect(lire(controle, g, null, 'en').ici).toContain('On “Oui”, the flow goes on; on “Non”');
    expect(lire(fusion, g).symbole).toBe('Passerelle exclusive, entrée de boucle');
    expect(lire(fusion, g, null, 'en').ici).toContain('comes back');
    expect(legende(g).map((e) => e.cle)).toEqual(['debut', 'activite', 'fusion-reprise', 'controle-reprise', 'fin']);
  });

  it('se joue pas à pas : un tour de correction, puis la sortie', () => {
    const { p, r, corriger } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const recits: string[] = [];
    const intitules: string[] = [];
    let m = commencer(g);
    // Au premier contrôle on recommence, au second on sort.
    let tours = 0;
    for (let i = 0; i < 20; i++) {
      const s = situer(g, m);
      if (s.termine) break;
      const pas: Pas = s.pas.find((x) => (tours === 0 ? x.recommence : !x.recommence)) ?? s.pas[0]!;
      if (pas.noeudId === r.id) tours++;
      intitules.push(intitulerLePas(g, pas));
      m = franchir(m, pas);
      recits.push(raconterLePas(g, pas, m));
    }

    expect(intitules).toEqual([
      'Accueil\u00a0: «\u00a0Enregistrer la demande\u00a0»',
      'Entrer dans la boucle',
      'Gestionnaire\u00a0: «\u00a0Vérifier les pièces\u00a0»',
      'Répondre «\u00a0Non\u00a0» et recommencer',
      'Demandeur\u00a0: «\u00a0Envoyer les pièces manquantes\u00a0»',
      'Revenir au début de la boucle',
      'Gestionnaire\u00a0: «\u00a0Vérifier les pièces\u00a0»',
      'Répondre «\u00a0Oui\u00a0»',
      'Gestionnaire\u00a0: «\u00a0Instruire le dossier\u00a0»',
      'Arriver au bout\u00a0: «\u00a0Demande traitée\u00a0»',
    ]);
    expect(recits[3]).toContain('le jeton repart en arrière');
    expect(recits[5]).toContain('revenu à l’entrée de la boucle');
    expect(recits[7]).toContain('sort de la boucle');
    expect(corriger).toBeTruthy();
  });

  it('raconte aussi la boucle en anglais', () => {
    const { p, r } = exemple(false);
    const g = projeterEnGrapheDeFlux(p);
    const m = franchir(franchir(franchir(commencer(g), situer(g, commencer(g)).pas[0]!), { noeudId: `${r.id}:fusion`, pris: [], poses: [] }), { noeudId: '', pris: [], poses: [] });
    expect(m).toBeDefined();
    const retour: Pas = { noeudId: r.id, pris: [], poses: [], reponse: 'Non', recommence: true };
    const sortie: Pas = { noeudId: r.id, pris: [], poses: [], reponse: 'Oui' };
    const fusion: Pas = { noeudId: `${r.id}:fusion`, pris: [], poses: [] };

    expect(intitulerLePas(g, retour, 'en')).toBe('Answer “Non” and start again');
    expect(intitulerLePas(g, sortie, 'en')).toBe('Answer “Oui”');
    expect(intitulerLePas(g, fusion, 'en')).toBe('Enter the loop');
    expect(intitulerLePas(g, { ...fusion, recommence: true }, 'en')).toBe('Go back to the start of the loop');
    expect(raconterLePas(g, retour, {}, 'en')).toContain('goes back');
    expect(raconterLePas(g, sortie, {}, 'en')).toContain('leaves the loop');
    expect(raconterLePas(g, fusion, {}, 'en')).toContain('enters a loop');
    expect(raconterLePas(g, { ...fusion, recommence: true }, {}, 'en')).toContain('back at the loop entry');
    expect(raconterLePas(g, fusion, {})).toContain('entre dans une boucle');
  });
});

describe('la reprise conseillée et rédigée', () => {
  it('le coach relève un contrôle absent, un corps vide et une boucle sans correction', () => {
    const gen = compteur();
    const vide = creerReprise(gen, 'A');
    const sansCorrection = creerReprise(gen, 'A', 'Est-ce bon ?', [creerActivite(gen, 'A', 'Relire le texte')]);
    const affirmation = { ...creerReprise(gen, 'A', 'Le texte est bon', [creerActivite(gen, 'A', 'Relire le texte')]), sortie: 'Oui', retour: 'oui' };
    const sansReponse = { ...creerReprise(gen, 'A', 'Bon ?', [creerActivite(gen, 'A', 'Relire le texte')]), retour: ' ' };
    const p = processusAvec(gen, [vide, sansCorrection, affirmation, sansReponse]);

    const regles = (id: string) => coacher(p, projeterEnGrapheDeFlux(p)).filter((c) => c.cible.sorte === 'etape' && c.cible.etapeId === id).map((c) => c.regle);

    expect(regles(vide.id)).toEqual(['reprise-sans-controle', 'reprise-rien-a-refaire']);
    expect(regles(sansCorrection.id)).toEqual(['reprise-sans-correction']);
    expect(regles(affirmation.id)).toEqual(['decision-pas-une-question', 'decision-reponses-identiques', 'reprise-sans-correction']);
    expect(regles(sansReponse.id)).toContain('decision-reponse-absente');
    expect(coacher(p, projeterEnGrapheDeFlux(p), 'en').find((c) => c.regle === 'reprise-sans-correction')?.titre).toBe('What changes between two rounds?');
  });

  it('la procédure dit ce qu’on refait, le contrôle, la sortie et le retour', () => {
    const { p } = exemple();
    const { p: sans } = exemple(false);
    const atelier = { processus: { [p.id]: p } };

    const fr = plat(exporterEnProcedure(atelier, p.id));
    const en = exporterEnProcedure(atelier, p.id, 'en');

    expect(fr).toContain('À refaire tant que le contrôle n’est pas bon :');
    expect(fr).toContain('**Gestionnaire** vérifie : Le dossier est-il complet ?');
    expect(fr).toContain('Si la réponse est « Oui », on poursuit.');
    expect(fr).toContain(
      [
        '2. À refaire tant que le contrôle n’est pas bon :',
        '   1. **Gestionnaire** : Vérifier les pièces.',
        '   2. **Gestionnaire** vérifie : Le dossier est-il complet ?',
        '      - Si la réponse est « Oui », on poursuit.',
        '      - Si la réponse est « Non » :',
        '        1. **Demandeur** : Envoyer les pièces manquantes.',
        '        2. ↺ On refait depuis le début de ce bloc.',
        '3. **Gestionnaire** : Instruire le dossier.',
      ].join('\n'),
    );
    expect(en).toContain('**Gestionnaire** checks: Le dossier est-il complet ?');
    expect(exporterEnProcedure({ processus: { [sans.id]: sans } }, sans.id, 'en')).toContain('- If the answer is “Non”: ↺ Redo from the start of this block.');
  });
});

describe('les cas réels rejoués dans la procédure', () => {
  it('liste chaque rejeu, son verdict, et dit celui qui vaut pour un récit antérieur', () => {
    const { p } = exemple();
    const garde = garderRejeu(p, { id: 'r1', cas: 'Dossier Martin', date: '2026-12-12', parcours: [], verdict: 'conforme', remarque: '' });
    if (!garde.ok) throw new Error(garde.refus.motif);
    const ecart = garderRejeu({ ...garde.valeur, resultat: 'Dossier instruit' }, { id: 'r2', cas: 'Dossier Bernard', date: '', parcours: [], verdict: 'ecart', remarque: 'Pièce reçue par courrier' });
    if (!ecart.ok) throw new Error(ecart.refus.motif);
    const q = ecart.valeur;

    const fr = plat(exporterEnProcedure({ processus: { [q.id]: q } }, q.id));
    const en = exporterEnProcedure({ processus: { [q.id]: q } }, q.id, 'en') ?? '';

    expect(fr).toContain('## Cas réels rejoués\n\n- 2026-12-12 — Dossier Martin : le récit l’a suivi jusqu’au bout (sur une version antérieure du récit).\n- Dossier Bernard : écart constaté : Pièce reçue par courrier.');
    expect(en).toContain('- Dossier Bernard: departure found: Pièce reçue par courrier.');
    expect(plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id))).not.toContain('Cas réels');
  });
});
