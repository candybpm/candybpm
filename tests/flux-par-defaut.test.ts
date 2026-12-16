/**
 * « Sinon » : le flux par défaut, le chemin suivi quand aucune autre réponse ne convient. Sur le schéma, un petit trait
 * en travers de la flèche. Il vaut pour la décision et pour « selon le cas », où il n'est suivi que seul.
 * Récit, fichier, graphe, schéma, lecture, pas à pas, jetons, coach, procédure et BPMN, à l'aller comme au retour.
 */
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerCheminDeDecision,
  creerCheminInclusif,
  creerDecision,
  creerInclusive,
  lireFichier,
  reformulerChemin,
  retirerChemin,
  versFichier,
  type Decision,
  type Etape,
  type Id,
  type Inclusive,
  type Processus,
} from '@atelier/domaine';
import {
  choixInclusifs,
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
  type ArcTrace,
  type GrapheDeFlux,
  type Point,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/** Une demande d'achat : deux montants prévus, et tout le reste au directeur. */
const decision = (mot = ''): { p: Processus; d: Decision; defaut: Id } => {
  const gen = compteur();
  const d: Decision = {
    ...creerDecision(gen, 'Acheteur', 'Quel type d’achat ?'),
    chemins: [
      creerCheminDeDecision(gen, 'Fournitures', [creerActivite(gen, 'Acheteur', 'Commander au catalogue')]),
      creerCheminDeDecision(gen, 'Matériel', [creerActivite(gen, 'Acheteur', 'Demander trois devis')]),
      { ...creerCheminDeDecision(gen, mot, [creerActivite(gen, 'Directeur', 'Examiner la demande')]), parDefaut: true },
    ],
  };
  return { p: processusAvec(gen, [creerActivite(gen, 'Acheteur', 'Lire la demande'), d, creerActivite(gen, 'Acheteur', 'Répondre au demandeur')]), d, defaut: d.chemins[2]!.id };
};

const selonLeCas = (): { p: Processus; inc: Inclusive } => {
  const gen = compteur();
  const inc: Inclusive = {
    ...creerInclusive(gen, 'Chargé RH', 'Que demande le poste ?'),
    chemins: [
      creerCheminInclusif(gen, 'Travail sur site', [creerActivite(gen, 'Services généraux', 'Commander le badge')]),
      creerCheminInclusif(gen, 'Déplacements', [creerActivite(gen, 'Services généraux', 'Attribuer un véhicule')]),
      { ...creerCheminInclusif(gen), parDefaut: true },
    ],
  };
  return { p: processusAvec(gen, [inc, creerActivite(gen, 'Manager', 'Accueillir')]), inc };
};

const regles = (p: Processus) => coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
const cheminsDuPremier = (p: Processus, type: 'decision' | 'inclusive') => (p.etapes.find((e): e is Decision | Inclusive => e.type === type) as Decision | Inclusive).chemins;
const noeud = (g: GrapheDeFlux, id: string) => g.noeuds.find((n) => n.id === id)!;

describe('« Sinon », le flux par défaut', () => {
  it('se désigne sur un seul chemin à la fois, et se retire sans laisser de trace', () => {
    for (const [p, type] of [[decision().p, 'decision'], [selonLeCas().p, 'inclusive']] as const) {
      const avant = cheminsDuPremier(p, type);
      const deplace = reformulerChemin(p, avant[0]!.id, { parDefaut: true });
      expect(deplace.ok && cheminsDuPremier(deplace.valeur, type).map((c) => c.parDefaut)).toEqual([true, undefined, undefined]);
      if (!deplace.ok) continue;
      // Le chemin qui ne l'est plus redevient exactement un chemin comme les autres.
      expect('parDefaut' in cheminsDuPremier(deplace.valeur, type)[2]!).toBe(false);
      const leve = reformulerChemin(deplace.valeur, avant[0]!.id, { parDefaut: false });
      expect(leve.ok && cheminsDuPremier(leve.valeur, type)[0]).toEqual(avant[0]);
      // Lever la marque d'un chemin qui ne la porte pas ne touche pas à celui qui la porte.
      const rien = reformulerChemin(p, avant[0]!.id, { parDefaut: false });
      expect(rien.ok && rien.valeur).toEqual(p);
    }
  });

  it('survit à la reformulation du chemin, et part avec lui', () => {
    const { p, defaut } = decision();
    const dit = reformulerChemin(p, defaut, { reponse: 'Autre achat' });
    expect(dit.ok && cheminsDuPremier(dit.valeur, 'decision')[2]).toMatchObject({ reponse: 'Autre achat', parDefaut: true });
    const sans = retirerChemin(p, defaut);
    expect(sans.ok && cheminsDuPremier(sans.valeur, 'decision').some((c) => c.parDefaut)).toBe(false);
  });

  it('se relit à l’identique dans un fichier ; deux chemins par défaut, ou une marque qui n’est pas « true », y sont refusés', () => {
    for (const p of [decision().p, selonLeCas().p]) {
      const rang = p.etapes.findIndex((e) => e.type === 'decision' || e.type === 'inclusive');
      const fichier = versFichier({ processus: { [p.id]: p } }, p.id);
      const relu = lireFichier(JSON.parse(JSON.stringify(fichier)));
      expect(relu.ok && relu.fichier.processus).toEqual(p);
      const deux = JSON.parse(JSON.stringify(fichier));
      deux.processus.etapes[rang].chemins[0].parDefaut = true;
      expect(lireFichier(deux).ok).toBe(false);
      const faux = JSON.parse(JSON.stringify(fichier));
      faux.processus.etapes[rang].chemins[2].parDefaut = 'oui';
      expect(lireFichier(faux).ok).toBe(false);
    }
  });

  it('marque la flèche qui ouvre le chemin, et elle seule', () => {
    const { p, d, defaut } = decision();
    const marquees = projeterEnGrapheDeFlux(p).arcs.filter((a) => a.parDefaut);
    expect(marquees).toHaveLength(1);
    expect(marquees[0]).toMatchObject({ de: d.id, origine: { cheminId: defaut } });
    // Un chemin vide va droit à la jonction : sa flèche porte la marque, et dit quel chemin elle referme.
    const { p: q, inc } = selonLeCas();
    expect(projeterEnGrapheDeFlux(q).arcs.filter((a) => a.parDefaut)).toMatchObject([{ de: inc.id, vers: `${inc.id}:jonction`, brin: inc.chemins[2]!.id }]);
  });

  it('barre sa flèche là où elle est seule, jamais sur la verticale qu’elle partage avec une autre', () => {
    const milieu = (t: ArcTrace): Point => [(t.barre![0][0] + t.barre![1][0]) / 2, (t.barre![0][1] + t.barre![1][1]) / 2];
    const surLeTrait = ([x, y]: Point, t: ArcTrace): boolean =>
      t.points.slice(1).some((q, i) => {
        const o = t.points[i]!;
        return x >= Math.min(o[0], q[0]) && x <= Math.max(o[0], q[0]) && y >= Math.min(o[1], q[1]) && y <= Math.max(o[1], q[1]);
      });
    const { p, d } = decision();
    for (const rang of [0, 1, 2]) {
      const r = reformulerChemin(p, d.chemins[rang]!.id, { parDefaut: true });
      if (!r.ok) throw new Error('refus');
      const g = projeterEnGrapheDeFlux(r.valeur);
      const traces = disposer(g).arcs;
      const sortants = g.arcs.filter((a) => a.de === d.id).map((a) => traces.find((t) => t.id === a.id)!);
      const barrees = traces.filter((t) => t.barre);
      expect(barrees.map((t) => t.id)).toEqual([sortants[rang]!.id]);
      expect(surLeTrait(milieu(barrees[0]!), barrees[0]!)).toBe(true);
      for (const voisine of sortants.filter((_, i) => i !== rang)) expect(surLeTrait(milieu(barrees[0]!), voisine), `rang ${rang}`).toBe(false);
    }
  });

  it('se lit sur le losange, et a son entrée dans la légende, dans les deux langues', () => {
    const { p, d } = decision();
    const g = projeterEnGrapheDeFlux(p);
    const lu = plat(lire(noeud(g, d.id), g).ici);
    expect(lu).toContain('3 réponses possibles : « Fournitures », « Matériel », tous les autres cas.');
    expect(lu).toContain('Si aucune autre réponse ne convient, on suit le chemin par défaut : sa flèche est barrée d’un petit trait.');
    expect(lire(noeud(g, d.id), g, null, 'en').ici).toContain('If no other answer fits, the flow takes the default path: its arrow has a small slash across it.');
    expect(legende(g).find((e) => e.cle === 'flux-par-defaut')).toMatchObject({ symbole: 'Flux de séquence par défaut', noeuds: [d.id] });
    expect(legende(g, 'en').find((e) => e.cle === 'flux-par-defaut')?.symbole).toBe('Default sequence flow');

    const nomme = projeterEnGrapheDeFlux(decision('Autre achat').p);
    expect(plat(lire(noeud(nomme, d.id), nomme).ici)).toContain('on suit le chemin par défaut, « Autre achat » :');
    const { p: q, inc } = selonLeCas();
    const h = projeterEnGrapheDeFlux(q);
    expect(plat(lire(noeud(h, inc.id), h).ici)).toContain('Si aucune des autres conditions n’est vraie, on suit le chemin par défaut, et lui seul');
    // Sans chemin par défaut, ni la phrase ni l'entrée.
    const sans = reformulerChemin(q, inc.chemins[2]!.id, { parDefaut: false });
    const s = projeterEnGrapheDeFlux(sans.ok ? sans.valeur : q);
    expect(legende(s).some((e) => e.cle === 'flux-par-defaut')).toBe(false);
    expect(lire(noeud(s, inc.id), s).ici).not.toContain('par défaut');
  });

  it('se déroule : « selon le cas » ne le suit que seul, et le récit dit pourquoi', () => {
    expect(choixInclusifs(['a', 'b', 'x'], (c) => c === 'x')).toEqual([['a'], ['b'], ['a', 'b'], ['x']]);
    expect(choixInclusifs(['x'], () => true)).toEqual([['x']]);

    const { p, inc } = selonLeCas();
    const g = projeterEnGrapheDeFlux(p);
    const m = commencer(g);
    const choix = situer(g, m).pas.filter((x) => x.noeudId === inc.id);
    expect(choix.map((x) => x.conditions)).toEqual([['Travail sur site'], ['Déplacements'], ['Travail sur site', 'Déplacements'], ['']]);
    const defaut = choix.at(-1)!;
    expect(choix.filter((x) => x.parDefaut)).toEqual([defaut]);
    expect(plat(intitulerLePas(g, defaut))).toBe('Suivre le chemin par défaut : aucune condition n’est vraie');
    const apres = franchir(m, defaut);
    expect(plat(raconterLePas(g, defaut, apres))).toContain('sans lui, le processus resterait bloqué ici');
    expect(raconterLePas(g, defaut, apres, 'en')).toContain('no condition holds');
    // La jonction n'attend que lui.
    expect(situer(g, apres).pas.map((x) => x.noeudId)).toEqual([`${inc.id}:jonction`]);
    expect(jouerLesJetons(g)).toMatchObject({ sain: true, complet: true });
  });

  it('se déroule dans une décision, avec ou sans mot à lui', () => {
    for (const [mot, titre, titreEn] of [
      ['', 'Suivre le chemin par défaut : aucune autre réponse ne convient', 'Follow the default path: no other answer fits'],
      ['Autre achat', 'Répondre « Autre achat », le chemin par défaut', 'Answer “Autre achat”, the default path'],
    ] as const) {
      const { p, d } = decision(mot);
      const g = projeterEnGrapheDeFlux(p);
      const m = franchir(commencer(g), situer(g, commencer(g)).pas[0]!);
      const pas = situer(g, m).pas.filter((x) => x.noeudId === d.id);
      expect(pas.map((x) => x.parDefaut)).toEqual([undefined, undefined, true]);
      expect(plat(intitulerLePas(g, pas[2]!))).toBe(titre);
      expect(intitulerLePas(g, pas[2]!, 'en')).toBe(titreEn);
      expect(plat(raconterLePas(g, pas[2]!, franchir(m, pas[2]!)))).toContain('aucune des autres réponses ne convient');
      expect(raconterLePas(g, pas[2]!, franchir(m, pas[2]!), 'en')).toContain('none of the other answers fits');
      expect(jouerLesJetons(g)).toMatchObject({ sain: true });
    }
  });

  it('se conseille sans jamais se poser tout seul : « Autre » fait poser la question, pas la réponse', () => {
    // Par défaut, un chemin se passe de mot, et même d'étape.
    for (const p of [decision().p, selonLeCas().p])
      expect(regles(p).filter((r) => ['decision-reponse-absente', 'decision-reponses-identiques', 'inclusive-condition-absente', 'inclusive-chemin-vide', 'inclusive-sans-defaut', 'defaut-a-marquer'].includes(r))).toEqual([]);

    const avec = (etape: (gen: ReturnType<typeof compteur>) => Etape): Processus => {
      const gen = compteur();
      return processusAvec(gen, [etape(gen)]);
    };
    const enDeux = (mot: string) => avec((gen) => ({ ...creerDecision(gen, 'A', 'Lequel ?'), chemins: [creerCheminDeDecision(gen, 'Papier'), creerCheminDeDecision(gen, mot)] }));
    for (const mot of ['Sinon', 'Autre', 'autres', 'Dans tous les autres cas', 'Les autres cas']) {
      const p = enDeux(mot);
      const conseil = coacher(p, projeterEnGrapheDeFlux(p)).find((c) => c.regle === 'defaut-a-marquer');
      expect(conseil, mot).toMatchObject({ niveau: 'repere', cible: { etapeId: p.etapes[0]!.id } });
      expect(conseil?.titre).toContain(mot);
      expect(projeterEnGrapheDeFlux(p).arcs.some((a) => a.parDefaut)).toBe(false);
    }
    // Un mot qui nomme un cas précis n'est pas un « sinon ».
    for (const mot of ['Non', 'Autre fournisseur', 'Autrement dit urgent']) expect(regles(enDeux(mot)), mot).not.toContain('defaut-a-marquer');

    // Selon le cas : la question « et si rien n'est vrai ? », une seule fois, et pas en plus de la précédente.
    const cas = (mot: string) =>
      avec((gen) => ({ ...creerInclusive(gen, 'A', 'Quoi ?'), chemins: [creerCheminInclusif(gen, 'X', [creerActivite(gen, 'A', 'Faire')]), creerCheminInclusif(gen, mot, [creerActivite(gen, 'A', 'Classer')])] }));
    expect(regles(cas('Y')).filter((r) => r === 'inclusive-sans-defaut' || r === 'defaut-a-marquer')).toEqual(['inclusive-sans-defaut']);
    expect(regles(cas('Sinon')).filter((r) => r === 'inclusive-sans-defaut' || r === 'defaut-a-marquer')).toEqual(['defaut-a-marquer']);
  });

  it('s’écrit dans la procédure', () => {
    const ecrire = (p: Processus, langue: 'fr' | 'en' = 'fr') => plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id, langue));
    expect(ecrire(decision().p)).toContain('- Dans tous les autres cas :');
    expect(ecrire(decision('Autre achat').p)).toContain('- Dans tous les autres cas (« Autre achat ») :');
    expect(ecrire(selonLeCas().p)).toContain('- Dans tous les autres cas :');
    expect(ecrire(decision().p, 'en')).toContain('- In all other cases:');
  });

  it('s’exporte en BPMN sur la passerelle, et se relit à sa place', async () => {
    for (const [p, balise, type] of [[decision('Autre achat').p, 'exclusiveGateway', 'decision'], [selonLeCas().p, 'inclusiveGateway', 'inclusive']] as const) {
      const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
      const passerelle = xml.match(new RegExp(`<bpmn:${balise} [^>]*gatewayDirection="Diverging"[^>]*>`))?.[0] ?? '';
      const vise = passerelle.match(/ default="([^"]+)"/)?.[1];
      expect(vise).toBeDefined();
      expect(xml).toMatch(new RegExp(`<bpmn:sequenceFlow id="${vise}" [^>]*sourceRef="${passerelle.match(/id="([^"]+)"/)![1]}"`));
      expect((await new BpmnModdle().fromXML(xml)).warnings).toEqual([]);
      const relu = importerBpmn(xml, compteur());
      if (!relu.ok) throw new Error('refus');
      expect(relu.remarques).toEqual([]);
      expect(cheminsDuPremier(relu.processus[0]!, type).map((c) => c.parDefaut)).toEqual([undefined, undefined, true]);
    }
  });

  it('dit, à l’import, le flux par défaut que le récit ne sait pas garder : il ne se perd pas en silence', () => {
    const fichier = (dedans: string) => `<definitions><process id="P" name="Essai"><startEvent id="d"/><endEvent id="f"/>${dedans}</process></definitions>`;
    const remarques = (dedans: string) => {
      const r = importerBpmn(fichier(dedans), compteur());
      return r.ok ? r.remarques.filter((x) => x.code === 'ignore' && x.element === 'default') : null;
    };
    // Sur le contrôle d'une boucle : une reprise a deux réponses, et pas de « sinon ».
    expect(
      remarques(
        '<exclusiveGateway id="e"/><task id="t" name="Relire"/><exclusiveGateway id="c" name="Bon ?" default="f4"/>' +
          '<sequenceFlow id="f1" sourceRef="d" targetRef="e"/><sequenceFlow id="f2" sourceRef="e" targetRef="t"/><sequenceFlow id="f3" sourceRef="t" targetRef="c"/>' +
          '<sequenceFlow id="f4" name="Non" sourceRef="c" targetRef="e"/><sequenceFlow id="f5" name="Oui" sourceRef="c" targetRef="f"/>',
      ),
    ).toMatchObject([{ nom: 'Bon ?' }]);
    // Sur une tâche dont plusieurs flèches sortent : elles sont lues « en même temps ».
    expect(
      remarques(
        '<task id="t" name="Trier" default="f3"/><task id="a" name="A"/><task id="b" name="B"/><parallelGateway id="j"/>' +
          '<sequenceFlow id="f1" sourceRef="d" targetRef="t"/><sequenceFlow id="f2" sourceRef="t" targetRef="a"/><sequenceFlow id="f3" sourceRef="t" targetRef="b"/>' +
          '<sequenceFlow id="f4" sourceRef="a" targetRef="j"/><sequenceFlow id="f5" sourceRef="b" targetRef="j"/><sequenceFlow id="f6" sourceRef="j" targetRef="f"/>',
      ),
    ).toMatchObject([{ nom: 'Trier' }]);
    // Une passerelle qui nomme une flèche qui n'est pas la sienne.
    expect(
      remarques(
        '<exclusiveGateway id="q" name="Oui ?" default="inconnue"/><endEvent id="g" name="Refusé"/>' +
          '<sequenceFlow id="f1" sourceRef="d" targetRef="q"/><sequenceFlow id="f2" name="Oui" sourceRef="q" targetRef="f"/><sequenceFlow id="f3" name="Non" sourceRef="q" targetRef="g"/>',
      ),
    ).toMatchObject([{ nom: 'Oui ?' }]);
  });
});
