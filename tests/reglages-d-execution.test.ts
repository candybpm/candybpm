/**
 * Un fichier rendu exécutable dans un autre outil, puis rouvert dans l'atelier : ce que le récit ne garde pas se dit.
 */
import { describe, expect, it } from 'vitest';
import { exporterEnBpmn, importerBpmn, lireXml } from '@atelier/projections';
import { atelierExemple, compteur } from './appui/recits';

const CAMUNDA_7 = 'xmlns:camunda="http://camunda.org/schema/1.0/bpmn"';
const CAMUNDA_8 = 'xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"';

/** Début, une tâche de service, fin. */
const fichier = ({ espaces = '', attributs = '', dedans = '', fleche = '', racine = '', diagramme = '' } = {}): string =>
  `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ${espaces} ${racine}>
    <bpmn:process id="P" name="Acheter" isExecutable="true"><bpmn:startEvent id="s" name="Demande reçue"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t" ${fleche ? 'name="Oui"' : ''}>${fleche}</bpmn:sequenceFlow>
      <bpmn:serviceTask id="t" name="Répondre au fournisseur" ${attributs}>${dedans}</bpmn:serviceTask>
      <bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="e"/><bpmn:endEvent id="e" name="Réponse envoyée"/></bpmn:process>${diagramme}
  </bpmn:definitions>`;

const lire = (xml: string) => {
  const r = importerBpmn(xml, compteur());
  if (!r.ok) throw new Error(r.pourquoi);
  return r;
};

describe('import BPMN : les réglages d’exécution', () => {
  it('un attribut et un bloc d’extensions du même outil font une seule remarque', () => {
    const r = lire(fichier({
      espaces: CAMUNDA_7,
      attributs: 'camunda:class="test"',
      dedans: '<bpmn:extensionElements><camunda:inputOutput><camunda:inputParameter name="a">1</camunda:inputParameter></camunda:inputOutput></bpmn:extensionElements>',
    }));
    expect(r.remarques).toEqual([{ code: 'reglages', outil: 'Camunda 7', elements: ['Répondre au fournisseur'] }]);
    expect(r.processus[0]?.etapes).toMatchObject([{ type: 'activite', libelle: 'Répondre au fournisseur', executant: 'logiciel' }]);
  });

  it('l’outil se reconnaît à son espace de noms, quel que soit le préfixe ; inconnu, il garde son préfixe', () => {
    const outil = (espaces: string, attributs: string) => lire(fichier({ espaces, attributs })).remarques.map((m) => m.code === 'reglages' && m.outil);
    expect(outil(CAMUNDA_8, 'zeebe:modelerTemplate="x"')).toEqual(['Camunda 8']);
    expect(outil('xmlns:c="http://camunda.org/schema/1.0/bpmn"', 'c:class="x"')).toEqual(['Camunda 7']);
    expect(outil('xmlns:moteur="http://exemple.org/v42"', 'moteur:tache="x"')).toEqual(['moteur']);
    expect(outil(`${CAMUNDA_7} ${CAMUNDA_8}`, 'camunda:class="x" zeebe:modelerTemplate="y"')).toEqual(['Camunda 7', 'Camunda 8']);
  });

  it('un espace de noms déclaré sur le bloc lui-même est reconnu', () => {
    const r = lire(fichier({ dedans: '<bpmn:extensionElements><taskDefinition xmlns="http://camunda.org/schema/zeebe/1.0" type="x"/></bpmn:extensionElements>' }));
    expect(r.remarques).toEqual([{ code: 'reglages', outil: 'Camunda 8', elements: ['Répondre au fournisseur'] }]);
  });

  it('un réglage posé sur la répétition d’une tâche est celui de la tâche', () => {
    const r = lire(fichier({ espaces: CAMUNDA_7, dedans: '<bpmn:multiInstanceLoopCharacteristics camunda:collection="lignes"/>' }));
    expect(r.remarques).toEqual([{ code: 'reglages', outil: 'Camunda 7', elements: ['Répondre au fournisseur'] }]);
  });

  it('une étape sans nom qui en porte n’est pas prise pour le processus', () => {
    const r = lire(fichier({ espaces: CAMUNDA_7, attributs: 'camunda:class="x"' }).replace('name="Répondre au fournisseur"', ''));
    expect(r.remarques).toEqual([{ code: 'reglages', outil: 'Camunda 7', elements: [''] }]);
  });

  it('la condition que recouvre le nom d’une flèche, et un script, sont ceux de la norme', () => {
    const condition = lire(fichier({ fleche: '<bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">${accord}</bpmn:conditionExpression>' }));
    expect(condition.remarques).toEqual([{ code: 'reglages', outil: null, elements: ['Oui'] }]);
    const script = lire(fichier({ dedans: '<bpmn:script>x = 1</bpmn:script>' }).replaceAll('serviceTask', 'scriptTask'));
    expect(script.remarques).toContainEqual({ code: 'reglages', outil: null, elements: ['Répondre au fournisseur'] });
  });

  it('ni l’en-tête de l’outil, ni les couleurs du diagramme, ni un préfixe déclaré sans servir ne sont des réglages', () => {
    const r = lire(fichier({
      espaces: `${CAMUNDA_7} xmlns:modeler="http://camunda.org/schema/modeler/1.0" xmlns:bioc="http://bpmn.io/schema/bpmn/biocolor/1.0" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"`,
      racine: 'modeler:executionPlatform="Camunda Platform"',
      diagramme: '<bpmndi:BPMNDiagram><bpmndi:BPMNPlane><bpmndi:BPMNShape bpmnElement="t" bioc:stroke="#000"/></bpmndi:BPMNPlane></bpmndi:BPMNDiagram>',
    }));
    expect(r.remarques).toEqual([]);
  });

  it('un attribut étranger n’écrase pas celui de BPMN qui a le même nom', () => {
    const r = lire(fichier({ espaces: CAMUNDA_7, attributs: 'camunda:name="interne"' }));
    expect(r.processus[0]?.etapes).toMatchObject([{ libelle: 'Répondre au fournisseur' }]);
    expect(lireXml('<b:task xmlns:b="http://www.omg.org/spec/BPMN/20100524/MODEL" b:name="Lire"/>')?.attributs.name).toBe('Lire');
  });

  it('un export de l’atelier, complété pour Camunda puis rouvert, ne perd rien sans le dire', () => {
    const { atelier, accueil } = atelierExemple();
    const complete = (exporterEnBpmn(atelier, accueil.id) as string).replace('<bpmn:definitions ', `<bpmn:definitions ${CAMUNDA_7} `).replace('<bpmn:task ', '<bpmn:task camunda:asyncBefore="true" ');
    expect(lire(complete).remarques).toMatchObject([{ code: 'reglages', outil: 'Camunda 7' }]);
  });
});
