/**
 * « Le client accepte le devis ? » Oui, on poursuit ; à revoir, on refait ; non, on rend le vélo. Un contrôle de boucle
 * a d'autres réponses que poursuivre et recommencer. Récit, fichier, règles, gestes, graphe, dessin, textes, jetons.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ajouterChemin,
  autresReponses,
  creerActivite,
  creerCheminDeDecision,
  creerDecision,
  creerParallele,
  creerReprise,
  etapesARejoindre,
  examinerLesRenvois,
  lireFichier,
  ouvrirFichier,
  parcourir,
  reformulerChemin,
  retirerChemin,
  trouverEtape,
  verifierBonneFormation,
  versFichier,
  type Issue,
  type Processus,
  type Reprise,
  type Resultat,
} from '@atelier/domaine';
import { coacher, disposer, exporterEnBpmn, exporterEnProcedure, importerBpmn, jouerLesJetons, lire, projeterEnGrapheDeFlux, sortiesDans } from '@atelier/projections';
import { avecDAutresReponses } from './appui/hasard';
import { compteur, processusAvec } from './appui/recits';

const valeur = <T,>(r: Resultat<T>): T => {
  if (!r.ok) throw new Error(r.refus.motif);
  return r.valeur;
};

/** Réparer un vélo : le devis se refait tant qu'il ne convient pas, et le client peut aussi le refuser. */
const reparer = (fin: Issue | null = { libelle: 'Vélo rendu sans réparation' }) => {
  const gen = compteur();
  const devis = creerActivite(gen, 'Atelier', 'Établir le devis');
  const noter = creerActivite(gen, 'Vendeur', 'Noter ce qui ne convient pas');
  const rendre = creerActivite(gen, 'Vendeur', 'Rendre le vélo en l’état');
  const neuve = creerReprise(gen, 'Vendeur', 'Le client accepte le devis ?', [devis]);
  const non = { ...creerCheminDeDecision(gen, 'Non', [rendre]), fin };
  const controle: Reprise = { ...neuve, retour: 'À revoir', chemins: [neuve.chemins[0]!, { ...neuve.chemins[1]!, etapes: [noter] }, non] };
  const faire = creerActivite(gen, 'Atelier', 'Réparer le vélo');
  const prevenir = creerActivite(gen, 'Vendeur', 'Prévenir le client');
  const p = processusAvec(gen, [controle, faire, prevenir], { nom: 'Réparer un vélo', resultat: 'Vélo réparé' });
  return { gen, p, controle, devis, noter, rendre, non, faire, prevenir };
};
const controleDe = (p: Processus, id: string): Reprise => {
  const e = trouverEtape(p.etapes, id);
  if (e?.type !== 'reprise') throw new Error('pas une reprise');
  return e;
};

describe('le fichier', () => {
  const fichier = (p: Processus): unknown => JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
  it('se relit à l’identique, et se copie avec des identifiants neufs', () => {
    const { p, gen, non } = reparer();
    const lu = lireFichier(fichier(p));
    expect(lu.ok && lu.fichier.processus).toEqual(p);
    if (!lu.ok) return;
    const copie = valeur(ouvrirFichier({ processus: { [p.id]: p } }, lu.fichier, 'copie', (x) => `${gen(x)}-bis`));
    const [autre] = autresReponses(copie.atelier.processus[copie.processusId]!.etapes[0] as Reprise);
    expect(autre).toMatchObject({ reponse: 'Non', fin: non.fin });
    expect(autre!.id).not.toBe(non.id);
  });
  it('une autre réponse mal formée est rejetée avec tout le fichier', () => {
    const { p, controle, non } = reparer();
    for (const mauvaise of [{ id: 'x', etapes: [] }, { ...non, parDefaut: true }, { ...non, fin: 'non' }])
      expect(lireFichier(fichier({ ...p, etapes: [{ ...controle, chemins: [...controle.chemins.slice(0, 2), mauvaise] } as never] })).ok).toBe(false);
  });
});

describe('les gestes', () => {
  it('on ajoute une réponse au contrôle, on l’écrit, on dit où elle mène, on la retire', () => {
    const { p, controle, gen } = reparer();
    const avec = valeur(ajouterChemin(p, controle.id, gen));
    const neuve = autresReponses(controleDe(avec, controle.id))[1]!;
    const dite = valeur(reformulerChemin(avec, neuve.id, { reponse: 'Plus tard', fin: { libelle: 'En attente' } }));
    expect(autresReponses(controleDe(dite, controle.id))[1]).toMatchObject({ reponse: 'Plus tard', fin: { libelle: 'En attente' } });
    expect(valeur(retirerChemin(dite, neuve.id))).toEqual(p);
  });
  it('le travail et les corrections, eux, ne se retirent pas et n’ont pas de réponse à eux', () => {
    const { p, controle } = reparer();
    for (const c of controle.chemins.slice(0, 2)) {
      expect(retirerChemin(p, c.id)).toMatchObject({ ok: false, refus: { motif: 'chemins-fixes' } });
      expect(reformulerChemin(p, c.id, { reponse: 'x' })).toMatchObject({ ok: false, refus: { motif: 'pas-un-chemin-de-decision' } });
    }
  });
});

describe('les règles', () => {
  it('une autre réponse peut s’arrêter, reprendre la suite, ou rejoindre une étape écrite après', () => {
    for (const fin of [null, { libelle: 'Rendu' }]) expect(verifierBonneFormation(reparer(fin).p)).toEqual([]);
    const { p, non, prevenir, devis, noter } = reparer();
    const la = etapesARejoindre(p, non.id).map((x) => x.etape.id);
    expect(la).toContain(prevenir.id);
    // Jamais dans la boucle : recommencer se dit par la réponse qui fait recommencer.
    for (const dedans of [devis, noter]) {
      expect(la).not.toContain(dedans.id);
      expect(verifierBonneFormation(valeur(reformulerChemin(p, non.id, { fin: { rejoint: dedans.id } })))).toMatchObject([{ code: 'renvoi-impossible', cause: 'autre-fil' }]);
    }
    const rejoint = valeur(reformulerChemin(p, non.id, { fin: { rejoint: prevenir.id } }));
    expect(verifierBonneFormation(rejoint)).toEqual([]);
    expect(jouerLesJetons(projeterEnGrapheDeFlux(rejoint))).toMatchObject({ sain: true, complet: true });
  });
  it('le travail et les corrections ne rejoignent rien', () => {
    const { p, controle } = reparer();
    for (const c of controle.chemins.slice(0, 2)) expect(etapesARejoindre(p, c.id)).toEqual([]);
  });
  it('dans un travail mené en même temps qu’un autre, une réponse qui s’arrête bloquerait la jonction : le constat le dit', () => {
    const { p, controle, gen, non } = reparer();
    const bloc = creerParallele(gen);
    const q = { ...p, etapes: [{ ...bloc, chemins: [{ ...bloc.chemins[0]!, etapes: [controle] }, bloc.chemins[1]!] }] };
    expect(verifierBonneFormation(q)).toEqual([{ code: 'fin-dans-parallele', cheminId: non.id, paralleleId: bloc.id }]);
  });
  it('une autre réponse rejointe d’ailleurs reste vivante quand le contrôle n’est jamais atteint', () => {
    const { p, controle, gen, rendre, faire } = reparer(null);
    const arret = creerDecision(gen, 'A', 'On continue ?');
    const mort = { ...arret, chemins: arret.chemins.map((c) => ({ ...c, fin: { libelle: 'Arrêt' } })) };
    const porte = creerDecision(gen, 'A', 'Vélo reconnu ?');
    const vers = { ...porte, chemins: [porte.chemins[0]!, { ...porte.chemins[1]!, fin: { rejoint: rendre.id } }] };
    const q = { ...p, etapes: [vers, { ...controle, chemins: [{ ...controle.chemins[0]!, etapes: [mort] }, ...controle.chemins.slice(1)] }, faire] };
    const constats = verifierBonneFormation(q);
    expect(constats).toContainEqual({ code: 'controle-inatteignable', etapeId: controle.id });
    expect(constats).not.toContainEqual(expect.objectContaining({ code: 'etape-inatteignable', etapeId: faire.id }));
  });
});

describe('le schéma et ses lectures', () => {
  it('un seul losange porte les trois réponses ; « Non » mène à sa fin', () => {
    const { p, controle, non, faire, rendre, noter } = reparer();
    const g = projeterEnGrapheDeFlux(p);
    expect(sortiesDans(g, controle.id).map((a) => [a.libelle, a.vers])).toEqual([['Oui', faire.id], ['À revoir', noter.id], ['Non', rendre.id]]);
    expect(g.noeuds.find((n) => n.id === `${non.id}:fin`)).toMatchObject({ genre: 'fin', libelle: 'Vélo rendu sans réparation' });
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
    expect(g.noeuds.filter((n) => n.genre === 'jonction-aiguillage')).toEqual([]);
  });
  it('« Oui » file tout droit, les autres réponses descendent dans l’ordre du récit', () => {
    const { p, controle, rendre, noter } = reparer();
    const d = disposer(projeterEnGrapheDeFlux(p));
    const y = (id: string): number => d.noeuds.find((n) => n.id === id)!.y;
    expect(y(controle.id)).toBeLessThan(y(noter.id));
    expect(y(noter.id)).toBeLessThan(y(rendre.id));
  });
  it('après la correction, on sort par la droite comme partout ; le contrôle, lui, garde sa droite pour « Oui »', () => {
    const { p, controle, noter } = reparer();
    const retourDe = (q: Processus, de: string) => {
      const g = projeterEnGrapheDeFlux(q);
      const d = disposer(g);
      const arc = g.arcs.find((a) => a.de === de && a.vers === `${controle.id}:fusion`)!;
      return { place: d.noeuds.find((n) => n.id === de)!, points: d.arcs.find((a) => a.id === arc.id)!.points };
    };
    const corrige = retourDe(p, noter.id);
    expect(corrige.points[0]).toEqual([corrige.place.x + corrige.place.demiLargeur, corrige.place.y]);
    const sans = retourDe({ ...p, etapes: [{ ...controle, chemins: [controle.chemins[0]!, { ...controle.chemins[1]!, etapes: [] }] }, ...p.etapes.slice(1)] }, controle.id);
    // Le devis se fait dans un autre couloir, plus bas : le retour passe au-dessus, sans couper les flèches qui y mènent.
    expect(sans.points[0]).toEqual([sans.place.x, sans.place.y - sans.place.demiHauteur]);
  });
  it('une réponse qui reprend la suite y retrouve « Oui » par une jonction', () => {
    const { p, controle, rendre, faire } = reparer(null);
    const g = projeterEnGrapheDeFlux(p);
    expect(g.arcs.filter((a) => a.vers === `${controle.id}:jonction`).map((a) => a.de)).toEqual([controle.id, rendre.id]);
    expect(g.arcs.find((a) => a.de === `${controle.id}:jonction`)?.vers).toBe(faire.id);
  });
  it('la lecture, la procédure et le coach disent la troisième réponse', () => {
    const { p, controle } = reparer({ libelle: '' });
    const g = projeterEnGrapheDeFlux(p);
    const losange = g.noeuds.find((n) => n.id === controle.id)!;
    expect(JSON.stringify(lire(losange, g, null, 'fr'))).toMatch(/Non.{0,6}, on sort de la boucle par un autre chemin/);
    expect(JSON.stringify(lire(losange, g, null, 'en'))).toContain('leaves the loop by another path');
    const texte = exporterEnProcedure({ processus: { [p.id]: p } }, p.id)!;
    expect(texte.indexOf('À revoir')).toBeLessThan(texte.indexOf('Rendre le vélo en l’état'));
    expect(coacher(p, g).map((c) => c.regle)).toContain('issue-sans-nom');
    const pareilles = { ...p, etapes: [{ ...controle, chemins: controle.chemins.map((c) => ('reponse' in c ? { ...c, reponse: 'oui' } : c)) }] };
    expect(coacher(pareilles, projeterEnGrapheDeFlux(pareilles)).map((c) => c.regle)).toContain('decision-reponses-identiques');
  });
  it('l’export BPMN écrit trois flèches au sortir d’une seule passerelle, et l’import les relit', () => {
    const { p } = reparer();
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    for (const reponse of ['Oui', 'À revoir', 'Non']) expect(xml).toContain(`name="${reponse}"`);
    expect(xml.match(/<(?:bpmn:)?exclusiveGateway /g)).toHaveLength(2);
    const relu = importerBpmn(xml, compteur());
    expect(relu).toMatchObject({ ok: true, remarques: [] });
    const boucle = relu.ok ? (relu.processus[0]!.etapes[0] as Reprise) : null;
    expect(boucle).toMatchObject({ type: 'reprise', sortie: 'Oui', retour: 'À revoir' });
    expect(autresReponses(boucle!)).toMatchObject([{ reponse: 'Non', etapes: [{ libelle: 'Rendre le vélo en l’état' }], fin: { libelle: 'Vélo rendu sans réparation' } }]);
  });
});

describe('propriété : d’autres réponses au hasard', () => {
  const reglages = { seed: 20261219, numRuns: 600 };
  it('un récit sans constat ne se bloque jamais ; ce que le récit contient est dessiné une fois, à sa place', () => {
    let eprouves = 0;
    let renvois = 0;
    fc.assert(
      fc.property(avecDAutresReponses, (p) => {
        let autres = 0;
        parcourir(p.etapes, (e) => void (e.type === 'reprise' && (autres += autresReponses(e).length)));
        if (!autres || verifierBonneFormation(p).length) return;
        const g = projeterEnGrapheDeFlux(p);
        const d = disposer(g);
        expect(d.noeuds.map((n) => n.id).sort()).toEqual(g.noeuds.map((n) => n.id).sort());
        expect(d.arcs).toHaveLength(g.arcs.length);
        const boites = d.noeuds.filter((n) => g.noeuds.find((x) => x.id === n.id)?.accroche === undefined);
        for (const [i, a] of boites.entries())
          for (const b of boites.slice(i + 1)) expect(Math.abs(a.x - b.x) >= a.demiLargeur + b.demiLargeur || Math.abs(a.y - b.y) >= a.demiHauteur + b.demiHauteur, `${a.id} sur ${b.id}`).toBe(true);
        const bilan = jouerLesJetons(g, 3_000);
        if (!bilan.complet) return;
        eprouves += 1;
        if (examinerLesRenvois(p).suivis.size) renvois += 1;
        expect(bilan.defauts).toEqual([]);
      }),
      reglages,
    );
    expect(eprouves).toBeGreaterThan(50);
    expect(renvois).toBeGreaterThan(10);
  }, 180_000);

  it('une étape dite inatteignable n’est jamais traversée', () => {
    fc.assert(
      fc.property(avecDAutresReponses, (p) => {
        const morts = verifierBonneFormation(p).flatMap((c) => (c.code === 'etape-inatteignable' ? [c.etapeId] : []));
        const g = projeterEnGrapheDeFlux(p);
        const dessines = new Set(g.noeuds.map((n) => n.id));
        const bilan = morts.length ? jouerLesJetons(g, 3_000) : null;
        if (!bilan?.complet) return;
        const jamais = new Set(bilan.defauts.flatMap((x) => (x.sorte === 'noeud-jamais-atteint' ? [x.noeudId] : [])));
        for (const id of morts.filter((x) => dessines.has(x))) expect(jamais.has(id)).toBe(true);
      }),
      reglages,
    );
  }, 180_000);
});
