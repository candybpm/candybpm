/**
 * « Ici, on rejoint Prévenir le client, écrit plus haut » : un chemin en rejoint un autre, sans écrire deux fois
 * la même étape. Récit, fichier, copie, règles, graphe, lecture, jetons, procédure, et des renvois tirés au hasard.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerATOutMoment,
  creerCheminDeCourse,
  creerCheminDeDecision,
  creerCheminParallele,
  creerCourse,
  creerDecision,
  creerImprevu,
  creerParallele,
  creerReprise,
  creerSousProcessus,
  empreinte,
  estUnRenvoi,
  etapesARejoindre,
  examinerLesRenvois,
  finNommee,
  lireFichier,
  ouvrirFichier,
  parcourir,
  reformulerChemin,
  retirerEtape,
  trouverChemin,
  verifierBonneFormation,
  versFichier,
  type Decision,
  type Etape,
  type Issue,
  type Processus,
} from '@atelier/domaine';
import { coacher, disposer, exporterEnBpmn, exporterEnProcedure, jouerLesJetons, lire, projeterEnGrapheDeFlux } from '@atelier/projections';
import { avecDesRenvois, avecDesRenvoisPossibles, recitsAuHasard } from './appui/hasard';
import { compteur, processusAvec } from './appui/recits';

/** Une commande de vélo : deux raisons de l'annuler, un seul « Prévenir le client ». */
const commandeDeVelo = () => {
  const gen = compteur();
  const refus = creerActivite(gen, 'Atelier', 'Prévenir le client');
  const question = (qui: string, non: Etape[], fin: Issue): Decision => ({
    ...creerDecision(gen, qui, 'Le vélo convient-il ?'),
    chemins: [creerCheminDeDecision(gen, 'Oui'), { ...creerCheminDeDecision(gen, 'Non', non), fin }],
  });
  const premiere = question('Vendeur', [refus], { libelle: 'Commande annulée' });
  const seconde = question('Atelier', [], { rejoint: refus.id });
  const payer = creerActivite(gen, 'Atelier', 'Livrer le vélo');
  const p = processusAvec(gen, [creerActivite(gen, 'Vendeur', 'Prendre la commande'), premiere, creerActivite(gen, 'Atelier', 'Contrôler le vélo'), seconde, payer], { nom: 'Vendre un vélo' });
  return { gen, p, refus, premiere, seconde, payer, renvoi: seconde.chemins[1]!.id };
};

const avecRenvoi = (p: Processus, cheminId: string, rejoint: string): Processus => {
  const r = reformulerChemin(p, cheminId, { fin: { rejoint } });
  if (!r.ok) throw new Error(r.refus.motif);
  return r.valeur;
};
const causes = (p: Processus) => verifierBonneFormation(p).flatMap((c) => (c.code === 'renvoi-impossible' ? [c.cause] : []));

describe('les étapes qu’un chemin peut rejoindre', () => {
  const ids = (p: Processus, cheminId: string) => etapesARejoindre(p, cheminId).map((x) => x.etape.id);

  it('propose l’étape écrite sous l’autre question, et dit où elle est ; ni la suite, ni ce qui ramènerait au même chemin', () => {
    const { p, refus, premiere, seconde, payer, renvoi } = commandeDeVelo();
    expect(etapesARejoindre(p, renvoi)).toEqual([{ etape: refus, chemin: premiere.chemins[1], porteur: premiere }]);
    expect(ids(p, renvoi)).not.toContain(payer.id);
    // Depuis la première question, on peut sauter à la dernière étape, pas reprendre par « Contrôler le vélo », qui suit déjà.
    const depuis = ids(p, premiere.chemins[0]!.id);
    expect(depuis).toEqual([refus.id, seconde.id, payer.id]);
  });

  it('rien hors d’une question ou d’une course, ni dans un bloc mené en même temps, ni pour un chemin inconnu', () => {
    const { gen, p, refus } = commandeDeVelo();
    const dedans = creerDecision(gen, 'Atelier', 'Pneus gonflés ?');
    const bloc = { ...creerParallele(gen), chemins: [creerCheminParallele(gen, [dedans]), creerCheminParallele(gen)] };
    const avec = { ...p, etapes: [...p.etapes, bloc] };
    expect(refus.id).toBeTruthy();
    for (const id of [bloc.chemins[0]!.id, dedans.chemins[0]!.id, 'inconnu']) expect(ids(avec, id)).toEqual([]);
  });

  it('propriété : toute étape proposée est acceptée par les règles, et toute étape acceptée est proposée, sauf la suite', () => {
    let proposees = 0;
    fc.assert(
      fc.property(recitsAuHasard, (p) => {
        const chemins: string[] = [];
        const etapes: string[] = [];
        parcourir(p.etapes, (e) => {
          etapes.push(e.id);
          if (e.type === 'decision' || e.type === 'course') chemins.push(...e.chemins.map((c) => c.id));
        });
        for (const c of chemins.slice(0, 4)) {
          const oui = new Set(ids(p, c));
          proposees += oui.size;
          const refusees = etapes.filter((e) => examinerLesRenvois(avecRenvoi(p, c, e)).suivis.get(c) !== e);
          for (const e of refusees) expect(oui.has(e)).toBe(false);
          expect(etapes.length - refusees.length - oui.size).toBeLessThanOrEqual(1);
        }
      }),
      { seed: 20261221, numRuns: 150 },
    );
    expect(proposees).toBeGreaterThan(100);
  }, 60_000);
});

describe('le récit et son fichier', () => {
  it('se relit à l’identique', () => {
    const { p } = commandeDeVelo();
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id))));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
  });

  it('n’accepte ni un renvoi sans identifiant, ni un renvoi qui serait aussi une fin', () => {
    const { p } = commandeDeVelo();
    const texte = JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id));
    for (const faux of ['{"rejoint":3}', '{"rejoint":"act-1","libelle":"Refusé"}']) {
      const abime = texte.replace(/\{"rejoint":"[^"]*"\}/, faux);
      expect(abime).not.toBe(texte);
      expect(lireFichier(JSON.parse(abime)).ok).toBe(false);
    }
  });

  it('une copie rejoint sa propre étape, et garde la même empreinte', () => {
    const { p, refus } = commandeDeVelo();
    const fichier = versFichier({ processus: { [p.id]: p } }, p.id)!;
    let n = 0;
    const r = ouvrirFichier({ processus: { [p.id]: p } }, fichier, 'copie', (x) => `copie-${x}-${++n}`);
    if (!r.ok) throw new Error(r.refus.motif);
    const copie = r.valeur.atelier.processus[r.valeur.processusId]!;
    const cibles = [...examinerLesRenvois(copie).suivis.values()];
    expect(cibles).toHaveLength(1);
    expect(cibles[0]).not.toBe(refus.id);
    expect(verifierBonneFormation(copie)).toEqual([]);
    expect(empreinte(copie)).toBe(empreinte(p));
  });

  it('l’empreinte change quand le chemin rejoint une autre étape', () => {
    const { p, renvoi, payer } = commandeDeVelo();
    expect(empreinte(avecRenvoi(p, renvoi, payer.id))).not.toBe(empreinte(p));
  });

  it('un chemin de secours ne rejoint pas d’étape : le renvoi est ignoré', () => {
    const gen = compteur();
    const secours = creerImprevu(gen, 'delai', '3 jours');
    const p = processusAvec(gen, [{ ...creerActivite(gen, 'A', 'Répondre'), imprevus: [secours] }, creerActivite(gen, 'A', 'Classer')]);
    const r = reformulerChemin(p, secours.id, { fin: { rejoint: p.etapes[1]!.id } });
    expect(r.ok && trouverChemin(r.valeur.etapes, secours.id)).toEqual(secours);
  });
});

describe('ce qu’un chemin peut rejoindre', () => {
  it('une étape d’un autre chemin, ou plus loin dans la suite', () => {
    const { p, renvoi, refus, payer } = commandeDeVelo();
    expect(verifierBonneFormation(p)).toEqual([]);
    expect(examinerLesRenvois(p).suivis).toEqual(new Map([[renvoi, refus.id]]));
    expect(verifierBonneFormation(avecRenvoi(p, renvoi, payer.id))).toEqual([]);
  });

  it('jamais une étape qui ramène au même chemin, même par un autre renvoi', () => {
    const { p, renvoi, premiere, seconde } = commandeDeVelo();
    expect(causes(avecRenvoi(p, renvoi, p.etapes[0]!.id))).toEqual(['retour-en-arriere']);
    expect(causes(avecRenvoi(p, renvoi, seconde.id))).toEqual(['retour-en-arriere']);
    expect(causes(avecRenvoi(p, premiere.chemins[1]!.id, seconde.id))).toEqual(['retour-en-arriere', 'retour-en-arriere']);
  });

  it('ni deux chemins qui se rejoignent l’un l’autre par le milieu', () => {
    const gen = compteur();
    const [x, y] = [creerActivite(gen, 'A', 'x'), creerActivite(gen, 'A', 'y')];
    const question = { ...creerDecision(gen, 'A', 'Lequel ?'), chemins: [{ ...creerCheminDeDecision(gen, '1', [x]), fin: { rejoint: y.id } }, { ...creerCheminDeDecision(gen, '2', [y]), fin: { rejoint: x.id } }] };
    expect(causes(processusAvec(gen, [question]))).toEqual(['retour-en-arriere', 'retour-en-arriere']);
  });

  it('une étape retirée : le récit le dit, sans rien changer d’autre', () => {
    const { p, refus, renvoi } = commandeDeVelo();
    const r = retirerEtape(p, refus.id);
    if (!r.ok) throw new Error(r.refus.motif);
    expect(verifierBonneFormation(r.valeur)).toEqual([{ code: 'renvoi-impossible', cheminId: renvoi, cibleId: refus.id, cause: 'sans-cible' }]);
  });

  it('ni l’intérieur d’un bloc ou d’un sous-processus, ni ce qui arrive à tout moment', () => {
    const { gen, p, renvoi } = commandeDeVelo();
    const a = (nom: string) => creerActivite(gen, 'A', nom);
    const [x, y, z, t] = [a('x'), a('y'), a('z'), a('t')];
    const moment = creerATOutMoment(gen, 'A', 'Annulation', { nature: 'message' }, [t!]);
    const blocs: Etape[] = [
      { ...creerParallele(gen), chemins: [creerCheminParallele(gen, [x!]), creerCheminParallele(gen, [a('autre')])] },
      creerReprise(gen, 'A', 'Bon ?', [y!]),
      creerSousProcessus(gen, 'A', 'Détail', [z!]),
    ];
    const grand: Processus = { ...p, etapes: [...p.etapes, ...blocs], aToutMoment: [moment] };
    for (const cible of [x!, y!, z!, t!, moment]) expect(causes(avecRenvoi(grand, renvoi, cible.id))).toEqual(['autre-fil']);
    for (const bloc of blocs) expect(causes(avecRenvoi(grand, renvoi, bloc.id))).toEqual([]);
  });

  it('dans un sous-processus, une étape du même sous-processus', () => {
    const { gen, p } = commandeDeVelo();
    const sp = creerSousProcessus(gen, 'A', 'Instruire', p.etapes.slice(0, 1));
    const fin = creerActivite(gen, 'A', 'Clore');
    const question: Decision = { ...creerDecision(gen, 'A', 'Complet ?'), chemins: [creerCheminDeDecision(gen, 'Oui', [creerActivite(gen, 'A', 'Vérifier')]), { ...creerCheminDeDecision(gen, 'Non'), fin: { rejoint: fin.id } }] };
    const avec = processusAvec(gen, [{ ...sp, chemins: [{ ...sp.chemins[0]!, etapes: [question, fin] }] }]);
    expect(verifierBonneFormation(avec)).toEqual([]);
    expect(jouerLesJetons(projeterEnGrapheDeFlux(avec)).defauts).toEqual([]);
  });

  it('ce qui suit un arrêt reprend vie quand un chemin le rejoint', () => {
    const gen = compteur();
    const suite = creerActivite(gen, 'A', 'Archiver');
    const course = { ...creerCourse(gen, 'A'), chemins: [{ ...creerCheminDeCourse(gen, 'echeance', '8 jours'), fin: { libelle: 'Trop tard' } }, { ...creerCheminDeCourse(gen, 'message', 'Réponse'), fin: { rejoint: suite.id } }] };
    const p = processusAvec(gen, [course, suite]);
    expect(verifierBonneFormation(p)).toEqual([]);
    expect(jouerLesJetons(projeterEnGrapheDeFlux(p)).defauts).toEqual([]);
  });
});

describe('ce qu’on en voit', () => {
  it('une seule étape, une jonction devant elle, deux flèches qui y mènent', () => {
    const { p, refus, premiere, seconde } = commandeDeVelo();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.filter((n) => n.libelle === 'Prévenir le client')).toHaveLength(1);
    const jonction = g.noeuds.find((n) => n.rencontre)!;
    expect(jonction.genre).toBe('jonction-aiguillage');
    expect(g.arcs.filter((x) => x.vers === jonction.id).map((x) => x.de)).toEqual([premiere.id, seconde.id]);
    expect(g.arcs.filter((x) => x.de === jonction.id).map((x) => x.vers)).toEqual([refus.id]);
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
  });

  it('le schéma pose chaque symbole une fois, chacun à sa place, et trace chaque flèche', () => {
    const g = projeterEnGrapheDeFlux(commandeDeVelo().p);
    const d = disposer(g);
    expect(d.noeuds.map((n) => n.id).sort()).toEqual(g.noeuds.map((n) => n.id).sort());
    expect(new Set(d.noeuds.map((n) => `${n.x}/${n.y}`)).size).toBe(g.noeuds.length);
    expect(d.arcs.map((a) => a.id).sort()).toEqual(g.arcs.map((a) => a.id).sort());
  });

  it('un renvoi impossible ne casse pas le graphe : le chemin s’arrête là', () => {
    const { p, renvoi } = commandeDeVelo();
    const g = projeterEnGrapheDeFlux(avecRenvoi(p, renvoi, p.etapes[0]!.id));
    expect(g.noeuds.find((n) => n.id === `${renvoi}:fin`)).toMatchObject({ genre: 'fin', libelle: '' });
  });

  it('la lecture de la jonction et la procédure le disent', () => {
    const { p } = commandeDeVelo();
    const g = projeterEnGrapheDeFlux(p);
    const jonction = g.noeuds.find((n) => n.rencontre)!;
    for (const [langue, dit] of [['fr', 'se retrouvent ici (2)'], ['en', 'meet here (2)']] as const) expect(JSON.stringify(lire(jonction, g, null, langue))).toContain(dit);
    const atelier = { processus: { [p.id]: p } };
    expect(exporterEnProcedure(atelier, p.id)).toMatch(/On rejoint l’étape «\s?Prévenir le client\s?»/);
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('The flow joins the step “Prévenir le client”');
    expect(coacher(p, g).some((c) => c.regle === 'issue-sans-nom')).toBe(false);
  });

  it('l’export BPMN écrit une seule tâche et une jonction exclusive', () => {
    const { p } = commandeDeVelo();
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(xml.match(/name="Prévenir le client"/g)).toHaveLength(1);
    expect(xml.match(/<(?:bpmn:)?exclusiveGateway /g)).toHaveLength(3);
  });
});

describe('propriété : des renvois au hasard', () => {
  const reglages = { seed: 20261219, numRuns: 1500 };
  it('un récit sans constat ne se bloque jamais, et un graphe malsain vient toujours d’un récit qui porte un constat', () => {
    let eprouves = 0;
    fc.assert(
      fc.property(fc.oneof(avecDesRenvoisPossibles, avecDesRenvois), (p) => {
        const constats = verifierBonneFormation(p);
        const bilan = jouerLesJetons(projeterEnGrapheDeFlux(p), 4_000);
        if (!bilan.complet || constats.length) return;
        if (examinerLesRenvois(p).suivis.size) eprouves += 1;
        expect(bilan.defauts).toEqual([]);
      }),
      reglages,
    );
    // Sans quoi la propriété ne prouverait rien : des renvois réellement suivis ont été joués.
    expect(eprouves).toBeGreaterThan(50);
  }, 180_000);

  it('une étape dite inatteignable n’est jamais traversée', () => {
    fc.assert(
      fc.property(fc.oneof(avecDesRenvoisPossibles, avecDesRenvois), (p) => {
        const morts = verifierBonneFormation(p).flatMap((c) => (c.code === 'etape-inatteignable' ? [c.etapeId] : []));
        const g = projeterEnGrapheDeFlux(p);
        const bilan = jouerLesJetons(g, 4_000);
        if (!bilan.complet) return;
        const jamais = new Set(bilan.defauts.flatMap((d) => (d.sorte === 'noeud-jamais-atteint' ? [d.noeudId] : [])));
        for (const id of morts) if (g.noeuds.some((n) => n.id === id)) expect(jamais).toContain(id);
      }),
      reglages,
    );
  }, 180_000);
});

it('une issue est une fin ou un renvoi, jamais les deux', () => {
  expect([estUnRenvoi(null), estUnRenvoi({ libelle: 'Refusé' }), estUnRenvoi({ rejoint: 'a' })]).toEqual([false, false, true]);
  expect([finNommee(null), finNommee({ libelle: 'Refusé' }), finNommee({ rejoint: 'a' })]).toEqual([null, { libelle: 'Refusé' }, null]);
});
