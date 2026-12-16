/**
 * « À tout moment, si… » : un événement qui peut arriver n'importe quand pendant le processus, qui arrête tout ou se
 * traite à côté, de bout en bout. Sur le schéma, c'est le sous-processus d'événement de la notation : un cadre en
 * pointillés, qu'aucune flèche ne relie au reste.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  acteurs,
  ajouterATOutMoment,
  ajouterImprevu,
  ajouterProcessus,
  atelierVide,
  changerDeGeste,
  changerDeMot,
  creerActivite,
  creerATOutMoment,
  creerCheminDeDecision,
  creerDecision,
  creerEscalade,
  creerImprevu,
  creerSousProcessus,
  deplacerEtape,
  insererEtape,
  lireFichier,
  partenaires,
  reformulerEtape,
  renommer,
  retirerEtape,
  verifierBonneFormation,
  versFichier,
  type ATOutMoment,
  type EvenementATOutMoment,
  type Processus,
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
  libellesDuSchema,
  lire,
  planche,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
  type Marquage,
} from '@atelier/projections';
import { recitsAToutMoment } from './appui/hasard';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');
const reussi = <T>(r: { ok: true; valeur: T } | { ok: false }): T => {
  if (!r.ok) throw new Error('refus inattendu');
  return r.valeur;
};

/** Une commande en deux temps, et le client qui peut l'annuler, ou tel autre événement. */
const commande = (evenement: EvenementATOutMoment = { nature: 'message', partenaire: 'Client' }, libelle = 'le client annule') => {
  const gen = compteur();
  const preparer = creerActivite(gen, 'Magasinier', 'Préparer la commande');
  const expedier = creerActivite(gen, 'Magasinier', 'Expédier');
  const moment = creerATOutMoment(gen, 'Vendeur', libelle, evenement, [creerActivite(gen, 'Vendeur', 'Rembourser')]);
  const p = reussi(ajouterATOutMoment(processusAvec(gen, [preparer, expedier]), moment));
  return { gen, p, moment, preparer, expedier, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};
const A_COTE: EvenementATOutMoment = { nature: 'message', sansInterrompre: true, partenaire: 'Client' };
const CAS: readonly [string, EvenementATOutMoment][] = [
  ['un message qui arrête tout', { nature: 'message', partenaire: 'Client' }],
  ['un message traité à côté', A_COTE],
  ['un délai qui arrête tout', { nature: 'echeance' }],
  ['un délai traité à côté', { nature: 'echeance', sansInterrompre: true }],
  ['une condition qui arrête tout', { nature: 'condition' }],
  ['une condition traitée à côté', { nature: 'condition', sansInterrompre: true }],
];

describe('à tout moment : le récit', () => {
  it('s’ajoute hors de la suite, se reformule, se déplace et se retire sans laisser de trace', () => {
    const { gen, p, moment } = commande();
    expect(p.etapes).toHaveLength(2);
    expect(acteurs(p)).toEqual(['Magasinier', 'Vendeur']);
    expect(partenaires(p)).toContain('Client');
    expect(verifierBonneFormation(p)).toEqual([]);
    expect(ajouterATOutMoment(p, moment).ok).toBe(false);

    const lu = (q: Processus): ATOutMoment => q.aToutMoment![0]!;
    const aCote = reussi(reformulerEtape(p, moment.id, { sansInterrompre: true, libelle: 'le client appelle', acteur: 'Accueil' }));
    expect(lu(aCote)).toMatchObject({ libelle: 'le client appelle', acteur: 'Accueil', evenement: { nature: 'message', sansInterrompre: true, partenaire: 'Client' } });
    // Une date ne vient de personne : l'expéditeur du message s'en va, l'effet reste.
    expect(lu(reussi(reformulerEtape(aCote, moment.id, { nature: 'echeance' }))).evenement).toEqual({ nature: 'echeance', sansInterrompre: true });
    expect(lu(reussi(reformulerEtape(aCote, moment.id, { sansInterrompre: false }))).evenement).toEqual({ nature: 'message', partenaire: 'Client' });
    expect(lu(reussi(reformulerEtape(aCote, moment.id, { partenaire: ' ' }))).evenement).toEqual({ nature: 'message', sansInterrompre: true });

    const autre = creerATOutMoment(gen, 'Vendeur', '60 jours depuis la demande', { nature: 'echeance' });
    const deux = reussi(ajouterATOutMoment(p, autre));
    expect(reussi(deplacerEtape(deux, autre.id, -1)).aToutMoment!.map((m) => m.id)).toEqual([autre.id, moment.id]);
    expect(reussi(insererEtape(deux, autre.chemins[0]!.id, 0, creerActivite(gen, 'Vendeur', 'Clore'))).aToutMoment![1]!.chemins[0]!.etapes).toHaveLength(1);
    const un = reussi(retirerEtape(deux, moment.id));
    expect(un.aToutMoment).toHaveLength(1);
    expect(reussi(retirerEtape(un, autre.id))).not.toHaveProperty('aToutMoment');
  });

  it('n’est ni un geste qu’on change, ni un travail à bord d’imprévus', () => {
    const { gen, p, moment } = commande();
    expect(changerDeGeste(p, moment.id, creerActivite(gen)).ok).toBe(false);
    expect(changerDeMot(p, moment.id, 'ailleurs', gen, '').ok).toBe(false);
    expect(ajouterImprevu(p, moment.id, creerImprevu(gen, 'delai')).ok).toBe(false);
  });

  it('une escalade, un échec ou une fin du processus n’y ont pas leur place', () => {
    const gen = compteur();
    const codes = (etapes: Parameters<typeof creerATOutMoment>[4]) =>
      verifierBonneFormation({ ...processusAvec(gen, [creerActivite(gen, 'A', 'Faire')]), aToutMoment: [creerATOutMoment(gen, 'A', 'on annule', { nature: 'message' }, etapes)] }).map((c) => c.code);
    const decision = (fin: { libelle: string; echec?: true }) => [{ ...creerDecision(gen, 'A', 'Payée ?'), chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [], fin)] }];
    expect(codes([creerEscalade(gen, 'A', 'Alerter')])).toEqual(['escalade-hors-sous-processus']);
    expect(codes(decision({ libelle: 'Refus', echec: true }))).toEqual(['echec-hors-sous-processus']);
    expect(codes(decision({ libelle: 'Refus' }))).toEqual(['fin-dans-sous-processus']);
  });

  it('un renommage y passe aussi', () => {
    const { p, atelier } = commande();
    const r = reussi(renommer(reussi(renommer(atelier, 'Vendeur', 'Conseiller', [{ processusId: p.id, role: 'acteur' }])), 'Client', 'Abonné', [{ processusId: p.id, role: 'partenaire' }]));
    expect(r.processus[p.id]!.aToutMoment).toMatchObject([{ acteur: 'Conseiller', evenement: { partenaire: 'Abonné' }, chemins: [{ etapes: [{ acteur: 'Conseiller' }] }] }]);
  });
});

describe('à tout moment : le fichier', () => {
  it.each(CAS)('%s : s’enregistre et se rouvre tel quel', (_, evenement) => {
    const { p, atelier } = commande(evenement);
    const relu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(relu.ok && relu.fichier.processus).toEqual(p);
  });

  it('un fichier mal formé est refusé', () => {
    const { p, atelier, moment } = commande();
    const avec = (aToutMoment: unknown, etapes: readonly unknown[] = p.etapes) => {
      const fichier = JSON.parse(JSON.stringify(versFichier(atelier, p.id))) as { processus: Record<string, unknown> };
      fichier.processus = JSON.parse(JSON.stringify({ ...fichier.processus, etapes, aToutMoment })) as Record<string, unknown>;
      return lireFichier(fichier).ok;
    };
    expect(avec([moment])).toBe(true);
    expect(avec([])).toBe(false);
    expect(avec('non')).toBe(false);
    expect(avec([{ ...moment, evenement: undefined }])).toBe(false);
    expect(avec([{ ...moment, evenement: { nature: 'signal' } }])).toBe(false);
    expect(avec([{ ...moment, evenement: { nature: 'message', sansInterrompre: false } }])).toBe(false);
    expect(avec([{ ...moment, evenement: { nature: 'echeance', partenaire: 'Client' } }])).toBe(false);
    expect(avec([{ ...moment, replie: true }])).toBe(false);
    expect(avec([{ ...moment, repetition: { quoi: 'x', mode: 'a-la-suite' } }])).toBe(false);
    expect(avec([p.etapes[0]])).toBe(false);
    // Dans la suite des étapes, un sous-processus n'attend pas d'événement.
    expect(avec(undefined, [moment])).toBe(false);
  });
});

describe('à tout moment : le schéma', () => {
  it('le cadre est à part : aucune flèche n’y entre ni n’en sort, et il ne recouvre rien', () => {
    const { g, moment } = commande();
    const dedans = new Set(g.noeuds.filter((n) => n.dans === moment.id).map((n) => n.id));
    expect(dedans.size).toBe(3);
    expect(g.arcs.every((a) => dedans.has(a.de) === dedans.has(a.vers))).toBe(true);
    const d = disposer(g);
    const cadre = d.cadres.find((c) => c.id === moment.id)!;
    for (const n of d.noeuds)
      expect(n.x > cadre.x && n.x < cadre.x + cadre.largeur && n.y > cadre.y && n.y < cadre.y + cadre.hauteur, n.id).toBe(dedans.has(n.id));
// Le titre du cadre compte parmi les textes que rien ne doit barrer.
    expect(libellesDuSchema(g, d).some((l) => l.de === moment.id || l.de === `cadre-${moment.id}` || l.boite.haut < cadre.y + 24 && l.boite.gauche >= cadre.x)).toBe(true);
  });

  it('sans rien de prévu, le cadre montre encore son début et sa fin', () => {
    const gen = compteur();
    const p = { ...processusAvec(gen, [creerActivite(gen, 'A', 'Faire')]), aToutMoment: [creerATOutMoment(gen)] };
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.filter((n) => n.dans === p.aToutMoment[0]!.id).map((n) => n.genre)).toEqual(['moment-message', 'fin']);
    expect(jouerLesJetons(g, 1000).defauts).toEqual([]);
    expect(acteurs(p)).toEqual(['A']);
  });

  it.each(CAS)('%s : le panneau et la légende le disent dans les deux langues', (_, evenement) => {
    const { g } = commande(evenement);
    const debut = g.noeuds.find((n) => n.genre.startsWith('moment-'))!;
    expect(debut.genre).toBe(`moment-${evenement.nature}${evenement.sansInterrompre ? '-a-cote' : ''}`);
    const fr = lire(debut, g);
    expect(plat(fr.ici)).toMatch(/^À tout moment du processus.*« le client annule »/);
    expect(plat(fr.ici)).toContain(evenement.sansInterrompre ? 'le processus continue' : 'tout ce qui est en cours s’arrête');
    expect(fr.symbole).toContain(evenement.sansInterrompre ? 'non interruptif' : 'interruptif');
    expect(lire(debut, g, null, 'en').symbole).toMatch(evenement.sansInterrompre ? /^Non-interrupting event sub-process/ : /^Interrupting event sub-process/);
    const etape = g.noeuds.find((n) => n.libelle === 'Rembourser')!;
    expect(plat(lire(etape, g).ici)).toContain('Cette étape ne se fait que si ceci arrive');
    expect(lire(etape, g, null, 'en').ici).toContain('This step is done only if this happens');
    const fin = g.noeuds.find((n) => n.finDuMoment)!;
    expect(fin.finDuMoment).toBe(evenement.sansInterrompre ? 'a-cote' : 'arret');
    expect(lire(fin, g).ici).toContain(evenement.sansInterrompre ? 'n’arrête que ce cadre' : 'le processus finit ici');
    expect(lire(fin, g, null, 'en').ici).toContain(evenement.sansInterrompre ? 'stops only this frame' : 'the process ends here');
    expect(legende(g).map((e) => e.cle)).toContain(debut.genre);
  });

  it('la planche range les six symboles ensemble', () => {
    for (const langue of ['fr', 'en'] as const) expect(planche(langue).find((r) => r.rayon === 'a-tout-moment')!.symboles).toHaveLength(6);
  });
});

describe('à tout moment : le BPMN', () => {
  it.each(CAS)('%s : s’exporte en sous-processus d’événement, et se relit tel quel', (_, evenement) => {
    const { p, atelier } = commande(evenement);
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:subProcess id="[^"]+" name="le client annule" triggeredByEvent="true">/);
    expect(xml.includes('isInterrupting="false"')).toBe(evenement.sansInterrompre === true);
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect(r.processus[0]!.aToutMoment).toMatchObject([{ libelle: 'le client annule', acteur: 'Vendeur', evenement, chemins: [{ etapes: [{ libelle: 'Rembourser' }] }] }]);
    expect(r.processus[0]!.etapes).toHaveLength(2);
  });

  const importe = (change: (xml: string) => string) => {
    const { p, atelier } = commande();
    const xml = exporterEnBpmn(atelier, p.id)!;
    const change_ = change(xml);
    expect(change_).not.toBe(xml);
    const r = importerBpmn(change_, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    return r;
  };

  it('d’un autre outil, le nom du cadre passe en précision quand l’événement a le sien', () => {
    const r = importe((xml) => xml.replace('name="le client annule" triggeredByEvent', 'name="Annulation" triggeredByEvent'));
    const [moment] = r.processus[0]!.aToutMoment!;
    expect(moment!.libelle).toBe('le client annule');
    expect(moment!.notes?.map((n) => n.texte)).toEqual(['Annulation']);
  });

  it('un déclencheur que le récit ne sait pas dire est signalé, pas deviné', () => {
    const r = importe((xml) => xml.replace(/(<bpmn:subProcess[\s\S]*?)<bpmn:messageEventDefinition[^>]*\/>/, '$1<bpmn:signalEventDefinition id="s" />'));
    expect(r.processus[0]).not.toHaveProperty('aToutMoment');
    expect(r.remarques).toContainEqual(expect.objectContaining({ code: 'ignore', element: 'subProcess · triggeredByEvent' }));
  });
});

describe('à tout moment : pas à pas', () => {
  const jouer = (evenement: EvenementATOutMoment, langue: 'fr' | 'en' = 'fr') => {
    const { g } = commande(evenement);
    let m: Marquage = commencer(g);
    const dits: string[] = [];
    const avancer = (choix: (genre: string) => boolean) => {
      const pas = situer(g, m).pas.find((x) => choix(g.noeuds.find((n) => n.id === x.noeudId)!.genre))!;
      dits.push(plat(intitulerLePas(g, pas, langue)));
      const apres = franchir(m, pas);
      dits.push(plat(raconterLePas(g, pas, apres, langue)));
      m = apres;
    };
    const possibles = () => situer(g, m).pas.map((x) => g.noeuds.find((n) => n.id === x.noeudId)!.genre);
    return { avancer, possibles, dits, etat: () => situer(g, m) };
  };
  const moment = (genre: string) => genre.startsWith('moment-');
  const suite = (genre: string) => !moment(genre);

  it('ce qui arrête tout efface les jetons, et le processus finit avec son cadre', () => {
    const j = jouer({ nature: 'message' });
    j.avancer(suite);
    expect(j.possibles()).toEqual(['activite', 'moment-message']);
    j.avancer(moment);
    expect(j.possibles()).toEqual(['activite']);
    j.avancer(suite);
    j.avancer(suite);
    expect(j.etat()).toMatchObject({ termine: true, bloque: false, pas: [] });
    expect(j.dits.join('\n')).toContain('Tout arrêter, car ceci arrive : « le client annule »');
    expect(j.dits.join('\n')).toContain('le jeton en cours s’arrête');
    expect(j.dits.at(-1)).toContain('Le processus est fini');
  });

  it('ce qui se traite à côté laisse le processus aller à son terme, et ne se joue qu’une fois', () => {
    const j = jouer({ nature: 'condition', sansInterrompre: true });
    j.avancer(moment);
    expect(j.possibles()).not.toContain('moment-condition-a-cote');
    expect(j.possibles()).toHaveLength(2);
    for (let i = 0; i < 10 && !j.etat().termine; i++) j.avancer(suite);
    expect(j.etat().termine).toBe(true);
    expect(j.dits.join('\n')).toContain('n’interrompt rien');
  });

  it('se raconte en anglais', () => {
    for (const evenement of [{ nature: 'message' }, A_COTE] as const) {
      const j = jouer(evenement, 'en');
      j.avancer(moment);
      for (let i = 0; i < 10 && !j.etat().termine; i++) j.avancer(suite);
      expect(j.dits.join('\n')).toContain('This happens: “le client annule”');
      expect(j.dits.join('\n')).not.toMatch(/Ceci|processus est/);
    }
  });
});

describe('à tout moment : le coach, la procédure, la recherche', () => {
  const regles = (p: Processus, langue: 'fr' | 'en' = 'fr') => coacher(p, projeterEnGrapheDeFlux(p), langue).map((c) => c.regle);

  it('demande ce qui peut arriver et ce qu’on fait alors, puis se tait', () => {
    const gen = compteur();
    const vide = { ...processusAvec(gen, [creerActivite(gen, 'A', 'Faire')]), aToutMoment: [creerATOutMoment(gen, 'A')] };
    expect(regles(vide)).toEqual(expect.arrayContaining(['moment-sans-objet', 'moment-sans-geste', 'message-sans-partenaire']));
    expect(regles(commande().p).filter((r) => r.startsWith('moment-') || r === 'message-sans-partenaire')).toEqual([]);
  });

  it('une condition qui parle de temps ou de message se dirait mieux autrement, avec les mots de la page', () => {
    for (const [libelle, mot] of [['60 jours ont passé', 'une date, un délai'], ['le client a répondu', 'un message arrive']] as const) {
      const { p, g } = commande({ nature: 'condition' }, libelle);
      const conseil = coacher(p, g).find((c) => c.regle === 'condition-autrement-dite');
      expect(plat(conseil?.exemple), libelle).toContain(mot);
    }
  });

  it.each(CAS)('%s : la procédure le dit après la suite des étapes', (_, evenement) => {
    const { p, atelier } = commande(evenement);
    const texte = plat(exporterEnProcedure(atelier, p.id));
    expect(texte).toContain('## À tout moment');
    expect(texte.indexOf('## À tout moment')).toBeGreaterThan(texte.indexOf('Expédier'));
    expect(texte).toContain('Rembourser');
    expect(texte).toContain(evenement.sansInterrompre ? 'sans rien arrêter' : 'tout s’arrête');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('## At any time');
  });

  it.each([
    ['fr', 'le client peut annuler à tout moment'],
    ['en', 'the customer can cancel at any time'],
  ] as const)('la recherche dit où cela se raconte (%s)', (langue, texte) => {
    expect(chercherUnGeste(texte, langue)[0]).toEqual({ sorte: 'ailleurs', ou: 'moment' });
  });
});

describe('à tout moment : sur des récits tirés au hasard', () => {
  const reglages = { seed: 20261216, numRuns: 100 };

  it('un récit sans constat donne un schéma sain, dont chaque cadre ne contient que les siens, et se relit sans remarque', () => {
    fc.assert(
      fc.property(recitsAToutMoment, (p) => {
        fc.pre(verifierBonneFormation(p).length === 0);
        const g = projeterEnGrapheDeFlux(p);
        const bilan = jouerLesJetons(g, 2000);
        if (bilan.complet) expect(bilan.defauts).toEqual([]);
        const d = disposer(g);
        for (const { id } of p.aToutMoment!) {
          const cadre = d.cadres.find((c) => c.id === id)!;
          for (const n of d.noeuds) {
            const noeud = g.noeuds.find((x) => x.id === n.id)!;
            const membre = (noeud.accroche === undefined ? noeud : g.noeuds.find((x) => x.id === noeud.accroche))?.dans === id;
            const touche = n.x + n.demiLargeur > cadre.x && n.x - n.demiLargeur < cadre.x + cadre.largeur && n.y + n.demiHauteur > cadre.y && n.y - n.demiHauteur < cadre.y + cadre.hauteur;
            expect(touche, `${n.id} / ${id}`).toBe(membre);
          }
        }
        const r = ajouterProcessus(atelierVide(), p);
        fc.pre(r.ok);
        const relu = importerBpmn(exporterEnBpmn(reussi(r), p.id)!, compteur());
        if (!relu.ok) throw new Error(relu.pourquoi);
        expect(relu.remarques).toEqual([]);
        expect(relu.processus[0]!.aToutMoment!.map((m) => m.evenement)).toEqual(p.aToutMoment!.map((m) => m.evenement));
      }),
      reglages,
    );
  }, 180_000);

  it('le sous-processus rangé dans un récit ordinaire n’en prend pas les symboles', () => {
    const gen = compteur();
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [creerSousProcessus(gen, 'A', 'Préparer', [creerActivite(gen, 'A', 'Faire')])]));
    expect(g.noeuds.some((n) => n.genre.startsWith('moment-') || n.finDuMoment)).toBe(false);
  });
});
