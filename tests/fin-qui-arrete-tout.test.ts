/**
 * « Si le paiement est refusé, tout s'arrête, même la préparation du colis » : une fin qui arrête aussi tout ce qui est
 * encore en cours. C'est la fin « terminate » de BPMN, cercle épais à disque plein. Elle seule peut se poser dans une
 * branche menée en même temps que d'autres. Récit, fichier, graphe, lecture, pas à pas, jetons, procédure, coach et BPMN.
 */
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerCheminDeDecision,
  creerCheminInclusif,
  creerCheminParallele,
  creerDecision,
  creerImprevu,
  creerInclusive,
  creerParallele,
  lireFichier,
  verifierBonneFormation,
  versFichier,
  type Activite,
  type Decision,
  type Etape,
  type Fin,
  type Processus,
} from '@atelier/domaine';
import {
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

const REFUSEE: Fin = { libelle: 'Commande refusée', arreteTout: true };

/** On prépare le colis pendant qu'on vérifie le paiement ; refusé, la commande s'arrête, colis compris. */
const exemple = (fin: Fin = REFUSEE): { p: Processus; paiement: Decision } => {
  const gen = compteur();
  const paiement: Decision = {
    ...creerDecision(gen, 'Caisse', 'Le paiement est-il accepté ?'),
    chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], fin)],
  };
  const etapes: Etape[] = [
    {
      ...creerParallele(gen),
      chemins: [creerCheminParallele(gen, [creerActivite(gen, 'Atelier', 'Préparer le colis')]), creerCheminParallele(gen, [paiement])],
    },
    creerActivite(gen, 'Atelier', 'Expédier le colis'),
  ];
  return { p: processusAvec(gen, etapes, { nom: 'Traiter la commande' }), paiement };
};

const finDe = (p: Processus) => projeterEnGrapheDeFlux(p).noeuds.find((n) => n.libelle === 'Commande refusée')!;

describe('Une fin qui arrête tout', () => {
  it('se pose dans une branche menée en même temps que d’autres, là où une fin ordinaire est un défaut', () => {
    expect(verifierBonneFormation(exemple().p)).toEqual([]);
    expect(verifierBonneFormation(exemple({ libelle: 'Commande refusée' }).p).map((c) => c.code)).toEqual(['fin-dans-parallele']);

    // Dans un « selon le cas » aussi.
    const gen = compteur();
    const selon = {
      ...creerInclusive(gen, 'A', 'Que faut-il ?'),
      chemins: [
        creerCheminInclusif(gen, 'S’il faut un badge', [{ ...creerDecision(gen, 'A', 'Le badge est-il refusé ?'), chemins: [creerCheminDeDecision(gen, 'Oui', [], REFUSEE), creerCheminDeDecision(gen, 'Non')] }]),
        creerCheminInclusif(gen, 'S’il faut un véhicule', [creerActivite(gen, 'A', 'Attribuer le véhicule')]),
      ],
    };
    expect(verifierBonneFormation(processusAvec(gen, [selon]))).toEqual([]);

    // Un chemin qui arrête toujours tout ne rejoint jamais les autres : ce qui suit le bloc ferait la course avec l'arrêt.
    const toujours = exemple().p;
    const bloc = toujours.etapes[0] as Extract<Etape, { type: 'parallele' }>;
    const seul = bloc.chemins[1]!.etapes[0] as Decision;
    const sansRetour = { ...toujours, etapes: [{ ...bloc, chemins: [bloc.chemins[0]!, { ...bloc.chemins[1]!, etapes: [{ ...seul, chemins: seul.chemins.map((c) => ({ ...c, fin: REFUSEE })) }] }] }, ...toujours.etapes.slice(1)] };
    expect(verifierBonneFormation(sansRetour)).toEqual([{ code: 'arret-certain-en-meme-temps', cheminId: bloc.chemins[1]!.id, blocId: bloc.id }]);

    // Dans un sous-processus, elle n'arrêterait que lui : elle y reste un défaut.
    const g2 = compteur();
    const dedans = { ...creerDecision(g2, 'A', 'Refusé ?'), chemins: [creerCheminDeDecision(g2, 'Oui', [], REFUSEE), creerCheminDeDecision(g2, 'Non')] };
    const sp: Etape = { id: g2('sp'), type: 'sous-processus', libelle: 'Préparer', acteur: 'A', chemins: [{ id: g2('c'), etapes: [dedans] }] };
    expect(verifierBonneFormation(processusAvec(g2, [sp])).map((c) => c.code)).toEqual(['fin-dans-sous-processus']);
  });

  it('passe par le fichier, comme le résultat qui arrête tout ; toute autre valeur est refusée', () => {
    const p: Processus = { ...exemple().p, natureDuResultat: 'arret' };
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus).toEqual(p);

    const faux = JSON.parse(JSON.stringify(fichier));
    faux.processus.etapes[0].chemins[1].etapes[0].chemins[1].fin.arreteTout = false;
    expect(lireFichier(faux).ok).toBe(false);
    const autre = JSON.parse(JSON.stringify(fichier));
    autre.processus.natureDuResultat = 'tout';
    expect(lireFichier(autre).ok).toBe(false);
  });

  it('devient un cercle de fin à disque plein, que la lecture et la légende expliquent', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const fin = finDe(p);
    expect(fin.genre).toBe('fin-arret');
    // La branche qui s'arrête ne mène pas à la jonction : elle ne l'attend pas.
    expect(g.arcs.filter((a) => a.vers.endsWith(':jonction'))).toHaveLength(2);
    expect(plat(lire(fin, g).ici)).toContain('Le processus s’arrête sur ce chemin : « Commande refusée ». Tout ce qui est encore en cours ailleurs s’arrête avec lui.');
    expect(legende(g).map((e) => e.cle)).toContain('fin-arret');

    const resultat = projeterEnGrapheDeFlux({ ...p, natureDuResultat: 'arret' }).noeuds.find((n) => n.id === 'fin')!;
    expect(resultat.genre).toBe('fin-arret');
  });

  it('le pas à pas la montre emporter les autres jetons, et les jetons ne s’y bloquent jamais', () => {
    const { p, paiement } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    // On ouvre les deux branches, puis on répond « Non » au paiement : le colis attend toujours d'être préparé.
    m = franchir(m, situer(g, m).pas[0]!);
    m = franchir(m, situer(g, m).pas.find((x) => x.noeudId === paiement.id && x.reponse === 'Non')!);
    const pas = situer(g, m).pas.find((x) => x.noeudId === finDe(p).id)!;
    expect(pas.emporte).toBe(1);
    const apres = franchir(m, pas);
    expect(apres).toEqual({});
    expect(situer(g, apres).termine).toBe(true);
    expect(plat(raconterLePas(g, pas, apres))).toContain('emporte l’autre jeton encore en cours');

    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
  });

  it('la procédure dit que tout s’arrête, sur un chemin comme au résultat', () => {
    const p: Processus = { ...exemple().p, natureDuResultat: 'arret' };
    const texte = plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id));
    expect(texte).toContain('Commande refusée, et tout ce qui est encore en cours s’arrête aussi.');
    expect(texte).toContain('(et tout ce qui est encore en cours s’arrête avec lui)');
  });

  it('le coach signale celle qui n’a rien d’autre à arrêter, et se tait quand quelque chose tourne encore', () => {
    const repere = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).filter((c) => c.regle === 'arret-sans-effet');
    // Dans une branche menée en même temps : la préparation du colis tourne encore.
    expect(repere(exemple().p)).toEqual([]);

    // Une simple décision, rien à côté : elle fait comme une fin ordinaire.
    const gen = compteur();
    const seule: Decision = { ...creerDecision(gen, 'A', 'Refusé ?'), chemins: [creerCheminDeDecision(gen, 'Oui', [], REFUSEE), creerCheminDeDecision(gen, 'Non')] };
    const p = processusAvec(gen, [creerActivite(gen, 'A', 'Faire'), seule]);
    expect(repere(p)).toMatchObject([{ niveau: 'repere', cible: { sorte: 'etape', etapeId: seule.id } }]);
    expect(repere({ ...p, natureDuResultat: 'arret' })).toHaveLength(2);

    // Une relance partie à côté avant elle peut tourner encore : elle a de quoi arrêter.
    const relancee: Activite = { ...p.etapes[0] as Activite, imprevus: [creerImprevu(gen, 'relance', 'Tous les 3 jours', [creerActivite(gen, 'A', 'Relancer')])] };
    expect(repere({ ...p, natureDuResultat: 'arret', etapes: [relancee, seule] })).toEqual([]);
  });

  it('le fichier BPMN déclare une fin terminate', () => {
    const { p } = exemple();
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(xml.match(/<bpmn:terminateEventDefinition /g)).toHaveLength(1);
    expect(xml).toMatch(/<bpmn:endEvent [^>]*name="Commande refusée"[^>]*>\s*<bpmn:incoming>[^<]*<\/bpmn:incoming>\s*<bpmn:terminateEventDefinition/);
  });
});
