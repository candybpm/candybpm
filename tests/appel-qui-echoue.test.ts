/**
 * Le processus appelé échoue : on dit, chez celui qui l'appelle, ce qu'on fait alors. Récit, fichier, graphe, schéma,
 * lecture, pas à pas, jetons, coach, procédure, BPMN et retour d'import.
 * Sur le schéma : l'erreur de bordure, posée sur la boîte au trait épais de l'appel.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  appels,
  changerDeMot,
  choisirProcessusAppele,
  creerActivite,
  creerAppel,
  creerImprevu,
  lireFichier,
  parcourir,
  retirerChemin,
  verifierBonneFormation,
  versFichier,
  type Appel,
  type Atelier,
  type NatureDImprevu,
  type Processus,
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
  jouerLesJetons,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

interface Options {
  readonly issue?: string;
  readonly repete?: boolean;
  readonly libelle?: string;
}

/** La commande appelle « Encaisser » ; si le paiement est refusé, on prévient le client. */
const exemple = ({ issue, repete, libelle = 'Paiement refusé' }: Options = {}) => {
  const gen = compteur();
  const encaisser = processusAvec(gen, [creerActivite(gen, 'Banque', 'Débiter')], { nom: 'Encaisser' });
  const echec = creerImprevu(gen, 'echec', libelle, [creerActivite(gen, 'Vendeur', 'Prévenir le client')], issue === undefined ? null : { libelle: issue });
  const appel: Appel = {
    ...creerAppel(gen, 'Vendeur', encaisser.id),
    imprevus: [echec],
    ...(repete ? { repetition: { quoi: 'commande', mode: 'a-la-suite' as const } } : {}),
  };
  const p = processusAvec(gen, [appel, creerActivite(gen, 'Vendeur', 'Expédier')], { nom: 'Vendre' });
  const atelier: Atelier = { processus: { [p.id]: p, [encaisser.id]: encaisser } };
  return { gen, p, appel, echec, encaisser, atelier };
};

describe('Le processus appelé échoue', () => {
  it('se pose sur un appel, une seule fois, et se retire sans trace ; une condition ne s’y pose pas encore', () => {
    const gen = compteur();
    const nu = creerAppel(gen, 'A');
    const p = processusAvec(gen, [nu]);
    const pose = ajouterImprevu(p, nu.id, creerImprevu(gen, 'echec', 'Refus'));
    if (!pose.ok) throw new Error('refusé');
    expect((pose.valeur.etapes[0] as Appel).imprevus).toMatchObject([{ nature: 'echec', libelle: 'Refus' }]);
    expect(ajouterImprevu(pose.valeur, nu.id, creerImprevu(gen, 'echec'))).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu' } });
    for (const nature of ['condition', 'escalade'] as const satisfies readonly NatureDImprevu[])
      expect(ajouterImprevu(p, nu.id, creerImprevu(gen, nature)), nature).toMatchObject({ ok: false });
    const retire = retirerChemin(pose.valeur, (pose.valeur.etapes[0] as Appel).imprevus![0]!.id);
    expect(retire.ok && retire.valeur).toEqual(p);
  });

  it('reste quand on change de processus appelé, et empêche de changer de mot sans le dire', () => {
    const { gen, p, appel, atelier } = exemple();
    const libre = choisirProcessusAppele(atelier, p.id, appel.id, null);
    if (!libre.ok) throw new Error('refusé');
    const sans = libre.valeur.processus[p.id]!;
    expect((sans.etapes[0] as Appel).imprevus).toEqual(appel.imprevus);
    expect(changerDeMot(sans, appel.id, 'sur-place', gen)).toMatchObject({ ok: false, refus: { motif: 'mot-qui-perdrait' } });
  });

  it('s’enregistre et se relit à l’identique ; un fichier qui pose autre chose sur un appel est refusé', () => {
    const { p, atelier } = exemple({ issue: 'Vente perdue', repete: true });
    const brut = JSON.parse(JSON.stringify(versFichier(atelier, p.id)));
    const relu = lireFichier(brut);
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    brut.processus.etapes[0].imprevus[0].nature = 'condition';
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('se lit avec le nom du processus appelé, ou sans s’il reste à choisir', () => {
    const { p, echec } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const n = g.noeuds.find((x) => x.id === echec.id)!;
    expect(n.genre).toBe('bordure-erreur');
    expect(plat(lire(n, g, 'Encaisser').ici)).toBe(
      'Si le processus appelé « Encaisser » échoue sur « Paiement refusé », on ne le poursuit pas et l’on suit ce chemin. Ce qu’on fait alors se décrit ici, et non dans le processus appelé.',
    );
    expect(plat(lire(n, g).ici)).toContain('encore à choisir');
    expect(lire(n, g, 'Encaisser', 'en').ici).toContain('If the called process “Encaisser” fails with “Paiement refusé”');
  });

  it('se déroule : le jeton quitte l’appel par l’éclair, et reprend la suite ou s’arrête', () => {
    for (const issue of [undefined, 'Vente perdue']) {
      const { p, echec } = exemple(issue === undefined ? {} : { issue });
      const g = projeterEnGrapheDeFlux(p);
      const pas = situer(g, commencer(g)).pas.find((x) => x.noeudId === echec.id)!;
      expect(plat(intitulerLePas(g, pas, 'fr', 'Encaisser'))).toBe('Le processus appelé échoue : « Paiement refusé »');
      const apres = franchir(commencer(g), pas);
      expect(plat(raconterLePas(g, pas, apres, 'fr', 'Encaisser'))).toContain('Le processus appelé « Encaisser » a échoué : « Paiement refusé ». L’erreur posée sur le bord de l’appel le rattrape');
      expect(raconterLePas(g, pas, apres, 'en')).toContain('The called process failed');
      expect(situer(g, apres).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)!.libelle)).toEqual(['Prévenir le client']);
      expect(verifierBonneFormation(p)).toEqual([]);
      expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
    }
  });

  it('se pose sous la boîte, sans toucher son « + » ni ses barres', () => {
    const { p, appel, echec } = exemple({ repete: true });
    const d = disposer(projeterEnGrapheDeFlux(p));
    const [boite, bord] = [appel.id, echec.id].map((id) => d.noeuds.find((n) => n.id === id)!) as [(typeof d.noeuds)[number], (typeof d.noeuds)[number]];
    expect(bord.y).toBe(boite.y + boite.demiHauteur);
    expect(bord.x - bord.demiLargeur - boite.x).toBeGreaterThan(12);
    expect(bord.x + bord.demiLargeur).toBeLessThan(boite.x + boite.demiLargeur);
  });

  it('le coach demande quel échec, et comment finit le processus s’il s’arrête là', () => {
    const regles = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    expect(regles(exemple({ libelle: '' }).p)).toContain('imprevu-sans-objet');
    expect(regles(exemple({ issue: '' }).p)).toContain('issue-sans-nom');
    expect(regles(exemple().p)).not.toContain('imprevu-sans-objet');
  });

  it('s’écrit dans la procédure de celui qui appelle', () => {
    const { p, atelier } = exemple();
    const texte = plat(exporterEnProcedure(atelier, p.id));
    expect(texte).toContain('- Si ce processus échoue (Paiement refusé), on ne le poursuit pas :');
    expect(texte.match(/Prévenir le client/gi)).toHaveLength(1);
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('If that process fails (Paiement refusé), do not carry on:');
  });

  it('s’exporte en BPMN et revient tel quel, les appels de son chemin compris', () => {
    for (const repete of [false, true])
      for (const issue of [undefined, 'Vente perdue']) {
        const { gen, p, echec, encaisser, atelier } = exemple({ repete, ...(issue === undefined ? {} : { issue }) });
        // Le chemin de secours appelle lui aussi un processus : son lien doit survivre à l'import.
        const avoir = processusAvec(gen, [creerActivite(gen, 'Comptable', 'Annuler la facture')], { nom: 'Annuler' });
        const complet: Processus = { ...p, etapes: [{ ...(p.etapes[0] as Appel), imprevus: [{ ...echec, etapes: [...echec.etapes, creerAppel(gen, 'Comptable', avoir.id)] }] }, ...p.etapes.slice(1)] };
        expect(appels(complet)).toEqual([encaisser.id, avoir.id]);
        const xml = exporterEnBpmn({ processus: { ...atelier.processus, [p.id]: complet, [avoir.id]: avoir } }, p.id)!;
        const id = xml.match(/<bpmn:callActivity id="([^"]+)"[^>]*name="Encaisser"/)?.[1];
        expect(xml).toMatch(new RegExp(`<bpmn:boundaryEvent [^>]*name="Paiement refusé" attachedToRef="${id}" cancelActivity="true"[^>]*>[\\s\\S]*?<bpmn:errorEventDefinition`));
        const relu = importerBpmn(xml, compteur());
        if (!relu.ok) throw new Error('refusé');
        expect(relu.remarques).toEqual([]);
        const principal = relu.processus.find((x) => x.id === relu.principal)!;
        expect(principal.nom).toBe('Vendre');
        const nomDe = (a: Appel) => relu.processus.find((x) => x.id === a.processusId)?.nom;
        const lances: (string | undefined)[] = [];
        parcourir(principal.etapes, (e) => void (e.type === 'appel' && lances.push(nomDe(e))));
        expect(lances).toEqual(['Encaisser', 'Annuler']);
        expect((principal.etapes[0] as Appel).imprevus).toMatchObject([{ nature: 'echec', libelle: 'Paiement refusé', fin: issue === undefined ? null : { libelle: issue } }]);
      }
  });
});
