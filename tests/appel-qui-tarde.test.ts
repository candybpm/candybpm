/**
 * Le processus appelé tarde : au bout du délai, celui qui l'a lancé l'arrête, ou relance et le laisse continuer. Récit,
 * fichier, graphe, schéma, lecture, pas à pas, jetons, coach, procédure, BPMN et retour d'import.
 * Sur le schéma : la minuterie de bordure, en trait plein ou en pointillés, sur la boîte au trait épais de l'appel.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerAppel,
  creerImprevu,
  lireFichier,
  reformulerChemin,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Appel,
  type Atelier,
  type Imprevu,
  type Processus,
} from '@atelier/domaine';
import {
  coacher,
  commencer,
  croisements,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  intitulerLePas,
  jouerLesJetons,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

interface Options {
  readonly effet?: 'delai' | 'relance';
  readonly libelle?: string;
  readonly issue?: string;
  readonly cyclique?: boolean;
  readonly vide?: boolean;
  readonly repete?: boolean;
  /** Pose aussi les deux autres bords possibles. */
  readonly tous?: boolean;
}

/** La commande lance « Contrôler » ; au bout de 5 jours, on tranche, ou l'on relance. */
const exemple = ({ effet = 'delai', libelle = '5 jours', issue, cyclique, vide, repete, tous }: Options = {}) => {
  const gen = compteur();
  const controler = processusAvec(gen, [creerActivite(gen, 'Qualité', 'Mesurer')], { nom: 'Contrôler' });
  const geste = creerActivite(gen, 'Vendeur', effet === 'delai' ? 'Trancher sans avis' : 'Rappeler la qualité');
  const temps: Imprevu = { ...creerImprevu(gen, effet, libelle, vide ? [] : [geste], issue === undefined ? null : { libelle: issue }), ...(cyclique ? { repete: true as const } : {}) };
  const autres = tous
    ? [creerImprevu(gen, effet === 'delai' ? 'relance' : 'delai', 'Autre délai', [creerActivite(gen, 'Vendeur', 'Prévenir')]), creerImprevu(gen, 'echec', 'Pièce cassée', [creerActivite(gen, 'Vendeur', 'Remplacer')])]
    : [];
  const appel: Appel = { ...creerAppel(gen, 'Vendeur', controler.id), imprevus: [temps, ...autres], ...(repete ? { repetition: { quoi: 'pièce', mode: 'a-la-suite' as const } } : {}) };
  const p = processusAvec(gen, [appel, creerActivite(gen, 'Vendeur', 'Expédier')], { nom: 'Vendre' });
  const atelier: Atelier = { processus: { [p.id]: p, [controler.id]: controler } };
  return { gen, p, appel, temps, atelier };
};

const regles = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);

describe('Le processus appelé tarde', () => {
  it('se pose sur un appel, change d’effet en gardant ses étapes, et se retire sans trace', () => {
    const gen = compteur();
    const nu = creerAppel(gen, 'A');
    const p = processusAvec(gen, [nu]);
    const delai = creerImprevu(gen, 'delai', '5 jours', [creerActivite(gen, 'A', 'Trancher')]);
    const pose = ajouterImprevu(p, nu.id, delai);
    if (!pose.ok) throw new Error('refusé');
    const continue_ = reformulerChemin(pose.valeur, delai.id, { sansInterrompre: true });
    if (!continue_.ok) throw new Error('refusé');
    expect((continue_.valeur.etapes[0] as Appel).imprevus).toMatchObject([{ nature: 'relance', libelle: '5 jours', etapes: delai.etapes, fin: null }]);
    const retire = retirerChemin(pose.valeur, delai.id);
    expect(retire.ok && retire.valeur).toEqual(p);
  });

  it('s’enregistre et se relit à l’identique, les trois bords ensemble ; deux fois le même est refusé', () => {
    const { p, atelier } = exemple({ issue: 'Vente perdue', repete: true, tous: true });
    const brut = JSON.parse(JSON.stringify(versFichier(atelier, p.id)));
    const relu = lireFichier(brut);
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    brut.processus.etapes[0].imprevus[1] = { ...brut.processus.etapes[0].imprevus[0], id: 'autre' };
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('se lit avec le nom du processus appelé, qu’on l’arrête ou qu’on relance', () => {
    const dire = (o: Options, langue: 'fr' | 'en' = 'fr', nom: string | null = 'Contrôler') => {
      const { p, temps } = exemple(o);
      const g = projeterEnGrapheDeFlux(p);
      return plat(lire(g.noeuds.find((n) => n.id === temps.id)!, g, nom, langue).ici);
    };
    expect(dire({})).toBe('Si le processus appelé « Contrôler » dépasse le délai « 5 jours », on l’arrête, où qu’il en soit, et l’on suit ce chemin. Ce qu’on fait alors se décrit ici, et non dans le processus appelé.');
    expect(dire({}, 'fr', null)).toContain('encore à choisir');
    expect(dire({ effet: 'relance' })).toContain('on relance par ce chemin, sans l’arrêter : il continue en même temps. Ce qu’on fait');
    expect(dire({ effet: 'relance', cyclique: true })).toContain('minuterie à cycle');
    expect(dire({}, 'en')).toContain('If the called process “Contrôler” runs past the delay “5 jours”, it is stopped');
    expect(dire({ effet: 'relance' }, 'en')).toContain('a follow-up takes this path without stopping it');
  });

  it('le délai se déroule : le jeton quitte l’appel, et reprend la suite ou s’arrête', () => {
    for (const issue of [undefined, 'Vente perdue']) {
      const { p, temps } = exemple(issue === undefined ? {} : { issue });
      const g = projeterEnGrapheDeFlux(p);
      const pas = situer(g, commencer(g)).pas.find((x) => x.noeudId === temps.id)!;
      expect(plat(intitulerLePas(g, pas, 'fr', 'Contrôler'))).toBe('Le processus appelé prend trop de temps : « 5 jours »');
      const apres = franchir(commencer(g), pas);
      expect(plat(raconterLePas(g, pas, apres, 'fr', 'Contrôler'))).toContain('avant que le processus appelé « Contrôler » soit fini : « 5 jours ». La minuterie posée sur le bord de l’appel l’arrête');
      expect(raconterLePas(g, pas, apres, 'en')).toContain('before the called process was done');
      expect(situer(g, apres).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)!.libelle)).toEqual(['Trancher sans avis']);
      expect(verifierBonneFormation(p)).toEqual([]);
      expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
    }
  });

  it('la relance se déroule : l’appel garde son jeton, un second part à côté', () => {
    const { p, temps, appel } = exemple({ effet: 'relance' });
    const g = projeterEnGrapheDeFlux(p);
    const pas = situer(g, commencer(g)).pas.find((x) => x.noeudId === temps.id)!;
    const apres = franchir(commencer(g), pas);
    const dit = plat(raconterLePas(g, pas, apres, 'fr', 'Contrôler'));
    expect(dit).toContain('le processus appelé « Contrôler » n’est pas fini');
    expect(dit).toContain('le processus appelé continue, et le jeton reste sur l’appel');
    expect(raconterLePas(g, pas, apres, 'en', 'Contrôler')).toContain('the called process “Contrôler” is not done');
    const possibles = situer(g, apres).pas.map((x) => x.noeudId);
    expect(possibles).toContain(appel.id);
    expect(possibles).toContain(temps.etapes[0]!.id);
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
  });

  it('les trois bords tiennent sous la boîte, sans toucher le « + » ni les barres', () => {
    const { p, appel } = exemple({ repete: true, tous: true });
    const d = disposer(projeterEnGrapheDeFlux(p));
    const boite = d.noeuds.find((n) => n.id === appel.id)!;
    const bords = appel.imprevus!.map((i) => d.noeuds.find((n) => n.id === i.id)!).sort((a, b) => a.x - b.x);
    for (const b of bords) {
      expect(b.y).toBe(boite.y + boite.demiHauteur);
      expect(Math.abs(b.x - boite.x) - b.demiLargeur).toBeGreaterThan(8);
      expect(Math.abs(b.x - boite.x)).toBeLessThan(boite.demiLargeur);
    }
    for (const [i, b] of bords.slice(1).entries()) expect(b.x - bords[i]!.x).toBeGreaterThanOrEqual(b.demiLargeur + bords[i]!.demiLargeur);
  });

  it('un chemin qui part dans un autre couloir passe à gauche de ceux qui restent : rien ne se croise', () => {
    const gen = compteur();
    const relance = creerImprevu(gen, 'relance', '5 jours', [creerActivite(gen, 'Service RH', 'Rappeler')]);
    const [delai, echec] = [creerImprevu(gen, 'delai', '10 jours'), creerImprevu(gen, 'echec', 'Refus')];
    const p = processusAvec(gen, [{ ...creerAppel(gen, 'Paie'), imprevus: [relance, delai, echec] }, creerActivite(gen, 'Paie', 'Payer')]);
    const d = disposer(projeterEnGrapheDeFlux(p));
    const x = (i: Imprevu) => d.noeuds.find((n) => n.id === i.id)!.x;
    expect(x(relance)).toBeLessThan(x(echec));
    expect(x(echec)).toBeLessThan(x(delai));
    expect(croisements(d.arcs)).toBe(0);
  });

  it('le coach demande le délai, ce qu’on fait pour relancer, et le rythme', () => {
    expect(regles(exemple({ libelle: '' }).p)).toContain('imprevu-sans-objet');
    expect(regles(exemple({ issue: '' }).p)).toContain('issue-sans-nom');
    expect(regles(exemple({ effet: 'relance', vide: true }).p)).toContain('relance-sans-geste');
    expect(regles(exemple({ effet: 'relance', cyclique: true }).p)).toContain('relance-sans-rythme');
    expect(regles(exemple({ effet: 'relance', libelle: 'Tous les 3 jours' }).p)).toContain('relance-rythmee');
    expect(regles(exemple({ effet: 'relance' }).p).filter((r) => r.startsWith('relance') || r.startsWith('imprevu'))).toEqual([]);
  });

  it('s’écrit dans la procédure de celui qui appelle', () => {
    const ecrire = (o: Options, langue: 'fr' | 'en' = 'fr') => {
      const { p, atelier } = exemple(o);
      return plat(exporterEnProcedure(atelier, p.id, langue));
    };
    expect(ecrire({})).toContain('- Si ce processus prend trop de temps (5 jours), on l’arrête, où qu’il en soit :');
    expect(ecrire({ effet: 'relance' })).toContain('- Si ce processus n’est pas fini au bout du délai, on relance (5 jours), sans l’arrêter :');
    expect(ecrire({ effet: 'relance' })).toContain('la relance s’arrête là ; le processus lancé, lui, continue.');
    expect(ecrire({ effet: 'relance', cyclique: true })).toContain('- Tant que ce processus n’est pas fini, on relance à chaque délai');
    expect(ecrire({}, 'en')).toContain('If that process takes too long (5 jours), stop it');
    expect(ecrire({ effet: 'relance' }, 'en')).toContain('follow up (5 jours), without stopping it:');
  });

  it('s’exporte en BPMN et revient tel quel', () => {
    const cas: Options[] = [{}, { issue: 'Vente perdue' }, { effet: 'relance' }, { effet: 'relance', cyclique: true, libelle: 'Tous les 3 jours' }, { tous: true, repete: true }];
    for (const o of cas) {
      const { p, appel, atelier } = exemple(o);
      const xml = exporterEnBpmn(atelier, p.id)!;
      const id = xml.match(/<bpmn:callActivity id="([^"]+)"[^>]*name="Contrôler"/)?.[1];
      const arrete = (o.effet ?? 'delai') === 'delai';
      expect(xml).toMatch(new RegExp(`<bpmn:boundaryEvent [^>]*attachedToRef="${id}" cancelActivity="${arrete}"[^>]*>[\\s\\S]*?<bpmn:timerEventDefinition`));
      const relu = importerBpmn(xml, compteur());
      if (!relu.ok) throw new Error('refusé');
      const principal = relu.processus.find((x) => x.id === relu.principal)!;
      const revenus = (principal.etapes[0] as Appel).imprevus ?? [];
      const forme = (i: Imprevu) => ({ nature: i.nature, libelle: i.libelle, fin: i.fin, repete: i.repete, etapes: i.etapes.length });
      expect(revenus.map(forme).sort((a, b) => a.nature.localeCompare(b.nature)), JSON.stringify(o)).toEqual(appel.imprevus!.map(forme).sort((a, b) => a.nature.localeCompare(b.nature)));
      expect(relu.remarques).toEqual([]);
    }
  });
});
