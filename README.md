<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/candyBPM-sombre.png">
    <img src="docs/images/candyBPM-clair.png" alt="candyBPM" width="360">
  </picture>
</p>

<p align="center"><strong>Racontez votre processus. Le diagramme BPMN se calcule.</strong></p>

<p align="center">Français · <a href="README.en.md">English</a></p>

candyBPM s'adresse aux personnes qui connaissent leur métier, pas le BPMN. Vous décrivez le travail en étapes, avec vos mots : « la comptable vérifie la facture », « une question se pose ». Le diagramme BPMN 2.0 est calculé à partir de ce récit : il est toujours bien formé, et chaque symbole s'explique à l'écran.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/apercu-nuit-fr.png">
  <img src="docs/images/apercu-fr.png" alt="Un processus raconté à gauche, son diagramme calculé à droite">
</picture>

## L'essayer

1. Téléchargez `candyBPM.html` depuis la [dernière version publiée](../../releases/latest).
2. Ouvrez le fichier avec Chrome ou Edge, par un double-clic.
3. Suivez le [mode d'emploi](docs/mode-d-emploi.md) : dix minutes pour un premier processus.

## Ce qui le distingue

- **Un seul fichier.** Pas de serveur, pas de compte, pas d'installation.
- **Rien ne quitte votre poste.** La page ne charge rien et n'envoie rien.
- **À plusieurs, par un dossier partagé.** Chaque processus est un fichier ; rien ne s'écrase en silence.
- **Export BPMN 2.0**, à ouvrir dans les outils du marché.

Dans Safari et Firefox, l'enregistrement passe par un téléchargement, faute d'accès direct au dossier.

## Construire depuis les sources

Il faut Node 22 et pnpm 11.

```bash
pnpm install --frozen-lockfile
pnpm verifier      # typage puis tests
pnpm interface     # écrit apps/atelier/dist/index.html
```

Le code est écrit en français, la langue de ses premiers utilisateurs. Le [glossaire](docs/glossaire.md) donne pour chaque mot le nom officiel de la norme BPMN 2.0.

## Contribuer

Les signalements et les idées sont bienvenus, par un ticket. Le projet n'accepte pas de code extérieur pour l'instant : voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Code source disponible sous licence [PolyForm Shield 1.0.0](LICENSE.md) : vous pouvez l'utiliser, le copier et l'adapter, y compris en entreprise, sauf pour fournir un produit qui concurrence candyBPM. Ce n'est pas une licence « open source » au sens de l'OSI. Les composants embarqués gardent leurs propres licences : [mentions](MENTIONS-TIERCES.md).
