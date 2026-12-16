/**
 * L'activité faite par un logiciel, de bout en bout : récit, fichier, graphe, lecture,
 * pas à pas, coach, procédure et BPMN. Elle se lit comme une activité, avec son engrenage.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, creerCheminDeDecision, creerDecision, lireFichier, reformulerEtape, versFichier, type Activite, type Processus } from '@atelier/domaine';
import {
  commencer,
  disposer,
  exporterEnBpmn,
  exporterEnProcedure,
  intitulerLePas,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  franchir,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/ /g, ' ');

const exemple = (): { p: Processus; envoi: Activite } => {
  const gen = compteur();
  const envoi = creerActivite(gen, 'Logiciel de paie', 'Envoyer le bulletin', 'logiciel');
  const p = processusAvec(gen, [creerActivite(gen, 'Gestionnaire', 'Saisir les heures'), envoi], { nom: 'Payer un salarié' });
  return { p, envoi };
};

describe('une activité faite par un logiciel', () => {
  it('se raconte, se corrige et se relit depuis un fichier, y compris ceux d’avant la distinction', () => {
    const { p, envoi } = exemple();
    expect(creerActivite(compteur(), 'A').executant).toBe('personne');
    const r = reformulerEtape(p, envoi.id, { executant: 'personne' });
    expect(r.ok && r.valeur.etapes[1]).toMatchObject({ executant: 'personne', libelle: 'Envoyer le bulletin' });
    const garde = reformulerEtape(p, envoi.id, { libelle: 'Envoyer le bulletin par courriel' });
    expect(garde.ok && garde.valeur.etapes[1]).toMatchObject({ executant: 'logiciel' });

    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[1]).toEqual(envoi);
    // Un fichier écrit avant la distinction : ses activités sont faites par des personnes.
    delete fichier.processus.etapes[0].executant;
    const ancien = lireFichier(fichier);
    expect(ancien.ok && ancien.fichier.processus.etapes[0]).toMatchObject({ executant: 'personne' });
    fichier.processus.etapes[0].executant = 'robot';
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('devient une tâche de service, dessinée comme une activité et lue avec son engrenage', () => {
    const { p, envoi } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const noeud = g.noeuds.find((n) => n.id === envoi.id)!;
    expect(noeud.genre).toBe('activite-logicielle');
    expect(noeud.acteur).toBe('Logiciel de paie');
    const d = disposer(g);
    expect(d.couloirs.map((c) => c.acteur)).toEqual(['Gestionnaire', 'Logiciel de paie']);

    const l = lire(noeud, g);
    expect(l.symbole).toBe('Tâche de service');
    expect(plat(l.ici)).toBe('Logiciel de paie fait ce travail seul, sans que personne n’intervienne : « Envoyer le bulletin ».');
    expect(lire(noeud, g, null, 'en').ici).toBe('Logiciel de paie does this work on its own, with no one stepping in: “Envoyer le bulletin”.');
    // La légende la place juste après l'activité, dans l'ordre de lecture.
    expect(legende(g).map((e) => e.symbole)).toEqual(['Événement de début', 'Activité', 'Tâche de service', 'Événement de fin']);
  });

  it('se joue pas à pas : le jeton passe dès que le logiciel a fini', () => {
    const { p, envoi } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = franchir(m, situer(g, m).pas[0]!);
    const pas = situer(g, m).pas[0]!;
    expect(pas.noeudId).toBe(envoi.id);
    expect(plat(intitulerLePas(g, pas))).toBe('Logiciel de paie, seul : « Envoyer le bulletin »');
    expect(intitulerLePas(g, pas, 'en')).toBe('Logiciel de paie, on its own: “Envoyer le bulletin”');
    expect(plat(raconterLePas(g, pas, franchir(m, pas)))).toMatch(/^Logiciel de paie a fait ce travail seul : « Envoyer le bulletin »\. Personne n’a eu à agir/);
    expect(raconterLePas(g, pas, franchir(m, pas), 'en')).toMatch(/No one had to act/);
  });

  it('sort en serviceTask dans le BPMN, et se signale dans la procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:serviceTask id="[^"]+" name="Envoyer le bulletin"/);
    expect(xml).toMatch(/<bpmn:task id="[^"]+" name="Saisir les heures"/);
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain('**Logiciel de paie** (logiciel, sans intervention) : Envoyer le bulletin.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('**Logiciel de paie** (software, no one steps in): Envoyer le bulletin.');
    expect(plat(exporterEnProcedure(atelier, p.id))).toContain('**Gestionnaire** : Saisir les heures.');
  });

  it('s’ouvre sans superposition dans un outil BPMN : boîte assez haute pour l’engrenage, question du côté libre', () => {
    const gen = compteur();
    const question = {
      ...creerDecision(gen, 'Comptable', 'La facture est-elle conforme ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui'), creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Comptable', 'Demander un avoir')])],
    };
    const envoi = creerActivite(gen, 'Logiciel comptable', 'Enregistrer le paiement', 'logiciel');
    const p = processusAvec(gen, [question, envoi]);
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    const forme = (nom: string) => {
      const id = new RegExp(`<bpmn:\\w+ id="([^"]+)" name="${nom}"`).exec(xml)![1]!;
      const bloc = new RegExp(`<bpmndi:BPMNShape id="${id}_di"[\\s\\S]*?</bpmndi:BPMNShape>`).exec(xml)![0];
      const nombres = [...bloc.matchAll(/<dc:Bounds x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)].map((m) => m.slice(1).map(Number));
      return { boite: nombres[0]!, etiquette: nombres[1] };
    };
    expect(forme('Enregistrer le paiement').boite[3]).toBe(84);
    // Le chemin « Non » descend : la question se pose au-dessus du losange, et l'étiquette n'existe que pour les questions.
    const losange = forme('La facture est-elle conforme \\?');
    expect(losange.etiquette![1]! + losange.etiquette![3]!).toBeLessThan(losange.boite[1]!);
    // Elle reste dans le couloir du comptable, le premier : sans quoi elle chevauche son trait.
    const couloir = /<bpmndi:BPMNShape id="Couloir_proc-\d+_1_di"[^>]*>\s*<dc:Bounds x="[\d.-]+" y="([\d.-]+)"/.exec(xml)!;
    expect(losange.etiquette![1]!).toBeGreaterThanOrEqual(Number(couloir[1]));
    expect(forme('Demander un avoir').etiquette).toBeUndefined();
  });
});
