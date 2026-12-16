/**
 * Un message arrive pendant que se déroule le processus appelé : il l'arrête, ou se traite à côté. Récit, fichier, graphe,
 * schéma, lecture, pas à pas, jetons, coach, procédure, BPMN et retour d'import.
 * Sur le schéma : l'enveloppe de bordure, en trait plein ou en pointillés, sur la boîte au trait épais de l'appel.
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
import { coacher, commencer, disposer, exporterEnBpmn, exporterEnProcedure, franchir, importerBpmn, intitulerLePas, jouerLesJetons, lire, projeterEnGrapheDeFlux, raconterLePas, situer } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

interface Options {
  readonly aCote?: boolean;
  readonly libelle?: string;
  readonly partenaire?: string;
  readonly issue?: string;
  readonly vide?: boolean;
  /** Pose aussi les trois autres bords possibles, et répète l'appel. */
  readonly tous?: boolean;
}

/** La commande lance « Préparer le colis » ; le client annule, ou change d'adresse. */
const exemple = ({ aCote, libelle = 'Annulation', partenaire, issue, vide, tous }: Options = {}) => {
  const gen = compteur();
  const preparer = processusAvec(gen, [creerActivite(gen, 'Dépôt', 'Emballer')], { nom: 'Préparer le colis' });
  const message: Imprevu = {
    ...creerImprevu(gen, 'message', libelle, vide ? [] : [creerActivite(gen, 'Vendeur', 'Rembourser')], issue === undefined ? null : { libelle: issue }),
    ...(aCote ? { sansInterrompre: true as const } : {}),
    ...(partenaire ? { partenaire } : {}),
  };
  const autres = tous ? (['delai', 'relance', 'echec'] as const).map((n) => creerImprevu(gen, n, `Cas ${n}`, [creerActivite(gen, 'Vendeur', 'Prévenir')])) : [];
  const appel: Appel = { ...creerAppel(gen, 'Vendeur', preparer.id), imprevus: [message, ...autres], ...(tous ? { repetition: { quoi: 'colis', mode: 'a-la-suite' as const } } : {}) };
  const p = processusAvec(gen, [appel, creerActivite(gen, 'Vendeur', 'Expédier')], { nom: 'Vendre' });
  const atelier: Atelier = { processus: { [p.id]: p, [preparer.id]: preparer } };
  return { p, appel, message, atelier };
};

const regles = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);

describe('Un message arrive pendant le processus appelé', () => {
  it('se pose sur un appel, se traite à côté en gardant ses étapes, et se retire sans trace', () => {
    const gen = compteur();
    const nu = creerAppel(gen, 'A');
    const p = processusAvec(gen, [nu]);
    const message = creerImprevu(gen, 'message', 'Annulation', [creerActivite(gen, 'A', 'Rembourser')]);
    const pose = ajouterImprevu(p, nu.id, message);
    if (!pose.ok) throw new Error('refusé');
    const aCote = reformulerChemin(pose.valeur, message.id, { sansInterrompre: true, partenaire: 'Client' });
    if (!aCote.ok) throw new Error('refusé');
    expect((aCote.valeur.etapes[0] as Appel).imprevus).toMatchObject([{ nature: 'message', sansInterrompre: true, partenaire: 'Client', etapes: message.etapes, fin: null }]);
    const retire = retirerChemin(pose.valeur, message.id);
    expect(retire.ok && retire.valeur).toEqual(p);
  });

  it('s’enregistre et se relit à l’identique, les quatre bords ensemble ; deux messages sont refusés', () => {
    const { p, atelier } = exemple({ aCote: true, partenaire: 'Client', tous: true });
    const brut = JSON.parse(JSON.stringify(versFichier(atelier, p.id)));
    const relu = lireFichier(brut);
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    brut.processus.etapes[0].imprevus[1] = { ...brut.processus.etapes[0].imprevus[0], id: 'autre' };
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('se lit avec le nom du processus appelé, qu’il l’arrête ou non', () => {
    const dire = (o: Options, langue: 'fr' | 'en' = 'fr', nom: string | null = 'Préparer le colis') => {
      const { p, message } = exemple(o);
      const g = projeterEnGrapheDeFlux(p);
      return plat(lire(g.noeuds.find((n) => n.id === message.id)!, g, nom, langue).ici);
    };
    expect(dire({})).toBe('Si ce message arrive pendant que se déroule le processus appelé « Préparer le colis », « Annulation », on l’arrête, où qu’il en soit, et l’on suit ce chemin. Ce qu’on fait alors se décrit ici, et non dans le processus appelé.');
    expect(dire({}, 'fr', null)).toContain('encore à choisir');
    expect(dire({ aCote: true })).toContain('on le traite par ce chemin, sans arrêter le processus appelé');
    expect(dire({ partenaire: 'Client' })).toContain('Le message vient de « Client »');
    expect(dire({}, 'en')).toContain('while the called process “Préparer le colis” is running');
    expect(dire({ aCote: true }, 'en')).toContain('without stopping the called process');
  });

  it('s’il arrête, le jeton quitte l’appel ; sinon l’appel garde le sien et un second part', () => {
    for (const aCote of [false, true]) {
      const { p, message, appel } = exemple({ aCote });
      const g = projeterEnGrapheDeFlux(p);
      const pas = situer(g, commencer(g)).pas.find((x) => x.noeudId === message.id)!;
      expect(plat(intitulerLePas(g, pas, 'fr', 'Préparer le colis'))).toBe(aCote ? 'Le message arrive, on le traite à côté : « Annulation »' : 'Le message arrive et arrête le processus appelé : « Annulation »');
      const apres = franchir(commencer(g), pas);
      expect(plat(raconterLePas(g, pas, apres, 'fr', 'Préparer le colis'))).toContain(aCote ? 'le processus appelé continue, le jeton reste sur l’appel' : 'L’enveloppe posée sur le bord de l’appel l’arrête');
      expect(raconterLePas(g, pas, apres, 'en')).toContain(aCote ? 'the called process goes on, the token stays on the call' : 'The envelope on the edge of the call stops it');
      const possibles = situer(g, apres).pas.map((x) => x.noeudId);
      expect(possibles.includes(appel.id)).toBe(aCote);
      expect(possibles).toContain(message.etapes[0]!.id);
      expect(verifierBonneFormation(p)).toEqual([]);
      expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
    }
  });

  it('les quatre bords tiennent sous la boîte, sans se toucher', () => {
    const { p, appel } = exemple({ partenaire: 'Client', tous: true });
    const d = disposer(projeterEnGrapheDeFlux(p));
    const boite = d.noeuds.find((n) => n.id === appel.id)!;
    const bords = appel.imprevus!.map((i) => d.noeuds.find((n) => n.id === i.id)!).sort((a, b) => a.x - b.x);
    for (const b of bords) {
      expect(b.y).toBe(boite.y + boite.demiHauteur);
      // À quatre, le plus à gauche se centre sur le coin, comme sous un sous-processus replié.
      expect(Math.abs(b.x - boite.x)).toBeLessThanOrEqual(boite.demiLargeur + 1);
    }
    for (const [i, b] of bords.slice(1).entries()) expect(b.x - bords[i]!.x).toBeGreaterThanOrEqual(b.demiLargeur + bords[i]!.demiLargeur);
  });

  it('le coach demande quel message, de qui, et ce qu’on en fait s’il n’arrête rien', () => {
    expect(regles(exemple({ libelle: '' }).p)).toContain('imprevu-sans-objet');
    expect(regles(exemple({ issue: '' }).p)).toContain('issue-sans-nom');
    expect(regles(exemple({ aCote: true, vide: true }).p)).toContain('message-sans-geste');
    expect(regles(exemple({}).p)).toContain('message-sans-partenaire');
    expect(regles(exemple({ partenaire: 'Client' }).p).filter((r) => r.startsWith('message') || r.startsWith('imprevu'))).toEqual([]);
  });

  it('s’écrit dans la procédure de celui qui appelle', () => {
    const ecrire = (o: Options, langue: 'fr' | 'en' = 'fr') => {
      const { p, atelier } = exemple(o);
      return plat(exporterEnProcedure(atelier, p.id, langue));
    };
    expect(ecrire({ partenaire: 'Client' })).toContain('- Si ce message arrive pendant que ce processus se déroule (Annulation), envoyé par Client hors du processus, on arrête ce processus, où qu’il en soit :');
    expect(ecrire({ aCote: true })).toContain('on le traite sans arrêter ce processus :');
    expect(ecrire({ aCote: true })).toContain('le message est traité ; le processus lancé, lui, continue.');
    expect(ecrire({}, 'en')).toContain('stop that process, wherever it has got to:');
    expect(ecrire({ aCote: true }, 'en')).toContain('handle it without stopping that process:');
  });

  it('s’exporte en BPMN et revient tel quel', () => {
    for (const o of [{}, { issue: 'Vente annulée' }, { aCote: true }, { partenaire: 'Client' }, { aCote: true, partenaire: 'Client', tous: true }] satisfies Options[]) {
      const { p, appel, atelier } = exemple(o);
      const xml = exporterEnBpmn(atelier, p.id)!;
      const id = xml.match(/<bpmn:callActivity id="([^"]+)"[^>]*name="Préparer le colis"/)?.[1];
      expect(xml).toMatch(new RegExp(`<bpmn:boundaryEvent [^>]*attachedToRef="${id}" cancelActivity="${!('aCote' in o)}"[^>]*>(?:(?!</bpmn:boundaryEvent>)[\\s\\S])*<bpmn:messageEventDefinition`));
      const relu = importerBpmn(xml, compteur());
      if (!relu.ok) throw new Error('refusé');
      const principal = relu.processus.find((x) => x.id === relu.principal)!;
      const forme = (i: Imprevu) => ({ nature: i.nature, libelle: i.libelle, fin: i.fin, aCote: i.sansInterrompre, de: i.partenaire, etapes: i.etapes.length });
      const ranger = (l: readonly Imprevu[]) => l.map(forme).sort((a, b) => a.nature.localeCompare(b.nature));
      expect(ranger((principal.etapes[0] as Appel).imprevus ?? []), JSON.stringify(o)).toEqual(ranger(appel.imprevus!));
      expect(relu.remarques).toEqual([]);
    }
  });
});
