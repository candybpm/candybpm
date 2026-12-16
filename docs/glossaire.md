# Glossaire français → anglais · French → English glossary

*Proposé par agent:claude-code le 2026-12-15, à valider par le propriétaire.*

Le code de candyBPM parle français, comme les personnes qui racontent leur processus. Ce glossaire donne, pour chaque mot du code, le nom officiel de la norme BPMN 2.0 quand il existe, tel que l'export l'écrit.

The source code of candyBPM is written in French, the language of the people who describe their processes. This glossary maps each word used in the code to its official BPMN 2.0 name where one exists, as written by the export.

## Ce que l'on raconte · What the user tells

| Dans le code | English | BPMN 2.0 |
|---|---|---|
| `recit` (récit) | narrative: the ordered steps the user writes; the single source of truth | none: the diagram is computed from it |
| `processus` | process | `process` |
| `etape`, `bloc` | step, block | flow node |
| `acteur` | actor: who does the step | `lane` |
| `declencheur` | trigger: what starts the process | `startEvent` |
| `resultat`, `issue`, fin | outcome, end | `endEvent` |
| `activite` (activité) | someone does something | `task` |
| `logiciel` | software does something, unattended | `serviceTask` |
| `decision` (décision) | a question with one answer followed | `exclusiveGateway` |
| `parallele` (parallèle) | several things progress at once | `parallelGateway` |
| `inclusive` | one, several or all paths, each with its condition | `inclusiveGateway` |
| `course` | wait for whichever comes first | `eventBasedGateway` |
| `attente` | wait for a date, a delay or a message | `intermediateCatchEvent` (timer or message) |
| `envoi` | send a message and carry on | `intermediateThrowEvent` (message) |
| activité `envoi` | work that consists of sending something outside | `sendTask` |
| activité `reception` | work that consists of receiving something from outside | `receiveTask` |
| `jalon` | a milestone is reached: nothing is done, the state is named | `intermediateThrowEvent` (none) |
| `escalade` | raise a problem without stopping the sub-process | escalation event |
| `escalade` qui arrête (`arrete`) | raise a problem that stops the sub-process | escalation `endEvent`, caught by an interrupting escalation `boundaryEvent` |
| `reprise` | check, and redo if not right | rework loop: an `exclusiveGateway` flowing back |
| `appel` | call another process | `callActivity` |
| `sous-processus` | steps grouped under a name | `subProcess` |
| « pour chaque » | repeat for each item of a list | multi-instance (`multiInstanceLoopCharacteristics`) |
| « tant que » | repeat as long as a condition is true | standard loop (`standardLoopCharacteristics`) |

## Les imprévus · Exceptions

| Dans le code | English | BPMN 2.0 |
|---|---|---|
| `imprevu` (imprévu), événement de bordure | something happens while a step is in progress | `boundaryEvent` |
| délai, minuterie | it takes too long | timer `boundaryEvent`, interrupting |
| `relance` | remind while waiting, without interrupting | timer `boundaryEvent`, non-interrupting (`cancelActivity="false"`) |
| `aToutMoment` (à tout moment), interruptif | something that can happen at any time and stops the whole process | event sub-process (`subProcess triggeredByEvent="true"`), interrupting `startEvent` |
| `aToutMoment` (à tout moment), à côté | something that can happen at any time, handled alongside | event sub-process, non-interrupting `startEvent` (`isInterrupting="false"`) |
| échec, erreur | the step fails | error `boundaryEvent` |
| fin qui arrête tout | an end that stops everything | terminate `endEvent` |

## Le schéma · The diagram

| Dans le code | English | BPMN 2.0 |
|---|---|---|
| `schema` (schéma) | diagram | BPMN diagram |
| `couloir` | lane | `lane` |
| `partenaire`, client à part | external party exchanging messages, drawn as its own pool | `participant` |
| `lien` | arrow between two steps | `sequenceFlow` |
| flux de message | message between two pools | `messageFlow` |
| `document` | document used or produced | `dataObject` |
| précision, `annotation` | a note attached to a step | `textAnnotation` |
| `passerelle` | gateway | gateway |

## L'atelier · The workshop

| Dans le code | English |
|---|---|
| `atelier` | workshop: the application and the set of processes it holds |
| `bibliotheque` (bibliothèque) | library: the processes that can call one another |
| `dossier` partagé | shared folder: one file per process |
| `projection` | projection: anything computed from the narrative (graph, layout, BPMN, written procedure) |
| `bonne-formation` | well-formedness: the rules a narrative must satisfy |
| `coach` | coach: explainable advice on wording and structure, based on rules |
| `deroulement` (déroulement), `jeton` | step-by-step run, token |
| `rejeu` | replay: a real case followed through the process to check the model |
| `diffusion` | publication: the one-way BPMN 2.0 export |
| `adaptateur` | adapter: the code that talks to the browser |
