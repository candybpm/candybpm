/**
 * « À noter : seuil fixé par la délégation » : l'annotation textuelle. Une note précise une étape sans rien changer au
 * déroulement ; en BPMN, c'est un crochet relié à l'élément par des pointillés (textAnnotation et association).
 * Récit, fichier, graphe, schéma, lecture, pas à pas, procédure, coach et BPMN.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterNote,
  creerActivite,
  creerCheminDeDecision,
  creerDecision,
  creerNote,
  creerSousProcessus,
  lireFichier,
  reformulerNote,
  retirerNote,
  verifierBonneFormation,
  versFichier,
  type Activite,
  type Processus,
} from '@atelier/domaine';
import { coacher, commencer, disposer, exporterEnBpmn, exporterEnProcedure, franchir, legende, lire, projeterEnGrapheDeFlux, raconterLePas, situer } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[\u00a0\u202f]/g, ' ');

const valeur = <T,>(r: { ok: true; valeur: T } | { ok: false }): T => {
  expect(r.ok).toBe(true);
  return (r as { valeur: T }).valeur;
};

/** On émet le virement, qui porte deux notes ; puis un sous-processus qui porte la sienne. */
const exemple = (): { p: Processus; emettre: Activite; justifier: ReturnType<typeof creerSousProcessus> } => {
  const gen = compteur();
  const emettre: Activite = {
    ...creerActivite(gen, 'Trésorier', 'Émettre le virement'),
    notes: [creerNote(gen, 'Paiement à 30 jours fin de mois'), creerNote(gen, 'Double signature au-delà de 5 000 €')],
  };
  const justifier = { ...creerSousProcessus(gen, 'Comptable', 'Justifier les comptes', [creerActivite(gen, 'Comptable', 'Rapprocher')]), notes: [creerNote(gen, 'Chaque compte de bilan')] };
  return { p: processusAvec(gen, [emettre, justifier], { nom: 'Payer' }), emettre, justifier };
};

describe('Les notes d’une étape', () => {
  it('s’ajoutent à toute étape, se reformulent et se retirent ; la dernière retirée, l’étape n’a plus de liste', () => {
    const gen = compteur();
    const question = creerDecision(gen, 'A', 'Conforme ?');
    const p = processusAvec(gen, [{ ...question, chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non')] }]);
    const note = creerNote(gen, 'Selon la grille');
    const avec = valeur(ajouterNote(p, question.id, note));
    expect(avec.etapes[0]!.notes).toEqual([note]);
    expect(ajouterNote(avec, question.id, note)).toMatchObject({ ok: false, refus: { motif: 'identifiant-deja-pris' } });
    expect(ajouterNote(p, 'inconnue', note)).toMatchObject({ ok: false, refus: { motif: 'etape-introuvable' } });

    const change = valeur(reformulerNote(avec, note.id, 'Selon la grille 2027'));
    expect(change.etapes[0]!.notes).toEqual([{ ...note, texte: 'Selon la grille 2027' }]);
    expect(reformulerNote(avec, 'inconnue', 'x')).toMatchObject({ ok: false, refus: { motif: 'note-introuvable' } });

    const sans = valeur(retirerNote(change, note.id));
    expect('notes' in sans.etapes[0]!).toBe(false);
    expect(retirerNote(sans, note.id)).toMatchObject({ ok: false, refus: { motif: 'note-introuvable' } });
  });

  it('passent par le fichier, et un fichier qui en déclare une liste vide est refusé', () => {
    const { p } = exemple();
    expect(verifierBonneFormation(p)).toEqual([]);
    const fichier = versFichier({ processus: { [p.id]: p } }, p.id);
    const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    const brut = JSON.parse(JSON.stringify(fichier));
    brut.processus.etapes[0].notes = [];
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('forment une annotation par étape, posée au-dessus d’elle et reliée par des pointillés', () => {
    const { p, emettre, justifier } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.annotations.map((a) => [a.cible, a.notes.length])).toEqual([
      [emettre.id, 2],
      [justifier.id, 1],
    ]);
    const d = disposer(g);
    const act = d.noeuds.find((n) => n.id === emettre.id)!;
    const note = d.notes.find((n) => n.cible === emettre.id)!;
    expect(note.paragraphes).toHaveLength(2);
    expect(note.y + note.hauteur).toBeLessThan(act.y - act.demiHauteur);
    expect(note.association.at(-1)![1]).toBe(act.y - act.demiHauteur);
    const cadre = d.cadres.find((c) => c.id === justifier.id)!;
    const surCadre = d.notes.find((n) => n.cible === justifier.id)!;
    expect(surCadre.association.at(-1)![1]).toBe(cadre.y);
  });

  it('se lisent avec l’étape, et la légende explique le crochet', () => {
    const { p, emettre } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const noeud = g.noeuds.find((n) => n.id === emettre.id)!;
    expect(plat(lire(noeud, g).ici)).toContain('Des notes précisent : « Paiement à 30 jours fin de mois » ; « Double signature au-delà de 5 000 € ».');
    expect(lire(noeud, g, null, 'en').ici).toContain('Notes add: “Paiement à 30 jours');
    expect(legende(g).map((e) => e.cle)).toContain('annotation');
  });

  it('le pas à pas les rappelle au passage du jeton', () => {
    const { p, emettre } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const m = commencer(g);
    const pas = situer(g, m).pas.find((x) => x.noeudId === emettre.id)!;
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toContain('À noter : « Paiement à 30 jours fin de mois » ; « Double signature au-delà de 5 000 € ».');
  });

  it('la procédure les écrit sous leur étape', () => {
    const { p } = exemple();
    const procedure = plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id));
    expect(procedure).toContain('_Note :_ Paiement à 30 jours fin de mois.');
    expect(procedure).toContain('_Note :_ Chaque compte de bilan.');
  });

  it('le coach demande un texte, et repère une décision cachée dans une note', () => {
    const gen = compteur();
    const vide = { ...creerActivite(gen, 'A', 'Faire'), notes: [creerNote(gen)] };
    const cachee = { ...creerActivite(gen, 'A', 'Payer'), notes: [creerNote(gen, 'Si le montant dépasse 5 000 €, double signature')] };
    const p = processusAvec(gen, [vide, cachee]);
    const conseils = coacher(p, projeterEnGrapheDeFlux(p));
    expect(conseils.find((c) => c.regle === 'note-vide')?.cible).toEqual({ sorte: 'etape', etapeId: vide.id });
    expect(conseils.find((c) => c.regle === 'note-qui-decide')).toMatchObject({ niveau: 'repere', cible: { sorte: 'etape', etapeId: cachee.id } });
    expect(coacher(exemple().p, projeterEnGrapheDeFlux(exemple().p)).filter((c) => c.regle.startsWith('note-'))).toEqual([]);
  });

  it('le fichier BPMN déclare une annotation et une association par étape annotée, avec leur tracé', () => {
    const { p } = exemple();
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(xml.match(/<bpmn:textAnnotation /g)).toHaveLength(2);
    expect(xml.match(/<bpmn:association [^>]*associationDirection="None"/g)).toHaveLength(2);
    expect(xml).toContain('<bpmn:text>Paiement à 30 jours fin de mois\nDouble signature au-delà de 5 000 €</bpmn:text>');
    expect(xml.match(/<bpmndi:BPMNShape id="Note_[\w.-]+_di"/g)).toHaveLength(2);
    expect(xml.match(/<bpmndi:BPMNEdge id="Note_[\w.-]+_Association_di"/g)).toHaveLength(2);
  });
});
