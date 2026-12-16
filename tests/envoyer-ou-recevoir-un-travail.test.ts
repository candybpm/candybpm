/**
 * « Un travail d'envoi », « un travail de réception » : les tâches d'envoi et de réception de BPMN. Elles se disent du
 * message qu'on envoie ou qu'on attend, et portent tout ce que porte une activité, avec celui à qui l'on écrit.
 */
import { describe, expect, it } from 'vitest';
import {
  changerDeGeste,
  changerDeMot,
  creerActivite,
  creerAttente,
  creerDocument,
  creerEnvoi,
  creerImprevu,
  creerParGeste,
  gesteDe,
  lireFichier,
  motDe,
  partenaires,
  peutSeDire,
  reformulerEtape,
  versFichier,
  type Activite,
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
  legende,
  libellesDuSchema,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  segmentDansBoite,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');

const SENS = [
  { executant: 'envoi', mot: 'envoyer', instant: 'envoi', geste: 'prevenir', libelle: 'Envoyer le recommandé', symbole: 'Tâche d’envoi', balise: 'sendTask' },
  { executant: 'reception', mot: 'recevoir', instant: 'message', geste: 'attendre', libelle: 'Réceptionner le colis', symbole: 'Tâche de réception', balise: 'receiveTask' },
] as const;

const exemple = (sens: (typeof SENS)[number], changer: (a: Activite) => Activite = (a) => a) => {
  const gen = compteur();
  const etape = changer({ ...creerActivite(gen, 'Magasin', sens.libelle, sens.executant), partenaire: 'Transporteur' });
  const p = processusAvec(gen, [etape], { nom: 'Expédier' });
  return { gen, etape, p, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};

const dire = (etape: Etape, mot: Mot): Etape | null => {
  const gen = compteur();
  const p = processusAvec(gen, [etape]);
  const r = changerDeMot(p, etape.id, mot, gen, '');
  return r.ok ? r.valeur.etapes[0]! : null;
};

describe.each(SENS)('« $mot », un vrai travail', (sens) => {
  it('se dit du message, et y revient sans rien perdre', () => {
    const gen = compteur();
    const instant: Etape = { ...(sens.executant === 'envoi' ? creerEnvoi(gen, 'Magasin', 'Colis') : creerAttente(gen, 'Magasin', 'Colis', 'message')), partenaire: 'Transporteur', notes: [{ id: 'n', texte: 'Avant midi' }] };
    const travail = dire(instant, sens.mot)!;
    expect(travail).toEqual({ id: instant.id, type: 'activite', executant: sens.executant, libelle: 'Colis', acteur: 'Magasin', partenaire: 'Transporteur', notes: instant.notes });
    expect([motDe(travail), gesteDe(travail)]).toEqual([sens.mot, sens.geste]);
    expect(dire(travail, sens.instant)).toEqual(instant);
  });

  it('ne redevient pas un instant s’il porte ce que seul un travail peut porter', () => {
    const gen = compteur();
    const { etape } = exemple(sens);
    for (const plus of [{ imprevus: [creerImprevu(gen, 'delai', '2 jours')] }, { documents: [creerDocument(gen, 'lu', 'Bon')] }, { repetition: { quoi: 'colis', mode: 'a-la-suite' as const } }])
      expect(peutSeDire({ ...etape, ...plus }, sens.instant)).toBe(false);
    expect(peutSeDire(etape, sens.instant)).toBe(true);
    expect(peutSeDire(etape, 'personne')).toBe(false);
  });

  it('se relit depuis un fichier, partenaire compris', () => {
    const { p, atelier } = exemple(sens);
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(relu.ok && relu.fichier.processus.etapes).toEqual(p.etapes);
    expect(partenaires(p)).toEqual(['Transporteur']);
  });

  it('se dessine, se lit, et se relie à la piscine de celui du dehors', () => {
    const { etape, g } = exemple(sens);
    const n = g.noeuds.find((x) => x.id === etape.id)!;
    expect(n).toMatchObject({ partenaire: 'Transporteur', acteur: 'Magasin' });
    expect(lire(n, g).symbole).toBe(sens.symbole);
    expect(plat(lire(n, g).ici)).toContain(`« ${sens.libelle} »`);
    expect(lire(n, g, null, 'en').symbole).toBe(sens.executant === 'envoi' ? 'Send task' : 'Receive task');
    expect(legende(g).map((e) => e.cle)).toEqual(expect.arrayContaining([n.genre, 'piscine', 'flux-de-message']));
    expect(disposer(g).flux).toMatchObject([{ noeud: etape.id, emis: sens.executant === 'envoi' }]);
  });

  it('se joue pas à pas et s’écrit dans la procédure', () => {
    const { p, g, atelier } = exemple(sens);
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    const nature = sens.executant === 'envoi' ? 'travail d’envoi' : 'travail de réception';
    expect(plat(intitulerLePas(g, pas))).toBe(`Magasin, ${nature} : « ${sens.libelle} »`);
    expect(intitulerLePas(g, pas, 'en')).toMatch(/^Magasin, (sending|receiving) work: /);
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toContain(`Magasin a fini ce ${nature}`);
    expect(raconterLePas(g, pas, franchir(m, pas), 'en')).toMatch(/^Magasin finished this (sending|receiving) work/);
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain(`**Magasin** (${nature}) : ${sens.libelle} (${sens.executant === 'envoi' ? 'à' : 'de la part de'} : Transporteur, hors du processus)`);
    expect(exporterEnProcedure(atelier, p.id, 'en')).toMatch(/\((sending|receiving) work\)/);
  });

  it('part en BPMN et en revient, avec ses imprévus, ses documents et son partenaire', () => {
    const gen = compteur();
    const { p, atelier } = exemple(sens, (a) => ({ ...a, imprevus: [creerImprevu(gen, 'delai', '2 jours')], documents: [creerDocument(gen, 'lu', 'Bon')] }));
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(new RegExp(`<bpmn:${sens.balise} id="[^"]+" name="${sens.libelle}"`));
    expect(xml).toContain('<bpmn:messageFlow');
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(r.processus[0]!.etapes[0]).toMatchObject({ type: 'activite', executant: sens.executant, libelle: sens.libelle, partenaire: 'Transporteur', imprevus: [{ nature: 'delai', libelle: '2 jours' }], documents: [{ nom: 'Bon', sens: 'lu' }] });
  });

  it('le coach demande avec qui, tant que personne n’est nommé', () => {
    const doute = (changer?: (a: Activite) => Activite) => {
      const { p, g } = exemple(sens, changer);
      return coacher(p, g, 'fr').some((c) => c.regle === 'message-sans-partenaire');
    };
    expect(doute()).toBe(false);
    expect(doute(({ partenaire: _, ...a }) => a)).toBe(true);
  });

  it('son flux contourne les événements de son bord, jusqu’au dernier', () => {
    const natures = ['delai', 'echec', 'relance', 'message', 'condition'] as const;
    for (let combien = 1; combien <= natures.length; combien++) {
      const gen = compteur();
      const { etape, g } = exemple(sens, (a) => ({ ...a, imprevus: natures.slice(0, combien).map((n) => ({ ...creerImprevu(gen, n, 'Transporteur absent'), ...(n === 'message' ? { partenaire: 'Client' } : {}) })) }));
      const d = disposer(g);
      const flux = d.flux.find((f) => f.noeud === etape.id)!;
      const bords = g.noeuds.filter((n) => n.accroche === etape.id).map((n) => d.noeuds.find((x) => x.id === n.id)!);
      expect(bords).toHaveLength(combien);
      for (const b of bords)
        flux.points.slice(1).forEach(([x2, y2], i) => {
          const [x1, y1] = flux.points[i]!;
          const touche = Math.max(x1, x2) > b.x - b.demiLargeur && Math.min(x1, x2) < b.x + b.demiLargeur && Math.max(y1, y2) > b.y - b.demiHauteur && Math.min(y1, y2) < b.y + b.demiHauteur;
          expect(touche, `${combien} événements, ${b.id}`).toBe(false);
        });
      // Jusqu'à deux, il ne passe pas non plus sur leurs noms, même longs.
      if (combien > 2) continue;
      for (const { de, boite } of libellesDuSchema(g, d).filter((l) => bords.some((b) => b.id === l.de)))
        flux.points.slice(1).forEach((q, i) => expect(segmentDansBoite(flux.points[i]!, q, boite), `${combien} noms, ${de}`).toBe(false));
    }
  });
});

describe('Entre les gestes', () => {
  it('le menu pose directement un travail d’envoi ou de réception', () => {
    const gen = compteur();
    expect(creerParGeste('prevenir', gen, 'A', false, 'envoyer')).toMatchObject({ type: 'activite', executant: 'envoi', acteur: 'A' });
    expect(creerParGeste('attendre', gen, 'A', false, 'recevoir')).toMatchObject({ type: 'activite', executant: 'reception', acteur: 'A' });
  });

  it('un travail chargé qui devient un message reste un travail : rien ne se perd', () => {
    const gen = compteur();
    const avant: Activite = { ...creerActivite(gen, 'A', 'Envoyer le devis'), documents: [creerDocument(gen, 'lu', 'Devis')], imprevus: [creerImprevu(gen, 'delai', '2 jours')], repetition: { quoi: 'client', mode: 'a-la-suite' } };
    const r = changerDeGeste(processusAvec(gen, [avant]), avant.id, creerParGeste('prevenir', gen, 'A', false));
    expect(r.ok && r.valeur.pertes).toEqual([]);
    expect(r.ok && r.valeur.processus.etapes[0]).toEqual({ ...avant, executant: 'envoi' });
  });

  it('un travail nu devient un simple message ; un travail d’envoi redevient un travail ordinaire en perdant, dit, celui à qui l’on écrit', () => {
    const gen = compteur();
    const nu = creerActivite(gen, 'A', 'Prévenir le client');
    const r = changerDeGeste(processusAvec(gen, [nu]), nu.id, creerParGeste('prevenir', gen, 'A', false));
    expect(r.ok && r.valeur.processus.etapes[0]).toMatchObject({ type: 'envoi', libelle: 'Prévenir le client' });

    const { etape, p } = exemple(SENS[0], (a) => ({ ...a, documents: [creerDocument(gen, 'lu', 'Bon')] }));
    const retour = changerDeGeste(p, etape.id, creerParGeste('faire', gen, 'A', false));
    expect(retour.ok && retour.valeur.pertes).toEqual([{ quoi: 'partenaire', texte: 'Transporteur' }]);
    expect(retour.ok && retour.valeur.processus.etapes[0]).toMatchObject({ executant: 'personne', documents: [{ nom: 'Bon' }] });
    expect(retour.ok && 'partenaire' in retour.valeur.processus.etapes[0]!).toBe(false);
  });

  it('une activité ordinaire n’a pas de partenaire : ni par la reformulation, ni par un fichier', () => {
    const { etape, p, atelier } = exemple(SENS[0]);
    const r = reformulerEtape(p, etape.id, { executant: 'personne' });
    expect(r.ok && 'partenaire' in r.valeur.etapes[0]!).toBe(false);
    const vide = reformulerEtape(p, etape.id, { partenaire: '' });
    expect(vide.ok && 'partenaire' in vide.valeur.etapes[0]!).toBe(false);
    const fichier = JSON.parse(JSON.stringify(versFichier(atelier, p.id)));
    fichier.processus.etapes[0].executant = 'personne';
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it.each([
    ['expédier le dossier en recommandé', 'envoyer', 'fr'],
    ['réceptionner la marchandise', 'recevoir', 'fr'],
    ['dispatch the parcel by registered mail', 'envoyer', 'en'],
    ['take delivery of the goods', 'recevoir', 'en'],
    ['envoyer un mail au client', 'envoi', 'fr'],
    ['attendre la réponse du client', 'message', 'fr'],
  ] as const)('« %s » → %s', (texte, mot, langue) => expect(chercherUnGeste(texte, langue)[0]).toMatchObject({ sorte: 'etape', mot }));
});
