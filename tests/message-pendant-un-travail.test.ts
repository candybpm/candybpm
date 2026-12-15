/**
 * « Si le client annule pendant qu'on prépare sa commande » : un message qui arrive pendant le travail. Par défaut il
 * l'arrête, comme un délai ; on peut aussi le traiter à côté, sans arrêter le travail, comme une relance. En BPMN,
 * c'est l'événement de bordure message, interruptif ou non, relié à celui qui l'envoie par un flux de message.
 * Récit, fichier, graphe, schéma, lecture, pas à pas, procédure, coach et BPMN.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerImprevu,
  lireFichier,
  reformulerChemin,
  verifierBonneFormation,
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
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

const valeur = <T,>(r: { ok: true; valeur: T } | { ok: false }): T => {
  expect(r.ok).toBe(true);
  return (r as { valeur: T }).valeur;
};

/** On prépare la commande ; si le client l'annule, on arrête, ou l'on note sa demande sans arrêter. */
const exemple = (aCote = false): { p: Processus; preparer: Activite; message: Imprevu } => {
  const gen = compteur();
  const message: Imprevu = {
    ...creerImprevu(gen, 'message', 'Annulation du client', [creerActivite(gen, 'Vendeur', 'Prévenir l’atelier')], aCote ? null : { libelle: 'Commande annulée' }),
    partenaire: 'Le client',
    ...(aCote ? { sansInterrompre: true as const } : {}),
  };
  const preparer: Activite = { ...creerActivite(gen, 'Atelier', 'Préparer la commande'), imprevus: [message] };
  return { p: processusAvec(gen, [preparer, creerActivite(gen, 'Atelier', 'Livrer')], { nom: 'Vendre' }), preparer, message };
};

describe('Un message qui arrive pendant le travail', () => {
  it('s’ajoute à une activité, l’arrête par défaut, ou se traite à côté et perd alors son issue', () => {
    const gen = compteur();
    const faire = creerActivite(gen, 'A', 'Faire');
    const p = processusAvec(gen, [faire]);
    const message = creerImprevu(gen, 'message', 'Annulation', [], { libelle: 'Annulé' });
    const avec = valeur(ajouterImprevu(p, faire.id, message));
    expect((avec.etapes[0] as Activite).imprevus).toEqual([message]);
    // Au plus un message par activité : le second dirait la même chose.
    expect(ajouterImprevu(avec, faire.id, creerImprevu(gen, 'message'))).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'message' } });

    const aCote = valeur(reformulerChemin(avec, message.id, { sansInterrompre: true, partenaire: 'Le client' }));
    expect((aCote.etapes[0] as Activite).imprevus?.[0]).toEqual({ ...message, fin: null, sansInterrompre: true, partenaire: 'Le client' });
    // Il peut de nouveau arrêter le travail : il redevient ce qu'il était, sans trace, issue à choisir.
    const arrete = valeur(reformulerChemin(aCote, message.id, { sansInterrompre: false, partenaire: '' }));
    expect((arrete.etapes[0] as Activite).imprevus?.[0]).toEqual({ ...message, fin: null });
  });

  it('passe par le fichier ; un fichier qui donnerait une issue à un message traité à côté est refusé', () => {
    for (const aCote of [false, true]) {
      const { p } = exemple(aCote);
      expect(verifierBonneFormation(p)).toEqual([]);
      const fichier = versFichier({ processus: { [p.id]: p } }, p.id);
      const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
      expect(relu.ok && relu.fichier.processus).toEqual(p);
    }
    const brut = JSON.parse(JSON.stringify(versFichier({ processus: { [exemple(true).p.id]: exemple(true).p } }, exemple(true).p.id)));
    brut.processus.etapes[0].imprevus[0].fin = { libelle: 'Arrêt' };
    expect(lireFichier(brut).ok).toBe(false);
    // Seul un message nomme qui l'envoie, ou se traite à côté.
    const delai = JSON.parse(JSON.stringify(versFichier({ processus: { [exemple().p.id]: exemple().p } }, exemple().p.id)));
    Object.assign(delai.processus.etapes[0].imprevus[0], { nature: 'delai' });
    expect(lireFichier(delai).ok).toBe(false);
  });

  it('se pose en enveloppe sur le bord de l’activité, reliée à la piscine de celui qui l’envoie', () => {
    for (const [aCote, genre] of [
      [false, 'bordure-message'],
      [true, 'bordure-message-a-cote'],
    ] as const) {
      const { p, preparer, message } = exemple(aCote);
      const g = projeterEnGrapheDeFlux(p);
      expect(g.noeuds.find((n) => n.id === message.id)).toMatchObject({ genre, accroche: preparer.id, partenaire: 'Le client' });
      const d = disposer(g);
      const bord = d.noeuds.find((n) => n.id === message.id)!;
      const flux = d.flux.find((f) => f.noeud === message.id)!;
      // Le flux part de la piscine du client et arrive au bas gauche de l'enveloppe.
      expect(flux.emis).toBe(false);
      expect(flux.points[0]![1]).toBe(d.piscines.find((x) => x.partenaire === 'Le client')!.y);
      expect(flux.points.at(-1)).toEqual([bord.x - 11, bord.y + 11]);
    }
    // Traité à côté, son chemin s'achève sur sa propre fin, sans rejoindre la suite.
    const g = projeterEnGrapheDeFlux(exemple(true).p);
    expect(g.noeuds.find((n) => n.finDuMessage)).toBeTruthy();
    expect(g.noeuds.some((n) => n.id.endsWith(':jonction'))).toBe(false);
  });

  it('se lit avec celui qui l’envoie, et la légende distingue le trait plein des pointillés', () => {
    const { p, message } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const bord = g.noeuds.find((n) => n.id === message.id)!;
    const ici = plat(lire(bord, g).ici);
    expect(ici).toContain('Si ce message arrive pendant le travail « Préparer la commande », « Annulation du client », on arrête ce travail');
    expect(ici).toContain('Le message vient de « Le client »');
    expect(legende(g).map((e) => e.cle)).toContain('bordure-message');
    const aCote = projeterEnGrapheDeFlux(exemple(true).p);
    expect(plat(lire(aCote.noeuds.find((n) => n.id === message.id)!, aCote).ici)).toContain('sans arrêter le travail');
    expect(legende(aCote).map((e) => e.cle)).toContain('bordure-message-a-cote');
  });

  it('le pas à pas l’offre pendant le travail : il prend le jeton, ou en lance un second', () => {
    for (const aCote of [false, true]) {
      const { p, message } = exemple(aCote);
      const g = projeterEnGrapheDeFlux(p);
      let m = commencer(g);
      // On avance jusqu'à ce que le message puisse arriver.
      for (let i = 0; i < 5 && !situer(g, m).pas.some((x) => x.noeudId === message.id); i++) m = franchir(m, situer(g, m).pas[0]!);
      const pas = situer(g, m).pas.find((x) => x.noeudId === message.id)!;
      const dit = plat(raconterLePas(g, pas, franchir(m, pas)));
      expect(dit).toContain(aCote ? 'un second jeton part traiter le message' : 'le travail est abandonné');
    }
  });

  it('la procédure dit qui l’envoie, et ce qu’on fait', () => {
    const texte = (aCote: boolean) => plat(exporterEnProcedure({ processus: { [exemple(aCote).p.id]: exemple(aCote).p } }, exemple(aCote).p.id));
    expect(texte(false)).toContain('Si ce message arrive pendant le travail (Annulation du client), envoyé par Le client hors du processus, on l’arrête :');
    expect(texte(true)).toContain('on le traite sans arrêter le travail :');
    expect(texte(true)).toContain('le message est traité ; le travail, lui, continue.');
  });

  it('le coach demande quel message, de qui, et ce qu’on en fait', () => {
    const gen = compteur();
    const muet: Imprevu = { ...creerImprevu(gen, 'message'), sansInterrompre: true };
    const p = processusAvec(gen, [{ ...creerActivite(gen, 'A', 'Faire'), imprevus: [muet] }]);
    const regles = coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    expect(regles).toEqual(expect.arrayContaining(['imprevu-sans-objet', 'message-sans-partenaire', 'message-sans-geste']));
    const bien = exemple(true).p;
    expect(coacher(bien, projeterEnGrapheDeFlux(bien)).filter((c) => c.regle.startsWith('message-') || c.regle === 'imprevu-sans-objet')).toEqual([]);
  });

  it('le fichier BPMN déclare un événement de bordure message, qui annule ou non, et son flux de message', () => {
    for (const aCote of [false, true]) {
      const { p } = exemple(aCote);
      const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
      const bord = /<bpmn:boundaryEvent [^>]*cancelActivity="(true|false)"[^>]*>\s*<bpmn:outgoing>[^<]*<\/bpmn:outgoing>\s*<bpmn:messageEventDefinition/.exec(xml);
      expect(bord?.[1]).toBe(String(!aCote));
      expect(xml.match(/<bpmn:messageFlow /g)).toHaveLength(1);
    }
  });
});
