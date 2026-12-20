/** Ouvrir un schéma d'un autre outil où deux questions mènent aux deux mêmes étapes : elles ne s'écrivent qu'une fois. */

const tache = (id, nom) => `<bpmn:task id="${id}" name="${nom}" />`;
const question = (id, nom) => `<bpmn:exclusiveGateway id="${id}" name="${nom}" />`;
const FLECHES = [
  ['debut', 'commande'], ['commande', 'stock'],
  ['stock', 'conforme', 'Oui'], ['stock', 'autre', 'Non'],
  ['conforme', 'preparer', 'Oui'], ['conforme', 'prevenir', 'Non'],
  ['autre', 'preparer', 'Oui'], ['autre', 'prevenir', 'Non'],
  ['prevenir', 'annulee'], ['preparer', 'part'], ['arrive', 'remettre'], ['remettre', 'remis'],
];
const lien = (sens, id) => `<bpmn:intermediate${sens}Event id="${id}" name="Au comptoir"><bpmn:linkEventDefinition name="Au comptoir" /></bpmn:intermediate${sens}Event>`;
const VELO = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">
  <bpmn:process id="P" name="Vendre un vélo">
    <bpmn:startEvent id="debut" name="Un client choisit un vélo" />
    ${tache('commande', 'Prendre la commande')}${question('stock', 'Vélo en stock ?')}${question('conforme', 'Vélo conforme ?')}${question('autre', 'Un autre vélo convient ?')}
    ${tache('prevenir', 'Prévenir le client')}${tache('preparer', 'Préparer le vélo')}${lien('Throw', 'part')}${lien('Catch', 'arrive')}${tache('remettre', 'Remettre le vélo')}
    <bpmn:endEvent id="annulee" name="Commande annulée" /><bpmn:endEvent id="remis" name="Vélo remis" />
    ${FLECHES.map(([de, vers, nom], i) => `<bpmn:sequenceFlow id="f${i}" sourceRef="${de}" targetRef="${vers}"${nom ? ` name="${nom}"` : ''} />`).join('')}
  </bpmn:process>
</bpmn:definitions>`;

export const parcours = [
  {
    id: 'P85',
    titre: 'On ouvre un schéma où deux questions mènent aux mêmes étapes : chacune est écrite une fois, un chemin la rejoint, et les liens sont suivis',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.locator('input[type="file"]').first().setInputFiles({ name: 'velo.bpmn', mimeType: 'application/xml', buffer: Buffer.from(VELO) });
      const choix = onglet.getByRole('combobox', { name: 'Étape que l’on rejoint' });
      await choix.first().waitFor();
      for (const nom of ['Prévenir le client', 'Préparer le vélo', 'Remettre le vélo']) {
        const n = await p.schema().getByRole('button', { name: new RegExp(`« ${nom} »`) }).count();
        p.verifier(n === 1, `« ${nom} » devait être dessiné une fois ; il l’est ${n} fois.`);
      }
      p.verifier((await choix.count()) === 1, 'Un seul chemin devait rejoindre une étape écrite ailleurs.');
      const dit = await choix.evaluate((s) => s.selectedOptions[0]?.textContent ?? '');
      p.verifier(dit.startsWith('Prévenir le client'), `Ce chemin devait rejoindre « Prévenir le client » ; il dit « ${dit} ».`);
      p.verifier((await onglet.getByText('n’a pas été importé').count()) === 0, 'Aucun refus ne devait être annoncé.');
      await p.attendre(600);
      await p.capture('1-importe');
      await choix.scrollIntoViewIfNeeded();
      await p.capture('2-le-chemin-qui-rejoint');
    },
  },
];
