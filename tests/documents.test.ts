/**
 * « On s'appuie sur la facture », « On produit le bon de commande » : les documents qui circulent.
 * Une activité lit ou laisse des pièces ; en BPMN, ce sont des objets de données, des feuilles au coin plié reliées
 * à l'activité par des pointillés. Un même nom est un même document : la feuille produite ici est relue là.
 * Récit, fichier, graphe, schéma, lecture, pas à pas, coach, procédure et BPMN.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterDocument,
  creerActivite,
  creerDocument,
  creerEnvoi,
  lireFichier,
  memeDocument,
  nomsDeDocuments,
  reformulerDocument,
  retirerDocument,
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
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/** On émet le bon de commande ; plus loin, on le rapproche de la facture reçue. */
const exemple = (): { p: Processus; emettre: Activite; rapprocher: Activite } => {
  const gen = compteur();
  const emettre: Activite = { ...creerActivite(gen, 'Acheteur', 'Émettre le bon de commande'), documents: [creerDocument(gen, 'produit', 'Bon de commande')] };
  const rapprocher: Activite = {
    ...creerActivite(gen, 'Comptable', 'Rapprocher la facture et la commande'),
    documents: [creerDocument(gen, 'lu', 'Facture'), creerDocument(gen, 'lu', 'bon  de COMMANDE ')],
  };
  const p = processusAvec(gen, [emettre, rapprocher], { nom: 'Payer' });
  return { p, emettre, rapprocher };
};

const valeur = <T,>(r: { ok: true; valeur: T } | { ok: false }): T => {
  expect(r.ok).toBe(true);
  return (r as { valeur: T }).valeur;
};

describe('Les documents qui circulent', () => {
  it('un même nom, aux espaces et à la casse près, est un même document', () => {
    expect(memeDocument('Bon de commande', '  bon  de COMMANDE ')).toBe(true);
    expect(memeDocument('Facture', 'Facture corrigée')).toBe(false);
    expect(nomsDeDocuments(exemple().p)).toEqual(['Bon de commande', 'Facture']);
  });

  it('s’ajoutent, se reformulent et se retirent sous une activité, et seulement sous une activité', () => {
    const gen = compteur();
    const faire = creerActivite(gen, 'A', 'Faire');
    const envoi = creerEnvoi(gen, 'A', 'Prévenir');
    const p = processusAvec(gen, [faire, envoi]);
    const doc = creerDocument(gen, 'lu', 'Devis');
    const avec = valeur(ajouterDocument(p, faire.id, doc));
    expect((avec.etapes[0] as Activite).documents).toEqual([doc]);
    expect(ajouterDocument(avec, faire.id, doc)).toMatchObject({ ok: false, refus: { motif: 'identifiant-deja-pris' } });
    expect(ajouterDocument(p, envoi.id, doc)).toMatchObject({ ok: false, refus: { motif: 'pas-une-activite' } });
    expect(ajouterDocument(p, 'inconnue', doc)).toMatchObject({ ok: false, refus: { motif: 'etape-introuvable' } });

    const change = valeur(reformulerDocument(avec, doc.id, { nom: 'Devis signé', sens: 'produit' }));
    expect((change.etapes[0] as Activite).documents).toEqual([{ ...doc, nom: 'Devis signé', sens: 'produit' }]);
    expect(reformulerDocument(avec, 'inconnu', { nom: 'x' })).toMatchObject({ ok: false, refus: { motif: 'document-introuvable' } });

    // Le dernier document retiré, l'activité redevient ce qu'elle était : sans liste vide.
    const sans = valeur(retirerDocument(change, doc.id));
    expect('documents' in (sans.etapes[0] as Activite)).toBe(false);
    expect(retirerDocument(sans, doc.id)).toMatchObject({ ok: false, refus: { motif: 'document-introuvable' } });
  });

  it('passent par le fichier, et un fichier qui en déclare une liste vide est refusé', () => {
    const { p } = exemple();
    expect(verifierBonneFormation(p)).toEqual([]);
    const fichier = versFichier({ processus: { [p.id]: p } }, p.id);
    const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    const brut = JSON.parse(JSON.stringify(fichier));
    brut.processus.etapes[0].documents = [];
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('se posent au-dessus de leur activité, reliés par des pointillés dont la pointe dit le sens', () => {
    const { p, emettre, rapprocher } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.documents.map((d) => [d.activite, d.sens])).toEqual([
      [emettre.id, 'produit'],
      [rapprocher.id, 'lu'],
      [rapprocher.id, 'lu'],
    ]);
    const d = disposer(g);
    const act = d.noeuds.find((n) => n.id === emettre.id)!;
    const [produit, lu] = [d.documents[0]!, d.documents[1]!];
    expect(produit.y + produit.demiHauteur).toBeLessThan(act.y - act.demiHauteur);
    // Produit : de l'activité vers la feuille. Lu : de la feuille vers l'activité.
    expect(produit.association[0]![1]).toBeGreaterThan(produit.association.at(-1)![1]);
    expect(lu.association[0]![1]).toBeLessThan(lu.association.at(-1)![1]);
  });

  it('se lisent avec les mots du récit, et disent d’où vient ou où va chaque pièce', () => {
    const { p, emettre, rapprocher } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    const ici = plat(lire(parId.get(rapprocher.id)!, g).ici);
    expect(ici).toContain('Elle s’appuie sur le document « Facture », venu d’ailleurs');
    expect(ici).toContain('produit par l’étape « Émettre le bon de commande »');
    expect(plat(lire(parId.get(emettre.id)!, g).ici)).toContain('repris par « Rapprocher la facture et la commande »');
    expect(legende(g).map((e) => e.cle)).toContain('document');
    expect(lire(parId.get(emettre.id)!, g, null, 'en').ici).toContain('It produces the document “Bon de commande”');
  });

  it('le pas à pas dit ce que le travail a lu et laissé, sans que le jeton s’y arrête', () => {
    const { p, emettre } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const m = commencer(g);
    const pas = situer(g, m).pas.find((x) => x.noeudId === emettre.id)!;
    const dit = plat(raconterLePas(g, pas, franchir(m, pas)));
    expect(dit).toContain('Il a laissé « Bon de commande »');
    expect(dit).toContain('Un document ne porte pas le jeton');
  });

  it('la procédure les écrit sous leur activité', () => {
    const { p } = exemple();
    const procedure = plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id));
    expect(procedure).toContain('- Produit le document : Bon de commande.');
    expect(procedure).toContain('- S’appuie sur le document : Facture.');
  });

  it('le coach demande un nom, et s’étonne d’un document produit deux fois', () => {
    const gen = compteur();
    const p = processusAvec(gen, [
      { ...creerActivite(gen, 'A', 'Rédiger la facture'), documents: [creerDocument(gen, 'produit', 'Facture'), creerDocument(gen, 'lu')] },
      { ...creerActivite(gen, 'A', 'Ressaisir la facture'), documents: [creerDocument(gen, 'produit', 'facture')] },
    ]);
    const conseils = coacher(p, projeterEnGrapheDeFlux(p));
    const [rediger, ressaisir] = p.etapes;
    expect(conseils.find((c) => c.regle === 'document-sans-nom')?.cible).toEqual({ sorte: 'etape', etapeId: rediger!.id });
    const deuxFois = conseils.find((c) => c.regle === 'document-produit-deux-fois')!;
    expect(deuxFois).toMatchObject({ niveau: 'repere', cible: { sorte: 'etape', etapeId: ressaisir!.id } });
    expect(plat(deuxFois.pourquoi)).toContain('« facture »');
    expect(coacher(exemple().p, projeterEnGrapheDeFlux(exemple().p)).filter((c) => c.regle.startsWith('document-'))).toEqual([]);
  });

  it('le fichier BPMN déclare un objet de données par pièce, une référence par feuille, et les associations', () => {
    const { p } = exemple();
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    // « Bon de commande » est produit puis relu : un seul objet de données, deux références.
    expect(xml.match(/<bpmn:dataObject /g)).toHaveLength(2);
    expect(xml.match(/<bpmn:dataObjectReference /g)).toHaveLength(3);
    expect(xml.match(/<bpmn:dataOutputAssociation /g)).toHaveLength(1);
    expect(xml.match(/<bpmn:dataInputAssociation /g)).toHaveLength(2);
    expect(xml.match(/name="__targetRef_placeholder"/g)).toHaveLength(1);
    const objet = /<bpmn:dataObject id="([^"]+)" name="Bon de commande"/.exec(xml)![1];
    expect(xml.match(new RegExp(`dataObjectRef="${objet}"`, 'g'))).toHaveLength(2);
    // Chaque feuille a sa forme, et chaque association son tracé.
    expect(xml.match(/<bpmndi:BPMNShape id="Document_[\w.-]+_di"/g)).toHaveLength(3);
    expect(xml.match(/<bpmndi:BPMNEdge id="Document_[\w.-]+_Association_di"/g)).toHaveLength(3);
  });
});
