/**
 * « Si le stock passe sous 10 pendant qu'on prépare les commandes » : une condition qui devient vraie pendant le travail.
 * Personne ne l'annonce, on la surveille. Par défaut elle arrête le travail ; on peut aussi s'en occuper à côté. En BPMN,
 * c'est l'événement de bordure conditionnel, interruptif ou non.
 * Récit, fichier, graphe, schéma, lecture, pas à pas, procédure, coach, recherche, et BPMN à l'aller et au retour.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerImprevu,
  creerSousProcessus,
  lireFichier,
  reformulerChemin,
  verifierBonneFormation,
  versFichier,
  type Activite,
  type Imprevu,
  type NatureDImprevu,
  type Processus,
} from '@atelier/domaine';
import {
  chercherUnGeste,
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { sansIdentifiants } from './appui/bpmn';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

const valeur = <T,>(r: { ok: true; valeur: T } | { ok: false }): T => {
  expect(r.ok).toBe(true);
  return (r as { valeur: T }).valeur;
};

/** On prépare les commandes ; si le stock baisse trop, on arrête, ou l'on en recommande sans arrêter. */
const exemple = (aCote = false, libelle = 'Stock < 10'): { p: Processus; preparer: Activite; condition: Imprevu } => {
  const gen = compteur();
  const condition: Imprevu = {
    ...creerImprevu(gen, 'condition', libelle, [creerActivite(gen, 'Acheteur', 'Commander du stock')], aCote ? null : { libelle: 'Préparation reportée' }),
    ...(aCote ? { sansInterrompre: true as const } : {}),
  };
  const preparer: Activite = { ...creerActivite(gen, 'Atelier', 'Préparer les commandes'), imprevus: [condition] };
  return { p: processusAvec(gen, [preparer, creerActivite(gen, 'Atelier', 'Livrer')], { nom: 'Vendre' }), preparer, condition };
};

const bpmnDe = (p: Processus): string => exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;

describe('Une condition qui devient vraie pendant le travail', () => {
  it('s’ajoute à une activité, l’arrête par défaut, ou se traite à côté ; personne ne l’envoie', () => {
    const gen = compteur();
    const faire = creerActivite(gen, 'A', 'Faire');
    const p = processusAvec(gen, [faire]);
    const condition = creerImprevu(gen, 'condition', 'Stock bas', [], { libelle: 'Reporté' });
    const avec = valeur(ajouterImprevu(p, faire.id, condition));
    expect((avec.etapes[0] as Activite).imprevus).toEqual([condition]);
    expect(ajouterImprevu(avec, faire.id, creerImprevu(gen, 'condition'))).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'condition' } });

    const aCote = valeur(reformulerChemin(avec, condition.id, { sansInterrompre: true, partenaire: 'Le client' }));
    expect((aCote.etapes[0] as Activite).imprevus?.[0]).toEqual({ ...condition, fin: null, sansInterrompre: true });
    const arrete = valeur(reformulerChemin(aCote, condition.id, { sansInterrompre: false }));
    expect((arrete.etapes[0] as Activite).imprevus?.[0]).toEqual({ ...condition, fin: null });
  });

  it('passe par le fichier ; un partenaire, ou une issue à ce qui se traite à côté, est refusé', () => {
    const brut = (aCote: boolean) => JSON.parse(JSON.stringify(versFichier({ processus: { [exemple(aCote).p.id]: exemple(aCote).p } }, exemple(aCote).p.id)));
    for (const aCote of [false, true]) {
      const { p } = exemple(aCote);
      expect(verifierBonneFormation(p)).toEqual([]);
      const relu = lireFichier(brut(aCote));
      expect(relu.ok && relu.fichier.processus).toEqual(p);
    }
    const avecPartenaire = brut(false);
    avecPartenaire.processus.etapes[0].imprevus[0].partenaire = 'Le client';
    expect(lireFichier(avecPartenaire).ok).toBe(false);
    const avecIssue = brut(true);
    avecIssue.processus.etapes[0].imprevus[0].fin = { libelle: 'Arrêt' };
    expect(lireFichier(avecIssue).ok).toBe(false);
  });

  it('se pose en feuille lignée sur le bord, se lit, et la légende distingue le trait plein des pointillés', () => {
    for (const [aCote, genre, dit] of [
      [false, 'bordure-condition', 'on arrête ce travail et l’on suit ce chemin'],
      [true, 'bordure-condition-a-cote', 'sans arrêter le travail'],
    ] as const) {
      const { p, preparer, condition } = exemple(aCote);
      const g = projeterEnGrapheDeFlux(p);
      const bord = g.noeuds.find((n) => n.id === condition.id)!;
      expect(bord).toMatchObject({ genre, accroche: preparer.id });
      const ici = plat(lire(bord, g).ici);
      expect(ici).toContain('Si cette condition devient vraie pendant le travail « Préparer les commandes », « Stock < 10 »');
      expect(ici).toContain(dit);
      expect(ici).toContain('il faut la surveiller');
      expect(legende(g).map((e) => e.cle)).toContain(genre);
      // À côté, son chemin s'achève sur sa propre fin, qui se lit comme telle.
      const fin = g.noeuds.find((n) => n.finDeCondition);
      expect(Boolean(fin)).toBe(aCote);
      if (fin) expect(plat(lire(fin, g).ici)).toContain('On s’est occupé de cette condition');
    }
  });

  it('les cinq imprévus d’une activité tiennent sous elle, sans se toucher', () => {
    const gen = compteur();
    const natures: NatureDImprevu[] = ['delai', 'relance', 'echec', 'message', 'condition'];
    for (const partenaire of [undefined, 'Le client']) {
      const faire: Activite = {
        ...creerActivite(gen, 'A', 'Faire'),
        imprevus: natures.map((n) => ({ ...creerImprevu(gen, n, n, [creerActivite(gen, 'A', 'Traiter')]), ...(n === 'message' && partenaire ? { partenaire } : {}) })),
      };
      const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen, 'A', 'Avant'), faire, creerActivite(gen, 'A', 'Après')]));
      const d = disposer(g);
      const boite = d.noeuds.find((n) => n.id === faire.id)!;
      const xs = g.noeuds.filter((n) => n.accroche === faire.id).map((n) => d.noeuds.find((x) => x.id === n.id)!).sort((a, b) => a.x - b.x);
      expect(xs).toHaveLength(5);
      for (const [i, b] of xs.entries()) {
        expect(Math.abs(b.x - boite.x)).toBeLessThanOrEqual(boite.demiLargeur);
        if (i) expect(b.x - xs[i - 1]!.x).toBeGreaterThanOrEqual(2 * b.demiLargeur);
      }
    }
  });

  it('le pas à pas l’offre pendant le travail : elle prend le jeton, ou en lance un second', () => {
    for (const aCote of [false, true]) {
      const { p, condition } = exemple(aCote);
      const g = projeterEnGrapheDeFlux(p);
      let m = commencer(g);
      for (let i = 0; i < 5 && !situer(g, m).pas.some((x) => x.noeudId === condition.id); i++) m = franchir(m, situer(g, m).pas[0]!);
      const pas = situer(g, m).pas.find((x) => x.noeudId === condition.id)!;
      const dit = plat(raconterLePas(g, pas, franchir(m, pas)));
      expect(dit).toContain(aCote ? 'un second jeton part s’en occuper' : 'le travail est abandonné');
      expect(dit).toContain('Personne ne l’a annoncée');
    }
  });

  it('la procédure dit ce qu’on surveille, et ce qu’on fait', () => {
    const texte = (aCote: boolean) => plat(exporterEnProcedure({ processus: { [exemple(aCote).p.id]: exemple(aCote, 'stock trop bas').p } }, exemple(aCote).p.id));
    expect(texte(false)).toContain('Si cette condition devient vraie pendant le travail (stock trop bas), on l’arrête :');
    expect(texte(true)).toContain('on s’en occupe sans arrêter le travail :');
    expect(texte(true)).toContain('on s’en est occupé ; le travail, lui, continue.');
  });

  it('le coach demande laquelle et qu’en faire, et reconnaît un délai ou un message déguisé', () => {
    const dits = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).filter((c) => c.regle.startsWith('condition-') || c.regle === 'imprevu-sans-objet').map((c) => [c.regle, c.objet]);
    const gen = compteur();
    const muette = processusAvec(gen, [{ ...creerActivite(gen, 'A', 'Faire'), imprevus: [{ ...creerImprevu(gen, 'condition'), sansInterrompre: true }] }]);
    expect(dits(muette)).toEqual([['imprevu-sans-objet', 'condition'], ['condition-sans-geste', '']]);
    expect(dits(exemple(true).p)).toEqual([]);
    expect(dits(exemple(false, 'Plus de 3 jours').p)).toEqual([['condition-autrement-dite', 'date-au-bord']]);
    expect(dits(exemple(false, 'Le client répond').p)).toEqual([['condition-autrement-dite', 'reponse-au-bord']]);
  });

  it.each([
    ['le stock passe sous 10 pendant la préparation', 'fr'],
    ['une condition devient vraie', 'fr'],
    ['stock drops below 10 during the work', 'en'],
    ['a condition becomes true', 'en'],
  ] as const)('se trouve avec ses mots : « %s »', (texte, langue) => {
    expect(chercherUnGeste(texte, langue)[0]).toEqual({ sorte: 'sous-l-etape', quoi: 'condition' });
  });

  it('le fichier BPMN déclare un événement de bordure conditionnel, et se relit à l’identique, sans remarque', () => {
    for (const aCote of [false, true]) {
      const { p } = exemple(aCote);
      const xml = bpmnDe(p);
      const bord = /<bpmn:boundaryEvent [^>]*cancelActivity="(true|false)"[^>]*>\s*<bpmn:outgoing>[^<]*<\/bpmn:outgoing>\s*<bpmn:conditionalEventDefinition [^>]*>\s*<bpmn:condition>([^<]*)<\/bpmn:condition>/.exec(xml);
      expect([bord?.[1], bord?.[2]]).toEqual([String(!aCote), 'Stock &lt; 10']);
      const r = importerBpmn(xml, compteur());
      expect(r.ok && r.remarques).toEqual([]);
      const relu = r.ok ? r.processus[0]! : p;
      expect(sansIdentifiants(bpmnDe(relu))).toBe(sansIdentifiants(xml));
      expect((relu.etapes[0] as Activite).imprevus?.[0]).toMatchObject({ nature: 'condition', libelle: 'Stock < 10', ...(aCote ? { sansInterrompre: true } : {}) });
    }
  });

  it('venue d’un autre outil, sans nom, elle garde sa condition, au bord d’une activité comme d’un sous-processus', () => {
    const sansNom = importerBpmn(bpmnDe(exemple().p).replace(/(<bpmn:boundaryEvent [^>]*?) name="[^"]*"/, '$1'), compteur());
    expect(sansNom.ok && (sansNom.processus[0]!.etapes[0] as Activite).imprevus?.[0]).toMatchObject({ nature: 'condition', libelle: 'Stock < 10' });

    const gen = compteur();
    const cadre = { ...creerSousProcessus(gen, 'A', 'Préparer', [creerActivite(gen, 'A', 'Trier'), creerActivite(gen, 'A', 'Emballer')]) };
    const p = processusAvec(gen, [{ ...cadre, imprevus: [creerImprevu(gen, 'delai', 'Stock bas', [creerActivite(gen, 'A', 'Recommander')])] }]);
    const xml = bpmnDe(p).replace(/<bpmn:timerEventDefinition [^>]*\/>/, '<bpmn:conditionalEventDefinition><bpmn:condition>x</bpmn:condition></bpmn:conditionalEventDefinition>');
    const r = importerBpmn(xml, compteur());
    expect(r.ok && r.processus[0]!.etapes[0]).toMatchObject({ type: 'sous-processus', imprevus: [{ nature: 'condition', libelle: 'Stock bas' }] });
    expect(r.ok && r.remarques).toEqual([]);
  });
});
