/**
 * Les imprévus d'une activité, de bout en bout : « Et si ça prend trop de temps ? », « Et si ça échoue ? ».
 * Récit, fichier, bonne formation, graphe, schéma, lecture, pas à pas, coach, procédure et BPMN.
 * Sur le schéma, ce sont les événements de bordure de la notation : minuterie et erreur.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerCheminParallele,
  creerImprevu,
  creerParallele,
  insererEtape,
  lireFichier,
  ouvrirFichier,
  reformulerChemin,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Activite,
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

const plat = (texte: string | null): string => (texte ?? '').replace(/\u00a0/g, ' ');

/** Le fournisseur tarde : on le relance, puis on reprend. Le virement est rejeté : le paiement s'arrête. */
const exemple = (): { p: Processus; demande: Activite; virement: Activite } => {
  const gen = compteur();
  const demande: Activite = {
    ...creerActivite(gen, 'Comptable', 'Demander une facture rectifiée'),
    imprevus: [creerImprevu(gen, 'delai', '15 jours sans réponse', [creerActivite(gen, 'Comptable', 'Relancer le fournisseur')])],
  };
  const virement: Activite = {
    ...creerActivite(gen, 'Trésorier', 'Émettre le virement'),
    imprevus: [creerImprevu(gen, 'echec', 'Virement rejeté', [creerActivite(gen, 'Trésorier', 'Prévenir le fournisseur')], { libelle: 'Paiement suspendu' })],
  };
  const p = processusAvec(gen, [demande, virement, creerActivite(gen, 'Comptable', 'Archiver la facture')], { nom: 'Payer un fournisseur' });
  return { p, demande, virement };
};

describe('les imprévus d’une activité', () => {
  it('se prévoient un de chaque nature, se reformulent et se retirent sans laisser de trace', () => {
    const gen = compteur();
    const travail = creerActivite(gen, 'Comptable', 'Payer');
    const p = processusAvec(gen, [travail]);
    const r = ajouterImprevu(p, travail.id, creerImprevu(gen, 'delai'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const delai = (r.valeur.etapes[0] as Activite).imprevus![0]!;
    expect(ajouterImprevu(r.valeur, travail.id, creerImprevu(gen, 'delai'))).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'delai' } });
    expect(ajouterImprevu(r.valeur, travail.id, creerImprevu(gen, 'echec')).ok).toBe(true);
    expect(ajouterImprevu(r.valeur, 'inconnue', creerImprevu(gen, 'echec'))).toMatchObject({ refus: { motif: 'etape-introuvable' } });
    expect(ajouterImprevu(r.valeur, travail.id, { ...creerImprevu(gen, 'echec'), id: delai.id })).toMatchObject({ refus: { motif: 'identifiant-deja-pris' } });
    const decision = processusAvec(gen, [creerParallele(gen)]);
    expect(ajouterImprevu(decision, decision.etapes[0]!.id, creerImprevu(gen, 'echec'))).toMatchObject({ refus: { motif: 'pas-une-activite' } });

    const dit = reformulerChemin(r.valeur, delai.id, { libelle: '15 jours', fin: { libelle: 'Abandon' } });
    expect(dit.ok && (dit.valeur.etapes[0] as Activite).imprevus![0]).toMatchObject({ libelle: '15 jours', fin: { libelle: 'Abandon' } });
    // Le secours se raconte comme tout chemin : on y insère des étapes.
    const secours = insererEtape(r.valeur, delai.id, 0, creerActivite(gen, 'Comptable', 'Relancer'));
    expect(secours.ok && (secours.valeur.etapes[0] as Activite).imprevus![0]!.etapes).toHaveLength(1);

    const retire = retirerChemin(r.valeur, delai.id);
    expect(retire.ok && retire.valeur.etapes[0]).toEqual(travail);
    expect(retire.ok && 'imprevus' in retire.valeur.etapes[0]!).toBe(false);
  });

  it('se relit depuis un fichier, y compris ceux d’avant les imprévus, et se copie avec des identifiants neufs', () => {
    const { p, virement } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[1]).toEqual(virement);
    expect(relu.ok && 'imprevus' in relu.fichier.processus.etapes[2]!).toBe(false);
    fichier.processus.etapes[1].imprevus[0].nature = 'orage';
    expect(lireFichier(fichier).ok).toBe(false);
    fichier.processus.etapes[1].imprevus[0].nature = 'echec';
    fichier.processus.etapes[1].imprevus[0].fin = 'non';
    expect(lireFichier(fichier).ok).toBe(false);

    const ouvert = relu.ok ? ouvrirFichier({ processus: {} }, relu.fichier, 'copie', (() => { const g = compteur(); return (prefixe: string) => `neuf-${g(prefixe)}`; })()) : null;
    const copie = ouvert?.ok ? Object.values(ouvert.valeur.atelier.processus)[0]! : null;
    const imprevu = (copie?.etapes[1] as Activite).imprevus![0]!;
    expect(imprevu.id).not.toBe(virement.imprevus![0]!.id);
    expect(imprevu).toMatchObject({ nature: 'echec', libelle: 'Virement rejeté', fin: { libelle: 'Paiement suspendu' } });
  });

  it('ne s’arrête pas dans un parallèle : les autres chemins attendraient pour rien', () => {
    const gen = compteur();
    const travail: Activite = { ...creerActivite(gen, 'A', 'Faire'), imprevus: [creerImprevu(gen, 'echec', 'Panne', [], { libelle: 'Arrêt' })] };
    const parallele = { ...creerParallele(gen), chemins: [creerCheminParallele(gen, [travail]), creerCheminParallele(gen, [creerActivite(gen, 'B', 'Autre')])] };
    expect(verifierBonneFormation(processusAvec(gen, [parallele]))).toContainEqual(expect.objectContaining({ code: 'fin-dans-parallele' }));
  });

  it('devient un événement posé sur le bord de l’activité, d’où part le chemin de secours', () => {
    const { p, demande, virement } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const minuterie = g.noeuds.find((n) => n.genre === 'bordure-delai')!;
    const erreur = g.noeuds.find((n) => n.genre === 'bordure-erreur')!;
    expect(minuterie).toMatchObject({ accroche: demande.id, libelle: '15 jours sans réponse', acteur: 'Comptable' });
    expect(erreur).toMatchObject({ accroche: virement.id, libelle: 'Virement rejeté' });
    // Aucune flèche n'entre dans un événement de bordure : il est porté par l'activité.
    expect(g.arcs.some((a) => a.vers === minuterie.id || a.vers === erreur.id)).toBe(false);
    // Le secours qui reprend rejoint la suite par une jonction ; celui qui s'arrête a sa propre fin.
    expect(g.noeuds.find((n) => n.id === `${demande.id}:jonction`)?.genre).toBe('jonction-aiguillage');
    expect(g.noeuds.find((n) => n.id === `${erreur.id}:fin`)).toMatchObject({ genre: 'fin', libelle: 'Paiement suspendu' });
    expect(g.noeuds.some((n) => n.id === `${virement.id}:jonction`)).toBe(false);
    expect(jouerLesJetons(g).sain).toBe(true);

    const d = disposer(g);
    const place = (id: string) => d.noeuds.find((n) => n.id === id)!;
    // Sur le bord bas de l'activité, au milieu ; le secours descend sur la rangée suivante.
    expect(place(minuterie.id)).toMatchObject({ x: place(demande.id).x, y: place(demande.id).y + place(demande.id).demiHauteur });
    const relance = g.noeuds.find((n) => n.libelle === 'Relancer le fournisseur')!;
    expect(place(relance.id).y).toBeGreaterThan(place(demande.id).y);
    expect(place(relance.id).x).toBeGreaterThan(place(demande.id).x);
  });

  it('pose deux événements côte à côte, le premier à droite, et les lit avec les mots du récit', () => {
    const gen = compteur();
    const travail: Activite = {
      ...creerActivite(gen, 'Trésorier', 'Émettre le virement'),
      imprevus: [creerImprevu(gen, 'delai', '3 jours', [creerActivite(gen, 'Trésorier', 'Relancer la banque')]), creerImprevu(gen, 'echec', 'Rejet')],
    };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [travail]));
    const d = disposer(g);
    const x = (genre: string) => d.noeuds.find((n) => n.id === g.noeuds.find((m) => m.genre === genre)!.id)!.x;
    expect(x('bordure-delai')).toBeGreaterThan(x('bordure-erreur'));

    const minuterie = g.noeuds.find((n) => n.genre === 'bordure-delai')!;
    const l = lire(minuterie, g);
    expect(l.symbole).toBe('Minuterie de bordure');
    expect(plat(l.ici)).toBe('Si le travail « Émettre le virement » dépasse le délai « 3 jours », on l’abandonne et l’on suit ce chemin.');
    expect(lire(minuterie, g, null, 'en').symbole).toBe('Boundary timer event');
    const erreur = g.noeuds.find((n) => n.genre === 'bordure-erreur')!;
    expect(lire(erreur, g).symbole).toBe('Erreur de bordure');
    expect(lire(erreur, g, null, 'en').ici).toBe('If the work “Émettre le virement” fails with “Rejet”, it is not carried on and the flow follows this path.');
    // La légende les place juste après les activités.
    expect(legende(g).map((e) => e.symbole).slice(0, 4)).toEqual(['Événement de début', 'Activité', 'Minuterie de bordure', 'Erreur de bordure']);
  });

  it('se joue pas à pas : l’imprévu prend le jeton qui attend devant l’activité, à sa place', () => {
    const { p, virement } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    // Devant la demande : faire le travail, ou laisser passer le délai.
    const choix = situer(g, m).pas;
    expect(choix.map((pas) => g.noeuds.find((n) => n.id === pas.noeudId)?.genre)).toEqual(['activite', 'bordure-delai']);
    const delai = choix[1]!;
    expect(plat(intitulerLePas(g, delai))).toBe('Ça prend trop de temps : « 15 jours sans réponse »');
    expect(intitulerLePas(g, delai, 'en')).toBe('It takes too long: “15 jours sans réponse”');
    expect(plat(raconterLePas(g, delai, franchir(m, delai)))).toMatch(/^Le temps a passé avant que le travail soit fini : « 15 jours sans réponse »\. La minuterie/);
    m = franchir(m, delai);
    m = franchir(m, situer(g, m).pas[0]!); // Relancer
    m = franchir(m, situer(g, m).pas[0]!); // Jonction
    const echec = situer(g, m).pas.find((pas) => g.noeuds.find((n) => n.id === pas.noeudId)?.accroche === virement.id)!;
    expect(plat(intitulerLePas(g, echec))).toBe('Ça échoue : « Virement rejeté »');
    expect(raconterLePas(g, echec, franchir(m, echec), 'en')).toMatch(/^The work failed: “Virement rejeté”\. The error on the edge/);
  });

  it('demande au coach ce qui arrive, et le nom de l’issue', () => {
    const gen = compteur();
    const travail: Activite = { ...creerActivite(gen, 'A', 'Payer la facture'), imprevus: [creerImprevu(gen, 'delai'), creerImprevu(gen, 'echec', '', [], { libelle: '' })] };
    const conseils = coacher(processusAvec(gen, [travail]), projeterEnGrapheDeFlux(processusAvec(gen, [travail])));
    const titres = conseils.map((c) => plat(c.titre));
    expect(titres).toContain('Au bout de combien de temps ?');
    expect(titres).toContain('Qu’est-ce qui échoue ?');
    expect(titres.some((t) => t.startsWith('Nommez l’issue'))).toBe(true);
  });

  it('sort en événement de bordure dans le BPMN, et se lit sous son activité dans la procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    const id = (nom: string) => new RegExp(`<bpmn:\\w+ id="([^"]+)" name="${nom}"`).exec(xml)![1]!;
    expect(xml).toMatch(new RegExp(`<bpmn:boundaryEvent id="[^"]+" name="15 jours sans réponse" attachedToRef="${id('Demander une facture rectifiée')}" cancelActivity="true">[\\s\\S]*?<bpmn:timerEventDefinition`));
    expect(xml).toMatch(new RegExp(`<bpmn:boundaryEvent id="[^"]+" name="Virement rejeté" attachedToRef="${id('Émettre le virement')}" cancelActivity="true">[\\s\\S]*?<bpmn:errorEventDefinition`));
    // Le nom de l'événement s'écrit sous lui, à côté de la verticale de son chemin.
    const bloc = new RegExp(`<bpmndi:BPMNShape id="${id('Virement rejeté')}_di"[\\s\\S]*?</bpmndi:BPMNShape>`).exec(xml)![0];
    expect(bloc).toContain('<bpmndi:BPMNLabel>');

    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('- Si cela prend trop de temps (15 jours sans réponse), on l’abandonne :');
    expect(procedure).toContain('- Si cela échoue (Virement rejeté), on ne le poursuit pas :');
    expect(procedure).toContain('→ le processus se termine : Paiement suspendu.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('- If it fails (Virement rejeté), do not carry on:');
  });
});
