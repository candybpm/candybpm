/**
 * Ce qu'un fichier BPMN porte pour un moteur d'exécution, et que le récit ne garde pas.
 *
 * La norme laisse chaque outil ajouter ses réglages à un élément, en attribut (`camunda:class`) ou dans un bloc
 * `extensionElements`, sous son propre espace de noms. L'atelier n'a pas à les comprendre pour les reconnaître : tout ce
 * qui n'est pas du vocabulaire de BPMN vient d'un outil. Une nouvelle version d'un moteur, ou un moteur inconnu, est donc
 * signalé comme les autres ; la liste des noms ne sert qu'à le nommer clairement.
 *
 * La norme a aussi ses propres réglages : le script d'une tâche, et la condition d'une flèche. Le récit garde le nom de
 * la flèche (« Oui »), pas la formule qu'il recouvre ; sans nom, la formule devient le nom et rien n'est perdu.
 */

import { enfantsNommes, ESPACE_BPMN, type ElementXml, type Vocabulaire } from './xml';

export interface ReglagesDExecution {
  readonly code: 'reglages';
  /** L'outil à qui ils sont destinés ; `null` pour ceux que la norme prévoit elle-même. */
  readonly outil: string | null;
  /** Le nom de chaque élément qui en porte, dans l'ordre du fichier ; vide s'il n'en a pas. */
  readonly elements: readonly string[];
}

const OUTILS: ReadonlyMap<string, string> = new Map([
  ['http://camunda.org/schema/1.0/bpmn', 'Camunda 7'],
  ['http://camunda.org/schema/zeebe/1.0', 'Camunda 8'],
  ['http://flowable.org/bpmn', 'Flowable'],
  ['http://activiti.org/bpmn', 'Activiti'],
  ['http://www.jboss.org/drools', 'jBPM'],
  ['http://www.signavio.com', 'Signavio'],
]);

const nomDeLOutil = (v: Vocabulaire): string => OUTILS.get(v.espace) ?? (v.prefixe || v.espace);

/** Les outils dont un élément porte des réglages, `null` pour la norme. */
const outilsDe = (e: ElementXml): Set<string | null> => {
  const extensions = enfantsNommes(e, 'extensionElements').flatMap((x) => x.enfants.map((enfant) => enfant.vocabulaire));
  const outils = new Set<string | null>([...e.etrangers, ...extensions.filter((v) => v.espace !== ESPACE_BPMN && (v.prefixe || v.espace))].map(nomDeLOutil));
  const dit = (nom: string): boolean => enfantsNommes(e, nom).some((x) => x.texte.trim() !== '');
  if (dit('script') || (e.nom === 'sequenceFlow' && e.attributs.name?.trim() && dit('conditionExpression'))) outils.add(null);
  return outils;
};

/** Les réglages d'un fichier, outil par outil. Le diagramme (couleurs, positions) n'en fait pas partie, ni l'en-tête. */
export const reglagesDExecution = (racine: ElementXml): ReglagesDExecution[] => {
  // Un réglage posé sur un détail sans nom (la répétition d'une tâche) est celui de l'élément nommé qui le contient.
  const porteurs = new Map<string | null, Map<ElementXml, string>>();
  const pile = racine.enfants.filter((e) => e.nom !== 'BPMNDiagram').map((e) => ({ e, dans: e })).reverse();
  while (pile.length) {
    const { e, dans } = pile.pop() as (typeof pile)[number];
    const porteur = e.attributs.name?.trim() ? e : dans;
    for (const outil of outilsDe(e)) {
      const deja = porteurs.get(outil) ?? new Map<ElementXml, string>();
      porteurs.set(outil, deja.set(porteur, (porteur.attributs.name ?? '').trim()));
    }
    if (e.nom === 'extensionElements') continue;
    // Une étape ou une flèche sans nom compte pour elle-même, pas pour le processus qui la contient.
    for (const enfant of [...e.enfants].reverse()) pile.push({ e: enfant, dans: enfant.attributs.id && CONTENANTS.has(e.nom) ? enfant : porteur });
  }
  return [...porteurs].map(([outil, elements]) => ({ code: 'reglages', outil, elements: [...elements.values()] }));
};

const CONTENANTS = new Set(['process', 'subProcess', 'transaction', 'adHocSubProcess', 'collaboration', 'laneSet']);
