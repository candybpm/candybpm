/** Ouvrir un schéma d'un autre outil dont le contrôle de boucle a trois réponses, puis rouvrir l'export qu'on en tire. */

const tache = (id, nom) => `<bpmn:task id="${id}" name="${nom}" />`;
const FLECHES = [
  ['debut', 'devis'], ['devis', 'accord'],
  ['accord', 'rendre', 'Non'], ['accord', 'noter', 'À revoir'], ['accord', 'reparer', 'Oui'],
  ['noter', 'devis'], ['rendre', 'rendu'], ['reparer', 'prevenir'], ['prevenir', 'repare'],
];
const VELO = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">
  <bpmn:process id="P" name="Réparer un vélo">
    <bpmn:startEvent id="debut" name="Un client dépose son vélo" />
    ${tache('devis', 'Établir le devis')}<bpmn:exclusiveGateway id="accord" name="Le client accepte le devis ?" />
    ${tache('noter', 'Noter ce qui ne convient pas')}${tache('rendre', 'Rendre le vélo en l’état')}${tache('reparer', 'Réparer le vélo')}${tache('prevenir', 'Prévenir le client')}
    <bpmn:endEvent id="rendu" name="Vélo rendu sans réparation" /><bpmn:endEvent id="repare" name="Vélo réparé" />
    ${FLECHES.map(([de, vers, nom], i) => `<bpmn:sequenceFlow id="f${i}" sourceRef="${de}" targetRef="${vers}"${nom ? ` name="${nom}"` : ''} />`).join('')}
  </bpmn:process>
</bpmn:definitions>`;

export const parcours = [
  {
    id: 'P87',
    titre: 'On ouvre un schéma dont la boucle a trois réponses : le récit les raconte, le schéma les dessine, et l’export se rouvre',
    jouer: async (p) => {
      const { onglet } = p;
      const ouvrir = (contenu) => onglet.locator('input[type="file"]').first().setInputFiles({ name: 'reparer.bpmn', mimeType: 'application/xml', buffer: Buffer.from(contenu) });
      const verifier = async (quand) => {
        p.verifier((await onglet.getByText('n’a pas été importé').count()) === 0, `${quand} : aucun refus ne devait être annoncé.`);
        const boucle = onglet.locator('li[data-etape]').filter({ has: onglet.getByText('puis on refait le travail ci-dessus.') });
        await boucle.waitFor();
        p.verifier((await boucle.getByRole('textbox', { name: 'Réponse qui fait recommencer' }).inputValue()) === 'À revoir', `${quand} : « À revoir » devait faire recommencer.`);
        const non = boucle.locator('[data-chemin]').filter({ has: onglet.getByRole('textbox', { name: 'Réponse', exact: true }) });
        p.verifier((await non.count()) === 1, `${quand} : la boucle devait avoir une seule autre réponse.`);
        p.verifier((await non.getByRole('textbox', { name: 'Réponse', exact: true }).inputValue()) === 'Non', `${quand} : cette autre réponse devait être « Non ».`);
        p.verifier((await non.getByRole('textbox', { name: 'Fait quoi ?' }).first().inputValue()) === 'Rendre le vélo en l’état', `${quand} : « Non » devait garder son étape.`);
        for (const nom of ['Établir le devis', 'Noter ce qui ne convient pas', 'Rendre le vélo en l’état', 'Réparer le vélo', 'Prévenir le client']) {
          const n = await p.schema().getByRole('button', { name: new RegExp(`« ${nom} »`) }).count();
          p.verifier(n === 1, `${quand} : « ${nom} » devait être dessiné une fois ; il l’est ${n} fois.`);
        }
        p.verifier((await p.symbole(/^Passerelle exclusive, contrôle de boucle/).count()) === 1, `${quand} : un seul losange devait porter les trois réponses.`);
        return non;
      };

      await ouvrir(VELO);
      const non = await verifier('À l’ouverture');
      await p.attendre(600);
      await p.capture('1-schema');
      await non.scrollIntoViewIfNeeded();
      await p.capture('2-recit');

      // L'export de ce récit se rouvre de la même façon.
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const { contenu } = await p.telecharger(() => onglet.getByRole('menuitem', { name: /BPMN/ }).or(onglet.getByRole('button', { name: /BPMN/ })).first().click());
      await ouvrir(contenu);
      await p.attendre(600);
      await verifier('À la réouverture');
    },
  },
];
