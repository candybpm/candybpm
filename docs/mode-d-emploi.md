# Mode d'emploi de candyBPM

*Proposé par agent:claude-code le 2026-12-14, à valider par le propriétaire. Pour la version 1.0.*

Dix minutes pour décrire un premier processus. Aucune connaissance du BPMN n'est demandée : vous racontez, le schéma se dessine.

## 1. Ouvrir l'atelier

L'atelier tient dans **un seul fichier**, `index.html`. Ouvrez-le dans votre navigateur, par un double-clic : il ne demande ni installation, ni compte, ni connexion à Internet. Rien de ce que vous écrivez ne quitte votre poste.

La pastille à côté du nom (par exemple **v1.0.1**) donne la version du fichier. Un clic, puis **« Vérifier les mises à jour »** : le site candybpm.com s'ouvre dans un nouvel onglet et dit si une version plus récente existe. L'atelier ne vérifie rien de lui-même : c'est votre clic qui ouvre le site, et c'est le seul lien de l'atelier vers l'extérieur. Comme pour toute page web, le site voit alors votre adresse IP ; sur un poste d'entreprise, ce domaine peut être bloqué, sans que cela gêne l'atelier. Avant de remplacer le fichier, enregistrez vos processus.

Votre travail reste dans la mémoire de ce navigateur, sur ce poste. Si le navigateur ne peut plus le garder (mémoire pleine, navigation privée), un bandeau le dit tout de suite : enregistrez alors vos processus dans des fichiers (section 5).

## 2. Raconter

Cliquez sur **« Raconter un premier processus »**.

1. **Le cadre** : donnez au processus un nom qui dit ce qu'il accomplit (« Payer une facture fournisseur »). Dites ce qui le déclenche (« Tout commence quand une facture arrive »), quand il est réussi, pour qui, et quel service en répond.
2. **La première étape** : **« Raconter la première étape »**, puis choisissez ce qui se passe. Le plus souvent : *Quelqu'un fait quelque chose*. Remplissez **« Qui ? »** (« Comptable ») et **« Fait quoi ? »** avec un verbe et un objet (« vérifie la facture »).
3. **Et ensuite ?** : chaque étape se termine par ce bouton. Continuez comme vous l'expliqueriez à un nouvel arrivant.

Ce que vous pouvez raconter :

| Vous dites | Le schéma pose |
|---|---|
| Quelqu'un fait quelque chose | un rectangle, dans le couloir de cette personne |
| Un logiciel le fait seul | un rectangle avec un engrenage |
| Une question se pose | un losange avec un chemin par réponse |
| Plusieurs choses avancent en même temps | un losange marqué d'un **+**, qui s'ouvre et se referme |
| Selon le cas, l'un, l'autre ou les deux | un losange marqué d'un **○** |
| On vérifie, et l'on refait si ce n'est pas bon | une boucle de reprise |
| On attend, ou l'on envoie un message | une horloge ou une enveloppe |
| On fait appel à un autre processus | un rectangle au bord épais |

Sur une activité, les boutons du bas prévoient l'imprévu : *Et si ça prend trop de temps ?*, *Et si ça échoue ?*, *Et si on relance en attendant ?*, *Et si un message arrive pendant ce travail ?*. On peut aussi y joindre un document lu ou produit, ou une précision (« au-delà de 5 000 €, double signature »).

Sur un sous-processus (*On regroupe des étapes sous un nom*), deux questions se posent sous son nom : *Et si un problème remonte ?*, que l'on traite à côté sans l'arrêter, et *Et si ça échoue ?*. Pour ce second cas, un chemin du sous-processus choisit au bout *le sous-processus échoue sur…* : un éclair dans le cadre, qui arrête tout ce qui y est en cours ; l'éclair posé sur le bord du cadre le rattrape, et l'on dit ce qu'on fait alors, puis si l'on reprend la suite ou si le processus se termine. L'exemple « Clôturer le mois » le montre : s'il manque un relevé, la clôture est reportée.

**Le coach** commente au fil de l'écriture : un intitulé sans verbe, un acteur manquant, une question sans réponse. Ses conseils jugent la forme du récit, pas sa justesse : c'est à vous de dire si le processus est vrai.

Une erreur ? **Annuler** (⌘Z ou Ctrl+Z) défait le dernier geste.

## 3. Lire le schéma

Le schéma à droite est **calculé** : on ne le dessine pas, on ne le déplace pas. Il change dès que le récit change.

- **Cliquez sur un symbole** : le panneau « Lire le schéma » dit ce qu'il signifie et ce qu'il faut en retenir.
- **La légende** liste les symboles présents ; choisissez-en un pour le repérer dans le schéma.
- **« Qui intervient »** : survolez un acteur pour voir ses étapes et son couloir.
- **Ce que le schéma ne peut pas encore dire juste** : sous le schéma, l'atelier signale ce qui n'a pas de sens en BPMN (une étape jamais atteinte, un arrêt dans un bloc « en même temps »), avec ce qu'il faut faire.

Le bouton de mise en page replie le récit ou met le schéma en plein écran.

## 4. Dérouler un cas réel

**« Dérouler pas à pas »** fait circuler un jeton dans le schéma, étape par étape. À chaque question, vous choisissez la réponse.

Le plus utile est de **suivre un cas qui a vraiment eu lieu** : nommez-le (« facture Dupont du 2 décembre »), déroulez-le, puis dites si c'est bien ce qui s'est passé. Un écart se note et reste avec le processus. Un schéma bien formé peut être faux : seul ce rejeu le montre.

## 5. Enregistrer et partager

| Pour | Faire |
|---|---|
| Garder un processus hors du navigateur | **Enregistrer** : un fichier `.processus.json`, qui se rouvre par **Ouvrir…** |
| Travailler avec des collègues | **Dossier…** : choisissez un dossier partagé (réseau, synchronisé) ; chacun y enregistre, et l'atelier relit ce que les autres ont fait |
| Dire où en est un processus | **Avancement** : en cours, à relire, validé. **Vous signez** : votre nom accompagne vos enregistrements |

Le dossier partagé demande Chrome ou Edge ; ailleurs, le bouton n'apparaît pas et l'on échange des fichiers. Si deux personnes ont enregistré le même processus, rien n'est écrasé : l'atelier demande laquelle garder, ou garde les deux.

## 6. Exporter et importer

**Exporter** donne :

- **le schéma en BPMN 2.0** (`.bpmn`), à ouvrir dans un outil de modélisation, avec les processus appelés ;
- **la procédure rédigée** (`.md`), le récit mis au propre, pour qui ne lit pas les schémas.

L'export part sans revenir : une retouche faite dans un autre outil ne revient pas dans l'atelier.

**Ouvrir…** accepte aussi un schéma `.bpmn` venu d'un autre outil. L'atelier le raconte en récit et redessine le schéma ; un rapport dit ce qui a été approché, laissé de côté ou refusé, et pourquoi. Il reprend les schémas « bien rangés », en blocs qui s'ouvrent et se referment ; leur mise en page n'est pas reprise.

## 7. Au clavier et au lecteur d'écran

Tout se fait au clavier. **Alt + ↑ / ↓** passe d'une étape à l'autre, **Entrée** fait avancer le déroulement, **Échap** quitte le plein écran. Les liens d'évitement mènent au récit et au schéma. L'atelier existe en français et en anglais (bouton **EN**), en mode jour et nuit.
