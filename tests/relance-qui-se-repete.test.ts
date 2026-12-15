/**
 * « On relance : à chaque délai » : tant que le travail n'est pas fini, la relance repart.
 * Récit, fichier, graphe, lecture, pas à pas, jetons, coach, procédure et BPMN.
 * C'est la minuterie à cycle de la notation : le symbole ne change pas, le libellé dit le rythme.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, creerImprevu, creerReprise, lireFichier, reformulerChemin, versFichier, type Activite, type Imprevu, type Processus } from '@atelier/domaine';
import {
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  intitulerLePas,
  jetonsSurLesFleches,
  jouerLesJetons,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/** On instruit un dossier ; tous les cinq jours sans pièces, le secrétariat relance le demandeur. */
const exemple = (repete = true): { p: Processus; instruire: Activite; relance: Imprevu } => {
  const gen = compteur();
  const base = creerImprevu(gen, 'relance', 'Tous les 5 jours sans pièces', [creerActivite(gen, 'Secrétariat', 'Relancer le demandeur')]);
  const relance: Imprevu = repete ? { ...base, repete: true } : base;
  const instruire: Activite = { ...creerActivite(gen, 'Instructeur', 'Instruire le dossier'), imprevus: [relance] };
  const p = processusAvec(gen, [instruire, creerActivite(gen, 'Instructeur', 'Rendre la décision')], { nom: 'Instruire une demande' });
  return { p, instruire, relance };
};

const imprevuDe = (p: Processus): Imprevu | undefined => (p.etapes[0] as Activite).imprevus?.[0];

describe('« On relance : à chaque délai », une relance qui se répète', () => {
  it('se dit sur une relance seulement, et redevient une relance unique sans laisser de trace', () => {
    const { p, relance } = exemple(false);
    const repetee = reformulerChemin(p, relance.id, { repete: true });
    expect(repetee.ok && imprevuDe(repetee.valeur)).toMatchObject({ repete: true });
    const unique = repetee.ok ? reformulerChemin(repetee.valeur, relance.id, { repete: false }) : null;
    expect(unique?.ok && imprevuDe(unique.valeur)).toEqual(relance);
    // Changer le libellé ne touche pas à la répétition.
    const renommee = repetee.ok ? reformulerChemin(repetee.valeur, relance.id, { libelle: 'Chaque lundi' }) : null;
    expect(renommee?.ok && imprevuDe(renommee.valeur)).toMatchObject({ libelle: 'Chaque lundi', repete: true });
    // Un délai qui interrompt ne se répète pas : il n'a lieu qu'une fois, puisqu'il abandonne le travail.
    const gen = compteur();
    const delai = creerImprevu(gen, 'delai', '15 jours');
    const q = processusAvec(gen, [{ ...creerActivite(gen, 'A', 'Traiter'), imprevus: [delai] }]);
    const refuse = reformulerChemin(q, delai.id, { repete: true });
    expect(refuse.ok && imprevuDe(refuse.valeur)).toEqual(delai);
  });

  it('se relit depuis un fichier, et refuse une répétition mal dite ou posée sur un délai', () => {
    const { p, instruire } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[0]).toEqual(instruire);
    const imprevu = fichier.processus.etapes[0].imprevus[0];
    imprevu.repete = 'oui';
    expect(lireFichier(fichier).ok).toBe(false);
    imprevu.repete = true;
    imprevu.nature = 'delai';
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('garde le même symbole, et se lit comme une minuterie à cycle', () => {
    const { p, relance } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const bord = g.noeuds.find((n) => n.id === relance.id)!;
    expect(bord).toMatchObject({ genre: 'bordure-relance', cyclique: true });
    expect(projeterEnGrapheDeFlux(exemple(false).p).noeuds.find((n) => n.genre === 'bordure-relance')?.cyclique).toBeUndefined();
    expect(plat(lire(bord, g).ici)).toMatch(/Et l’on relance encore à chaque délai, tant qu’il n’est pas fini : c’est une minuterie à cycle/);
    expect(lire(bord, g, null, 'en').ici).toMatch(/it is a cycle timer/);
    expect(plat(lire(bord, g).regle)).toMatch(/BPMN la dessine de la même façon ; c’est son libellé qui dit le rythme/);
  });

  it('se joue pas à pas : le jeton gardé fait repartir la relance, autant de fois qu’on veut', () => {
    const { p, instruire, relance } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    const devant = Object.keys(m)[0]!;
    const premiere = situer(g, m).pas.find((pas) => pas.noeudId === relance.id)!;
    m = franchir(m, premiere);
    expect(plat(raconterLePas(g, premiere, m))).toMatch(/C’est une minuterie à cycle : elle repartira à chaque délai/);
    expect(raconterLePas(g, premiere, m, 'en')).toMatch(/It is a cycle timer/);
    // Après la première, elle peut repartir de sa garde ; l'activité aussi peut finir.
    const encore = situer(g, m).pas.find((pas) => pas.noeudId === relance.id);
    expect(encore).toMatchObject({ pris: [relance.id], encore: true });
    expect(plat(intitulerLePas(g, encore!))).toBe('Relancer encore : « Tous les 5 jours sans pièces »');
    expect(intitulerLePas(g, encore!, 'en')).toBe('Follow up again: “Tous les 5 jours sans pièces”');
    m = franchir(m, encore!);
    expect(plat(raconterLePas(g, encore!, m))).toMatch(/Le délai est repassé : la minuterie à cycle fait partir une nouvelle relance/);
    expect(raconterLePas(g, encore!, m, 'en')).toMatch(/The delay has come round again/);
    // Deux relances en cours, et le jeton de l'activité toujours devant elle.
    const relanceur = g.noeuds.find((n) => n.libelle === 'Relancer le demandeur')!;
    expect(situer(g, m).pas.filter((pas) => pas.noeudId === relanceur.id)).toHaveLength(1);
    expect(Object.values(m).reduce((a, b) => a + b, 0)).toBe(3);
    expect(jetonsSurLesFleches(g, m)[devant]).toBe(1);
    // Une fois le travail fait, elle ne repart plus.
    const fait = situer(g, m).pas.find((pas) => pas.noeudId === instruire.id)!;
    m = franchir(m, fait);
    expect(situer(g, m).pas.some((pas) => pas.noeudId === relance.id)).toBe(false);
    // Une relance unique, elle, ne repart pas de sa garde.
    const unique = projeterEnGrapheDeFlux(exemple(false).p);
    const apres = franchir(commencer(unique), situer(unique, commencer(unique)).pas.find((pas) => pas.noeudId === relance.id)!);
    expect(situer(unique, apres).pas.some((pas) => pas.noeudId === relance.id)).toBe(false);
  });

  it('reste saine, seule ou dans une boucle', () => {
    expect(jouerLesJetons(projeterEnGrapheDeFlux(exemple().p)).sain).toBe(true);
    const gen = compteur();
    const relance: Imprevu = { ...creerImprevu(gen, 'relance', 'Chaque jour', [creerActivite(gen, 'B', 'Relancer')]), repete: true };
    const reprise = creerReprise(gen, 'A', 'Est-ce bon ?', [{ ...creerActivite(gen, 'A', 'Faire'), imprevus: [relance] }]);
    expect(jouerLesJetons(projeterEnGrapheDeFlux(processusAvec(gen, [{ ...reprise, sortie: 'Oui', retour: 'Non' }]))).sain).toBe(true);
  });

  it('fait demander au coach le rythme, ou s’il faut répéter une relance qui en parle', () => {
    const { p } = exemple();
    expect(coacher(p, projeterEnGrapheDeFlux(p)).some((c) => c.regle === 'relance-sans-rythme' || c.regle === 'relance-rythmee')).toBe(false);
    const sansRythme = reformulerChemin(p, imprevuDe(p)!.id, { libelle: '5 jours sans pièces' });
    const q = sansRythme.ok ? sansRythme.valeur : p;
    expect(plat(coacher(q, projeterEnGrapheDeFlux(q)).find((c) => c.regle === 'relance-sans-rythme')?.titre ?? null)).toBe('À quel rythme relance-t-on ?');
    expect(coacher(q, projeterEnGrapheDeFlux(q), 'en').find((c) => c.regle === 'relance-sans-rythme')?.titre).toBe('How often do we follow up?');
    const { p: unique } = exemple(false);
    const repere = coacher(unique, projeterEnGrapheDeFlux(unique)).find((c) => c.regle === 'relance-rythmee');
    expect(repere?.niveau).toBe('repere');
    expect(plat(repere?.titre ?? null)).toBe('Relance-t-on à chaque délai ?');
    // « le 15 » dit une date, pas un rythme : aucun repère.
    const date = reformulerChemin(unique, imprevuDe(unique)!.id, { libelle: 'Pas fini le 15' });
    const r = date.ok ? date.valeur : unique;
    expect(coacher(r, projeterEnGrapheDeFlux(r)).some((c) => c.regle === 'relance-rythmee')).toBe(false);
    // En anglais aussi.
    const anglais = reformulerChemin(unique, imprevuDe(unique)!.id, { libelle: 'Every 5 days' });
    const e = anglais.ok ? anglais.valeur : unique;
    expect(coacher(e, projeterEnGrapheDeFlux(e), 'en').find((c) => c.regle === 'relance-rythmee')?.titre).toBe('Follow up at every delay?');
  });

  it('sort en minuterie à cycle, et se lit en procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(
      /<bpmn:boundaryEvent id="[^"]+" name="Tous les 5 jours sans pièces" attachedToRef="[^"]+" cancelActivity="false">[\s\S]*?<bpmn:timerEventDefinition id="[^"]+">\s*<bpmn:timeCycle>Tous les 5 jours sans pièces<\/bpmn:timeCycle>\s*<\/bpmn:timerEventDefinition>/,
    );
    const unique = exemple(false).p;
    expect(exporterEnBpmn({ processus: { [unique.id]: unique } }, unique.id)).not.toContain('timeCycle');
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('- Tant que ce n’est pas fini, on relance à chaque délai (Tous les 5 jours sans pièces), sans l’abandonner :');
    expect(procedure).toContain('→ cette relance s’arrête là ; une autre repartira au prochain délai si le travail n’est toujours pas fini.');
    const en = exporterEnProcedure(atelier, p.id, 'en');
    expect(en).toContain('- As long as it is not done, follow up at every delay (Tous les 5 jours sans pièces), without dropping it:');
    expect(en).toContain('→ this follow-up stops there; another will fire at the next delay if the work is still not done.');
  });
});
