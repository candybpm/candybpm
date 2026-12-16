/** « Et si… ? » sous un appel : un message arrive pendant que le processus appelé se déroule. Il l'arrête, ou se traite à côté. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, cliquerLePas, ceQuiSePasse, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

export const parcours = [
  {
    id: 'P70',
    titre: 'Un message pendant le processus appelé : l’enveloppe sur le bord de l’appel, arrêter ou traiter à côté, la lecture, le pas à pas, les quatre bords, l’aller-retour BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const suite = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await suite.getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await onglet.locator('[data-mot]').getByText('un processus décrit ailleurs', { exact: true }).click();
      await p.attendre(250);
      const appel = onglet.locator('li[data-etape]').first();
      await appel.locator('input').first().fill('Vendeur');
      const choix = appel.locator('select').first();
      await choix.selectOption({ index: 1 });
      const nom = (await choix.locator('option:checked').innerText()).replace(/ \(.*\)$/, '');

      // Il arrête le processus appelé.
      await appel.getByRole('button', { name: 'Et si… ?' }).click();
      await p.attendre(200);
      await appel.getByRole('button', { name: 'un message arrive', exact: true }).click();
      await p.attendre(250);
      const message = appel.locator('li[data-imprevu="message"]');
      await p.voir('on arrête ce processus et l’on fait plutôt', message);
      await message.getByRole('textbox', { name: 'Quel message peut arriver pendant que ce processus se déroule ?' }).fill('Commande annulée');
      await message.getByRole('button', { name: /\+ / }).last().click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await message.locator('li[data-etape]').last().locator('input, textarea').nth(0).fill('Vendeur');
      await message.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Rembourser');
      await p.attendre(300);
      await p.voir(`Si ce message arrive pendant que se déroule le processus appelé « ${nom} », « Commande annulée », on l’arrête`, await p.lireLeSymbole(/^Message de bordure\./));
      const pas = 'Le message arrive et arrête le processus appelé : « Commande annulée »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      p.verifier(norm(await ceQuiSePasse(p)).includes('L’enveloppe posée sur le bord de l’appel l’arrête'), `Le pas à pas devait dire que le message arrête le processus appelé ; il dit : ${norm(await ceQuiSePasse(p))}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
      await p.attendre(200);

      // Il se traite à côté ; les étapes écrites restent.
      await message.getByText('continue', { exact: true }).click();
      await p.attendre(250);
      await p.voir('on le traite, sans arrêter ce processus', message);
      await p.voir('le processus appelé, lui, continue', message);
      p.verifier((await message.getByRole('textbox', { name: 'Fait quoi ?' }).inputValue()) === 'Rembourser', 'Les étapes déjà écrites devaient rester.');
      await p.capture('a-cote', appel);
      const panneau = await p.lireLeSymbole(/^Message de bordure non interruptif\./);
      await p.voir('sans arrêter le processus appelé : il continue en même temps', panneau);
      await p.capture('lecture', panneau);

      // Les quatre bords ensemble : rien ne se recouvre.
      for (const [mot, nature, etiquette, texte] of [
        ['le temps passe', 'delai', 'Au bout de combien de temps ?', '10 jours ouvrés'],
        ['le temps passe', 'relance', null, '5 jours ouvrés'],
        ['ça échoue', 'echec', 'Quel échec ?', 'Stock épuisé'],
      ]) {
        await choix.click();
        await onglet.keyboard.press('Escape');
        await appel.getByRole('button', { name: 'Et si… ?' }).first().click();
        await p.attendre(150);
        await appel.getByRole('button', { name: mot, exact: true }).first().click();
        await p.attendre(250);
        const bloc = appel.locator(`li[data-imprevu="${nature}"]`);
        await (etiquette ? bloc.getByRole('textbox', { name: etiquette }) : bloc.getByRole('textbox').first()).fill(texte);
      }
      p.verifier((await appel.getByRole('button', { name: 'Et si… ?' }).count()) === 0, 'Tout est prévu : « Et si… ? » devait disparaître.');
      await p.attendre(300);
      await p.rienChoisir();
      await p.symbole(/^Message de bordure non interruptif\. /).evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
      await p.capture('quatre-bords');
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const id = bpmn.contenu.match(/<bpmn:callActivity id="([^"]+)"/)?.[1];
      p.verifier(new RegExp(`<bpmn:boundaryEvent [^>]*attachedToRef="${id}" cancelActivity="false"[^>]*>(?:(?!</bpmn:boundaryEvent>)[\\s\\S])*<bpmn:messageEventDefinition`).test(bpmn.contenu), 'Le BPMN devait porter le message non interruptif sur l’appel.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'vente.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier((await recit.locator('li[data-imprevu]').count()) === 4, 'Le récit relu devait garder les quatre imprévus de l’appel.');
    },
  },
];
