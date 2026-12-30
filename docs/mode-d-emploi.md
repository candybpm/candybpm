# Mode d'emploi de candyBPM

*Proposé par agent:claude-code le 2026-12-14, à valider par le propriétaire. Pour la version 1.5.*

Dix minutes pour décrire un premier processus. Aucune connaissance du BPMN n'est demandée : vous racontez, le schéma se dessine.

## 1. Ouvrir l'atelier

L'atelier tient dans **un seul fichier**, `index.html`. Ouvrez-le dans votre navigateur, par un double-clic : il ne demande ni installation, ni compte, ni connexion à Internet. Rien de ce que vous écrivez ne quitte votre poste.

La pastille à côté du nom (par exemple **v1.5.0**) donne la version du fichier. Un clic, puis **« Vérifier les mises à jour »** : le site candybpm.com s'ouvre dans un nouvel onglet et dit si une version plus récente existe. L'atelier ne vérifie rien de lui-même : c'est votre clic qui ouvre le site. Comme pour toute page web, le site voit alors votre adresse IP ; sur un poste d'entreprise, ce domaine peut être bloqué, sans que cela gêne l'atelier. Avant de remplacer le fichier, enregistrez vos processus.

**« Donner un avis »**, en haut à droite, prépare un mail pour améliorer l'outil. Dites ce que vous vouliez faire, ce qui s'est passé, une idée, ce qui vous a plu : quelques mots suffisent. Si vous le voulez, cochez **« Joindre une capture de l'écran »** : elle n'est jamais prise sans cela, et vous pouvez y *entourer* ce qui compte et y *masquer* ce qui est confidentiel ; ce qui est masqué disparaît vraiment de l'image. **« Préparer le mail »** ouvre votre messagerie, le texte déjà écrit ; collez-y la capture (Ctrl + V, ou Cmd + V sur Mac), relisez, envoyez. L'atelier n'envoie rien lui-même, et le texte préparé ne reprend rien de vos processus : seulement la version, le navigateur, le système, la langue et la taille de la fenêtre, affichés avant le départ.

Votre travail reste dans la mémoire de ce navigateur, sur ce poste. Si le navigateur ne peut plus le garder (mémoire pleine, navigation privée), un bandeau le dit tout de suite : enregistrez alors vos processus dans des fichiers (section 5).

### Le guide

À la toute première visite, et seulement celle-là, une fenêtre propose le guide : six gestes pour raconter un premier processus, de son nom à son enregistrement. Il ouvre un processus d'essai, les autres ne bougent pas. Une carte se pose à côté de ce qu'il faut toucher, et passe à la suite quand le geste est fait. On peut passer une étape, quitter, et reprendre plus tard : il ne revient pas de lui-même, « Menu », en haut à droite, puis « Guide », le rouvre à tout moment, là où l'on en était.

## 2. Raconter

Cliquez sur **« Raconter un premier processus »**.

1. **Le cadre** : donnez au processus un nom qui dit ce qu'il accomplit (« Payer une facture fournisseur »). Dites ce qui le déclenche (« Tout commence quand une facture arrive »), quand il est réussi, pour qui, et quel service en répond : les services déjà nommés dans vos autres processus se proposent sous le champ. Sous le déclencheur, précisez si c'est *le calendrier*, *un message* ou *une condition* que l'on surveille (« le stock passe sous 10 ») : le cercle de début le montre.
2. **La première étape** : **« Raconter la première étape »**, puis choisissez ce qui se passe. Le plus souvent : *On fait quelque chose*. Remplissez **« Qui ? »** (« Comptable ») et **« Fait quoi ? »** avec un verbe et un objet (« vérifie la facture »).
3. **Et ensuite ?** : chaque étape se termine par ce bouton. Continuez comme vous l'expliqueriez à un nouvel arrivant.

Un champ **sur fond gris, avec un trait plein**, reste à compléter : cliquez dessus et écrivez. Une fois rempli, il redevient du texte, souligné d'un **pointillé** : cliquez dessus pour le changer.

**Et ensuite ?** propose six gestes, toujours dans le même ordre. Chacun pose aussitôt l'étape la plus courante ; un mot, juste dessous, la précise, et le symbole suit.

| Vous dites | Puis, s'il le faut, un mot | Le schéma pose |
|---|---|---|
| On fait quelque chose | une personne | un rectangle, dans le couloir de cette personne |
| | une personne, à l'écran | le même, marqué d'un petit personnage |
| | une personne, à la main (sans aucun logiciel) | le même, marqué d'une main |
| | un logiciel, seul | un rectangle avec un engrenage |
| | une règle, qu'on applique | un rectangle avec une petite table |
| On attend | une date, un délai | une horloge |
| | une réponse | une enveloppe vide ; un rectangle marqué d'une enveloppe vide si c'est un vrai travail |
| | qu'une condition soit vraie | une petite feuille lignée, dans un double cercle |
| | l'un ou l'autre, au premier arrivé | un losange marqué d'un pentagone |
| On prévient, étape clé franchie | quelqu'un au-dehors | une enveloppe pleine ; un rectangle marqué d'une enveloppe pleine si c'est un vrai travail |
| | le responsable, d'un problème (dans un sous-processus) | une pointe tournée vers le haut |
| | personne : une étape clé est franchie | un double cercle vide |
| Les chemins se séparent | un seul : une question se pose | un losange avec un chemin par réponse |
| | tous, en même temps | un losange marqué d'un **+**, qui s'ouvre et se referme |
| | un ou plusieurs, selon le cas | un losange marqué d'un **○** |
| On vérifie, et l'on recommence | | une boucle de reprise |
| On regroupe, on réutilise | des étapes, sous un nom | un cadre, que l'on peut replier |
| | un processus décrit ailleurs | un rectangle au bord épais |

Changer de mot garde le texte, les chemins et leurs étapes. Un mot qui effacerait ce que vous avez raconté est grisé : retirez d'abord ce qui ne convient plus.

**À l'écran, ou à la main ?** Vous n'avez pas à choisir : *une personne* suffit quand la façon de faire n'apprend rien au lecteur. *À l'écran* dit que le travail se fait dans un logiciel, qui en garde la trace ; *à la main*, qu'aucun logiciel n'intervient. Taper au clavier, c'est donc *à l'écran*.

**Deux chemins mènent à la même étape ?** Ne l'écrivez qu'une fois. Au bout de l'autre chemin, choisissez *on rejoint*, puis l'étape : « Vélo en stock ? Non » et « Vélo conforme ? Non » mènent toutes deux à « Prévenir le client ». La page ne propose que les étapes possibles. Pour recommencer un travail déjà fait, choisissez plutôt *On vérifie, et l'on recommence*.

**Le contrôle n'a pas que deux réponses ?** Dans *On vérifie, et l'on recommence*, « Le client accepte le devis ? » peut recevoir un *Oui*, un *À revoir*, mais aussi un *Non*. Sous la boucle, choisissez *+ Une autre réponse possible*, écrivez-la, racontez ce qu'on fait, puis dites où elle mène : *on reprend la suite*, *le processus se termine sur*, ou *on rejoint*. Une autre réponse sort toujours de la boucle : une seule réponse fait recommencer. Un récit qui contient une autre réponse, ou un *on rejoint*, ne s'ouvre pas dans une version plus ancienne de l'atelier.

**Une règle, ou une question ?** *Une règle, qu'on applique* donne un résultat : « Calculer la remise », d'après un barème. Les mêmes données donnent toujours le même résultat, et la règle peut changer sans toucher au schéma. Si le chemin dépend de ce résultat, racontez ensuite *Les chemins se séparent* : « La remise dépasse-t-elle 10 % ? ». Le coach demande où la règle est écrite tant qu'aucun document lu ni aucune précision ne le dit.

**Un instant, ou un travail ?** Sous *une réponse* et *quelqu'un au-dehors*, une question de plus. Un message qui part ou qui arrive est un instant : une enveloppe dans un cercle suffit. Si envoyer ou recevoir demande du travail (préparer un recommandé, réceptionner un colis), choisissez *un travail d'envoi* ou *un travail de réception*. L'étape devient un rectangle, comme les autres activités : elle peut tarder, échouer, se répéter, s'appuyer sur des documents. Dans les deux cas, dites avec qui : il aura sa piscine dans le schéma.

**Une étape clé, ou un travail ?** Une étape clé nomme ce qui est acquis : « Commande validée », « Dossier complet ». Personne n'y travaille et personne n'est prévenu : elle dit au lecteur où l'on en est. « Valider la commande », au contraire, est un travail : racontez-le avec *On fait quelque chose*. Quelques étapes clés suffisent ; une après chaque activité n'apprendrait rien.

**Une réponse, ou une condition ?** Une réponse, quelqu'un vous l'envoie. Une condition, personne ne l'annonce : il faut que quelqu'un, ou un logiciel, la surveille (« le stock passe sous 10 »). Si votre condition parle d'un délai ou d'une réponse, le coach demande si l'horloge ou l'enveloppe ne le dirait pas mieux. Dans *l'un ou l'autre*, le symbole devant chaque chemin est une liste : réponse, date ou condition (« le stock remonte, ou 8 jours »).

**On recommence, ou on relance ?** Si le résultat n'est pas bon et qu'il faut refaire, c'est *On vérifie, et l'on recommence*. Si le travail traîne et qu'on relance au bout de 3 jours, ce n'est pas une étape de plus : cela se dit sous l'étape concernée, avec *Et si… ?*, puis *le temps passe*.

**Ou dites-le avec vos mots** : sous les six gestes, décrivez ce qui se passe (« on attend la réponse, 8 jours au plus »). L'atelier propose trois gestes au plus ; rien n'est posé tant que vous n'en choisissez pas un. « Si ça traîne, on relance » se pose sous l'étape d'avant, que la proposition nomme. La recherche connaît une liste fixe de mots et marche sans réseau : si elle ne reconnaît rien, elle le dit.

**Un document, ou une base ?** Un document naît et circule avec le dossier : une facture, un bon de commande. Une base demeure une fois le processus fini, et d'autres processus s'en servent : le fichier clients, le stock, un registre. Choisissez *une base, un registre*, donnez-lui son nom, puis dites si l'on *consulte* ou si l'on *met à jour*. Le schéma pose un cylindre ; la pointe des pointillés dit si l'on y lit ou si l'on y écrit.

**Changer en…** : l'étape n'était pas ce que vous pensiez ? Le bouton aux deux carrés, à côté des flèches et de la croix, rouvre les six gestes. L'étape garde sa place, son acteur, son texte et ses notes. *On regroupe* et *On vérifie, et l'on recommence* la prennent en dedans, sans rien effacer. Si quelque chose doit disparaître, des documents ou un délai par exemple, la page le dit et vous décidez ; **Annuler** rend tout.

Sous l'étape choisie, trois questions au plus, toujours dans le même ordre. *Et si… ?* prévoit l'imprévu : *le temps passe*, *ça échoue*, *un message arrive*, *une condition devient vraie* (« le stock passe sous 10 » : personne ne l'annonce, on la surveille pendant tout le travail). Pour le temps, un message ou une condition, on dit ensuite si le travail *s'arrête* ou *continue* : le trait de l'horloge, de l'enveloppe ou de la feuille lignée est plein, ou en pointillés. Pour prévoir les deux, relancer à 5 jours et arrêter à 30, choisissez *le temps passe* une seconde fois. *Plusieurs fois ?* refait le travail *pour chaque élément d'une liste*, ou *tant que ce n'est pas fini*. *Avec quoi ?* joint un document lu ou produit, une base ou un registre, ou une précision (« au-delà de 5 000 €, double signature »).

Sur un sous-processus (*On regroupe, on réutilise*, puis *des étapes, sous un nom*), *Et si… ?* vaut pour toutes ses étapes ensemble : *un problème remonte*, que l'on traite à côté pendant que le sous-processus *continue*, ou qui fait qu'il *s'arrête* : l'étape qui fait remonter le problème est alors la dernière de son chemin, et le schéma la dessine comme une fin ; *le temps passe*, qui l'arrête au bout du délai, quelle que soit l'étape atteinte, ou le laisse continuer pendant qu'on relance ; *un message arrive*, à n'importe quelle étape, une annulation par exemple : là aussi, le sous-processus *s'arrête* ou *continue* ; *une condition devient vraie*, que l'on surveille pendant toutes ces étapes, avec les deux mêmes suites ; et *ça échoue*. Pour ce dernier cas, un chemin du sous-processus choisit au bout *le sous-processus échoue sur…* : un éclair dans le cadre, qui arrête tout ce qui y est en cours ; l'éclair posé sur le bord du cadre le rattrape, et l'on dit ce qu'on fait alors, puis si l'on reprend la suite ou si le processus se termine. L'exemple « Clôturer le mois » le montre : s'il manque un relevé, la clôture est reportée.

Sur un appel (*On regroupe, on réutilise*, puis *un processus décrit ailleurs*), *Et si… ?* propose *ça échoue* : le processus appelé n'a pas abouti ; *le temps passe* : il n'est pas fini à temps, on l'arrête, ou on le laisse continuer et l'on relance ; et *un message arrive* pendant qu'il se déroule, une annulation par exemple : il *s'arrête* ou *continue*. Ce qu'on fait alors se dit ici, dans le processus qui l'a lancé. Le schéma pose l'éclair, la minuterie ou l'enveloppe sur le bord de l'appel.

**Et si cela peut arriver n'importe quand ?** « Le client annule sa commande », « 60 jours ont passé depuis la demande » : cela ne dépend d'aucune étape. Sous le récit, choisissez *À tout moment, si… ?*, écrivez ce qui peut arriver, puis ce qu'on fait alors. C'est *un message*, *une date, un délai*, ou *une condition* que l'on surveille. Le processus *s'arrête* : tout ce qui est en cours est abandonné, on fait ce que vous avez prévu, et c'est fini. Ou il *continue*, et l'on s'en occupe à côté. Le schéma pose à droite un cadre en pointillés, qu'aucune flèche ne relie au reste. Si l'événement ne compte que pendant une étape, préférez *Et si… ?* sous cette étape.

**Pour chaque établissement, chaque dossier, chaque candidat…** Si une seule étape se refait, choisissez-la, puis *Plusieurs fois ?* et *pour chaque élément d'une liste*. S'il y en a plusieurs, rangez-les dans un sous-processus, puis répondez de même : dites de quelle liste il s'agit, et si on les traite l'un après l'autre ou tous en même temps. Si ce travail est déjà décrit dans un autre processus, appelez-le, puis répondez de même. La suite ne démarre qu'une fois tous les éléments traités. Le pas à pas n'en suit qu'un, et le dit.

**Pour chaque, tant que, ou on recommence ?** Si la liste est connue (chaque ligne, chaque candidat), c'est *pour chaque élément d'une liste*. Si l'on refait la même chose sans savoir combien de fois (« tant que le client n'a pas répondu au téléphone »), c'est *tant que ce n'est pas fini* : écrivez la condition, le schéma pose une petite flèche en boucle en bas du rectangle. Le travail est fait une première fois, puis recommence tant que la condition est vraie. Si quelqu'un contrôle et qu'il faut corriger avant de refaire, préférez *On vérifie, et l'on recommence* : le contrôle et la correction se voient alors sur le schéma.

Face à chaque réponse d'une question, et à chaque cas de « selon le cas », le bouton **Sinon** désigne le chemin à suivre quand aucun des autres ne convient. Un seul par question ; il peut se passer de mot, et même d'étape. L'atelier ne le pose jamais de lui-même : si vous écrivez « Autre », le coach demande seulement si c'est ce que vous voulez dire.

**Le coach** commente au fil de l'écriture : un intitulé sans verbe, ou trop long pour sa boîte (toutes ont la même taille ; le schéma coupe ce qui dépasse, le récit garde tout), un acteur manquant, une question sans réponse, une réponse puis un délai attendus l'un après l'autre alors que le premier arrivé suffirait peut-être. Ses conseils jugent la forme du récit, pas sa justesse : c'est à vous de dire si le processus est vrai.

Un conseil ne vaut pas chez vous ? Dépliez-le, choisissez **Écarter…** et dites pourquoi : le motif est obligatoire et reste dans le fichier du processus. Les conseils écartés se relisent en bas du récit, sous **Conseils écartés**, d'où chacun peut être rétabli. Si l'étape concernée change, le conseil revient, avec le motif donné la première fois : à vous de dire s'il vaut toujours.

Une erreur ? **Annuler** (⌘Z ou Ctrl+Z) défait le dernier geste.

### Renommer partout

Un service change de nom, ou deux personnes ont écrit « Chargé RH » et « Chargée RH » : ouvrez la liste **Processus**, puis **Renommer partout…** (ou cliquez un intervenant en tête du récit). Choisissez le nom, écrivez le nouveau, **cochez les endroits** où il s'applique, puis validez.

L'atelier ne décide rien : aucun endroit n'est coché d'avance, et les noms qui se ressemblent sont une question, pas une correction. Avant de valider, il dit si deux couloirs vont se réunir, si des cas rejoués seront à refaire, et quelles phrases citent le nom sans changer. **Annuler** défait tout d'un coup. Chaque processus modifié s'enregistre ensuite dans son propre fichier.

## 3. Lire le schéma

Le schéma à droite est **calculé** : on ne le dessine pas, on ne le déplace pas. Il change dès que le récit change.

- **Cliquez sur un symbole** : le panneau « Lire le schéma » dit ce qu'il signifie et ce qu'il faut en retenir.
- **La légende** liste les symboles présents ; choisissez-en un pour le repérer dans le schéma.
- **Tous les symboles**, dans la légende dépliée, ouvre la planche de ce que l'atelier sait dessiner, rangée par la façon de le raconter. Choisissez un symbole pour lire sa règle ; ceux de votre schéma sont signalés.
- **« Qui intervient »** : survolez un acteur pour voir ses étapes et son couloir.
- **Ce que le schéma ne peut pas encore dire juste** : sous le schéma, l'atelier signale ce qui n'a pas de sens en BPMN (une étape jamais atteinte, un arrêt dans un bloc « en même temps »), avec ce qu'il faut faire.

Le bouton de mise en page replie le récit ou met le schéma en plein écran.

**Plus de place pour l'un ou pour l'autre ?** Glissez la poignée entre le récit et le schéma. Au clavier : les flèches, une fois la poignée atteinte. Un double-clic rend la largeur d'origine. Votre réglage est retenu sur ce poste.

**Un grand schéma ?** Les boutons à côté l'agrandissent, le réduisent ou le montrent en entier ; un clic sur le pourcentage ramène à 100 %. **Ctrl** (ou **⌘**) et la molette font de même, là où est le pointeur. Tant que le schéma dépasse, une mini-carte encadre la zone affichée : cliquez-y, ou glissez, pour vous déplacer. On peut aussi glisser le schéma lui-même à la souris. Lâché en plein geste, il continue un peu sur son élan ; un appui l'arrête. L'image exportée n'en dépend pas.

## 4. Dérouler un cas réel

**« Vérifier pas à pas »** fait circuler un jeton dans le schéma, étape par étape. À chaque question, vous choisissez la réponse.

Le plus utile est de **suivre un cas qui a vraiment eu lieu** : nommez-le (« facture Dupont du 2 décembre »), déroulez-le, puis dites si c'est bien ce qui s'est passé. Un écart se note et reste avec le processus. Un schéma bien formé peut être faux : seul ce rejeu le montre.

## 5. Enregistrer et partager

| Pour | Faire |
|---|---|
| Garder un processus hors du navigateur | **Enregistrer** : un fichier `.processus.json`, qui se rouvre par **Menu**, **Ouvrir…** |
| Travailler avec des collègues | **Menu**, **Dossier partagé…** : choisissez un dossier partagé (réseau, synchronisé) ; chacun y enregistre, et l'atelier relit ce que les autres ont fait |
| Dire où en est un processus | **Avancement** : en cours, à relire, validé. **Vous signez** : votre nom accompagne vos enregistrements |

Le dossier partagé demande Chrome ou Edge ; ailleurs, le bouton n'apparaît pas et l'on échange des fichiers. Si deux personnes ont enregistré le même processus, rien n'est écrasé : l'atelier demande laquelle garder, ou garde les deux.

## 6. Exporter et importer

Le menu **« Ce processus »** exporte :

- **le schéma en BPMN 2.0** (`.bpmn`), à ouvrir dans un outil de modélisation, avec les processus appelés ;
- **le schéma en image** (`.svg`), net à toute taille, à poser dans un wiki, un README ou un document ; toujours en couleurs de jour ;
- **la procédure rédigée** (`.md`), le récit mis au propre, pour qui ne lit pas les schémas. Elle montre l'image du schéma : deux fichiers sortent ensemble, à garder dans le même dossier. Si le navigateur demande d'autoriser plusieurs téléchargements, acceptez.

**Dans GitLab** (ou GitHub, Gitea) : déposez la procédure et son image dans le même dossier du dépôt ; en ouvrant le `.md`, on lit le schéma et les étapes sur une même page. Pour montrer le schéma dans un autre fichier Markdown : `![Schéma](mon-processus.svg)`. L'image ne suit pas le récit toute seule : exportez-la de nouveau après un changement.

L'export part sans revenir : une retouche faite dans un autre outil ne revient pas telle quelle dans l'atelier. Si ce schéma a été rendu exécutable entre-temps (Camunda, par exemple), les réglages posés pour le moteur ne sont pas gardés quand on le rouvre ici : le rapport le dit et nomme les étapes concernées. Conservez le fichier d'origine.

**Menu**, **Ouvrir…** accepte aussi un schéma `.bpmn` venu d'un autre outil. L'atelier le raconte en récit et redessine le schéma ; un rapport dit ce qui a été approché, laissé de côté ou refusé, et pourquoi. Quand plusieurs questions mènent à une même étape, elle n'est écrite qu'une fois et les autres chemins disent *on rejoint*. Deux ronds de lien du même nom sont lus comme la flèche qu'ils remplacent. Une boucle dont la question a plus de deux réponses se relit aussi. Restent refusés, avec la raison : une boucle où plusieurs réponses font recommencer, un secours qui reprend la suite plus loin, des chemins qui se croisent entre travaux menés en même temps. La mise en page n'est pas reprise.

## 7. Au clavier et au lecteur d'écran

Tout se fait au clavier. **Alt + ↑ / ↓** passe d'une étape à l'autre, **Entrée** fait avancer le déroulement, **Échap** quitte le plein écran. Les liens d'évitement mènent au récit et au schéma. L'atelier existe en français et en anglais et en mode jour et nuit : tout est dans **« Menu »**.
