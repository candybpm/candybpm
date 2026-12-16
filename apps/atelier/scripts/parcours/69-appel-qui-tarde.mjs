/** « Et si… ? » sous un appel : le processus appelé tarde. On l'arrête, ou on relance en le laissant continuer. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, cliquerLePas, ceQuiSePasse, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

export const parcours = [
  {
    id: 'P69',
    titre: 'Le processus appelé tarde : la minuterie sur le bord de l’appel, arrêter ou relancer, la lecture, le pas à pas, avec l’échec, l’aller-retour BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const suite = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      const centrer = (symbole) => symbole.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await suite.getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await onglet.locator('[data-mot]').getByText('un processus décrit ailleurs', { exact: true }).click();
      await p.attendre(250);
      const appel = onglet.locator('li[data-etape]').first();
      await appel.locator('input').first().fill('Gestionnaire de paie');
      const choix = appel.locator('select').first();
      await choix.selectOption({ index: 1 });
      const nom = (await choix.locator('option:checked').innerText()).replace(/ \(.*\)$/, '');

      // Le délai : on arrête le processus appelé.
      await appel.getByRole('button', { name: 'Et si… ?' }).click();
      await p.attendre(200);
      await p.capture('les-mots', appel);
      await appel.getByRole('button', { name: 'le temps passe', exact: true }).click();
      await p.attendre(250);
      const delai = appel.locator('li[data-imprevu="delai"]');
      await p.voir('Si ce processus prend trop de temps :', delai);
      await p.voir('on l’arrête là et l’on fait plutôt', delai);
      await delai.getByRole('textbox', { name: 'Au bout de combien de temps ?' }).fill('5 jours ouvrés');
      await delai.getByRole('button', { name: /\+ / }).last().click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await delai.locator('li[data-etape]').last().locator('input, textarea').nth(0).fill('Service RH');
      await delai.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Décider sans attendre');
      await p.attendre(300);
      const panneau = await p.lireLeSymbole(/^Minuterie de bordure\./);
      await p.voir(`Si le processus appelé « ${nom} » dépasse le délai « 5 jours ouvrés », on l’arrête, où qu’il en soit`, panneau);
      const pas = 'Le processus appelé prend trop de temps : « 5 jours ouvrés »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      p.verifier(norm(await ceQuiSePasse(p)).includes('La minuterie posée sur le bord de l’appel l’arrête'), `Le pas à pas devait dire que la minuterie arrête le processus appelé ; il dit : ${norm(await ceQuiSePasse(p))}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
      await p.attendre(200);

      // L'autre effet : il continue, et l'on relance ; les étapes écrites restent.
      await delai.getByText('continue, et l’on relance', { exact: true }).click();
      await p.attendre(250);
      const relance = appel.locator('li[data-imprevu="relance"]');
      await p.voir('Si ce processus traîne :', relance);
      await p.voir('on relance, sans l’arrêter', relance);
      await p.voir('le processus appelé, lui, continue', relance);
      p.verifier((await relance.getByRole('textbox', { name: 'Fait quoi ?' }).inputValue()) === 'Décider sans attendre', 'Les étapes déjà écrites devaient rester.');
      await p.capture('relance', appel);
      const enPointilles = await p.lireLeSymbole(/^Minuterie de bordure non interruptive\./);
      await p.voir('on relance par ce chemin, sans l’arrêter : il continue en même temps', enPointilles);
      await p.capture('lecture', enPointilles);

      // Les trois bords ensemble, sur un appel répété : rien ne se recouvre.
      for (const [mot, nature, etiquette, texte] of [
        ['le temps passe', 'delai', 'Au bout de combien de temps ?', '10 jours ouvrés'],
        ['ça échoue', 'echec', 'Quel échec ?', 'Compte refusé'],
      ]) {
        await choix.click();
        await onglet.keyboard.press('Escape');
        await appel.getByRole('button', { name: 'Et si… ?' }).first().click();
        await p.attendre(150);
        await appel.getByRole('button', { name: mot, exact: true }).first().click();
        await p.attendre(250);
        await appel.locator(`li[data-imprevu="${nature}"]`).getByRole('textbox', { name: etiquette }).fill(texte);
      }
      await appel.getByRole('button', { name: 'Plusieurs fois ?' }).first().click();
      await appel.getByRole('button', { name: 'pour chaque élément d’une liste' }).click();
      await appel.getByRole('textbox', { name: 'Pour chaque quoi ?' }).fill('établissement');
      await p.attendre(300);
      await p.rienChoisir();
      await centrer(p.symbole(/^Minuterie de bordure\. /));
      await p.capture('trois-bords');
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const id = bpmn.contenu.match(/<bpmn:callActivity id="([^"]+)"/)?.[1];
      for (const arrete of ['true', 'false'])
        p.verifier(new RegExp(`<bpmn:boundaryEvent [^>]*attachedToRef="${id}" cancelActivity="${arrete}"[^>]*>[\\s\\S]*?<bpmn:timerEventDefinition`).test(bpmn.contenu), `Le BPMN devait porter la minuterie (cancelActivity="${arrete}") sur l’appel.`);
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'paie.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier((await recit.locator('li[data-imprevu]').count()) === 3, 'Le récit relu devait garder les trois imprévus de l’appel.');
    },
  },
];
