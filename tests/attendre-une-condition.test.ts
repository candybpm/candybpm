/**
 * « On attend qu'une condition soit vraie » : personne ne l'annonce, on la surveille.
 * Récit, fichier, schéma, lecture, pas à pas, coach, procédure, BPMN à l'aller et au retour, recherche.
 * Sur le schéma, c'est l'événement conditionnel intermédiaire de la notation.
 */
import { describe, expect, it } from 'vitest';
import {
  changerDeMot,
  creerActivite,
  creerAttente,
  creerCheminDeCourse,
  creerCourse,
  lireFichier,
  motDe,
  versFichier,
  type Attente,
  type Course,
  type Etape,
  type Mot,
} from '@atelier/domaine';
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
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type Langue,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');
const STOCK = 'le stock passe sous 10';

const exemple = () => {
  const gen = compteur();
  const attente = creerAttente(gen, 'Magasinier', STOCK, 'condition');
  const p = processusAvec(gen, [attente, creerActivite(gen, 'Magasinier', 'Commander des cartons')], { nom: 'Réapprovisionner' });
  return { p, attente, g: projeterEnGrapheDeFlux(p) };
};

/** « Le stock remonte, ou 8 jours » : la condition entre dans la course. */
const course = () => {
  const gen = compteur();
  const c: Course = {
    ...creerCourse(gen, 'Vendeur'),
    chemins: [
      creerCheminDeCourse(gen, 'condition', 'le stock remonte', [creerActivite(gen, 'Vendeur', 'Livrer le client')]),
      creerCheminDeCourse(gen, 'echeance', '8 jours', [creerActivite(gen, 'Vendeur', 'Proposer un autre article')]),
    ],
  };
  const p = processusAvec(gen, [c], { nom: 'Servir une commande' });
  return { p, c, g: projeterEnGrapheDeFlux(p) };
};

const conseils = (etapes: (gen: ReturnType<typeof compteur>) => Etape[], langue: Langue = 'fr') => {
  const gen = compteur();
  const p = processusAvec(gen, etapes(gen));
  return coacher(p, projeterEnGrapheDeFlux(p), langue);
};

describe('« On attend qu’une condition soit vraie »', () => {
  it('se relit depuis un fichier, seule ou sur un chemin', () => {
    for (const { p } of [exemple(), course()]) {
      const relu = lireFichier(JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id))));
      expect(relu.ok && relu.fichier.processus.etapes).toEqual(p.etapes);
    }
  });

  it('se dessine dans un double cercle, se lit, et entre dans la légende', () => {
    const { attente, g } = exemple();
    const n = g.noeuds.find((x) => x.id === attente.id)!;
    expect(n.genre).toBe('attente-condition');
    expect(lire(n, g).symbole).toBe('Attente d’une condition');
    expect(plat(lire(n, g).ici)).toBe(`On attend que cette condition soit vraie : « ${STOCK} ».`);
    expect(lire(n, g, null, 'en')).toMatchObject({ symbole: 'Conditional event', ici: `Waiting for this condition to be true: “${STOCK}”.` });
    expect(legende(g).map((e) => e.cle)).toContain('attente-condition');
    expect(jouerLesJetons(g).sain).toBe(true);
    expect(disposer(g).noeuds.find((x) => x.id === attente.id)).toMatchObject({ demiLargeur: 18, demiHauteur: 18 });
  });

  it('se joue pas à pas, en français et en anglais', () => {
    const { g } = exemple();
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    for (const langue of ['fr', 'en'] as const) {
      expect(intitulerLePas(g, pas, langue)).toContain(STOCK);
      expect(raconterLePas(g, pas, franchir(m, pas), langue)).toContain(STOCK);
    }
  });

  it('concourt avec un délai derrière le losange à pentagone', () => {
    const { c, g } = course();
    expect(g.arcs.filter((a) => a.de === c.id).map((a) => g.noeuds.find((n) => n.id === a.vers)?.genre)).toEqual(['attente-condition', 'attente-echeance']);
    const n = g.noeuds.find((x) => x.id === c.chemins[0]!.id)!;
    expect(plat(lire(n, g).ici)).toBe('Si cette condition devient vraie en premier, « le stock remonte », on suit ce chemin ; les autres événements ne sont plus attendus.');
    expect(situer(g, commencer(g)).pas).toHaveLength(2);
    expect(jouerLesJetons(g).sain).toBe(true);
  });

  it('change de mot sans perdre son texte', () => {
    const gen = compteur();
    const dire = (e: Etape, mot: Mot): Etape => {
      const r = changerDeMot(processusAvec(gen, [e]), e.id, mot, gen, 'A');
      if (!r.ok) throw new Error(r.refus.motif);
      return r.valeur.etapes[0]!;
    };
    const condition = creerAttente(gen, 'A', STOCK, 'condition');
    expect(motDe(condition)).toBe('condition');
    expect(dire(condition, 'message')).toMatchObject({ nature: 'message', libelle: STOCK });
    const enCourse = dire(condition, 'premier') as Course;
    expect(enCourse.chemins.map((c) => [c.nature, c.libelle])).toEqual([['condition', STOCK], ['echeance', '']]);
    expect(dire(enCourse, 'condition')).toMatchObject({ type: 'attente', nature: 'condition', libelle: STOCK });
  });

  it('part en BPMN avec sa condition écrite, et en revient à l’identique', () => {
    for (const { p } of [exemple(), course()]) {
      const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id) ?? '';
      expect(xml).toMatch(/<bpmn:intermediateCatchEvent [^>]*>[\s\S]*?<bpmn:conditionalEventDefinition [^>]*>\s*<bpmn:condition>le stock [^<]*<\/bpmn:condition>/);
      const r = importerBpmn(xml, compteur());
      if (!r.ok) throw new Error(r.pourquoi);
      expect(r.remarques).toEqual([]);
      const [e] = r.processus[0]!.etapes;
      if (e?.type === 'course') expect(e.chemins.map((c) => [c.nature, c.libelle])).toEqual([['condition', 'le stock remonte'], ['echeance', '8 jours']]);
      else expect(e).toMatchObject({ type: 'attente', nature: 'condition', libelle: STOCK });
    }
  });

  it('un événement conditionnel sans nom garde la condition écrite dans sa définition', () => {
    const xml = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="P" name="Stock">
      <startEvent id="d"/><sequenceFlow id="f1" sourceRef="d" targetRef="i"/>
      <intermediateCatchEvent id="i"><conditionalEventDefinition><condition>stock &lt; 10</condition></conditionalEventDefinition></intermediateCatchEvent>
      <sequenceFlow id="f2" sourceRef="i" targetRef="f"/><endEvent id="f" name="Fait"/></process></definitions>`;
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.processus[0]!.etapes[0] as Attente).toMatchObject({ nature: 'condition', libelle: 'stock < 10' });
  });

  it('s’écrit dans la procédure, seule et au premier arrivé', () => {
    const a = exemple();
    const b = course();
    const ecrire = (p: typeof a.p, langue: Langue): string => plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id, langue));
    expect(ecrire(a.p, 'fr')).toContain(STOCK);
    expect(ecrire(b.p, 'fr')).toContain('Si « le stock remonte » devient vrai en premier :');
    expect(ecrire(b.p, 'fr')).toContain('Si « 8 jours » arrive en premier :');
    expect(ecrire(b.p, 'en')).toContain('If “le stock remonte” becomes true first:');
  });

  it('le coach demande si ce n’est pas plutôt une date, ou une réponse ; il se tait sinon', () => {
    const dit = (texte: string, langue: Langue = 'fr') =>
      conseils((gen) => [creerAttente(gen, 'A', texte, 'condition')], langue).filter((c) => c.regle === 'condition-autrement-dite').map((c) => c.objet);
    expect(dit('8 jours')).toEqual(['date']);
    expect(dit('le client confirme')).toEqual(['reponse']);
    expect(dit('the customer replies', 'en')).toEqual(['reponse']);
    for (const t of [STOCK, 'la température dépasse 30 °C', 'le dossier est complet', '']) expect(dit(t), t).toEqual([]);
    expect(dit('stock drops below 10', 'en')).toEqual([]);
  });

  it('le coach la compte parmi les attentes : sans objet, suivie d’un délai, ou seule en course', () => {
    const regles = (f: Parameters<typeof conseils>[0]) => conseils(f).map((c) => c.regle);
    expect(regles((gen) => [creerAttente(gen, 'A', '', 'condition')])).toContain('attente-sans-objet');
    expect(regles((gen) => [creerAttente(gen, 'A', STOCK, 'condition'), creerAttente(gen, 'A', '8 jours', 'echeance')])).toContain('attentes-qui-se-suivent');
    expect(regles((gen) => [creerAttente(gen, 'A', STOCK, 'condition'), creerAttente(gen, 'A', 'Accord', 'message')])).not.toContain('attentes-qui-se-suivent');
    expect(regles((gen) => [{ ...creerCourse(gen, 'A'), chemins: [creerCheminDeCourse(gen, 'condition', 'x'), creerCheminDeCourse(gen, 'message', 'y')] }])).toContain('course-sans-delai');
  });

  it.each([
    ['on attend que le stock passe sous 10', 'condition', 'fr'],
    ['dès que la température dépasse 30', 'condition', 'fr'],
    ['we wait until stock drops below 10', 'condition', 'en'],
    ['on attend la réponse du client', 'message', 'fr'],
    ['on attend la fin du mois', 'echeance', 'fr'],
  ] as const)('« %s » → %s', (texte, mot, langue) => expect(chercherUnGeste(texte, langue)[0]).toMatchObject({ sorte: 'etape', mot }));

  it('« vérifier le stock » reste un travail : le mot seul ne suffit pas', () => {
    expect(chercherUnGeste('on vérifie le stock').some((p) => p.sorte === 'etape' && p.mot === 'condition')).toBe(false);
  });
});
