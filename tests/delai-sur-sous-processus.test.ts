/**
 * Le temps, pour tout un sous-processus : un délai au bout duquel on l'arrête, quelle que soit l'étape atteinte, et une
 * relance qui part à côté pendant qu'il continue. Récit, fichier, bonne formation, graphe, schéma, lecture, pas à pas,
 * jetons, coach, procédure, BPMN et retour d'import.
 * Sur le schéma : la minuterie de bordure, interruptive ou non, posée sur le cadre.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterImprevu,
  creerActivite,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerEscalade,
  creerImprevu,
  creerParallele,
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
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

interface Options {
  readonly replie?: boolean;
  readonly issue?: string;
  readonly repete?: boolean;
  readonly natures?: readonly NatureDImprevu[];
  readonly enMemeTemps?: boolean;
}

/** On instruit un dossier en plusieurs étapes ; au bout de 5 jours on relance, au bout de 30 on transmet au chef. */
const exemple = ({ replie, issue, repete, natures = ['relance', 'delai'], enMemeTemps }: Options = {}) => {
  const gen = compteur();
  const relance: Imprevu = { ...creerImprevu(gen, 'relance', 'Tous les 5 jours', [creerActivite(gen, 'Accueil', 'Relancer l’instructeur')]), ...(repete ? { repete: true as const } : {}) };
  const delai = creerImprevu(gen, 'delai', '30 jours', [creerActivite(gen, 'Chef de service', 'Reprendre le dossier')], issue === undefined ? null : { libelle: issue });
  const tous: Record<string, Imprevu> = {
    relance,
    delai,
    escalade: creerImprevu(gen, 'escalade', 'Cas à trancher', [creerActivite(gen, 'Chef de service', 'Trancher')]),
    echec: creerImprevu(gen, 'echec', 'Dossier incomplet', [creerActivite(gen, 'Accueil', 'Demander les pièces')]),
  };
  const etude = creerActivite(gen, '', 'Étudier les pièces');
  const question = { ...creerDecision(gen, '', 'Est-ce complet ?'), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Pièces manquantes', echec: true })] };
  const dedans = [
    enMemeTemps ? { ...creerParallele(gen), chemins: [{ ...creerCheminParallele(gen), etapes: [etude] }, { ...creerCheminParallele(gen), etapes: [creerActivite(gen, '', 'Consulter')] }] } : etude,
    ...(natures.includes('escalade') ? [creerEscalade(gen, '', 'Cas à trancher')] : []),
    ...(natures.includes('echec') ? [question] : []),
    creerActivite(gen, '', 'Rédiger l’avis'),
  ];
  const sp: SousProcessus = { ...creerSousProcessus(gen, 'Instructeur', 'Instruire le dossier', dedans), imprevus: natures.map((n) => tous[n] as Imprevu), ...(replie ? { replie: true as const } : {}) };
  const p = processusAvec(gen, [creerActivite(gen, 'Accueil', 'Enregistrer la demande'), sp, creerActivite(gen, 'Accueil', 'Notifier la décision')], { nom: 'Instruire une demande' });
  return { p, sp, relance, delai };
};
const QUATRE: readonly NatureDImprevu[] = ['escalade', 'relance', 'delai', 'echec'];

const passer = (g: GrapheDeFlux, m: Marquage, noeudId: string): Marquage => {
  const pas = situer(g, m).pas.find((x) => x.noeudId === noeudId);
  expect(pas, noeudId).toBeDefined();
  return franchir(m, pas!);
};
const parLibelle = (g: GrapheDeFlux, libelle: string): string => g.noeuds.find((n) => n.libelle === libelle)!.id;
const offerts = (g: GrapheDeFlux, m: Marquage): string[] => situer(g, m).pas.map((x) => x.noeudId);

describe('Le temps sur le bord d’un sous-processus', () => {
  it('se pose une fois par nature, dans un ordre qui ne dépend pas de la saisie', () => {
    const gen = compteur();
    const sp = creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]);
    let p = processusAvec(gen, [sp]);
    for (const nature of ['echec', 'delai', 'escalade', 'relance'] as const) {
      const pose = ajouterImprevu(p, sp.id, creerImprevu(gen, nature));
      expect(pose.ok, nature).toBe(true);
      if (pose.ok) p = pose.valeur;
    }
    expect((p.etapes[0] as SousProcessus).imprevus?.map((i) => i.nature)).toEqual(QUATRE);
    expect(ajouterImprevu(p, sp.id, creerImprevu(gen, 'delai'))).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'delai' } });
  });

  it('un délai devient une relance d’un mot, et l’inverse : le délai et les étapes restent, l’issue et la répétition s’oublient', () => {
    const imprevus = (p: Processus) => (p.etapes[1] as SousProcessus).imprevus!;
    const { p, delai } = exemple({ natures: ['delai', 'echec'], issue: 'Dossier repris' });
    const relance = reformulerChemin(p, delai.id, { sansInterrompre: true });
    if (!relance.ok) throw new Error('refusé');
    expect(imprevus(relance.valeur)[0]).toEqual({ ...delai, nature: 'relance', fin: null });
    const repetee = reformulerChemin(relance.valeur, delai.id, { repete: true });
    if (!repetee.ok) throw new Error('refusé');
    const retour = reformulerChemin(repetee.valeur, delai.id, { sansInterrompre: false });
    expect(retour.ok && imprevus(retour.valeur)[0]).toEqual({ ...delai, fin: null });
    // Redire le même effet ne change rien : l'issue reste.
    const meme = reformulerChemin(p, delai.id, { sansInterrompre: false });
    expect(meme.ok && imprevus(meme.valeur)).toEqual(imprevus(p));
    // Les deux sont prévus : aucun ne peut prendre la place de l'autre.
    const deux = exemple();
    expect(reformulerChemin(deux.p, deux.delai.id, { sansInterrompre: true })).toMatchObject({ ok: false, refus: { motif: 'imprevu-deja-prevu', nature: 'relance' } });
  });

  it('se relit à l’identique dans un fichier ; deux imprévus de même nature y restent refusés', () => {
    const { p } = exemple({ natures: QUATRE, repete: true, issue: 'Dossier repris' });
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    fichier.processus.etapes[1].imprevus = ['x', 'y'].map((id) => ({ id, nature: 'delai', libelle: '', etapes: [], fin: null }));
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('un délai qui reprend la suite la rend atteignable, même si le contenu échoue toujours', () => {
    const gen = compteur();
    const question = { ...creerDecision(gen, '', 'Lequel ?'), chemins: ['a', 'b'].map((r) => creerCheminDeDecision(gen, r, [], { libelle: r, echec: true })) };
    const echec = creerImprevu(gen, 'echec', '', [], { libelle: 'Abandon' });
    const sp = (imprevus: Imprevu[]): SousProcessus => ({ ...creerSousProcessus(gen, 'B', 'Préparer', [question]), imprevus });
    const suite = creerActivite(gen, 'A', 'Suite');
    expect(verifierBonneFormation(processusAvec(gen, [sp([echec]), suite])).map((c) => c.code)).toContain('etape-inatteignable');
    const avec = processusAvec(gen, [sp([creerImprevu(gen, 'delai', '2 jours'), echec]), suite]);
    expect(verifierBonneFormation(avec)).toEqual([]);
    expect(jouerLesJetons(projeterEnGrapheDeFlux(avec))).toMatchObject({ sain: true });
  });

  it('se dessine sur le bas du cadre, sans que deux événements se touchent, même à quatre, même sur un cadre vide', () => {
    for (const natures of [['relance', 'delai'], QUATRE] as const)
      for (const replie of [false, true])
        for (const vide of [false, true]) {
          const { p, sp } = exemple({ natures, replie });
          const cible = vide ? { ...p, etapes: p.etapes.map((e) => (e.id === sp.id ? { ...sp, ...(replie ? { replie: true as const } : {}), chemins: [{ ...sp.chemins[0]!, etapes: [] }] } : e)) } : p;
          const g = projeterEnGrapheDeFlux(cible);
          const d = disposer(g);
          const bords = d.noeuds.filter((n) => g.noeuds.find((x) => x.id === n.id)?.accroche === sp.id).map((n) => n.x).sort((a, b) => a - b);
          expect(bords).toHaveLength(natures.length);
          for (const [i, x] of bords.slice(1).entries()) expect(x - (bords[i] as number), `${natures.length} ${replie} ${vide}`).toBeGreaterThanOrEqual(30);
          const cadre = d.cadres.find((c) => c.id === sp.id);
          if (cadre) {
            expect(bords[0]).toBeGreaterThan(cadre.x + 15);
            expect(bords.at(-1)).toBeLessThan(cadre.x + cadre.largeur - 15);
          }
        }
  });

  it('se lit : le délai vaut pour toutes les étapes, la relance n’arrête rien, déplié comme replié', () => {
    for (const replie of [false, true]) {
      const { p, relance, delai } = exemple({ replie, repete: true });
      const g = projeterEnGrapheDeFlux(p);
      const de = (id: string, langue: 'fr' | 'en' = 'fr') => plat(lire(g.noeuds.find((n) => n.id === id)!, g, null, langue).ici);
      expect(de(delai.id)).toContain('Si le sous-processus « Instruire le dossier » dépasse le délai « 30 jours », toutes ses étapes ensemble, on l’arrête');
      expect(de(relance.id)).toContain('sans l’arrêter : ses étapes continuent en même temps. Et l’on relance encore à chaque délai');
      expect(de(delai.id, 'en')).toContain('all its steps together, it is stopped');
      expect(g.noeuds.find((n) => n.id === `${relance.id}:fin`)).toMatchObject({ finDeRelance: true });
    }
  });

  it('se déroule : le délai sonne tant qu’un jeton est dans le cadre, à n’importe quelle étape, et les arrête tous', () => {
    const { p, sp, delai } = exemple({ enMemeTemps: true });
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = passer(g, m, parLibelle(g, 'Enregistrer la demande'));
    expect(offerts(g, m)).not.toContain(delai.id);
    m = passer(g, m, `${sp.id}:debut`);
    expect(offerts(g, m)).toContain(delai.id);
    m = passer(g, m, g.noeuds.find((n) => n.genre === 'ouverture-parallele')!.id);
    const pas = situer(g, m).pas.find((x) => x.noeudId === delai.id)!;
    expect(plat(intitulerLePas(g, pas))).toBe('Le sous-processus prend trop de temps : « 30 jours »');
    expect(intitulerLePas(g, pas, 'en')).toContain('The sub-process takes too long');
    m = franchir(m, pas);
    expect(plat(raconterLePas(g, pas, m))).toContain('l’interrompt tout entier : les 2 jetons qui y étaient en cours s’arrêtent');
    expect(raconterLePas(g, pas, m, 'en')).toContain('the 2 tokens under way in it stop');
    expect(offerts(g, m)).toEqual([parLibelle(g, 'Reprendre le dossier')]);
    // Sans délai, une fois sorti du cadre, il ne sonne plus.
    let n = commencer(g);
    for (const id of [parLibelle(g, 'Enregistrer la demande'), `${sp.id}:debut`, g.noeuds.find((x) => x.genre === 'ouverture-parallele')!.id, parLibelle(g, 'Étudier les pièces'), parLibelle(g, 'Consulter'), g.noeuds.find((x) => x.genre === 'jonction-parallele')!.id, parLibelle(g, 'Rédiger l’avis'), `${sp.id}:fin`]) n = passer(g, n, id);
    expect(offerts(g, n)).not.toContain(delai.id);
  });

  it('se déroule : la relance part une fois, ou à chaque délai, laisse les jetons du cadre, et s’oublie quand on en sort', () => {
    for (const repete of [false, true]) {
      const { p, sp, relance } = exemple({ repete });
      const g = projeterEnGrapheDeFlux(p);
      let m = commencer(g);
      m = passer(g, m, parLibelle(g, 'Enregistrer la demande'));
      m = passer(g, m, `${sp.id}:debut`);
      const avant = jetonsSurLesFleches(g, m);
      const pas = situer(g, m).pas.find((x) => x.noeudId === relance.id)!;
      m = franchir(m, pas);
      expect(plat(raconterLePas(g, pas, m))).toContain('Le temps a passé et le sous-processus n’est pas fini : « Tous les 5 jours ». La minuterie en pointillés n’interrompt rien : ce qui est en cours dans le cadre y reste');
      expect(raconterLePas(g, pas, m, 'en')).toContain('what is under way in the frame stays there');
      expect(jetonsSurLesFleches(g, m)).toMatchObject(avant);
      expect(Object.values(jetonsSurLesFleches(g, m)).reduce((a, b) => a + b, 0)).toBe(2);
      expect(offerts(g, m).includes(relance.id)).toBe(repete);
      if (repete) m = passer(g, m, relance.id);
      for (let i = 0; i < (repete ? 2 : 1); i++) {
        m = passer(g, m, parLibelle(g, 'Relancer l’instructeur'));
        m = passer(g, m, `${relance.id}:fin`);
      }
      for (const id of [parLibelle(g, 'Étudier les pièces'), parLibelle(g, 'Rédiger l’avis'), `${sp.id}:fin`]) m = passer(g, m, id);
      expect(offerts(g, m)).not.toContain(relance.id);
      while (!situer(g, m).termine) {
        const suivant = situer(g, m).pas[0];
        expect(suivant).toBeDefined();
        m = franchir(m, suivant!);
      }
    }
  });

  it('une relance partie d’une étape du cadre, qui dure après lui, ne le fait pas passer pour encore en cours', () => {
    const gen = compteur();
    const etude = { ...creerActivite(gen, '', 'Étudier'), imprevus: [creerImprevu(gen, 'relance', '2 jours', [creerActivite(gen, '', 'Rappeler')])] };
    const delai = creerImprevu(gen, 'delai', '30 jours');
    const sp: SousProcessus = { ...creerSousProcessus(gen, 'B', 'Instruire', [etude]), imprevus: [delai] };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [sp, creerActivite(gen, 'A', 'Notifier')]));
    let m = passer(g, commencer(g), `${sp.id}:debut`);
    m = passer(g, m, etude.imprevus[0]!.id);
    // Le jeton de l'étude attend sous la garde de sa relance : le cadre est bien en cours, avec deux jetons à arrêter.
    expect(situer(g, m).pas.find((x) => x.noeudId === delai.id)?.arretDuCadre?.arretes).toBe(2);
    m = passer(g, m, etude.id);
    m = passer(g, m, `${sp.id}:fin`);
    expect(offerts(g, m)).toContain(parLibelle(g, 'Rappeler'));
    expect(offerts(g, m)).not.toContain(delai.id);
  });

  it('donne un jeu de jetons sain, déplié ou replié, avec ou sans issue, à deux comme à quatre', () => {
    for (const options of [{}, { issue: 'Dossier repris' }, { replie: true }, { enMemeTemps: true }, { natures: QUATRE }, { natures: QUATRE, replie: true, repete: true }] satisfies Options[]) {
      const { p } = exemple(options);
      expect(verifierBonneFormation(p), JSON.stringify(options)).toEqual([]);
      expect(jouerLesJetons(projeterEnGrapheDeFlux(p)), JSON.stringify(options)).toMatchObject({ sain: true, complet: true });
    }
  });

  it('se conseille comme sur une activité : une durée, un geste, un rythme', () => {
    const gen = compteur();
    const regles = (imprevus: Imprevu[]): string[] => {
      const p = processusAvec(gen, [{ ...creerSousProcessus(gen, 'B', 'Préparer', [creerActivite(gen, '', 'Faire')]), imprevus }]);
      return coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    };
    expect(regles([creerImprevu(gen, 'delai')])).toContain('imprevu-sans-objet');
    expect(regles([creerImprevu(gen, 'relance', '3 jours')])).toContain('relance-sans-geste');
    expect(regles([creerImprevu(gen, 'relance', 'Tous les 3 jours')])).toContain('relance-rythmee');
  });

  it('s’écrit dans la procédure, s’exporte en BPMN, et revient tel quel', () => {
    for (const replie of [false, true]) {
      const { p } = exemple({ natures: QUATRE, repete: true, issue: 'Dossier repris', replie });
      const atelier = { processus: { [p.id]: p } };
      const procedure = plat(exporterEnProcedure(atelier, p.id));
      expect(procedure).toContain('Si le sous-processus n’est pas fini à temps (30 jours), on l’arrête, quelle que soit l’étape atteinte :');
      expect(procedure).toContain('Tant que le sous-processus n’est pas fini, on relance à chaque délai (Tous les 5 jours), sans l’arrêter :');
      const anglais = exporterEnProcedure(atelier, p.id, 'en');
      expect(anglais).toContain('If the sub-process is not done in time (30 jours), stop it, whatever step it has reached:');
      expect(anglais).toContain('another will fire at the next delay if the sub-process is still not done.');
      const xml = exporterEnBpmn(atelier, p.id)!;
      const id = xml.match(/<bpmn:subProcess id="([^"]+)" name="Instruire le dossier"/)?.[1];
      const bord = (nom: string): string => xml.match(new RegExp(`<bpmn:boundaryEvent [^>]*name="${nom}"[^>]*>`))?.[0] ?? '';
      expect(bord('30 jours')).toContain(`attachedToRef="${id}" cancelActivity="true"`);
      expect(bord('Tous les 5 jours')).toContain(`attachedToRef="${id}" cancelActivity="false"`);
      const relu = importerBpmn(xml, compteur());
      expect(relu.ok).toBe(true);
      if (!relu.ok) return;
      const q = relu.processus.find((x) => x.id === relu.principal) as Processus;
      const sp = q.etapes.find((e): e is SousProcessus => e.type === 'sous-processus')!;
      expect(sp.imprevus?.map((i) => [i.nature, i.libelle, i.fin?.libelle ?? null])).toEqual([
        ['escalade', 'Cas à trancher', null],
        ['relance', 'Tous les 5 jours', null],
        ['delai', '30 jours', 'Dossier repris'],
        ['echec', 'Dossier incomplet', null],
      ]);
    }
  });
});
