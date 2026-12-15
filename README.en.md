<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/candyBPM-sombre.png">
    <img src="docs/images/candyBPM-clair.png" alt="candyBPM" width="360">
  </picture>
</p>

<p align="center"><strong>Describe your process. The BPMN diagram is computed.</strong></p>

<p align="center"><a href="README.md">Français</a> · English</p>

candyBPM is for people who know their job, not BPMN. You describe the work step by step, in your own words: "the accountant checks the invoice", "a question comes up". The BPMN 2.0 diagram is computed from that narrative: it is always well-formed, and every symbol is explained on screen.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/apercu-nuit-en.png">
  <img src="docs/images/apercu-en.png" alt="A process described on the left, its computed diagram on the right">
</picture>

## Try it

1. Download `candyBPM.html` from the [latest release](../../releases/latest).
2. Open the file with Chrome or Edge, with a double-click.
3. Switch the interface to English with the language button, top right.

The user guide is in French for now: [mode d'emploi](docs/mode-d-emploi.md).

## What makes it different

- **A single file.** No server, no account, no installation.
- **Nothing leaves your computer.** The page loads nothing and sends nothing.
- **Teamwork through a shared folder.** Each process is a file; nothing is overwritten silently.
- **BPMN 2.0 export**, to open in the usual modelling tools.

In Safari and Firefox, saving goes through a download, as they give no direct access to the folder.

## Build from source

You need Node 22 and pnpm 11.

```bash
pnpm install --frozen-lockfile
pnpm verifier      # type check, then tests
pnpm interface     # writes apps/atelier/dist/index.html
```

The code is written in French, the language of its first users. The [glossary](docs/glossaire.md) maps its vocabulary to the official BPMN 2.0 names.

## Contributing

Bug reports and ideas are welcome as issues. The project does not accept outside code for now: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Source available under the [PolyForm Shield 1.0.0](LICENSE.md) licence: you may use, copy and adapt it, including within a company, except to provide a product that competes with candyBPM. It is not an "open source" licence as defined by the OSI. Bundled components keep their own licences: [notices](MENTIONS-TIERCES.md).
