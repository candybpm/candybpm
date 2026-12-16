/**
 * « Tant que… » : un travail fait une première fois, puis refait tant qu'une condition est vraie, de bout en bout.
 * Sur le schéma, c'est la boucle standard de la notation : une flèche en boucle en bas du rectangle.
 */
import { describe, expect, it } from 'vitest';
import { changerDeGeste, creerActivite, creerAppel, creerDecision, creerSousProcessus, lireFichier, versFichier, type Activite, type Etape, type Repetition } from '@atelier/domaine';
import {
  chercherUnGeste,
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  intitulerLePas,
  legende,
  lire,
  planche,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');
const CONDITION = 'le client n’a pas validé & signé';
const tantQue = (quoi = CONDITION): Repetition => ({ quoi, mode: 'tant-que' });

const avec = (faire: (gen: ReturnType<typeof compteur>) => Etape) => {
  const gen = compteur();
  const p = processusAvec(gen, [faire(gen)]);
  return { gen, p, etape: p.etapes[0]!, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};
const FORMES: readonly [string, (gen: ReturnType<typeof compteur>, r: Repetition) => Etape][] = [
  ['une activité', (gen, r) => ({ ...creerActivite(gen, 'Vendeur', 'Relancer le client'), repetition: r })],
  ['un sous-processus', (gen, r) => ({ ...creerSousProcessus(gen, 'Vendeur', 'Négocier', [creerActivite(gen, 'Vendeur', 'Proposer un prix')]), repetition: r })],
  ['un sous-processus replié', (gen, r) => ({ ...creerSousProcessus(gen, 'Vendeur', 'Négocier', [creerActivite(gen, 'Vendeur', 'Proposer un prix')]), replie: true, repetition: r })],
  ['un appel', (gen, r) => ({ ...creerAppel(gen, 'Vendeur'), repetition: r })],
];
const boucle = (xml: string, dedans = ''): string =>
  xml.replace(/<bpmn:standardLoopCharacteristics[\s\S]*?<\/bpmn:standardLoopCharacteristics>/, dedans);

describe('répéter tant que', () => {
  it.each(FORMES)('%s : le fichier, le BPMN et son retour gardent la condition', (_, faire) => {
    const { p, atelier } = avec((gen) => faire(gen, tantQue()));
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(p.etapes[0]);

    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:standardLoopCharacteristics id="[^"]+">\s*<bpmn:loopCondition>le client n’a pas validé &amp; signé<\/bpmn:loopCondition>/);
    expect(xml).not.toContain('multiInstance');
    const retour = importerBpmn(xml, compteur());
    expect(retour.ok && retour.processus.flatMap((x) => x.etapes)[0]).toMatchObject({ type: p.etapes[0]!.type, repetition: tantQue() });
    expect(retour.ok && retour.remarques.filter((r) => r.code === 'ignore' || r.code === 'approche')).toEqual([]);
  });

  it('sans condition, la boucle s’écrit et se relit vide, et le coach demande « Tant que quoi ? »', () => {
    for (const [, faire] of FORMES) {
      const { p, g, atelier } = avec((gen) => faire(gen, tantQue(' ')));
      const retour = importerBpmn(exporterEnBpmn(atelier, p.id)!, compteur());
      expect(retour.ok && retour.processus.flatMap((x) => x.etapes)[0]).toMatchObject({ repetition: tantQue('') });
      const regles = coacher(p, g).map((c) => c.regle);
      expect(regles).toContain('repetition-sans-condition');
      expect(regles).not.toContain('repetition-sans-objet');
      const dite = avec((gen) => faire(gen, tantQue()));
      expect(coacher(dite.p, dite.g).map((c) => c.regle)).not.toContain('repetition-sans-condition');
    }
  });

  it('une boucle d’un autre outil garde en note son nombre de tours et sa vérification avant', () => {
    const { p, atelier } = avec((gen) => FORMES[0]![1](gen, tantQue()));
    const xml = boucle(exporterEnBpmn(atelier, p.id)!, '<bpmn:standardLoopCharacteristics testBefore="true" loopMaximum="5" />');
    const lue = (langue: 'fr' | 'en') => {
      const r = importerBpmn(xml, compteur(), langue);
      return r.ok ? r.processus[0]!.etapes[0]! : null;
    };
    expect(lue('fr')).toMatchObject({ repetition: tantQue('') });
    expect(lue('fr')?.notes?.map((n) => plat(n.texte))).toEqual(['À refaire 5 fois au plus.', 'La condition se vérifie avant de commencer : ce travail peut ne pas être fait du tout.']);
    expect(lue('en')?.notes?.[0]?.texte).toBe('To be done again 5 times at most.');
  });

  it('le panneau et la légende nomment la boucle standard, selon ce qui la porte', () => {
    const noms = { fr: ['Activité en boucle', 'Sous-processus en boucle', 'Sous-processus en boucle', 'Appel en boucle'], en: ['Loop task', 'Loop sub-process', 'Loop sub-process', 'Loop call activity'] };
    FORMES.forEach(([, faire], i) => {
      const { g } = avec((gen) => faire(gen, tantQue()));
      for (const langue of ['fr', 'en'] as const) {
        const entree = legende(g, langue).find((e) => e.cle.endsWith('tant-que'))!;
        expect(entree.symbole).toBe(noms[langue][i]);
        const noeud = g.noeuds.find((n) => n.id === entree.noeuds[0])!;
        const lecture = lire(noeud, g, null, langue);
        expect(lecture.symbole).toBe(noms[langue][i]);
        expect(plat(lecture.ici)).toContain(langue === 'fr' ? `tant que « ${CONDITION} » ; on poursuit dès que ce n’est plus vrai` : `as long as “${CONDITION}”; the flow goes on`);
        expect(lecture.ici).not.toMatch(/pour chaque|for each/);
      }
    });
    const fin = avec((gen) => FORMES[1]![1](gen, tantQue()));
    const bord = fin.g.noeuds.find((n) => n.genre === 'fin-du-sous-processus')!;
    expect(plat(lire(bord, fin.g).ici)).toContain('Elle n’achève qu’un tour');
    expect(plat(lire(avec((gen) => FORMES[0]![1](gen, tantQue(''))).g.noeuds.find((n) => n.repetition)!, avec((gen) => FORMES[0]![1](gen, tantQue(''))).g).ici)).toContain('(condition à préciser)');
    expect(planche().find((r) => r.rayon === 'pour-chaque')!.symboles.map((s) => s.cle).filter((c) => c.endsWith('tant-que'))).toEqual(['repetition-tant-que', 'cadre-repete-tant-que', 'appel-repete-tant-que']);
  });

  it('la flèche en boucle tient la place des barres, dans le cadre', () => {
    const { p, g } = avec((gen) => FORMES[1]![1](gen, tantQue()));
    const cadre = disposer(g).cadres.find((c) => c.id === p.etapes[0]!.id)!;
    expect(cadre.barres).toBeDefined();
    expect(cadre.barres![1]).toBeLessThan(cadre.y + cadre.hauteur);
  });

  it.each(['fr', 'en'] as const)('le pas à pas le joue en un pas, et le dit (%s)', (langue) => {
    const dits: string[] = [];
    for (const [, faire] of FORMES.slice(0, 2)) {
      const { g } = avec((gen) => faire(gen, tantQue()));
      let m = commencer(g);
      for (let i = 0; i < 12; i++) {
        const pas = situer(g, m).pas[0];
        if (!pas) break;
        dits.push(plat(intitulerLePas(g, pas, langue)));
        const apres = franchir(m, pas);
        dits.push(plat(raconterLePas(g, pas, apres, langue)));
        m = apres;
      }
    }
    const tout = dits.join('\n');
    expect(tout).toContain(langue === 'fr' ? `tant que « ${CONDITION} »` : `as long as “${CONDITION}”`);
    expect(tout).toContain(langue === 'fr' ? 'Ce travail a été refait tant que' : 'This work was done again as long as');
    expect(tout).toContain(langue === 'fr' ? 'On a suivi un seul tour' : 'We followed just one round');
    expect(tout).not.toMatch(/pour chaque|for each/);
  });

  it('la procédure écrite dit la condition', () => {
    for (const [, faire] of FORMES) {
      const { p, atelier } = avec((gen) => faire(gen, tantQue('il manque une pièce')));
      expect(plat(exporterEnProcedure(atelier, p.id))).toMatch(/tant que : il manque une pièce/);
      expect(exporterEnProcedure(atelier, p.id, 'en')).toMatch(/as long as: il manque une pièce/);
    }
  });

  it('une répétition inconnue est refusée à l’ouverture', () => {
    const { p, atelier } = avec((gen) => FORMES[0]![1](gen, tantQue()));
    const ecrit = JSON.stringify(versFichier(atelier, p.id));
    expect(lireFichier(JSON.parse(ecrit)).ok).toBe(true);
    expect(lireFichier(JSON.parse(ecrit.replace('"tant-que"', '"parfois"'))).ok).toBe(false);
  });

  it('changer de geste dit ce qui se perd, avec le bon mot', () => {
    const { p, gen, etape } = avec((g) => FORMES[0]![1](g, tantQue()));
    const change = changerDeGeste(p, etape.id, creerDecision(gen, 'Vendeur'));
    expect(change.ok && change.valeur.pertes).toContainEqual({ quoi: 'repetition', texte: CONDITION, mode: 'tant-que' });
    expect((etape as Activite).repetition).toEqual(tantQue());
  });

  it.each([
    ['fr', 'on rappelle tant que le client ne répond pas'],
    ['fr', 'on répète l’opération'],
    ['en', 'we repeat the operation'],
  ] as const)('la recherche le propose (%s) : %s', (langue, texte) => {
    expect(chercherUnGeste(texte, langue)).toContainEqual({ sorte: 'sous-l-etape', quoi: 'tant-que' });
  });
});
