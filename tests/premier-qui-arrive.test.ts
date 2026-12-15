/**
 * « Le premier qui arrive » : on attend plusieurs événements, le premier arrivé choisit le chemin.
 * Récit, fichier, bonne formation, graphe, schéma, lecture, pas à pas, coach, procédure et BPMN.
 * Sur le schéma, c'est la passerelle basée sur les événements de la notation.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterChemin,
  creerActivite,
  creerCheminDeCourse,
  creerCourse,
  lireFichier,
  ouvrirFichier,
  reformulerChemin,
  reformulerEtape,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Course,
  type Processus,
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
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/ /g, ' ');

/** On relance un client : sa réponse, ou huit jours de silence, et alors on clôt le dossier. */
const exemple = (): { p: Processus; course: Course } => {
  const gen = compteur();
  const course: Course = {
    ...creerCourse(gen, 'Commercial'),
    chemins: [
      creerCheminDeCourse(gen, 'message', 'Réponse du client', [creerActivite(gen, 'Commercial', 'Préparer le devis')]),
      creerCheminDeCourse(gen, 'echeance', '8 jours sans réponse', [creerActivite(gen, 'Commercial', 'Clore le dossier')], { libelle: 'Dossier clos' }),
    ],
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Commercial', 'Relancer le client'), course, creerActivite(gen, 'Commercial', 'Envoyer le devis')], { nom: 'Relancer un client' });
  return { p, course };
};

describe('« Le premier qui arrive », une course entre événements', () => {
  it('se crée avec une réponse et un délai, gagne ou perd des événements, et se reformule', () => {
    const gen = compteur();
    const course = creerCourse(gen, 'A');
    expect(course.chemins.map((c) => c.nature)).toEqual(['message', 'echeance']);
    const p = processusAvec(gen, [course]);
    const plus = ajouterChemin(p, course.id, gen);
    expect(plus.ok && (plus.valeur.etapes[0] as Course).chemins).toHaveLength(3);
    // Il en faut toujours deux : une course à un seul événement n'est qu'une attente.
    expect(retirerChemin(p, course.chemins[0]!.id)).toMatchObject({ ok: false, refus: { motif: 'il-faut-deux-chemins' } });
    const moins = plus.ok ? retirerChemin(plus.valeur, course.chemins[0]!.id) : null;
    expect(moins?.ok && (moins.valeur.etapes[0] as Course).chemins).toHaveLength(2);
    const dit = reformulerChemin(p, course.chemins[0]!.id, { libelle: 'Accord signé', nature: 'echeance', fin: { libelle: 'Fini' } });
    expect(dit.ok && (dit.valeur.etapes[0] as Course).chemins[0]).toMatchObject({ libelle: 'Accord signé', nature: 'echeance', fin: { libelle: 'Fini' } });
    const garde = reformulerChemin(p, course.chemins[1]!.id, {});
    expect(garde.ok && (garde.valeur.etapes[0] as Course).chemins[1]).toEqual(course.chemins[1]);
    const acteur = reformulerEtape(p, course.id, { acteur: 'B', libelle: 'ignoré' });
    expect(acteur.ok && acteur.valeur.etapes[0]).toEqual({ ...course, acteur: 'B' });
  });

  it('se relit depuis un fichier, se copie avec des identifiants neufs, et refuse une nature inconnue', () => {
    const { p, course } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[1]).toEqual(course);
    const copie = relu.ok ? ouvrirFichier({ processus: {} }, relu.fichier, 'copie', (() => { const g = compteur(); return (x: string) => `neuf-${g(x)}`; })()) : null;
    const copiee = copie?.ok ? (Object.values(copie.valeur.atelier.processus)[0]!.etapes[1] as Course) : null;
    expect(copiee?.id).not.toBe(course.id);
    expect(copiee?.chemins[1]).toMatchObject({ nature: 'echeance', libelle: '8 jours sans réponse', fin: { libelle: 'Dossier clos' } });
    fichier.processus.etapes[1].chemins[0].nature = 'pigeon';
    expect(lireFichier(fichier).ok).toBe(false);
    fichier.processus.etapes[1].chemins[0].nature = 'message';
    fichier.processus.etapes[1].chemins[0].fin = 'non';
    expect(lireFichier(fichier).ok).toBe(false);
    fichier.processus.etapes[1].chemins[0].fin = null;
    delete fichier.processus.etapes[1].acteur;
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('s’arrête, comme une décision, quand tous ses chemins s’arrêtent', () => {
    const gen = compteur();
    const course: Course = { ...creerCourse(gen, 'A'), chemins: [creerCheminDeCourse(gen, 'message', 'R', [], { libelle: 'Fin 1' }), creerCheminDeCourse(gen, 'echeance', 'D', [], { libelle: 'Fin 2' })] };
    const apres = creerActivite(gen, 'A', 'Jamais');
    expect(verifierBonneFormation(processusAvec(gen, [course, apres]))).toContainEqual({ code: 'etape-inatteignable', etapeId: apres.id });
  });

  it('devient une passerelle basée sur les événements, suivie d’une attente par chemin', () => {
    const { p, course } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === course.id)?.genre).toBe('ouverture-evenements');
    const [reponse, delai] = course.chemins;
    expect(g.noeuds.find((n) => n.id === reponse!.id)).toMatchObject({ genre: 'attente-message', libelle: 'Réponse du client' });
    expect(g.noeuds.find((n) => n.id === delai!.id)).toMatchObject({ genre: 'attente-echeance', libelle: '8 jours sans réponse' });
    // La passerelle ne mène qu'à ses événements : c'est eux qui décident.
    expect(g.arcs.filter((a) => a.de === course.id).map((a) => a.vers)).toEqual([reponse!.id, delai!.id]);
    expect(g.noeuds.find((n) => n.id === `${delai!.id}:fin`)).toMatchObject({ genre: 'fin', libelle: 'Dossier clos' });
    // Un seul chemin reprend la suite : pas de jonction.
    expect(g.noeuds.some((n) => n.id === `${course.id}:jonction`)).toBe(false);
    expect(jouerLesJetons(g).sain).toBe(true);
    const d = disposer(g);
    const place = (id: string) => d.noeuds.find((n) => n.id === id)!;
    expect(place(reponse!.id).x).toBeGreaterThan(place(course.id).x);
    expect(place(delai!.id).y).toBeGreaterThan(place(course.id).y);
  });

  it('rejoint la suite par une jonction exclusive quand plusieurs chemins continuent', () => {
    const gen = compteur();
    const course = creerCourse(gen, 'A');
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [course]));
    expect(g.noeuds.find((n) => n.id === `${course.id}:jonction`)?.genre).toBe('jonction-aiguillage');
    expect(jouerLesJetons(g).sain).toBe(true);
  });

  it('se lit avec les mots du récit, et entre dans la légende parmi les passerelles', () => {
    const { p, course } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const passerelle = g.noeuds.find((n) => n.id === course.id)!;
    expect(lire(passerelle, g).symbole).toBe('Passerelle basée sur les événements');
    expect(plat(lire(passerelle, g).ici)).toBe('Commercial attend 2 événements à la fois. Le premier qui arrive l’emporte : on suit son chemin, et l’on n’attend plus les autres.');
    expect(lire(passerelle, g, null, 'en').symbole).toBe('Event-based gateway');
    const reponse = g.noeuds.find((n) => n.id === course.chemins[0]!.id)!;
    expect(plat(lire(reponse, g).ici)).toBe('Si ce message arrive en premier, « Réponse du client », on suit ce chemin ; les autres événements ne sont plus attendus.');
    expect(lire(g.noeuds.find((n) => n.id === course.chemins[1]!.id)!, g, null, 'en').ici).toMatch(/^If this date or delay comes first, “8 jours sans réponse”/);
    expect(legende(g).map((e) => e.cle)).toEqual(['debut', 'activite', 'attente-echeance', 'attente-message', 'ouverture-evenements', 'fin']);
  });

  it('se joue pas à pas : on choisit l’événement arrivé le premier', () => {
    const { p, course } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = franchir(m, situer(g, m).pas[0]!); // Relancer
    const choix = situer(g, m).pas;
    expect(choix.map((pas) => plat(intitulerLePas(g, pas)))).toEqual(['« Réponse du client » arrive en premier', '« 8 jours sans réponse » arrive en premier']);
    expect(intitulerLePas(g, choix[1]!, 'en')).toBe('“8 jours sans réponse” comes first');
    expect(plat(raconterLePas(g, choix[1]!, franchir(m, choix[1]!)))).toMatch(/^De tous les événements attendus, c’est « 8 jours sans réponse » qui arrive en premier\./);
    expect(raconterLePas(g, choix[0]!, franchir(m, choix[0]!), 'en')).toMatch(/^Of all the awaited events, “Réponse du client” comes first\./);
    m = franchir(m, choix[1]!);
    // Le jeton attend devant l'échéance arrivée : un seul chemin est parcouru.
    expect(situer(g, m).pas.map((pas) => pas.noeudId)).toEqual([course.chemins[1]!.id]);
  });

  it('demande au coach ce qu’on attend, et ce qui se passe si rien n’arrive', () => {
    const gen = compteur();
    const course: Course = { ...creerCourse(gen, 'A'), chemins: [creerCheminDeCourse(gen, 'message', ''), creerCheminDeCourse(gen, 'message', 'Accord', [], { libelle: '' })] };
    const p = processusAvec(gen, [course]);
    const titres = coacher(p, projeterEnGrapheDeFlux(p)).map((c) => plat(c.titre));
    expect(titres).toContain('Qu’attend-on ?');
    expect(titres).toContain('Et si rien n’arrive ?');
    expect(titres).toContain('Nommez l’issue du chemin « Accord »');
    const en = coacher(p, projeterEnGrapheDeFlux(p), 'en').map((c) => c.titre);
    expect(en).toEqual(expect.arrayContaining(['What is awaited?', 'What if nothing comes?']));
    const { p: bon } = exemple();
    expect(coacher(bon, projeterEnGrapheDeFlux(bon)).some((c) => c.regle.startsWith('course'))).toBe(false);
  });

  it('sort en eventBasedGateway suivie d’événements intermédiaires, et se lit en procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    const passerelle = /<bpmn:eventBasedGateway id="([^"]+)" gatewayDirection="Diverging">([\s\S]*?)<\/bpmn:eventBasedGateway>/.exec(xml);
    expect(passerelle).not.toBeNull();
    expect(passerelle![2]!.match(/<bpmn:outgoing>/g)).toHaveLength(2);
    expect(xml).toMatch(/<bpmn:intermediateCatchEvent id="[^"]+" name="Réponse du client">[\s\S]*?<bpmn:messageEventDefinition/);
    expect(xml).toMatch(/<bpmn:intermediateCatchEvent id="[^"]+" name="8 jours sans réponse">[\s\S]*?<bpmn:timerEventDefinition/);
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('2. **Commercial** attend le premier de ces événements :');
    expect(procedure).toContain('- Si « Réponse du client » arrive en premier :');
    expect(procedure).toContain('→ le processus se termine : Dossier clos.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('- If “8 jours sans réponse” comes first:');
  });
});
