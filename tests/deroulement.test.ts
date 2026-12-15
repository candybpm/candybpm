/**
 * Dérouler pas à pas : la sémantique jouée à la main doit être celle que le jeu de jetons
 * explore en entier. Un récit bien formé va toujours au bout, quel que soit l'ordre choisi.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { creerActivite, creerCheminDeDecision, creerCheminParallele, creerDecision, creerParallele, verifierBonneFormation } from '@atelier/domaine';
import {
  commencer,
  franchir,
  intitulerLePas,
  projeterEnGrapheDeFlux,
  raconterLAttente,
  raconterLeDebut,
  raconterLePas,
  situer,
  type GrapheDeFlux,
  type Marquage,
  type Pas,
} from '@atelier/projections';
import { recitsAuHasard } from './appui/hasard';
import { atelierExemple, compteur, processusAvec } from './appui/recits';

/** Déroule jusqu'au bout en laissant `choisir` décider de chaque pas ; rend le dernier état. */
const derouler = (g: GrapheDeFlux, choisir: (pas: readonly Pas[]) => Pas, limite = 500) => {
  let m: Marquage = commencer(g);
  const franchis: string[] = [];
  for (let i = 0; i < limite; i++) {
    const s = situer(g, m);
    if (s.termine || s.bloque) return { ...s, franchis };
    const pas = choisir(s.pas);
    franchis.push(pas.noeudId);
    m = franchir(m, pas);
  }
  return { ...situer(g, m), franchis };
};

describe('dérouler le processus pas à pas', () => {
  const { accueil } = atelierExemple();
  const g = projeterEnGrapheDeFlux(accueil);
  const genre = (id: string) => g.noeuds.find((n) => n.id === id)?.genre;

  it('un pas inconnu ne dit rien ; le début se raconte aussi en anglais', () => {
    expect(intitulerLePas(g, { noeudId: 'absent', pris: [], poses: [] })).toBe('');
    expect(raconterLePas(g, { noeudId: 'absent', pris: [], poses: [] }, {})).toBe('');
    expect(raconterLeDebut(g, 'en')).toMatch(/^It all starts: “Demande reçue”\. A token is placed/);
  });

  it('part du début : un jeton attend devant la première activité', () => {
    const s = situer(g, commencer(g));
    expect(s.pas.map((p) => genre(p.noeudId))).toEqual(['activite']);
    expect(intitulerLePas(g, s.pas[0]!)).toBe('Chargé RH : « Créer le dossier du collaborateur »');
    expect(raconterLeDebut(g)).toMatch(/^Tout commence : « Demande reçue »\. Un jeton est posé/);
  });

  it('divise le jeton au parallèle, fait attendre la jonction, puis la franchit', () => {
    let m = commencer(g);
    m = franchir(m, situer(g, m).pas[0]!);
    const ouverture = situer(g, m).pas[0]!;
    expect(genre(ouverture.noeudId)).toBe('ouverture-parallele');
    m = franchir(m, ouverture);
    expect(raconterLePas(g, ouverture, m)).toMatch(/Le jeton se divise en 3/);
    const branches = situer(g, m).pas;
    expect(branches.map((p) => genre(p.noeudId))).toEqual(['activite', 'appel', 'activite']);
    // On fait avancer un seul chemin : la jonction attend les deux autres.
    m = franchir(m, branches[1]!);
    const s = situer(g, m);
    expect(s.attentes).toEqual([{ noeudId: expect.any(String), arrives: 1, attendus: 3 }]);
    expect(raconterLAttente(s.attentes[0]!)).toBe(
      'La jonction parallèle attend : 1 chemin sur 3 est arrivé. Elle ne laisse rien passer avant que tous le soient.',
    );
    expect(intitulerLePas(g, branches[1]!, 'fr', 'Commander')).toBe('Dérouler « Commander »');
    m = franchir(franchir(m, branches[0]!), branches[2]!);
    const jonction = situer(g, m).pas[0]!;
    expect(genre(jonction.noeudId)).toBe('jonction-parallele');
    expect(raconterLePas(g, jonction, franchir(m, jonction), 'en')).toMatch(/^The 3 paths are done/);
  });

  it('à la passerelle exclusive, la réponse choisie décide du seul chemin suivi', () => {
    const jusqua = derouler(g, (pas) => pas.find((p) => p.reponse === 'Non') ?? pas[0]!);
    expect(jusqua.termine).toBe(true);
    const finale = jusqua.franchis.at(-1)!;
    expect(g.noeuds.find((n) => n.id === finale)?.libelle).toBe('Contrat rompu');
    const oui = derouler(g, (pas) => pas.find((p) => p.reponse === 'Oui') ?? pas[0]!);
    expect(g.noeuds.find((n) => n.id === oui.franchis.at(-1))?.libelle).toBe('Demande traitée');
    const choix = (() => {
      let m = commencer(g);
      for (;;) {
        const s = situer(g, m);
        const reponses = s.pas.filter((p) => p.reponse !== undefined);
        if (reponses.length) return { reponses, m };
        m = franchir(m, s.pas[0]!);
      }
    })();
    expect(choix.reponses.map((p) => intitulerLePas(g, p, 'en'))).toEqual(['Answer “Oui”', 'Answer “Non”']);
    const phrase = raconterLePas(g, choix.reponses[1]!, franchir(choix.m, choix.reponses[1]!));
    expect(phrase).toMatch(/la réponse est « Non »\. Une passerelle exclusive n’envoie le jeton que sur ce chemin/);
  });

  it('une fin dans un chemin parallèle bloque la jonction : le schéma le montre', () => {
    const gen = compteur();
    const p = processusAvec(gen, [
      {
        ...creerParallele(gen),
        chemins: [
          creerCheminParallele(gen, [
            {
              ...creerDecision(gen, 'A', 'Encore ?'),
              chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Abandon' })],
            },
          ]),
          creerCheminParallele(gen, [creerActivite(gen, 'B', 'Faire')]),
        ],
      },
    ]);
    expect(verifierBonneFormation(p).map((c) => c.code)).toContain('fin-dans-parallele');
    const gp = projeterEnGrapheDeFlux(p);
    const issue = derouler(gp, (pas) => pas.find((x) => x.reponse === 'Non') ?? pas.at(-1)!);
    expect(issue.bloque).toBe(true);
    expect(issue.attentes).toHaveLength(1);
  });

  it('propriété : un récit bien formé va au bout sans bloquer, qu’on prenne toujours le premier pas ou le dernier', () => {
    fc.assert(
      fc.property(recitsAuHasard, fc.boolean(), (processus, premier) => {
        fc.pre(verifierBonneFormation(processus).length === 0);
        const gp = projeterEnGrapheDeFlux(processus);
        // Une boucle où l'on répond toujours « recommencer » ne finit pas : c'est voulu. On en sort au premier contrôle.
        // De même pour une relance qui se répète : relancer encore, sans jamais finir le travail, ne finit pas.
        const choisir = (pas: readonly Pas[]): Pas => {
          const sortants = pas.filter((x) => !x.recommence && !x.encore);
          const parmi = sortants.length ? sortants : pas;
          return premier ? parmi[0]! : parmi.at(-1)!;
        };
        const fin = derouler(gp, choisir, 2_000);
        expect(fin.bloque).toBe(false);
        expect(fin.termine).toBe(true);
      }),
      { seed: 20261212, numRuns: 300 },
    );
  }, 60_000);

  it('propriété : à chaque instant, chaque pas possible a son intitulé et son récit, dans les deux langues', () => {
    fc.assert(
      fc.property(recitsAuHasard, (processus) => {
        const gp = projeterEnGrapheDeFlux(processus);
        let m = commencer(gp);
        for (let i = 0; i < 200; i++) {
          const s = situer(gp, m);
          if (!s.pas.length) break;
          for (const pas of s.pas)
            for (const langue of ['fr', 'en'] as const) {
              expect(intitulerLePas(gp, pas, langue, i % 2 ? 'Nom' : null)).not.toBe('');
              expect(raconterLePas(gp, pas, franchir(m, pas), langue, i % 2 ? 'Nom' : null)).not.toBe('');
            }
          for (const a of s.attentes) expect(raconterLAttente(a, 'en')).toMatch(a.inclusive ? /The inclusive merge is waiting/ : /The parallel merge is waiting/);
          m = franchir(m, s.pas[i % s.pas.length]!);
        }
      }),
      { seed: 20261212, numRuns: 300 },
    );
  }, 60_000);
});
