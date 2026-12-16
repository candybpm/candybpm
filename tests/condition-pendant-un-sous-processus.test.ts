/**
 * Une condition devient vraie pendant tout un sous-processus : on la surveille à chacune de ses étapes ; elle l'arrête, ou
 * l'on s'en occupe à côté pendant qu'il continue. Récit, fichier, graphe, schéma, lecture, pas à pas, jetons, coach,
 * procédure, BPMN et retour d'import.
 * Sur le schéma : la feuille lignée de bordure, interruptive ou non, posée sur le cadre.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerEscalade,
  creerImprevu,
  creerSousProcessus,
  lireFichier,
  reformulerChemin,
  verifierBonneFormation,
  versFichier,
  type Imprevu,
  type NatureDImprevu,
  type Processus,
  type SousProcessus,
} from '@atelier/domaine';
import {
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  intitulerLePas,
  jetonsSurLesFleches,
  jouerLesJetons,
  lire,
  MESURES,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

const SIX: readonly NatureDImprevu[] = ['escalade', 'relance', 'message', 'condition', 'delai', 'echec'];

interface Options {
  readonly aCote?: boolean;
  readonly replie?: boolean;
  readonly issue?: string;
  readonly avec?: readonly NatureDImprevu[];
  readonly vide?: boolean;
}

/** On réapprovisionne en deux étapes ; si le budget est dépassé entre-temps, la direction tranche. */
const exemple = ({ aCote, replie, issue, avec = [], vide }: Options = {}) => {
  const gen = compteur();
  const condition: Imprevu = {
    ...creerImprevu(gen, 'condition', 'Budget dépassé', [creerActivite(gen, 'Direction', 'Trancher')], issue === undefined ? null : { libelle: issue }),
    ...(aCote ? { sansInterrompre: true as const } : {}),
  };
  const autres = avec.map((n) => ({ ...creerImprevu(gen, n, `Cas ${n}`, [creerActivite(gen, 'Direction', `Traiter ${n}`)]), ...(n === 'message' ? { partenaire: 'Fournisseur' } : {}) }));
  const dedans = [creerActivite(gen, '', 'Choisir les articles'), ...(avec.includes('escalade') ? [creerEscalade(gen, '', 'Cas escalade')] : []), creerActivite(gen, '', 'Commander')];
  const sp: SousProcessus = {
    ...creerSousProcessus(gen, 'Acheteur', 'Réapprovisionner', vide ? [] : dedans),
    imprevus: [condition, ...autres].sort((a, b) => SIX.indexOf(a.nature) - SIX.indexOf(b.nature)),
    ...(replie ? { replie: true as const } : {}),
  };
  const p = processusAvec(gen, [sp, creerActivite(gen, 'Acheteur', 'Archiver')], { nom: 'Tenir le stock' });
  return { p, sp, condition };
};

const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string): Marquage => {
  const pas = situer(g, m).pas.find((x) => x.noeudId === noeudId);
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};
const parLibelle = (g: GrapheDeFlux, libelle: string): string => g.noeuds.find((n) => n.libelle === libelle)!.id;
const offerts = (g: GrapheDeFlux, m: Marquage): string[] => situer(g, m).pas.map((x) => x.noeudId);

describe('Une condition pendant tout un sous-processus', () => {
  it('se pose à sa place, à côté des cinq autres, change d’effet, et se relit à l’identique', () => {
    const gen = compteur();
    const sp = creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]);
    let p = processusAvec(gen, [sp]);
    for (const nature of [...SIX].reverse()) {
      const pose = ajouterImprevu(p, sp.id, creerImprevu(gen, nature, nature));
      if (!pose.ok) throw new Error(nature);
      p = pose.valeur;
    }
    const imprevus = (q: Processus) => (q.etapes[0] as SousProcessus).imprevus!;
    expect(imprevus(p).map((i) => i.nature)).toEqual(SIX);
    const aCote = reformulerChemin(p, imprevus(p)[3]!.id, { sansInterrompre: true, partenaire: 'Client' });
    if (!aCote.ok) throw new Error('refusé');
    expect(imprevus(aCote.valeur)[3]).toMatchObject({ nature: 'condition', sansInterrompre: true });
    expect(imprevus(aCote.valeur)[3]).not.toHaveProperty('partenaire');
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: aCote.valeur } }, p.id))));
    expect(relu.ok && relu.fichier.processus).toEqual(aCote.valeur);
  });

  it('se lit : elle arrête toutes les étapes, ou les laisse continuer, déplié comme replié', () => {
    for (const replie of [false, true])
      for (const aCote of [false, true]) {
        const { p, condition } = exemple({ replie, aCote });
        const g = projeterEnGrapheDeFlux(p);
        const n = g.noeuds.find((x) => x.id === condition.id)!;
        expect(n.genre).toBe(aCote ? 'bordure-condition-a-cote' : 'bordure-condition');
        const [fr, en] = (['fr', 'en'] as const).map((l) => plat(lire(n, g, null, l).ici)) as [string, string];
        expect(fr).toContain('Si cette condition devient vraie pendant le sous-processus « Réapprovisionner », « Budget dépassé »');
        expect(fr).toContain(aCote ? 'sans arrêter le sous-processus : ses étapes continuent en même temps' : 'on l’arrête, quelle que soit l’étape atteinte');
        expect(fr).toContain('il faut la surveiller pendant toutes ces étapes');
        expect(en).toContain(aCote ? 'without stopping the sub-process' : 'the sub-process is stopped, whatever step it has reached');
      }
  });

  it('se déroule : elle arrête tout le cadre, ou laisse ses jetons et ne part qu’une fois', () => {
    for (const aCote of [false, true]) {
      const { p, sp, condition } = exemple({ aCote });
      const g = projeterEnGrapheDeFlux(p);
      expect(offerts(g, commencer(g))).not.toContain(condition.id);
      const m = passer(g, commencer(g), `${sp.id}:debut`);
      const pas = situer(g, m).pas.find((x) => x.noeudId === condition.id)!;
      const apres = franchir(m, pas);
      const [fr, en] = [plat(raconterLePas(g, pas, apres)), raconterLePas(g, pas, apres, 'en')];
      expect(fr).toContain('Une condition devient vraie pendant le sous-processus : « Budget dépassé »');
      expect(en).toContain('A condition becomes true during the sub-process');
      if (aCote) {
        expect(fr).toContain('ce qui est en cours dans le cadre y reste');
        expect(jetonsSurLesFleches(g, apres)).toMatchObject(jetonsSurLesFleches(g, m));
        expect(offerts(g, apres)).not.toContain(condition.id);
        const fin = passer(g, passer(g, apres, parLibelle(g, 'Trancher')), `${condition.id}:fin`);
        expect(offerts(g, fin)).toEqual([parLibelle(g, 'Choisir les articles')]);
      } else {
        expect(plat(intitulerLePas(g, pas))).toBe('La condition devient vraie et arrête le sous-processus : « Budget dépassé »');
        expect(intitulerLePas(g, pas, 'en')).toContain('stops the sub-process');
        expect(fr).toContain('l’interrompt tout entier : le jeton qui y était en cours s’arrête');
        expect(offerts(g, apres)).toEqual([parLibelle(g, 'Trancher')]);
      }
    }
  });

  it('donne un jeu de jetons sain dans tous les cas, jusqu’à six sur le même bord', () => {
    const cas: Options[] = [{}, { aCote: true }, { issue: 'Commande suspendue' }, { replie: true }, { replie: true, aCote: true }, { avec: ['relance', 'message', 'delai'] }];
    for (const options of cas) {
      const { p } = exemple(options);
      expect(verifierBonneFormation(p), JSON.stringify(options)).toEqual([]);
      expect(jouerLesJetons(projeterEnGrapheDeFlux(p)), JSON.stringify(options)).toMatchObject({ sain: true, complet: true });
    }
  });

  it('à six sur un même bord, aucun cercle n’en touche un autre, ni ne déborde dans l’entre-deux colonnes', () => {
    for (const replie of [false, true])
      for (const vide of [false, true]) {
        const { p, sp } = exemple({ replie, vide, avec: SIX.filter((n) => n !== 'condition') });
        const g = projeterEnGrapheDeFlux(p);
        const d = disposer(g);
        const bords = d.noeuds.filter((n) => g.noeuds.find((x) => x.id === n.id)?.accroche === sp.id).sort((a, b) => a.x - b.x);
        expect(bords).toHaveLength(6);
        for (const [i, b] of bords.slice(1).entries()) expect(b.x - bords[i]!.x, `${replie} ${vide}`).toBeGreaterThanOrEqual(b.demiLargeur + bords[i]!.demiLargeur);
        const boite = d.noeuds.find((n) => n.id === sp.id);
        // Déplié, aucun ne se pose entre deux colonnes, où descendent les flèches et les flux d'une rangée plus haute.
        if (!boite) for (const b of bords) expect(Math.abs(b.x - (MESURES.margeGauche + Math.round((b.x - MESURES.margeGauche) / MESURES.colonne) * MESURES.colonne))).toBeGreaterThan(b.demiLargeur + 14);
        if (boite) for (const b of bords) expect(Math.abs(b.x - boite.x) + b.demiLargeur).toBeLessThan(MESURES.colonne / 2 - 14);
        // Le flux du partenaire touche encore le cercle de son message, quelle que soit sa taille.
        const message = bords[0]!;
        const bout = d.flux.find((f) => f.noeud === message.id)!.points.at(-1)!;
        expect(Math.abs(Math.hypot(bout[0] - message.x, bout[1] - message.y) - message.demiLargeur)).toBeLessThan(1.5);
      }
  });

  it('se conseille comme sur une activité : un nom, un geste, un mot plus juste', () => {
    const gen = compteur();
    const conseils = (i: Imprevu) => {
      const p = processusAvec(gen, [{ ...creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]), imprevus: [i] }]);
      return coacher(p, projeterEnGrapheDeFlux(p));
    };
    const nue = creerImprevu(gen, 'condition');
    expect(conseils(nue).map((c) => c.regle)).toContain('imprevu-sans-objet');
    expect(conseils({ ...nue, libelle: 'Budget dépassé', sansInterrompre: true }).map((c) => c.regle)).toContain('condition-sans-geste');
    expect(conseils({ ...nue, libelle: 'Au bout de 8 jours' }).map((c) => c.regle)).toContain('condition-autrement-dite');
  });

  it('s’écrit dans la procédure, s’exporte en BPMN, et revient telle quelle', () => {
    for (const replie of [false, true])
      for (const aCote of [false, true]) {
        const { p } = exemple({ replie, aCote, ...(aCote ? {} : { issue: 'Commande suspendue' }) });
        const atelier = { processus: { [p.id]: p } };
        const procedure = plat(exporterEnProcedure(atelier, p.id));
        expect(procedure).toContain('Si cette condition devient vraie pendant le sous-processus (Budget dépassé), ');
        expect(procedure).toContain(aCote ? 'on s’en occupe sans arrêter le sous-processus :' : 'on l’arrête, quelle que soit l’étape atteinte :');
        expect(procedure.includes('on s’en est occupé ; le sous-processus, lui, continue.')).toBe(aCote);
        expect(exporterEnProcedure(atelier, p.id, 'en')).toContain(aCote ? 'deal with it without stopping the sub-process:' : 'stop it, whatever step it has reached:');
        const xml = exporterEnBpmn(atelier, p.id)!;
        const id = xml.match(/<bpmn:subProcess id="([^"]+)"/)?.[1];
        const bord = xml.match(/<bpmn:boundaryEvent [^>]*name="Budget dépassé"[^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/)?.[0] ?? '';
        expect(bord).toContain(`attachedToRef="${id}" cancelActivity="${!aCote}"`);
        expect(bord).toContain('<bpmn:conditionalEventDefinition');
        const relu = importerBpmn(xml, compteur());
        if (!relu.ok) throw new Error('refusé');
        expect(relu.remarques).toEqual([]);
        const sp = (relu.processus.find((x) => x.id === relu.principal) as Processus).etapes.find((e): e is SousProcessus => e.type === 'sous-processus')!;
        expect(sp.imprevus).toHaveLength(1);
        expect(sp.imprevus![0]).toMatchObject({ nature: 'condition', libelle: 'Budget dépassé', fin: aCote ? null : { libelle: 'Commande suspendue' } });
        expect(sp.imprevus![0]!.sansInterrompre).toBe(aCote ? true : undefined);
      }
  });
});
