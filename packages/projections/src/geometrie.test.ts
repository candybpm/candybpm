import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  cheminsDe,
  creerActivite,
  creerBase,
  creerCheminDeCourse,
  creerCourse,
  creerCheminDeDecision,
  creerDecision,
  creerDocument,
  creerNote,
  creerReprise,
  creerSousProcessus,
  verifierBonneFormation,
  type Etape,
  type Processus,
} from '@atelier/domaine';
import { croisements, disposer, placeDeLaQuestion, libellesDuSchema, lire, MESURES, PONT, pontsDe, projeterEnGrapheDeFlux, segmentDansBoite, traitLeLong, type Boite, type NotePlace, type Disposition, type GrapheDeFlux } from '@atelier/projections';
import { atelierExemple, compteur, processusAvec } from '../../../tests/appui/recits';
import { avecDesRenvoisPossibles, recitsAuHasard } from '../../../tests/appui/hasard';

/** Les symboles qui se recouvrent. Un événement de bordure est posé sur le bord de son activité : ce recouvrement-là est voulu. */
const chevauchements = (d: Disposition, g?: GrapheDeFlux): string[] => {
  const vus: string[] = [];
  const accroche = new Map((g?.noeuds ?? []).map((n) => [n.id, n.accroche]));
  d.noeuds.forEach((a, i) =>
    d.noeuds.slice(i + 1).forEach((b) => {
      if (accroche.get(a.id) === b.id || accroche.get(b.id) === a.id) return;
      if (Math.abs(a.x - b.x) < a.demiLargeur + b.demiLargeur && Math.abs(a.y - b.y) < a.demiHauteur + b.demiHauteur) vus.push(`${a.id}/${b.id}`);
    }),
  );
  return vus;
};

const versLaDroite = (g: GrapheDeFlux, d: Disposition): boolean => {
  const x = new Map(d.noeuds.map((n) => [n.id, n.x]));
  return g.arcs.every((a) => (x.get(a.de) ?? 0) < (x.get(a.vers) ?? 0));
};

/** Un récit que l'atelier laisse écrire : bien formé, et chaque question a au moins deux réponses. */
const ecrivable = (processus: Processus): boolean => {
  const deuxReponses = (etapes: readonly Etape[]): boolean =>
    etapes.every((e) => (e.type !== 'decision' || e.chemins.length >= 2) && cheminsDe(e).every((c) => deuxReponses(c.etapes)));
  // Une fin posée après une suite qui s'arrête toujours n'est jamais atteinte : forme dégénérée.
  const sArrete = (etapes: readonly Etape[]): boolean =>
    etapes.some((e) =>
      e.type === 'decision' ? e.chemins.length > 0 && e.chemins.every((c) => c.fin !== null || sArrete(c.etapes))
      : e.type === 'parallele' ? e.chemins.length > 0 && e.chemins.every((c) => sArrete(c.etapes))
      : e.type === 'reprise' ? sArrete(e.chemins[0]?.etapes ?? [])
      : false);
  const finsAtteintes = (etapes: readonly Etape[]): boolean =>
    etapes.every((e) => cheminsDe(e).every((c) => !('fin' in c && c.fin !== null && sArrete(c.etapes)) && finsAtteintes(c.etapes)));
  return verifierBonneFormation(processus).length === 0 && deuxReponses(processus.etapes) && finsAtteintes(processus.etapes);
};

/**
 * Les mêmes récits que `fc.assert` avec cette graine, par paquets de cent : un test par paquet, pour qu'un tirage de
 * grands schémas garde de la marge sous son délai, même sur une machine lente.
 */
const PAR_PAQUET = 100;
const paquetDeRecits = (graine: number, enTout: number, paquet: number): Processus[] =>
  fc.sample(recitsAuHasard, { seed: graine, numRuns: enTout }).slice(paquet * PAR_PAQUET, (paquet + 1) * PAR_PAQUET);

/** Les flux de message qui traversent un symbole autre que leur enveloppe. */
const fluxQuiTraversent = (d: Disposition): string[] =>
  d.flux.flatMap((f) =>
    f.points.slice(1).flatMap(([x2, y2], i) => {
      const [x1, y1] = f.points[i]!;
      return d.noeuds
        .filter((n) => n.id !== f.noeud)
        .filter((n) => Math.max(x1, x2) > n.x - n.demiLargeur && Math.min(x1, x2) < n.x + n.demiLargeur && Math.max(y1, y2) > n.y - n.demiHauteur && Math.min(y1, y2) < n.y + n.demiHauteur)
        .map((n) => `${f.id} traverse ${n.id}`);
    }),
  );

/** Les liens qui traversent un symbole autre que leurs deux extrémités. */
const traversees = (g: GrapheDeFlux, d: Disposition): string[] => {
  const vus: string[] = [];
  for (const t of d.arcs) {
    const arc = g.arcs.find((x) => x.id === t.id);
    for (let i = 0; i + 1 < t.points.length; i++) {
      const [[x1, y1], [x2, y2]] = [t.points[i]!, t.points[i + 1]!];
      for (const n of d.noeuds) {
        if (n.id === arc?.de || n.id === arc?.vers) continue;
        // Un tronçon droit coupe l'intérieur d'une boîte, bords exclus.
        const dansX = Math.max(x1, x2) > n.x - n.demiLargeur && Math.min(x1, x2) < n.x + n.demiLargeur;
        const dansY = Math.max(y1, y2) > n.y - n.demiHauteur && Math.min(y1, y2) < n.y + n.demiHauteur;
        if (dansX && dansY) vus.push(`${t.id} traverse ${n.id}`);
      }
    }
  }
  return vus;
};

describe('géométrie du schéma', () => {
  it('ouvre un couloir par acteur, dans l’ordre où ils entrent dans le récit', () => {
    const { accueil } = atelierExemple();

    const d = disposer(projeterEnGrapheDeFlux(accueil));

    expect(d.couloirs.map((c) => c.acteur)).toEqual(['Chargé RH', 'Manager', 'Service informatique']);
    expect(d.hauteur).toBeGreaterThan(d.couloirs.reduce((s, c) => s + c.hauteur, 0));
  });

  it('place tous les nœuds, trace tous les arcs, sans chevauchement et toujours vers la droite', () => {
    for (const p of Object.values(atelierExemple().atelier.processus)) {
      const g = projeterEnGrapheDeFlux(p);
      const d = disposer(g);

      expect(d.noeuds).toHaveLength(g.noeuds.length);
      expect(d.arcs).toHaveLength(g.arcs.length);
      expect(chevauchements(d, g)).toEqual([]);
      expect(versLaDroite(g, d)).toBe(true);
    }
  });

  it('garde sur la piste principale le chemin qui continue, même s’il est écrit en second', () => {
    const gen = compteur();
    const suite = creerActivite(gen, 'Manager', 'Poursuivre le dossier');
    const decision: Etape = {
      ...creerDecision(gen, 'Manager', 'Est-ce recevable ?'),
      chemins: [
        creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Manager', 'Motiver le refus')], { libelle: 'Refusé' }),
        creerCheminDeDecision(gen, 'Oui'),
      ],
    };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [decision, suite]));

    const d = disposer(g);

    const y = (id: string): number => d.noeuds.find((n) => n.id === id)?.y ?? -1;
    expect(y(suite.id)).toBe(y('debut'));
    expect(y(`${decision.chemins[0]?.id}:fin`)).toBeGreaterThan(y('debut'));
  });

  it('remonte vers le résultat après la fin d’un chemin arrêté, sans croiser sa flèche', () => {
    const gen = compteur();
    const decision: Etape = {
      ...creerDecision(gen, 'Comptable', 'Facture conforme ?'),
      chemins: [
        creerCheminDeDecision(gen, 'Oui', [creerActivite(gen, 'Responsable', 'Valider le paiement')]),
        creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Comptable', 'Renvoyer au fournisseur')], { libelle: 'Facture renvoyée' }),
      ],
    };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen, 'Comptable', 'Vérifier la facture'), decision]));

    const d = disposer(g);

    const place = (id: string) => d.noeuds.find((n) => n.id === id);
    const resultat = g.noeuds.find((n) => n.origine.sorte === 'resultat');
    expect(croisements(d.arcs)).toBe(0);
    expect(traversees(g, d)).toEqual([]);
    expect(place(resultat?.id ?? '')?.x).toBeGreaterThan(place(`${decision.chemins[1]?.id}:fin`)?.x ?? Infinity);
    expect(place(resultat?.id ?? '')?.y).toBe(place('debut')?.y);
  });

  it('laisse en face de la question sa première réponse, quand toutes s’arrêtent', () => {
    const gen = compteur();
    const garder = creerActivite(gen, 'Agent', 'Enregistrer');
    const corriger = creerActivite(gen, 'Agent', 'Corriger');
    const decision: Etape = {
      ...creerDecision(gen, 'Agent', 'Données cohérentes ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui', [garder], { libelle: 'Clos' }), creerCheminDeDecision(gen, 'Non', [corriger], { libelle: 'Corrigé' })],
    };
    const d = disposer(projeterEnGrapheDeFlux(processusAvec(gen, [decision])));
    const y = (id: string): number => d.noeuds.find((n) => n.id === id)?.y ?? -1;

    expect(y(garder.id)).toBe(y('debut'));
    expect(y(corriger.id)).toBeGreaterThan(y('debut'));
  });

  it('fait descendre tout en bas la réponse de la première question, pour que les suivantes ne la croisent pas', () => {
    const gen = compteur();
    const arrets = ['Traiter', 'Annuler', 'Transférer'].map((nom) => creerActivite(gen, 'Agent', nom));
    const questions = arrets.map((etape): Etape => ({
      ...creerDecision(gen, 'Agent', `${etape.libelle} ?`),
      chemins: [creerCheminDeDecision(gen, 'Non'), creerCheminDeDecision(gen, 'Oui', [etape], { libelle: 'Clos' })],
    }));
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [...questions, creerActivite(gen, 'Agent', 'Contacter')]));
    const d = disposer(g);
    const y = arrets.map((e) => d.noeuds.find((n) => n.id === e.id)?.y ?? -1);

    expect(croisements(d.arcs)).toBe(0);
    expect(y).toEqual([...y].sort((a, b) => b - a));
    // Chaque « Oui » descend du bas de son losange : un seul coude.
    for (const arc of g.arcs.filter((a) => a.libelle === 'Oui')) expect(d.arcs.find((t) => t.id === arc.id)?.points).toHaveLength(3);
  });

  it('laisse près de sa question une réponse que rien ne croise', () => {
    const gen = compteur();
    const question = (etape: Etape): Etape => ({
      ...creerDecision(gen, 'Agent', 'Recevable ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [etape], { libelle: 'Clos' })],
    });
    const [premier, second] = [creerActivite(gen, 'Agent', 'Refuser'), creerActivite(gen, 'Agent', 'Rendre')];
    const entre = ['Lire', 'Trier', 'Classer'].map((nom) => creerActivite(gen, 'Agent', nom));
    const d = disposer(projeterEnGrapheDeFlux(processusAvec(gen, [question(premier), ...entre, question(second)])));
    const y = (id: string): number => d.noeuds.find((n) => n.id === id)?.y ?? -1;

    expect(y(premier.id)).toBeLessThan(y(second.id));
    expect(croisements(d.arcs)).toBe(0);
  });

  describe('le retour d’une boucle évite les autres flèches', () => {
    const reprise = (gen: ReturnType<typeof compteur>, acteur: string, corps: Etape[], corrections: Etape[]): Etape => {
      const r = creerReprise(gen, acteur, 'Est-ce bon ?', corps);
      return { ...r, chemins: [r.chemins[0]!, { ...r.chemins[1]!, etapes: corrections }] };
    };
    const retourDe = (g: GrapheDeFlux, d: Disposition) => {
      const fusion = g.noeuds.find((n) => n.genre === 'fusion-reprise')!;
      const x = (id: string): number => d.noeuds.find((n) => n.id === id)!.x;
      const arc = g.arcs.find((a) => a.vers === fusion.id && x(a.de) > x(fusion.id))!;
      return { points: d.arcs.find((t) => t.id === arc.id)!.points, fusion: d.noeuds.find((n) => n.id === fusion.id)! };
    };

    it('en remontant à droite de la fin posée sous la fusion', () => {
      const gen = compteur();
      const question: Etape = {
        ...creerDecision(gen, 'Agent', 'Pour nous ?'),
        chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Agent', 'Rediriger')], { libelle: 'Redirigé' })],
      };
      const boucle = reprise(gen, 'Agent', [creerActivite(gen, 'Agent', 'Attendre')], [creerActivite(gen, 'Agent', 'Relancer')]);
      const g = projeterEnGrapheDeFlux(processusAvec(gen, [question, creerActivite(gen, 'Agent', 'Demander'), boucle]));
      const d = disposer(g);
      const { points, fusion } = retourDe(g, d);

      expect(croisements(d.arcs)).toBe(0);
      expect(traversees(g, d)).toEqual([]);
      expect(Math.min(...points.map(([x]) => x))).toBe(fusion.x);
    });

    it('en passant au-dessus, quand la boucle descend dans un autre couloir', () => {
      const gen = compteur();
      const boucle = reprise(gen, 'Parent', [creerActivite(gen, 'Parent', 'Saisir'), creerActivite(gen, 'Service', 'Calculer'), creerActivite(gen, 'Parent', 'Vérifier')], []);
      const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen, 'Parent', 'Ouvrir'), boucle]));
      const d = disposer(g);
      const { points, fusion } = retourDe(g, d);
      const couloir = d.couloirs[0]!;

      expect(croisements(d.arcs)).toBe(0);
      expect(points.at(-1)).toEqual([fusion.x, fusion.y - fusion.demiHauteur]);
      expect(Math.min(...points.map(([, y]) => y))).toBeGreaterThan(couloir.y);
      // La réponse et la question restent dans le couloir.
      for (const l of libellesDuSchema(g, d).filter((x) => x.boite.haut < couloir.y + couloir.hauteur && x.boite.bas > couloir.y)) {
        expect(l.boite.haut, l.de).toBeGreaterThan(couloir.y);
        expect(l.boite.bas, l.de).toBeLessThan(couloir.y + couloir.hauteur);
      }
    });

    it.each(['une base', 'une note'])('en passant au-dessus de %s posée sur une activité de la boucle', (quoi) => {
      const gen = compteur();
      const reserver = creerActivite(gen, 'Magasin', 'Réserver');
      const chargee: Etape = quoi === 'une base' ? { ...reserver, documents: [creerBase(gen, 'produit', 'Stock')] } : { ...reserver, notes: [creerNote(gen, 'Un article par personne')] };
      const decision: Etape = {
        ...creerDecision(gen, 'Gestionnaire', 'Accord ?'),
        chemins: [creerCheminDeDecision(gen, 'Oui', [chargee]), creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Magasin', 'Clore')], { libelle: 'Refusée' })],
      };
      const boucle = reprise(gen, 'Magasin', [creerActivite(gen, 'Gestionnaire', 'Examiner'), decision], []);
      const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen, 'Magasin', 'Enregistrer'), boucle]));
      const d = disposer(g);
      const { points, fusion } = retourDe(g, d);

      expect(croisements(d.arcs)).toBe(0);
      expect(traversees(g, d)).toEqual([]);
      expect(points.at(-1)).toEqual([fusion.x, fusion.y - fusion.demiHauteur]);
      const file = Math.min(...points.map(([, y]) => y));
      expect(file).toBeGreaterThan(d.couloirs[0]!.y);
      for (const x of d.documents) expect(file).toBeLessThan(x.y - x.demiHauteur);
      for (const x of d.notes) expect(file).toBeLessThan(x.y);
      for (const l of libellesDuSchema(g, d)) for (const [i, q] of points.slice(1).entries()) expect(segmentDansBoite(points[i]!, q, l.boite), l.de).toBe(false);
    });

    it('en contournant toute la branche voisine, sous les noms de sa rangée', () => {
      const gen = compteur();
      const limite: Etape = {
        ...creerDecision(gen, 'Service', 'Avant la date limite ?'),
        chemins: [
          creerCheminDeDecision(gen, 'Oui', [creerActivite(gen, 'Service', 'Corriger')]),
          creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Service', 'Reporter')], { libelle: 'Correction reportée au mois suivant' }),
        ],
      };
      const boucle = reprise(gen, 'Service', [creerActivite(gen, 'Service', 'Analyser')], [limite]);
      const g = projeterEnGrapheDeFlux(processusAvec(gen, [boucle, creerActivite(gen, 'Service', 'Classer')]));
      const d = disposer(g);
      const { points } = retourDe(g, d);

      expect(croisements(d.arcs)).toBe(0);
      expect(traversees(g, d)).toEqual([]);
      for (const l of libellesDuSchema(g, d)) for (const [i, q] of points.slice(1).entries()) expect(segmentDansBoite(points[i]!, q, l.boite), l.de).toBe(false);
      expect(Math.max(...points.map(([, y]) => y))).toBeLessThan(d.couloirs[0]!.y + d.couloirs[0]!.hauteur);
    });
  });

  it('compte les liens qui se coupent, pas ceux qui se touchent', () => {
    const lien = (id: string, ...points: [number, number][]) => ({ id, points });
    const ligne = lien('a', [0, 50], [100, 50]);

    expect(croisements([ligne, lien('b', [50, 0], [50, 100])])).toBe(1);
    expect(croisements([ligne, lien('b', [50, 50], [50, 100])])).toBe(0);
    expect(croisements([ligne, lien('b', [100, 0], [100, 100])])).toBe(0);
  });

  it('fait filer tout droit une réponse qui ne fait rien, et descendre le travail de l’autre', () => {
    const { achat } = atelierExemple();
    const g = projeterEnGrapheDeFlux(achat);
    const vide = g.arcs.find((a) => a.libelle === 'Non');
    const travail = g.arcs.find((a) => a.libelle === 'Oui');

    const d = disposer(g);

    const trace = d.arcs.find((a) => a.id === vide?.id);
    const question = d.noeuds.find((n) => n.id === vide?.de);
    const appel = d.noeuds.find((n) => n.id === travail?.vers);
    expect(trace?.points).toHaveLength(2);
    expect(trace?.points.every(([, y]) => y === question?.y)).toBe(true);
    expect(appel?.y).toBeGreaterThan(question?.y ?? Infinity);
    expect(traversees(g, d)).toEqual([]);
  });

  it('pose le libellé d’un arc près de son départ', () => {
    const { achat } = atelierExemple();

    const d = disposer(projeterEnGrapheDeFlux(achat));

    for (const arc of d.arcs) expect(Number.isFinite(arc.ancre[0]) && Number.isFinite(arc.ancre[1])).toBe(true);
  });

  it.each([0, 1, 2, 3])('propriété : aucun chevauchement et aucun retour en arrière, sur des récits tirés au hasard (paquet %i)', (paquet) => {
    const recits = paquetDeRecits(20261212, 400, paquet);
    expect(recits).toHaveLength(PAR_PAQUET);
    for (const processus of recits) {
      const g = projeterEnGrapheDeFlux(processus);
      const d = disposer(g);
      expect(d.noeuds).toHaveLength(g.noeuds.length);
      expect(chevauchements(d, g), JSON.stringify(processus)).toEqual([]);
    }
  }, 60_000);

  it('propriété : le cadre d’un sous-processus déplié entoure tout son contenu et aucun symbole étranger', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        expect(d.cadres.map((c) => c.id).sort()).toEqual(g.sousProcessus.map((sp) => sp.id).sort());
        const parId = new Map(g.noeuds.map((n) => [n.id, n]));
        for (const cadre of d.cadres)
          for (const place of d.noeuds) {
            // Un événement de bordure suit son activité : il est membre si elle l'est.
            const n = parId.get(place.id);
            // L'escalade rattrapée par le sous-processus se pose sur son bord bas, à cheval : ni dedans, ni dehors.
            if (n?.accroche === cadre.id) {
              expect(place.y, place.id).toBe(cadre.y + cadre.hauteur);
              expect(place.x > cadre.x && place.x < cadre.x + cadre.largeur, place.id).toBe(true);
              continue;
            }
            const membre = (n?.accroche === undefined ? n : parId.get(n.accroche))?.dans === cadre.id;
            const touche =
              place.x + place.demiLargeur > cadre.x &&
              place.x - place.demiLargeur < cadre.x + cadre.largeur &&
              place.y + place.demiHauteur > cadre.y &&
              place.y - place.demiHauteur < cadre.y + cadre.hauteur;
            const dedans =
              place.x - place.demiLargeur > cadre.x &&
              place.x + place.demiLargeur < cadre.x + cadre.largeur &&
              place.y - place.demiHauteur > cadre.y &&
              place.y + place.demiHauteur < cadre.y + cadre.hauteur;
            expect(membre ? dedans : !touche, `${place.id} / ${cadre.id}`).toBe(true);
          }
      }),
      { seed: 20261212, numRuns: 400 },
    );
  }, 60_000);

  it('propriété : aucun lien ne traverse un symbole, sur des récits écrivables tirés au hasard', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        // Un récit mal formé pose ses étapes inatteignables à part : l'atelier le signale, ce n'est pas un tracé à soigner.
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        expect(traversees(g, disposer(g))).toEqual([]);
      }),
      { seed: 20261212, numRuns: 400 },
    );
  }, 60_000);

  it('propriété : chaque enveloppe reliée a son flux, qui va de sa piscine à elle ou d’elle à sa piscine sans traverser de symbole', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        const relies = g.noeuds.filter((n) => n.partenaire !== undefined);
        expect(d.flux.map((f) => f.noeud).sort()).toEqual(relies.map((n) => n.id).sort());
        expect(d.piscines.map((p) => p.partenaire)).toEqual([...new Set(relies.map((n) => n.partenaire))]);
        for (const f of d.flux) {
          const piscine = d.piscines.find((p) => p.partenaire === f.partenaire)!;
          const [depart, arrivee] = [f.points[0]!, f.points.at(-1)!];
          expect((f.emis ? arrivee : depart)[1]).toBe(piscine.y);
          // Les piscines sont sous les couloirs, et le schéma les contient.
          expect(piscine.y).toBeGreaterThanOrEqual(d.couloirs.reduce((bas, c) => Math.max(bas, c.y + c.hauteur), 0));
          expect(piscine.y + piscine.hauteur).toBeLessThanOrEqual(d.hauteur);
        }
        expect(fluxQuiTraversent(d)).toEqual([]);
      }),
      { seed: 20261212, numRuns: 400 },
    );
  }, 60_000);

  it('sur un grand schéma, le flux d’un message de bordure va chercher son passage au-delà des cinq colonnes voisines', () => {
    const recit = JSON.parse(readFileSync(new URL('../../../tests/appui/recits-difficiles/message-a-six-colonnes.json', import.meta.url), 'utf8')) as Processus;

    expect(fluxQuiTraversent(disposer(projeterEnGrapheDeFlux(recit)))).toEqual([]);
  });

  it('propriété : le libellé d’une branche ne recouvre aucun symbole', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        const arcs = new Set(d.arcs.map((t) => t.id));
        const pb = libellesDuSchema(g, d)
          .filter((l) => arcs.has(l.de))
          .flatMap((l) =>
            d.noeuds
              .filter((n) => l.boite.gauche < n.x + n.demiLargeur && n.x - n.demiLargeur < l.boite.droite && l.boite.haut < n.y + n.demiHauteur && n.y - n.demiHauteur < l.boite.bas)
              .map((n) => `${l.de} recouvre ${n.id}`),
          );
        expect(pb).toEqual([]);
      }),
      { seed: 20261212, numRuns: 400 },
    );
  }, 60_000);

  // Ceux qui remontent vers un couloir plus haut filent encore juste sous les cercles : ils ne sont pas jugés ici.
  it('propriété : sous une boîte, aucun chemin qui descend d’un bord ne barre le libellé d’un bord voisin', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        const boites = new Set(g.noeuds.map((n) => n.id));
        const bords = new Map(g.noeuds.flatMap((n) => (n.accroche !== undefined && boites.has(n.accroche) ? [[n.id, n.accroche] as const] : [])));
        const departDe = new Map(g.arcs.map((x) => [x.id, x.de]));
        const pb = libellesDuSchema(g, d)
          .filter((l) => bords.has(l.de))
          .flatMap((l) =>
            d.arcs
              .filter((t) => departDe.get(t.id) !== l.de && bords.get(departDe.get(t.id) ?? '') === bords.get(l.de))
              .filter((t) => (t.points.at(-2)?.[1] ?? 0) > (t.points[0]?.[1] ?? 0) + 60)
              .filter((t) => t.points.slice(1).some((q, i) => segmentDansBoite(t.points[i]!, q, { ...l.boite, haut: l.boite.haut + 3, bas: l.boite.bas - 3 })))
              .map((t) => `${t.id} barre ${l.de}`),
          );
        expect(pb).toEqual([]);
      }),
      { seed: 20261212, numRuns: 400 },
    );
  }, 60_000);

  it('propriété : le flux d’un message posé sur le bord d’une activité ne croise ni son chemin, ni un autre chemin de secours, ni un libellé, ni une note', () => {
    let vus = 0;
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        const libelles = libellesDuSchema(g, d);
        const parId = new Map(g.noeuds.map((n) => [n.id, n]));
        const pb: string[] = [];
        for (const f of d.flux) {
          const bord = parId.get(f.noeud)!;
          if (bord.accroche === undefined) continue;
          vus += 1;
          // Les chemins qui partent d'un bord de la même activité : le sien, et ceux des autres imprévus.
          const voisins = new Set(g.noeuds.filter((n) => n.accroche === bord.accroche).map((n) => n.id));
          const chemins = d.arcs.filter((t) => voisins.has(g.arcs.find((a) => a.id === t.id)?.de ?? ''));
          for (let i = 0; i + 1 < f.points.length; i++) {
            const [p, q] = [f.points[i]!, f.points[i + 1]!];
            for (const t of chemins)
              for (let j = 0; j + 1 < t.points.length; j++) if (traitLeLong(p, q, [[t.points[j]!, t.points[j + 1]!]])) pb.push(`${f.id} croise ${t.id}`);
            for (const l of libelles) if (segmentDansBoite(p, q, l.boite)) pb.push(`${f.id} traverse le libellé de ${l.de}`);
            for (const n of d.notes) if (segmentDansBoite(p, q, { gauche: n.x, haut: n.y, droite: n.x + n.largeur, bas: n.y + n.hauteur })) pb.push(`${f.id} traverse ${n.id}`);
          }
        }
        expect(pb).toEqual([]);
      }),
      { seed: 20261212, numRuns: 400 },
    );
    expect(vus).toBeGreaterThan(15);
  });
});

describe('une étape que plusieurs chemins rejoignent', () => {
  /** Les symboles étrangers pris dans un cadre. */
  const prisDansUnCadre = (g: GrapheDeFlux, d: Disposition): string[] => {
    const parId = new Map(g.noeuds.map((n) => [n.id, n]));
    const dedans = (id: string, cadre: string): boolean => {
      const n = parId.get(id);
      if (n?.accroche === cadre) return true;
      for (let c = n?.dans; c !== undefined; c = g.sousProcessus.find((s) => s.id === c)?.dans) if (c === cadre) return true;
      return false;
    };
    return d.cadres.flatMap((c) =>
      d.noeuds
        .filter((n) => !dedans(n.id, c.id) && n.x + n.demiLargeur > c.x && n.x - n.demiLargeur < c.x + c.largeur && n.y + n.demiHauteur > c.y && n.y - n.demiHauteur < c.y + c.hauteur)
        .map((n) => `${n.id} dans ${c.id}`),
    );
  };

  it('le vélo : « Prévenir le client » est écrit une fois, et attend les deux questions qui y mènent', () => {
    const gen = compteur();
    const prevenir = creerActivite(gen, 'Vendeur', 'Prévenir le client');
    const enStock = creerDecision(gen, 'Vendeur', 'Vélo en stock ?');
    const conforme = creerDecision(gen, 'Atelier', 'Vélo conforme ?');
    const g = projeterEnGrapheDeFlux(
      processusAvec(gen, [
        creerActivite(gen, 'Vendeur', 'Prendre la commande'),
        { ...enStock, chemins: [creerCheminDeDecision(gen, 'Oui'), { ...creerCheminDeDecision(gen, 'Non', [prevenir]), fin: { libelle: 'Commande annulée' } }] },
        creerActivite(gen, 'Atelier', 'Contrôler le vélo'),
        { ...conforme, chemins: [creerCheminDeDecision(gen, 'Oui'), { ...creerCheminDeDecision(gen, 'Non'), fin: { rejoint: prevenir.id } }] },
        creerActivite(gen, 'Vendeur', 'Remettre le vélo'),
      ]),
    );
    const d = disposer(g);
    const x = (id: string): number => d.noeuds.find((n) => n.id === id)!.x;

    expect(g.noeuds.filter((n) => n.libelle === 'Prévenir le client')).toHaveLength(1);
    expect(x(enStock.id)).toBeLessThan(x(conforme.id));
    expect(x(conforme.id)).toBeLessThan(x(`${prevenir.id}:rencontre`));
    expect(x(`${prevenir.id}:rencontre`)).toBeLessThan(x(prevenir.id));
    expect(traversees(g, d)).toEqual([]);
  });

  it('propriété : elle se pose à droite de tous ceux qui y mènent, rien ne se recouvre, aucune flèche ne traverse un symbole', () => {
    let eprouves = 0;
    fc.assert(
      fc.property(avecDesRenvoisPossibles, (processus) => {
        const g = projeterEnGrapheDeFlux(processus);
        if (!g.noeuds.some((n) => n.rencontre) || !ecrivable(processus)) return;
        eprouves += 1;
        const d = disposer(g);
        const x = new Map(d.noeuds.map((n) => [n.id, n.x]));
        const versLaGauche = g.arcs.filter((a) => g.noeuds.find((n) => n.id === a.vers)?.genre !== 'fusion-reprise' && (x.get(a.de) ?? 0) >= (x.get(a.vers) ?? 0)).map((a) => `${a.de} > ${a.vers}`);
        expect({ versLaGauche, recouverts: chevauchements(d, g), traverses: traversees(g, d), pris: prisDansUnCadre(g, d) }).toEqual({ versLaGauche: [], recouverts: [], traverses: [], pris: [] });
      }),
      { seed: 20261219, numRuns: 2000 },
    );
    expect(eprouves).toBeGreaterThan(100);
  }, 180_000);
});

describe('les ponts aux croisements', () => {
  const arc = (id: string, ...points: [number, number][]) => ({ id, points, ancre: [0, 0] as const, signes: 4 });
  const ponts = (...arcs: ReturnType<typeof arc>[]) => Object.fromEntries(pontsDe({ arcs, flux: [] }));
  const couche = arc('couche', [0, 50], [200, 50]);

  it('la flèche horizontale passe au-dessus de la verticale, qui ne bouge pas', () => {
    expect(ponts(couche, arc('debout', [100, 0], [100, 100]))).toEqual({ couche: [{ y: 50, de: 100 - PONT.portee, a: 100 + PONT.portee }] });
  });

  it('deux flèches qui se rejoignent n’ont pas de pont : elles se touchent sans se couper', () => {
    expect(ponts(couche, arc('rejoint', [100, 0], [100, 50], [200, 50]))).toEqual({});
  });

  it('deux croisements voisins partagent un pont plus large ; deux verticales confondues n’en font qu’un', () => {
    expect(ponts(couche, arc('a', [100, 0], [100, 100]), arc('b', [100, 0], [100, 100]), arc('c', [108, 0], [108, 100]))).toEqual({ couche: [{ y: 50, de: 94, a: 114 }] });
  });

  it('pas de pont collé à un coin ou à une pointe', () => {
    expect(ponts(couche, arc('a', [8, 0], [8, 100]), arc('b', [192, 0], [192, 100]))).toEqual({});
  });

  it('une flèche ne se saute pas elle-même, et saute aussi un message', () => {
    expect(ponts(arc('seule', [0, 50], [200, 50], [200, 100], [100, 100], [100, 0]))).toEqual({});
    const message = { id: 'm:message', noeud: 'm', partenaire: 'Client', emis: true, points: [[60, 0], [60, 100]] as const };
    expect([...pontsDe({ arcs: [couche], flux: [message] }).keys()]).toEqual(['couche']);
  });

  it.each([0, 1, 2])('propriété : chaque pont franchit bien une flèche, et un schéma sans croisement n’en a aucun (paquet %i)', (paquet) => {
    let vus = 0;
    for (const processus of paquetDeRecits(20261220, 300, paquet)) {
      const d = disposer(projeterEnGrapheDeFlux(processus));
      const tous = [...pontsDe(d)].flatMap(([id, siens]) => siens.map((p) => ({ id, ...p })));
      vus += tous.length;
      if (!croisements([...d.arcs, ...d.flux])) expect(tous).toEqual([]);
      for (const p of tous) {
        const franchies = [...d.arcs, ...d.flux].filter(
          (t) => t.id !== p.id && t.points.slice(1).some(([x, y], i) => { const [x0, y0] = t.points[i]!; return x === x0 && x > p.de && x < p.a && Math.min(y0, y) < p.y && Math.max(y0, y) > p.y; }),
        );
        expect(franchies.length).toBeGreaterThan(0);
      }
    }
    expect(vus).toBeGreaterThan(20);
  }, 60_000);
});

describe('documents', () => {
  it('propriété : chaque feuille reste dans le couloir de son activité, au-dessus d’elle, sans rien recouvrir ni être traversée', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        expect(d.documents.map((x) => x.id).sort()).toEqual(g.documents.map((x) => x.id).sort());
        const parId = new Map(g.noeuds.map((n) => [n.id, n]));
        const boite = (b: { x: number; y: number; demiLargeur: number; demiHauteur: number }) => [b.x - b.demiLargeur, b.y - b.demiHauteur, b.x + b.demiLargeur, b.y + b.demiHauteur] as const;
        const coupe = (a: readonly number[], b: readonly number[]) => a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]!;
        for (const place of d.documents) {
          const doc = g.documents.find((x) => x.id === place.id)!;
          const activite = d.noeuds.find((n) => n.id === doc.activite)!;
          const couloir = d.couloirs.find((c) => activite.y > c.y && activite.y < c.y + c.hauteur)!;
          const [g0, h0, d0, b0] = boite(place);
          expect(h0 > couloir.y && b0 < couloir.y + couloir.hauteur, `${place.id} dans son couloir`).toBe(true);
          expect(b0 < activite.y - activite.demiHauteur && g0 >= activite.x - activite.demiLargeur && d0 <= activite.x + activite.demiLargeur, `${place.id} au-dessus de son activité`).toBe(true);
          for (const n of d.noeuds) expect(coupe(boite(place), boite(n)), `${place.id} / ${n.id}`).toBe(false);
          for (const autre of d.documents) if (autre !== place) expect(coupe(boite(place), boite(autre)), `${place.id} / ${autre.id}`).toBe(false);
          for (const t of d.arcs)
            for (let i = 0; i + 1 < t.points.length; i++) {
              const [[x1, y1], [x2, y2]] = [t.points[i]!, t.points[i + 1]!];
              expect(coupe([Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2) + 1e-9, Math.max(y1, y2) + 1e-9], boite(place)), `${t.id} traverse ${place.id}`).toBe(false);
            }
          // Le cadre d'un sous-processus déplié entoure les feuilles de ses activités, et d'elles seules.
          for (const cadre of d.cadres) {
            const zone = [cadre.x, cadre.y, cadre.x + cadre.largeur, cadre.y + cadre.hauteur] as const;
            const dedans = g0 > zone[0] && d0 < zone[2] && h0 > zone[1] && b0 < zone[3];
            expect(parId.get(doc.activite)?.dans === cadre.id ? dedans : !coupe(boite(place), zone), `${place.id} / ${cadre.id}`).toBe(true);
          }
        }
      }),
      { seed: 20261212, numRuns: 400 },
    );
  }, 60_000);
});

/** Tout ce qu'une note pourrait toucher, et pourquoi elle ne le doit pas. */
const conflitsDesNotes = (g: GrapheDeFlux, d: Disposition): string[] => {
  const pb: string[] = [];
  const coupe = (a: Boite, b: Boite) => a.gauche < b.droite && b.gauche < a.droite && a.haut < b.bas && b.haut < a.bas;
  const boiteDe = (n: { x: number; y: number; largeur: number; hauteur: number }): Boite => ({ gauche: n.x, haut: n.y, droite: n.x + n.largeur, bas: n.y + n.hauteur });
  const symboles = d.noeuds.map((n) => ({ id: n.id, boite: { gauche: n.x - n.demiLargeur, haut: n.y - n.demiHauteur, droite: n.x + n.demiLargeur, bas: n.y + n.demiHauteur } }));
  const feuilles = d.documents.map((x) => ({ id: x.id, boite: { gauche: x.x - x.demiLargeur, haut: x.y - x.demiHauteur, droite: x.x + x.demiLargeur + 4 + x.largeurDuNom, bas: x.y + x.demiHauteur } }));
  const libelles = libellesDuSchema(g, d);
  const traits = [...d.arcs.map((t) => ({ id: t.id, points: t.points })), ...d.flux.map((f) => ({ id: f.id, points: f.points })), ...d.documents.map((x) => ({ id: `${x.id}:association`, points: x.association }))];
  const parId = new Map(g.noeuds.map((n) => [n.id, n]));
  const ancetres = (spId: string | undefined): string[] => {
    const chaine: string[] = [];
    for (let s = spId; s !== undefined; s = g.sousProcessus.find((x) => x.id === s)?.dans) chaine.push(s);
    return chaine;
  };
  for (const note of d.notes) {
    const b = boiteDe(note);
    const surCadre = !parId.has(note.cible);
    const porteur = d.noeuds.find((n) => n.id === (surCadre ? `${note.cible}:debut` : note.cible))!;
    const couloir = d.couloirs[porteur.couloir]!;
    // Dans son couloir, sans en toucher les bords, ni la colonne des acteurs, ni le bord droit du schéma.
    if (b.haut < couloir.y + 4 || b.bas > couloir.y + couloir.hauteur - 4) pb.push(`${note.id} touche le bord du couloir ${couloir.acteur}`);
    if (b.gauche < MESURES.margeGauche || b.droite > d.largeur) pb.push(`${note.id} sort du schéma`);
    for (const s of symboles) if (coupe(b, s.boite)) pb.push(`${note.id} recouvre le symbole ${s.id}`);
    for (const x of feuilles) if (coupe(b, x.boite)) pb.push(`${note.id} recouvre le document ${x.id}`);
    for (const x of libelles) if (coupe(b, x.boite)) pb.push(`${note.id} recouvre le libellé de ${x.de}`);
    for (const autre of d.notes) if (autre !== note && coupe(b, boiteDe(autre))) pb.push(`${note.id} recouvre ${autre.id}`);
    for (const t of traits) for (let i = 0; i + 1 < t.points.length; i++) if (segmentDansBoite(t.points[i]!, t.points[i + 1]!, b)) pb.push(`${t.id} traverse ${note.id}`);
    // Dans les cadres de son étape, et hors de tout autre ; la note d'un cadre est hors de lui.
    const dedans = ancetres(surCadre ? g.sousProcessus.find((s) => s.id === note.cible)?.dans : parId.get(note.cible)?.dans);
    for (const c of d.cadres) {
      const zone: Boite = { gauche: c.x, haut: c.y, droite: c.x + c.largeur, bas: c.y + c.hauteur };
      const inclus = b.gauche > zone.gauche && b.droite < zone.droite && b.haut > zone.haut && b.bas < zone.bas;
      if (dedans.includes(c.id) ? !inclus : coupe(b, zone)) pb.push(`${note.id} ${dedans.includes(c.id) ? 'sort du' : 'touche le'} cadre ${c.id}`);
    }
    // L'association part du bas de la note, rejoint son symbole ou son cadre, et ne traverse rien d'autre.
    const [depart, arrivee] = [note.association[0]!, note.association.at(-1)!];
    if (depart[1] !== b.bas || depart[0] <= b.gauche || depart[0] >= b.droite) pb.push(`${note.id} : l'association ne part pas du bas de la note`);
    const cible = surCadre ? d.cadres.find((c) => c.id === note.cible)! : undefined;
    const cibleBoite: Boite = cible
      ? { gauche: cible.x, haut: cible.y, droite: cible.x + cible.largeur, bas: cible.y + cible.hauteur }
      : symboles.find((s) => s.id === note.cible)!.boite;
    // Sur un losange dont la question s'écrit au-dessus, l'association s'arrête juste au-dessus de cette question.
    const question = surCadre ? undefined : libelles.find((x) => x.de === note.cible && x.boite.bas <= cibleBoite.haut + 1);
    const surLaQuestion = question !== undefined && arrivee[0] >= question.boite.gauche && arrivee[0] <= question.boite.droite && Math.abs(arrivee[1] - (question.boite.haut - 2)) < 0.5;
    if (!surLaQuestion && (arrivee[0] < cibleBoite.gauche || arrivee[0] > cibleBoite.droite || arrivee[1] < cibleBoite.haut - 0.5 || arrivee[1] > cibleBoite.bas)) pb.push(`${note.id} : l'association n'arrive pas sur ${note.cible}`);
    for (let i = 0; i + 1 < note.association.length; i++) {
      const [p, q] = [note.association[i]!, note.association[i + 1]!];
      for (const s of symboles) if (s.id !== note.cible && segmentDansBoite(p, q, s.boite)) pb.push(`l'association de ${note.id} traverse ${s.id}`);
      for (const x of feuilles) if (segmentDansBoite(p, q, x.boite)) pb.push(`l'association de ${note.id} traverse ${x.id}`);
      for (const autre of d.notes) if (autre !== note && segmentDansBoite(p, q, boiteDe(autre))) pb.push(`l'association de ${note.id} traverse ${autre.id}`);
      for (const x of libelles) if (segmentDansBoite(p, q, x.boite)) pb.push(`l'association de ${note.id} traverse le libellé de ${x.de}`);
      for (const t of traits) for (let j = 0; j + 1 < t.points.length; j++) if (traitLeLong(p, q, [[t.points[j]!, t.points[j + 1]!]])) pb.push(`l'association de ${note.id} longe ou coupe ${t.id}`);
    }
  }
  return pb;
};

describe('notes', () => {
  it('propriété : chaque note se pose dans son couloir, sans rien recouvrir, sans être traversée, et rejoint son étape', () => {
    let vues = 0;
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        fc.pre(ecrivable(processus));
        const g = projeterEnGrapheDeFlux(processus);
        const d = disposer(g);
        expect(d.notes.map((n) => n.id).sort()).toEqual(g.annotations.map((a) => a.id).sort());
        vues += d.notes.length;
        expect(conflitsDesNotes(g, d)).toEqual([]);
        // Et ce que les notes ont fait monter garde sa place : aucun symbole n'en recouvre un autre.
        expect(chevauchements(d, g)).toEqual([]);
      }),
      { seed: 20261212, numRuns: 400 },
    );
    expect(vues).toBeGreaterThan(200);
  });

  // Des cas posés à la main, là où la place se dispute : cadres emboîtés qui portent chacun leur note au-dessus de
  // membres qui ont leurs feuilles et leurs notes, losange dont la question et les réponses entourent la note, note
  // dans un couloir du bas, au ras de celui du dessus.
  const sansConflit = (p: Processus) => {
    expect(verifierBonneFormation(p)).toEqual([]);
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    expect(d.notes.map((n) => n.id).sort()).toEqual(g.annotations.map((a) => a.id).sort());
    expect(conflitsDesNotes(g, d)).toEqual([]);
    expect(chevauchements(d, g)).toEqual([]);
    return { g, d };
  };
  const longue = 'Une précision assez longue pour tenir sur plusieurs lignes, avec une adresse https://intranet.exemple/procedures/achats';

  it('des cadres emboîtés portent chacun leur note, au-dessus des feuilles et des notes de leurs membres', () => {
    const gen = compteur();
    const lire = { ...creerActivite(gen, 'A', 'Lire la pièce'), documents: [creerDocument(gen, 'lu', 'Facture')], notes: [creerNote(gen, longue)] };
    const interieur = { ...creerSousProcessus(gen, 'A', 'Vérifier', [lire, creerActivite(gen, 'A', 'Classer')]), notes: [creerNote(gen, 'Cadre du dedans')] };
    const exterieur = { ...creerSousProcessus(gen, 'A', 'Contrôler', [interieur]), notes: [creerNote(gen, longue), creerNote(gen)] };
    const { d } = sansConflit(processusAvec(gen, [creerActivite(gen, 'A', 'Recevoir'), exterieur]));
    // La note du cadre extérieur est au-dessus de celle du cadre intérieur, elle-même au-dessus de la note du membre.
    const [dehors, dedans, membre] = [exterieur.id, interieur.id, lire.id].map((id) => d.notes.find((n) => n.cible === id)!) as [NotePlace, NotePlace, NotePlace];
    expect(dehors.y + dehors.hauteur).toBeLessThan(dedans.y);
    expect(dedans.y + dedans.hauteur).toBeLessThan(membre.y);
  });

  it('sur un losange, la note précise la question sans barrer son texte, et se fait étroite si une flèche monte', () => {
    const gen = compteur();
    const question = { ...creerDecision(gen, 'A', 'Le montant dépasse-t-il le seuil fixé par la délégation ?'), notes: [creerNote(gen, longue)] };
    const p = processusAvec(gen, [
      creerActivite(gen, 'A', 'Préparer'),
      { ...question, chemins: [creerCheminDeDecision(gen, 'Oui, nettement au-delà', [creerActivite(gen, 'A', 'Valider')]), creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'B', 'Payer')])] },
    ]);
    const { d } = sansConflit(p);
    const note = d.notes.find((n) => n.cible === question.id)!;
    expect(note.largeur).toBe(140);
  });

  it('une note dans un couloir du bas reste dans son couloir, avec d’autres notes à côté', () => {
    const gen = compteur();
    sansConflit(
      processusAvec(gen, [
        { ...creerActivite(gen, 'A', 'Demander'), notes: [creerNote(gen, longue)] },
        { ...creerActivite(gen, 'B', 'Instruire'), notes: [creerNote(gen, 'Délai : 5 jours'), creerNote(gen, longue)] },
        { ...creerActivite(gen, 'B', 'Répondre'), documents: [creerDocument(gen, 'produit', 'Réponse')], notes: [creerNote(gen)] },
        { ...creerActivite(gen, 'A', 'Archiver'), notes: [creerNote(gen, longue)] },
      ]),
    );
  });
});

describe('tracés trouvés par les propriétés', () => {
  // Deux récits que fast-check a trouvés, gardés tels quels : chacun traversait un symbole.
  const recit = (etapes: unknown): Processus =>
    ({ id: 'p', nom: '', service: '', declencheur: 'D', resultat: 'R', beneficiaire: '', rejeux: [], etapes }) as Processus;
  const arrete = (id: string) => ({ id, nature: 'echeance', libelle: id, etapes: [], fin: { libelle: 'Arrêt' } });
  const question = (id: string, chemins: unknown[]) => ({ id, type: 'decision', libelle: 'Q ?', acteur: 'A', chemins });
  const reponse = (id: string, etapes: unknown[], fin: { libelle: string } | null = null) => ({ id, reponse: id, etapes, fin });
  const minutee = (id: string) => ({ id, type: 'activite', libelle: 'Faire', acteur: 'A', executant: 'personne', imprevus: [{ id: `${id}-t`, nature: 'delai', libelle: 'Trop long', etapes: [], fin: null }] });

  it('une réponse qui s’arrête plus loin, sans fin à elle, laisse la piste à celle qui continue', () => {
    const course = { id: 'e6', type: 'course', acteur: 'A', chemins: [arrete('c7'), arrete('c8')] };
    const p = recit([question('e1', [reponse('c2', [question('e3', [reponse('c4', []), reponse('c5', [course], { libelle: 'Arrêt' })])]), reponse('c9', [])])]);
    const g = projeterEnGrapheDeFlux(p);
    expect(traversees(g, disposer(g))).toEqual([]);
  });

  it('le retour d’une boucle passe sous tout, quand aucune rangée de la boucle n’est libre', () => {
    const reprise = { id: 'e3', type: 'reprise', libelle: 'Bon ?', acteur: 'A', sortie: 'Oui', retour: 'Non', chemins: [{ id: 'c4', etapes: [minutee('e5')] }, { id: 'c7', etapes: [] }] };
    const p = recit([question('e1', [reponse('c2', [reprise]), reponse('c8', [minutee('e9')], { libelle: 'Arrêt' })])]);
    const g = projeterEnGrapheDeFlux(p);
    expect(traversees(g, disposer(g))).toEqual([]);
  });

  it('sous un cadre qui rattrape les escalades, le cadre suivant du couloir s’écarte : l’escalade et son chemin passent entre les deux', () => {
    const faire = (id: string, acteur = 'A') => ({ id, type: 'activite', libelle: 'Faire', acteur, executant: 'personne' });
    const remonte = { id: 'e3', type: 'sous-processus', libelle: 'Préparer', acteur: 'B', chemins: [{ id: 'c4', etapes: [question('e5', [reponse('c6', []), reponse('c7', [{ id: 'e8', type: 'escalade', libelle: 'Faire remonter', acteur: '' }])])] }], imprevus: [{ id: 'c9', nature: 'escalade', libelle: 'Escalade', etapes: [faire('e10', 'C')], fin: null }] };
    const autre = { id: 'e13', type: 'sous-processus', libelle: 'Préparer', acteur: 'B', chemins: [{ id: 'c14', etapes: [faire('e15'), faire('e16')] }] };
    const p = recit([{ id: 'e1', type: 'parallele', chemins: [{ id: 'c2', etapes: [remonte] }, { id: 'c11', etapes: [faire('e12'), autre] }] }]);
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    const [haut, bas] = [d.cadres.find((c) => c.id === 'e3')!, d.cadres.find((c) => c.id === 'e13')!];
    const escalade = d.noeuds.find((n) => n.id === 'c9')!;
    expect(escalade.y).toBe(haut.y + haut.hauteur);
    expect(escalade.y + escalade.demiHauteur).toBeLessThan(bas.y);
    // Le chemin de l'escalade longe le bas du cadre rattrapant sans entrer dans celui de dessous.
    const chemin = d.arcs.find((t) => g.arcs.find((a) => a.id === t.id)?.de === 'c9')!;
    expect(Math.max(...chemin.points.filter(([x]) => x < bas.x + bas.largeur).map(([, y]) => y))).toBeLessThan(bas.y);
    expect(traversees(g, d)).toEqual([]);
  });
});

describe('lire le schéma', () => {
  it('explique chaque symbole avec les mots du récit', () => {
    const { accueil, achat } = atelierExemple();
    const g = projeterEnGrapheDeFlux(accueil);
    const de = (genre: string) => g.noeuds.find((n) => n.genre === genre) ?? g.noeuds[0]!;

    expect(lire(de('debut'), g).ici).toBe('Tout commence quand : « Demande reçue ».');
    expect(lire(de('activite'), g)).toMatchObject({ symbole: 'Activité', ici: 'Chargé RH fait ce travail : « Créer le dossier du collaborateur ».' });
    expect(lire(de('ouverture-parallele'), g).ici).toBe('À partir d’ici, 3 travaux avancent en même temps.');
    expect(lire(de('jonction-parallele'), g).ici).toContain('3 travaux');
    expect(lire(de('aiguillage'), g).ici).toMatch(/2 réponses possibles : « (Oui », « Non|Non », « Oui) »\. Une seule est suivie\./);
    expect(lire(de('attente-echeance'), g).ici).toBe('On attend une échéance : « Jour d’arrivée ».');
    expect(lire(de('appel'), g, achat.nom).ici).toContain('« Commander auprès d’un fournisseur »');
    expect(lire(de('appel'), g).ici).toContain('reste à choisir');
    expect(lire(g.noeuds.find((n) => n.id.endsWith(':fin'))!, g).ici).toBe('Le processus s’arrête sur ce chemin : « Contrat rompu ».');
    expect(lire(g.noeuds.find((n) => n.id === 'fin')!, g).ici).toContain('a atteint son résultat');
  });

  it('dit ce qui reste à écrire plutôt que de laisser un blanc', () => {
    const gen = compteur();
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen), { ...creerDecision(gen), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, '')] }], { declencheur: '' }));

    expect(g.noeuds.map((n) => lire(n, g).ici).join(' ')).toMatch(/reste à écrire.*acteur à préciser.*\(à écrire\).*\(sans réponse\).*Les 2 chemins/);
  });

  it('sait aussi l’expliquer en anglais', () => {
    const { accueil } = atelierExemple();
    const g = projeterEnGrapheDeFlux(accueil);
    const aiguillage = g.noeuds.find((n) => n.genre === 'aiguillage')!;

    expect(lire(aiguillage, g, null, 'en')).toMatchObject({ symbole: 'Exclusive gateway' });
    expect(lire(aiguillage, g, null, 'en').ici).toMatch(/2 possible answers: “(Oui|Non)”, “(Oui|Non)”\. Only one is followed\./);
  });

  it('donne pour chaque genre de nœud un nom, une forme et une règle', () => {
    const gen = compteur();
    const { accueil, achat } = atelierExemple(gen);
    for (const p of [accueil, achat, processusAvec(gen, [{ id: 'm', type: 'attente', nature: 'message', libelle: 'Réponse', acteur: 'A' }])]) {
      const g = projeterEnGrapheDeFlux(p);
      for (const n of g.noeuds) {
        const l = lire(n, g);
        const en = lire(n, g, null, 'en');
        expect([en.symbole, en.forme, en.regle, en.ici].every((t) => t.length > 3)).toBe(true);
        expect([l.symbole, l.forme, l.regle, l.ici].every((t) => t.length > 5)).toBe(true);
      }
    }
  });
});

describe('ce que les flèches ne traversent pas', () => {
  const traverses = (g: GrapheDeFlux, d: Disposition): string[] => {
    const traits = [...d.arcs, ...d.flux].flatMap((t) => t.points.slice(1).map((q, i) => [t.points[i]!, q] as const));
    return libellesDuSchema(g, d).filter((l) => g.noeuds.some((n) => n.id === l.de) && traits.some(([p, q]) => segmentDansBoite(p, q, l.boite))).map((l) => l.de);
  };

  it('des chemins partent au-dessus et au-dessous d’un losange : sa question s’écrit à côté de celui qui descend', () => {
    const gen = compteur();
    const question = {
      ...creerDecision(gen, 'Service', 'Faut-il relancer le demandeur ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui', [creerActivite(gen, 'Service', 'Relancer')], { libelle: 'Relancé' }), creerCheminDeDecision(gen, 'Non')],
    };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerActivite(gen, 'Accueil', 'Ouvrir le dossier'), question, creerActivite(gen, 'Accueil', 'Clore le dossier')]));
    const d = disposer(g);
    expect(placeDeLaQuestion(g, question.id, question.libelle, d.noeuds.find((n) => n.id === question.id)!, d.arcs).aCote).toBe(true);
    expect(traverses(g, d)).toEqual([]);
  });

  it('deux attentes mènent chacune à son étape, dans un autre couloir : leurs verticales s’écartent, loin des boîtes', () => {
    const gen = compteur();
    const [a, b] = [creerActivite(gen, 'Atelier', 'Transmettre la commande'), creerActivite(gen, 'Atelier', 'Produire la relance')];
    const course = { ...creerCourse(gen, 'Client'), chemins: [creerCheminDeCourse(gen, 'message', 'Commande reçue', [a]), creerCheminDeCourse(gen, 'echeance', 'Délai dépassé', [b])] };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [course, creerActivite(gen, 'Client', 'Récupérer les documents')]));
    const d = disposer(g);
    const [xa, xb] = [a, b].map((e) => d.arcs.find((t) => t.id === g.arcs.find((x) => x.vers === e.id)?.id)!.points[1]![0]) as [number, number];
    expect(Math.abs(xa - xb)).toBeGreaterThanOrEqual(12);
    const boite = d.noeuds.find((n) => n.id === a.id)!;
    expect(boite.x - boite.demiLargeur - Math.max(xa, xb)).toBeGreaterThan(24);
    expect(croisements(d.arcs)).toBe(0);
  });

  it('le message d’une attente posée au-dessus d’une autre ne barre pas son nom', () => {
    const gen = compteur();
    const attendre = (libelle: string, etapes: readonly Etape[], fin: { libelle: string } | null) => ({ ...creerCheminDeCourse(gen, 'message', libelle, etapes, fin), partenaire: 'Demandeur' });
    const course = { ...creerCourse(gen, 'Mairie'), chemins: [attendre('Demande basculée en « sans suite » par le demandeur', [creerActivite(gen, 'Mairie', 'Clore')], null), attendre('Activité scolaire confirmée', [], { libelle: 'Dossier actif' })] };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [course]));
    const d = disposer(g);
    expect(d.flux).toHaveLength(2);
    expect(traverses(g, d)).toEqual([]);
  });
});
