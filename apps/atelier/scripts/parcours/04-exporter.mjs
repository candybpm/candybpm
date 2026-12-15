/** PR #6 : exporter le schéma en BPMN 2.0, processus appelés compris, et la procédure rédigée dans la langue de l'écran. */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { BpmnModdle } from 'bpmn-moddle';
import { lisible } from './01-premier-ecran.mjs';

/** La copie des schémas XSD de BPMN 2.0 que livre bpmn-moddle, comme dans tests/diffusion.test.ts. */
const XSD = join(dirname(createRequire(import.meta.url).resolve('bpmn-moddle/package.json')), 'resources/bpmn/xsd/BPMN20.xsd');

/** Le diagnostic de xmllint contre les XSD : vide si le fichier est conforme, `null` si xmllint manque. */
const contreLesSchemas = (chemin) => {
  try {
    execFileSync('xmllint', ['--noout', '--schema', XSD, chemin], { stdio: ['ignore', 'pipe', 'pipe'] });
    return '';
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    return String(e.stderr);
  }
};

/** Ouvre « Exporter ▾ » et choisit une entrée ; rend le fichier téléchargé. */
const exporter = async (p, entree) => {
  await p.onglet.locator('summary', { hasText: /^(Exporter|Export)\b/ }).click();
  return p.telecharger(() => p.onglet.getByRole('button', { name: entree }).first().click());
};

export const parcours = [
  {
    id: 'P04',
    titre: 'Exporter : le BPMN 2.0 valide avec ses processus appelés, la procédure en français puis en anglais',
    jouer: async (p) => {
      const { onglet } = p;

      // Le schéma en BPMN 2.0, depuis « Accueillir un nouveau collaborateur », qui lance « Commander auprès d'un fournisseur ».
      const bpmn = await exporter(p, /^Le schéma en BPMN 2\.0/);
      p.verifier(bpmn.nom === 'accueillir-un-nouveau-collaborateur.bpmn', `Le fichier devait s’appeler accueillir-un-nouveau-collaborateur.bpmn ; il s’appelle ${bpmn.nom}.`);
      const { rootElement, warnings } = await new BpmnModdle().fromXML(bpmn.contenu);
      p.verifier(!warnings.length, `bpmn-moddle devait relire le fichier sans avertissement ; il dit : ${warnings.map((w) => w.message).join(' ; ')}`);
      const processus = rootElement.rootElements.filter((e) => e.$type === 'bpmn:Process');
      const noms = processus.map((e) => e.name);
      p.verifier(
        processus.length === 2 && noms.includes('Accueillir un nouveau collaborateur') && noms.includes('Commander auprès d’un fournisseur'),
        `Le fichier devait contenir le processus et celui qu’il appelle ; il contient : ${noms.join(', ')}.`,
      );
      const ids = [...bpmn.contenu.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
      const doublons = ids.filter((id, i) => ids.indexOf(id) !== i);
      p.verifier(!doublons.length, `Les identifiants devaient être uniques ; en double : ${[...new Set(doublons)].join(', ')}.`);
      const malFormes = ids.filter((id) => !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id));
      p.verifier(!malFormes.length, `Les identifiants devaient être des NCName ; fautifs : ${malFormes.join(', ')}.`);
      const xsd = contreLesSchemas(bpmn.chemin);
      // Sans xmllint sur la machine, la conformité XSD reste à la CI (tests/diffusion.test.ts) : on le dit, sans échouer.
      if (xsd === null) console.log('    (xmllint absent : la validation XSD est laissée à la CI)');
      else p.verifier(xsd === '', `Le fichier devait être conforme aux XSD de BPMN 2.0 ; xmllint dit : ${xsd.slice(0, 400)}`);

      // La procédure rédigée, en français (comparée à l'espace insécable près : elle en met devant les deux-points).
      const procedure = await exporter(p, /^La procédure rédigée/);
      p.verifier(procedure.nom === 'accueillir-un-nouveau-collaborateur.md', `La procédure devait s’appeler accueillir-un-nouveau-collaborateur.md ; elle s’appelle ${procedure.nom}.`);
      for (const attendu of ['# Accueillir un nouveau collaborateur', 'Tout commence quand', '## Étapes', 'C’est réussi quand', '**Manager** se demande : La période d’essai est-elle concluante ?', 'Commander auprès d’un fournisseur'])
        p.verifier(lisible(procedure.contenu).includes(lisible(attendu)), `La procédure française devait contenir « ${attendu} ».`);

      // En anglais, la procédure suit la langue de l'écran ; le texte du récit reste celui de la personne.
      await onglet.getByRole('button', { name: 'EN — Switch to English' }).click();
      const enAnglais = await exporter(p, /^The written procedure/);
      p.verifier(enAnglais.nom.endsWith('.md'), `La procédure anglaise devait être un fichier .md ; c’est ${enAnglais.nom}.`);
      for (const attendu of ['It all starts when', '## Steps', 'It succeeds when', '**Manager** asks: La période d’essai est-elle concluante ?'])
        p.verifier(lisible(enAnglais.contenu).includes(lisible(attendu)), `La procédure anglaise devait contenir « ${attendu} ».`);
      for (const absent of ['## Étapes', 'Tout commence quand', 'se demande :'])
        p.verifier(!lisible(enAnglais.contenu).includes(lisible(absent)), `La procédure anglaise ne devait plus contenir « ${absent} ».`);
    },
  },
];
