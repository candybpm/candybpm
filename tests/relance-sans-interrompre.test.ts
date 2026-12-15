/**
 * « Et si on relance en attendant ? » : au bout d'un délai, on relance sans abandonner le travail.
 * Récit, fichier, graphe, schéma, lecture, pas à pas, jetons, coach, procédure et BPMN.
 * Sur le schéma, c'est la minuterie de bordure non interruptive de la notation, en pointillés.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerCheminParallele,
  creerImprevu,
  creerParallele,
  creerReprise,
  interrompt,
  lireFichier,
  reformulerChemin,
  versFichier,
  type Activite,
  type Imprevu,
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
  jetonsSurLesFleches,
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

const plat = (texte: string | null): string => (texte ?? "").replace(/[\u00a0\u202f]/g, " ");

/** On instruit un dossier ; au bout de cinq jours sans pièces, le secrétariat relance le demandeur. */
const exemple = (): { p: Processus; instruire: Activite; relance: Imprevu } => {
  const gen = compteur();
  const relance = creerImprevu(gen, 'relance', '5 jours sans pièces', [creerActivite(gen, 'Secrétariat', 'Relancer le demandeur')]);
  const instruire: Activite = { ...creerActivite(gen, 'Instructeur', 'Instruire le dossier'), imprevus: [relance] };
  const p = processusAvec(gen, [instruire, creerActivite(gen, 'Instructeur', 'Rendre la décision')], { nom: 'Instruire une demande' });
  return { p, instruire, relance };
};

/** Franchit le pas qui passe par ce symbole. */
const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string): Marquage => {
  const pas = situer(g, m).pas.find((p) => p.noeudId === noeudId);
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};

describe('« Et si on relance en attendant ? », une relance qui n’interrompt rien', () => {
  it('se pose au plus une fois par activité, sans issue à choisir', () => {
    const gen = compteur();
    const activite = creerActivite(gen, 'A', 'Traiter');
    const p = processusAvec(gen, [activite]);
    const relance = creerImprevu(gen, 'relance', '', [], { libelle: 'ignorée' });
    expect(relance.fin).toBeNull();
    expect(interrompt(relance)).toBe(false);
    expect(interrompt(creerImprevu(gen, 'delai'))).toBe(true);
    const pose = ajouterImprevu(p, activite.id, { ...relance, fin: { libelle: 'forcée' } });
    expect(pose.ok && (pose.valeur.etapes[0] as Activite).imprevus).toEqual([relance]);
    const encore = pose.ok ? ajouterImprevu(pose.valeur, activite.id, creerImprevu(gen, 'relance')) : null;
    expect(encore).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'relance' } });
    // Un délai et un échec restent possibles à côté d'elle.
    const delai = pose.ok ? ajouterImprevu(pose.valeur, activite.id, creerImprevu(gen, 'delai')) : null;
    expect(delai?.ok).toBe(true);
    // On la nomme, mais on ne lui donne pas d'issue : elle s'achève toujours sur sa propre fin.
    const dit = pose.ok ? reformulerChemin(pose.valeur, relance.id, { libelle: '3 jours', fin: { libelle: 'Arrêt' } }) : null;
    expect(dit?.ok && (dit.valeur.etapes[0] as Activite).imprevus?.[0]).toMatchObject({ libelle: '3 jours', fin: null });
  });

  it('se relit depuis un fichier, et refuse une relance qui prétendrait arrêter le processus', () => {
    const { p, instruire } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(instruire);
    fichier.processus.etapes[0].imprevus[0].fin = { libelle: 'Arrêt' };
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('devient une minuterie de bordure dont le chemin s’achève sur sa propre fin, sans jonction', () => {
    const { p, instruire, relance } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === relance.id)).toMatchObject({ genre: 'bordure-relance', accroche: instruire.id, libelle: '5 jours sans pièces' });
    expect(g.noeuds.find((n) => n.id === `${relance.id}:fin`)).toMatchObject({ genre: 'fin', libelle: '', finDeRelance: true });
    // L'activité continue seule vers la suite : la relance ne la rejoint pas.
    expect(g.noeuds.some((n) => n.id === `${instruire.id}:jonction`)).toBe(false);
    expect(g.arcs.some((a) => a.de === instruire.id && a.vers !== `${instruire.id}:jonction`)).toBe(true);
    expect(jouerLesJetons(g).sain).toBe(true);
    const d = disposer(g);
    const place = (id: string) => d.noeuds.find((n) => n.id === id)!;
    expect(place(relance.id).y).toBeGreaterThan(place(instruire.id).y);
    // Le chemin de la relance part vers le couloir du secrétariat : le couloir de l'instructeur garde, sous
    // l'événement, la place de ses trois lignes de libellé au lieu de les laisser déborder.
    const couloir = d.couloirs[place(instruire.id).couloir]!;
    expect(place(relance.id).y + place(relance.id).demiHauteur + 3 * 15).toBeLessThanOrEqual(couloir.y + couloir.hauteur);
  });

  it('reste saine dans une boucle, où elle peut repartir avant que la précédente ait fini', () => {
    const gen = compteur();
    // Le chemin de la relance contient un « en même temps » : deux relances qui se chevauchent ne doivent
    // pas mêler leurs jetons à la jonction, chacune est une instance à part.
    const enMemeTemps = { ...creerParallele(gen), chemins: [creerCheminParallele(gen), creerCheminParallele(gen, [creerActivite(gen, 'B', 'Relancer')])] };
    const faire: Activite = { ...creerActivite(gen, 'A', 'Faire'), imprevus: [creerImprevu(gen, 'relance', 'Relance', [enMemeTemps])] };
    const reprise = creerReprise(gen, 'A', 'Est-ce bon ?', [faire]);
    const bilan = jouerLesJetons(projeterEnGrapheDeFlux(processusAvec(gen, [{ ...reprise, sortie: 'Oui', retour: 'Non' }])));
    expect(bilan).toMatchObject({ sain: true, complet: true });
  });

  it('se lit avec les mots du récit, et entre dans la légende après les autres bords', () => {
    const { p, relance } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const bord = g.noeuds.find((n) => n.id === relance.id)!;
    expect(lire(bord, g).symbole).toBe('Minuterie de bordure non interruptive');
    expect(plat(lire(bord, g).ici)).toBe(
      'Si le travail « Instruire le dossier » n’est pas fini au bout du délai « 5 jours sans pièces », on relance par ce chemin, sans l’abandonner : le travail continue en même temps.',
    );
    expect(lire(bord, g, null, 'en').symbole).toBe('Non-interrupting boundary timer event');
    const fin = g.noeuds.find((n) => n.id === `${relance.id}:fin`)!;
    expect(plat(lire(fin, g).ici)).toMatch(/^La relance s’achève ici\. Cette fin n’arrête qu’elle/);
    expect(lire(fin, g, null, 'en').ici).toMatch(/^The follow-up ends here\./);
    expect(legende(g).map((e) => e.cle)).toEqual(['debut', 'activite', 'bordure-relance', 'fin']);
  });

  it('se joue pas à pas : la relance lance un second jeton, une seule fois, et l’activité garde le sien', () => {
    const { p, instruire, relance } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    const devant = Object.keys(m)[0]!;
    // Devant l'activité, deux pas possibles : la faire, ou laisser passer le délai et relancer.
    expect(situer(g, m).pas.map((pas) => pas.noeudId)).toEqual([instruire.id, relance.id]);
    const relancer = situer(g, m).pas[1]!;
    expect(plat(intitulerLePas(g, relancer))).toBe('Relancer sans attendre la fin : « 5 jours sans pièces »');
    expect(intitulerLePas(g, relancer, 'en')).toBe('Follow up without waiting for the end: “5 jours sans pièces”');
    m = franchir(m, relancer);
    expect(plat(raconterLePas(g, relancer, m))).toMatch(/La minuterie en pointillés n’interrompt rien/);
    expect(raconterLePas(g, relancer, m, 'en')).toMatch(/The dashed timer interrupts nothing/);
    // Le jeton de l'activité reste dessiné devant elle ; la relance ne repart pas.
    expect(jetonsSurLesFleches(g, m)[devant]).toBe(1);
    expect(jetonsSurLesFleches(g, m)[relance.id]).toBeUndefined();
    const ensuite = situer(g, m).pas.map((pas) => pas.noeudId);
    expect(ensuite).toContain(instruire.id);
    expect(ensuite).not.toContain(relance.id);
    // Les deux jetons avancent chacun de leur côté.
    m = passer(g, m, instruire.id);
    const relanceur = g.noeuds.find((n) => n.libelle === 'Relancer le demandeur')!;
    m = passer(g, m, relanceur.id);
    const finDeRelance = situer(g, m).pas.find((pas) => pas.noeudId === `${relance.id}:fin`)!;
    expect(intitulerLePas(g, finDeRelance)).toBe('Finir la relance');
    expect(intitulerLePas(g, finDeRelance, 'en')).toBe('Finish the follow-up');
    const apres = franchir(m, finDeRelance);
    expect(plat(raconterLePas(g, finDeRelance, apres))).toBe(
      'La relance est faite : sa fin consomme son jeton. Le travail qu’elle accompagnait, lui, continue. D’autres chemins sont encore en cours.',
    );
    expect(raconterLePas(g, finDeRelance, apres, 'en')).toMatch(/^The follow-up is done/);
    expect(situer(g, apres).termine).toBe(false);
  });

  it('cède devant un délai ou un échec, même après avoir relancé', () => {
    const gen = compteur();
    const relance = creerImprevu(gen, 'relance', 'Relance');
    const delai = creerImprevu(gen, 'delai', 'Trop tard', [], { libelle: 'Abandon' });
    const travail: Activite = { ...creerActivite(gen, 'A', 'Travailler'), imprevus: [relance, delai] };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [travail]));
    let m = commencer(g);
    m = passer(g, m, relance.id);
    // Le délai prend le jeton gardé par la relance : l'activité est abandonnée.
    m = passer(g, m, delai.id);
    expect(situer(g, m).pas.map((pas) => pas.noeudId)).not.toContain(travail.id);
    expect(jouerLesJetons(g).sain).toBe(true);
  });

  it('demande au coach quand relancer, et ce qu’on fait alors', () => {
    const gen = compteur();
    const travail: Activite = { ...creerActivite(gen, 'A', 'Traiter'), imprevus: [creerImprevu(gen, 'relance')] };
    const p = processusAvec(gen, [travail]);
    const titres = coacher(p, projeterEnGrapheDeFlux(p)).map((c) => plat(c.titre));
    expect(titres).toEqual(expect.arrayContaining(['Au bout de combien de temps relance-t-on ?', 'Que fait-on à la relance ?']));
    const en = coacher(p, projeterEnGrapheDeFlux(p), 'en').map((c) => c.titre);
    expect(en).toEqual(expect.arrayContaining(['After how long do we follow up?', 'What is done to follow up?']));
    const { p: bon } = exemple();
    expect(coacher(bon, projeterEnGrapheDeFlux(bon)).some((c) => c.regle === 'relance-sans-geste' || c.regle === 'imprevu-sans-objet')).toBe(false);
  });

  it('sort en boundaryEvent qui n’annule pas l’activité, et se lit en procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:boundaryEvent id="[^"]+" name="5 jours sans pièces" attachedToRef="[^"]+" cancelActivity="false">[\s\S]*?<bpmn:timerEventDefinition/);
    expect(xml).not.toMatch(/cancelActivity="true"/);
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('- Si ce n’est pas fini au bout du délai (5 jours sans pièces), on relance, sans l’abandonner :');
    expect(procedure).toContain('→ la relance s’arrête là ; le travail, lui, continue.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('- If it is not done when the delay is up (5 jours sans pièces), follow up without dropping it:');
  });
});
