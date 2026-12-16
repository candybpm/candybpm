/**
 * « Pour chaque… » : une activité refaite pour chaque élément d'une liste, de bout en bout.
 * Récit, fichier, graphe, schéma, lecture, légende, pas à pas, coach, procédure et BPMN.
 * Sur le schéma, c'est l'activité multi-instance de la notation : trois barres en bas du rectangle.
 */
import { describe, expect, it } from 'vitest';
import { choisirProcessusAppele, creerActivite, creerAppel, creerSousProcessus, lireFichier, reformulerEtape, versFichier, type Activite, type Appel, type SousProcessus } from '@atelier/domaine';
import {
  coacher,
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  importerBpmn,
  intitulerLePas,
  jouerLesJetons,
  legende,
  lire,
  porteLaCle,
  projeterEnGrapheDeFlux,
  raconterLePas,
  franchir,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/ /g, ' ');

const exemple = () => {
  const gen = compteur();
  const verifier: Activite = { ...creerActivite(gen, 'Magasinier', 'Vérifier le stock'), repetition: { quoi: 'ligne de la commande', mode: 'en-meme-temps' } };
  const relancer: Activite = { ...creerActivite(gen, 'Acheteur', 'Relancer le fournisseur'), repetition: { quoi: 'article manquant', mode: 'a-la-suite' } };
  const p = processusAvec(gen, [verifier, relancer, creerActivite(gen, 'Magasinier', 'Expédier')], { nom: 'Préparer une commande' });
  return { gen, p, verifier, relancer };
};

describe('« Pour chaque… », une activité multi-instance', () => {
  it('se pose, change de mode et se retire sans laisser de trace', () => {
    const { p, verifier } = exemple();
    const seule = creerActivite(compteur(), 'Magasinier', 'Vérifier le stock');
    const nue = reformulerEtape(p, verifier.id, { repetition: null });
    expect(nue.ok && 'repetition' in nue.valeur.etapes[0]!).toBe(false);
    const serie = reformulerEtape(p, verifier.id, { repetition: { quoi: 'ligne', mode: 'a-la-suite' } });
    expect(serie.ok && (serie.valeur.etapes[0] as Activite).repetition).toEqual({ quoi: 'ligne', mode: 'a-la-suite' });
    // Reformuler autre chose garde la répétition.
    const renomme = reformulerEtape(p, verifier.id, { libelle: 'Contrôler le stock' });
    expect(renomme.ok && (renomme.valeur.etapes[0] as Activite).repetition).toEqual(verifier.repetition);
    expect('repetition' in seule).toBe(false);
  });

  it('se relit depuis un fichier ; un fichier d’avant se relit à l’identique, un mode inconnu est refusé', () => {
    const { p, verifier } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(verifier);
    expect(relu.ok && 'repetition' in relu.fichier.processus.etapes[2]!).toBe(false);
    fichier.processus.etapes[0].repetition.mode = 'parfois';
    expect(lireFichier(fichier).ok).toBe(false);
    fichier.processus.etapes[0].repetition = { mode: 'a-la-suite' };
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('marque le nœud de l’activité, sans rien changer au flux ni aux jetons', () => {
    const { p, verifier, relancer } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === verifier.id)).toMatchObject({ genre: 'activite', repetition: { mode: 'en-meme-temps' } });
    expect(g.noeuds.find((n) => n.libelle === 'Expédier')?.repetition).toBeUndefined();
    expect(g.arcs).toHaveLength(4);
    expect(jouerLesJetons(g).sain).toBe(true);
    expect(porteLaCle(g.noeuds.find((n) => n.id === relancer.id)!, 'repetition-a-la-suite')).toBe(true);
  });

  it('se lit avec les mots du récit et entre dans la légende, juste après les activités', () => {
    const { p, verifier, relancer } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const n = g.noeuds.find((x) => x.id === verifier.id)!;
    const l = lire(n, g);
    expect(l.symbole).toBe('Activité multi-instance, en parallèle');
    expect(l.forme).toBe('Un rectangle marqué de trois barres verticales');
    expect(plat(l.ici)).toBe('Magasinier fait ce travail : « Vérifier le stock ». Il est refait pour chaque « ligne de la commande », tous en même temps ; on poursuit quand tous sont faits.');
    expect(lire(g.noeuds.find((x) => x.id === relancer.id)!, g, null, 'en').symbole).toBe('Sequential multi-instance task');
    const sansQuoi = { ...n, repetition: { quoi: ' ', mode: 'a-la-suite' as const } };
    expect(plat(lire(sansQuoi, g).ici)).toContain('pour chaque élément (à préciser), l’un après l’autre');
    const entrees = legende(g);
    expect(entrees.map((e) => e.cle)).toEqual(['debut', 'activite', 'repetition-en-meme-temps', 'repetition-a-la-suite', 'fin']);
    expect(entrees.find((e) => e.cle === 'repetition-en-meme-temps')?.noeuds).toEqual([verifier.id]);
    expect(legende(g, 'en').find((e) => e.cle === 'repetition-a-la-suite')?.symbole).toBe('Sequential multi-instance task');
  });

  it('se joue en un seul pas, qui dit sur quoi porte le travail', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    expect(plat(intitulerLePas(g, pas))).toBe('Magasinier, pour chaque « ligne de la commande » : « Vérifier le stock »');
    expect(intitulerLePas(g, pas, 'en')).toBe('Magasinier, for each “ligne de la commande”: “Vérifier le stock”');
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toMatch(/tous en même temps : le jeton n’est reparti qu’une fois le dernier fini\./);
    const m2 = franchir(m, pas);
    const pas2 = situer(g, m2).pas[0]!;
    expect(raconterLePas(g, pas2, franchir(m2, pas2), 'en')).toMatch(/one after the other: the token moved on only after the last one\./);
  });

  it('demande au coach sur quoi porte la répétition', () => {
    const gen = compteur();
    const travail: Activite = { ...creerActivite(gen, 'A', 'Vérifier'), repetition: { quoi: '', mode: 'a-la-suite' } };
    const p = processusAvec(gen, [travail]);
    expect(coacher(p, projeterEnGrapheDeFlux(p)).map((c) => plat(c.titre))).toContain('Pour chaque quoi ?');
    expect(coacher(p, projeterEnGrapheDeFlux(p), 'en').map((c) => c.titre)).toContain('For each what?');
  });

  it('sort en boucle multi-instance dans le BPMN, et se lit sous l’activité dans la procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:task id="[^"]+" name="Vérifier le stock">\s*<bpmn:documentation>Pour chaque : ligne de la commande<\/bpmn:documentation>\s*<bpmn:incoming>[\s\S]*?<bpmn:multiInstanceLoopCharacteristics id="[^"]+_Boucle" isSequential="false" \/>\s*<\/bpmn:task>/);
    expect(xml).toMatch(/name="Relancer le fournisseur">[\s\S]*?isSequential="true"/);
    expect(exporterEnBpmn(atelier, p.id, 'en')).toContain('For each: article manquant');
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('- Pour chaque ligne de la commande, tous en même temps ; on poursuit quand tous sont faits.');
    expect(procedure).toContain('- Pour chaque article manquant, l’un après l’autre ; on poursuit quand tous sont faits.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('- For each ligne de la commande, all at the same time; go on when all are done.');
  });
});

describe('« Pour chaque… » sur un sous-processus : toutes ses étapes sont refaites', () => {
  const effectifs = (mode: 'en-meme-temps' | 'a-la-suite' = 'a-la-suite', replie = false) => {
    const gen = compteur();
    const sp: SousProcessus = {
      ...creerSousProcessus(gen, 'Gestionnaire de paie', 'Calculer l’effectif de l’établissement', [
        creerActivite(gen, '', 'Extraire les effectifs du mois'),
        creerActivite(gen, '', 'Appliquer les règles de décompte'),
      ]),
      ...(replie ? { replie: true as const } : {}),
      repetition: { quoi: 'établissement', mode },
    };
    const p = processusAvec(gen, [sp, creerActivite(gen, 'Gestionnaire de paie', 'Consolider l’effectif de l’entreprise')], { nom: 'Calculer les effectifs moyens mensuels' });
    return { gen, p, sp, g: projeterEnGrapheDeFlux(p) };
  };

  it('se pose, se garde quand on replie ou renomme, se retire sans trace, et se relit d’un fichier', () => {
    const { p, sp } = effectifs();
    const replie = reformulerEtape(p, sp.id, { replie: true });
    expect(replie.ok && replie.valeur.etapes[0]).toMatchObject({ replie: true, repetition: sp.repetition });
    const nu = reformulerEtape(p, sp.id, { repetition: null });
    expect(nu.ok && 'repetition' in nu.valeur.etapes[0]!).toBe(false);
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(sp);
    fichier.processus.etapes[0].repetition.mode = 'parfois';
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('déplié, marque le cadre, qui descend pour loger ses barres ; replié, marque la boîte', () => {
    const { g, sp } = effectifs();
    expect(g.sousProcessus[0]?.repetition).toEqual(sp.repetition);
    expect(g.noeuds.every((n) => n.repetition === undefined)).toBe(true);
    expect(jouerLesJetons(g).sain).toBe(true);
    const d = disposer(g);
    const cadre = d.cadres[0]!;
    const [x, y] = cadre.barres!;
    expect(x).toBeCloseTo(cadre.x + cadre.largeur / 2);
    expect(y + 5).toBeLessThan(cadre.y + cadre.hauteur);
    // Sous les étapes, et dans le couloir.
    for (const n of d.noeuds.filter((n) => Math.abs(n.x - x) < n.demiLargeur + 8 && n.y > cadre.y && n.y < cadre.y + cadre.hauteur)) expect(n.y + n.demiHauteur).toBeLessThan(y - 5);
    const couloir = d.couloirs[0]!;
    expect(cadre.y + cadre.hauteur).toBeLessThanOrEqual(couloir.y + couloir.hauteur);
    const plie = effectifs('en-meme-temps', true).g;
    expect(plie.noeuds.find((n) => n.genre === 'sous-processus')?.repetition?.mode).toBe('en-meme-temps');
  });

  it('se lit sur le cadre, dit à sa fin qu’elle ne vaut que pour un élément, et entre dans la légende', () => {
    const { g, sp } = effectifs();
    const debut = lire(g.noeuds.find((n) => n.id === `${sp.id}:debut`)!, g);
    expect(debut.symbole).toBe('Sous-processus multi-instance, séquentiel');
    expect(plat(debut.ici)).toContain('Tout le sous-processus est refait pour chaque « établissement », l’un après l’autre ; on poursuit après le dernier.');
    const fin = lire(g.noeuds.find((n) => n.id === `${sp.id}:fin`)!, g);
    expect(fin.symbole).toBe('Fin du sous-processus');
    expect(plat(fin.ici)).toContain('Elle n’achève le travail que pour un « établissement »');
    expect(legende(g).find((e) => e.cle === 'cadre-repete-a-la-suite')?.noeuds).toEqual([`${sp.id}:debut`]);
    expect(legende(g).some((e) => e.cle.startsWith('repetition-'))).toBe(false);
    for (const mode of ['en-meme-temps', 'a-la-suite'] as const) {
      const { g: plie, sp: s } = effectifs(mode, true);
      expect(lire(plie.noeuds.find((n) => n.id === s.id)!, plie, null, 'en').ici).toContain('The whole sub-process is done again for each “établissement”');
      expect(legende(plie, 'en').find((e) => e.cle === `cadre-repete-${mode}`)?.noeuds).toEqual([s.id]);
    }
  });

  it('se joue en suivant un seul élément, et le pas à pas le dit en entrant et en sortant', () => {
    for (const langue of ['fr', 'en'] as const)
      for (const mode of ['en-meme-temps', 'a-la-suite'] as const) {
        const { g } = effectifs(mode);
        let m = commencer(g);
        const dits: string[] = [];
        for (let pas = situer(g, m).pas[0]; pas; pas = situer(g, m).pas[0]) {
          const apres = franchir(m, pas);
          dits.push(plat(`${intitulerLePas(g, pas, langue)} | ${raconterLePas(g, pas, apres, langue)}`));
          m = apres;
        }
        if (langue === 'fr') {
          expect(dits.join('\n')).toContain('Entrer dans le sous-processus « Calculer l’effectif de l’établissement », pour chaque « établissement »');
          expect(dits.join('\n')).toContain('On en suit un seul ici');
          expect(dits.join('\n')).toContain('On a suivi un seul « établissement »');
        } else expect(dits.join('\n')).toContain('We followed just one “établissement”');
      }
    const { g } = effectifs('a-la-suite', true);
    const pas = situer(g, commencer(g)).pas[0]!;
    expect(plat(intitulerLePas(g, pas))).toContain(', pour chaque « établissement »');
  });

  it('demande au coach sur quoi porte la répétition', () => {
    const { p, sp } = effectifs();
    const vide = reformulerEtape(p, sp.id, { repetition: { quoi: '', mode: 'a-la-suite' } });
    const q = vide.ok ? vide.valeur : p;
    expect(coacher(q, projeterEnGrapheDeFlux(q)).filter((c) => c.regle === 'repetition-sans-objet')).toHaveLength(1);
    expect(coacher(p, projeterEnGrapheDeFlux(p)).some((c) => c.regle === 'repetition-sans-objet')).toBe(false);
  });

  it('s’écrit en BPMN sur le sous-processus, se relit à l’import, et se lit dans la procédure', () => {
    for (const replie of [false, true])
      for (const mode of ['en-meme-temps', 'a-la-suite'] as const) {
        const { p } = effectifs(mode, replie);
        const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
        expect(xml).toMatch(
          new RegExp(`<bpmn:subProcess [^>]*>\\s*<bpmn:documentation>Pour chaque : établissement</bpmn:documentation>\\s*<bpmn:incoming>[^<]*</bpmn:incoming>\\s*<bpmn:outgoing>[^<]*</bpmn:outgoing>\\s*<bpmn:multiInstanceLoopCharacteristics [^>]*isSequential="${mode === 'a-la-suite'}" />\\s*<bpmn:startEvent`),
        );
        expect(xml.match(/multiInstanceLoopCharacteristics/g)).toHaveLength(1);
        const relu = importerBpmn(xml, compteur());
        expect(relu.ok && relu.processus[0]?.etapes[0]).toMatchObject({ type: 'sous-processus', repetition: { quoi: 'établissement', mode }, ...(replie ? { replie: true } : {}) });
      }
    const { p } = effectifs();
    expect(plat(exporterEnProcedure({ processus: { [p.id]: p } }, p.id))).toContain('- Les étapes ci-dessous sont refaites pour chaque établissement, l’un après l’autre ; on poursuit quand tous sont faits.');
    expect(exporterEnProcedure({ processus: { [p.id]: p } }, p.id, 'en')).toContain('The steps below are done again for each établissement, one after the other');
  });
});

describe('« Pour chaque… » sur un appel : tout un autre processus, une fois par élément', () => {
  const avecAppel = (mode: 'en-meme-temps' | 'a-la-suite' = 'a-la-suite', quoi = 'établissement') => {
    const gen = compteur();
    const calcul = processusAvec(gen, [creerActivite(gen, 'Paie', 'Extraire les effectifs'), creerActivite(gen, 'RH', 'Valider')], { nom: 'Calculer l’effectif : un établissement' });
    const appel: Appel = { ...creerAppel(gen, 'Paie', calcul.id), repetition: { quoi, mode } };
    const p = processusAvec(gen, [appel, creerActivite(gen, 'Paie', 'Consolider')], { nom: 'Effectifs de l’entreprise' });
    const atelier = { processus: { [p.id]: p, [calcul.id]: calcul } };
    return { p, calcul, appel, atelier, g: projeterEnGrapheDeFlux(p) };
  };

  it('se pose, survit au choix d’un autre processus, se retire sans trace, et se relit d’un fichier', () => {
    const { p, appel, atelier, calcul } = avecAppel();
    const sansChoix = choisirProcessusAppele(atelier, p.id, appel.id, null);
    expect(sansChoix.ok && sansChoix.valeur.processus[p.id]?.etapes[0]).toEqual({ ...appel, processusId: null });
    const autreActeur = reformulerEtape(p, appel.id, { acteur: 'RH' });
    expect(autreActeur.ok && autreActeur.valeur.etapes[0]).toEqual({ ...appel, acteur: 'RH' });
    const nu = reformulerEtape(p, appel.id, { repetition: null });
    expect(nu.ok && nu.valeur.etapes[0]).toEqual({ id: appel.id, type: 'appel', processusId: calcul.id, acteur: 'Paie' });
    const fichier = JSON.parse(JSON.stringify(versFichier(atelier, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(appel);
    fichier.processus.etapes[0].repetition = 'toujours';
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('se lit, entre dans la légende et se joue en un pas', () => {
    for (const mode of ['en-meme-temps', 'a-la-suite'] as const) {
      const { g, appel, calcul } = avecAppel(mode);
      const n = g.noeuds.find((x) => x.id === appel.id)!;
      const l = lire(n, g, calcul.nom);
      expect(l.symbole).toBe(mode === 'a-la-suite' ? 'Appel multi-instance, séquentiel' : 'Appel multi-instance, en parallèle');
      expect(plat(l.ici)).toContain('Ce processus se déroule une fois pour chaque « établissement »');
      expect(lire(n, g, calcul.nom, 'en').ici).toContain('This process runs once for each “établissement”');
      expect(legende(g).filter((e) => e.cle.includes('repet')).map((e) => e.cle)).toEqual([`appel-repete-${mode}`]);
      const pas = situer(g, commencer(g)).pas[0]!;
      // Le deux-points du nom appelé ne coupe pas la phrase.
      expect(plat(intitulerLePas(g, pas, 'fr', calcul.nom))).toBe('Dérouler « Calculer l’effectif : un établissement », pour chaque « établissement »');
    }
  });

  it('demande pour chaque quoi, s’écrit en BPMN sur l’appel, se relit, et se lit dans la procédure', () => {
    const vide = avecAppel('a-la-suite', '');
    expect(coacher(vide.p, vide.g).some((c) => c.regle === 'repetition-sans-objet')).toBe(true);
    const { p, atelier } = avecAppel();
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:callActivity [^>]*calledElement="Processus_proc-\d+"[^>]*>\s*<bpmn:documentation>Pour chaque : établissement<[\s\S]*?<bpmn:multiInstanceLoopCharacteristics [^>]*isSequential="true" \/>\s*<\/bpmn:callActivity>/);
    const relu = importerBpmn(xml, compteur());
    expect(relu.ok && relu.processus.find((x) => x.nom === p.nom)?.etapes[0]).toMatchObject({ type: 'appel', repetition: { quoi: 'établissement', mode: 'a-la-suite' } });
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain('- Pour chaque établissement, l’un après l’autre ; on poursuit quand tous sont faits.');
  });
});
