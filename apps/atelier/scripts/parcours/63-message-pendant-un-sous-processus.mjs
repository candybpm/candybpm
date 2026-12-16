/** « Et si… ? », un message arrive pendant tout un sous-processus : l'enveloppe posée sur le bord du cadre. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, champVide, choisirEtape, cliquerLePas, ceQuiSePasse, ecrire, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

const pointillee = (symbole) => symbole.locator('circle[stroke-dasharray]').count().then((n) => n > 0);

export const parcours = [
  {
    id: 'P63',
    titre: 'Un message arrive pendant tout un sous-processus : il l’arrête ou se traite à côté, le flux du partenaire, cinq événements, replié, le pas à pas, l’aller-retour BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const suite = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      const faire = async (zone, bouton, quoi, qui) => {
        await zone.getByRole('button', { name: bouton }).last().click();
        await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
        await p.attendre(200);
        await zone.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill(quoi);
        if (qui) await zone.locator('li[data-etape]').last().locator('input, textarea').nth(0).fill(qui);
      };
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await suite.getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await p.attendre(250);
      const sp = onglet.locator('li[data-etape]').first();
      await sp.locator('input, textarea').nth(0).fill('Magasinier');
      await sp.locator('input, textarea').nth(1).fill('Préparer la commande');
      for (const geste of ['Prélever les articles', 'Emballer', 'Étiqueter']) await faire(sp, /Quelle est la première étape du sous-processus|Et ensuite \?/, geste);
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await onglet.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Expédier');

      // « Et si… ? » a cinq mots sous un sous-processus ; le message l'arrête par défaut.
      const ouvrir = async (mot) => {
        await sp.locator('input, textarea').nth(1).click();
        await p.attendre(200);
        await sp.getByRole('button', { name: 'Et si… ?' }).last().click();
        await p.attendre(200);
        if (mot) await sp.getByRole('button', { name: mot, exact: true }).last().click();
        await p.attendre(200);
      };
      const message = sp.locator('li[data-imprevu="message"]');
      await ouvrir();
      await p.capture('les-cinq-mots', sp);
      await sp.getByRole('button', { name: 'un message arrive', exact: true }).last().click();
      await p.attendre(250);
      await onglet.keyboard.type('Annulation de la commande');
      await p.voir('on l’arrête là et l’on fait plutôt', message);
      await p.voir('Le sous-processus :', message);
      await message.getByRole('combobox', { name: 'Qui envoie ce message, hors du processus ?' }).fill('Le client');
      await faire(message, /Que fait-on/, 'Rembourser', 'Comptable');
      await p.attendre(400);
      await p.rienChoisir();
      let bord = p.symbole(/^Message de bordure\. .*« Annulation de la commande »/);
      p.verifier(await bord.count(), 'L’enveloppe devait se poser sur le bord du cadre, interruptive par défaut.');
      p.verifier(!(await pointillee(bord)), 'Par défaut, le double cercle devait être en trait plein.');
      const centrer = (symbole) => symbole.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
      await centrer(bord);
      await p.capture('il-arrete-tout');
      const panneau = await p.lireLeSymbole(/^Message de bordure\./);
      await p.voir('on l’arrête, quelle que soit l’étape atteinte', panneau);
      await p.capture('lecture', panneau);

      // « continue » : pointillés, et le sous-processus continue.
      await message.getByText('continue', { exact: true }).click();
      await p.attendre(300);
      bord = p.symbole(/^Message de bordure non interruptif\. .*« Annulation de la commande »/);
      p.verifier((await bord.count()) && (await pointillee(bord)), '« continue » devait passer le double cercle en pointillés.');
      await p.voir('Puis le message est traité ; le sous-processus, lui, continue.', message);
      await p.capture('il-continue', message);

      // Le pas à pas : un autre jeton part traiter le message.
      const pas = 'Le message arrive, on le traite à côté : « Annulation de la commande »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('ce qui est en cours dans le cadre y reste'), `Le pas à pas devait dire que le cadre continue ; il dit : ${dit}`);
      await p.capture('pas-a-pas');
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
      await p.attendre(200);

      // Avec un délai, une relance, un échec et un problème qui remonte : cinq cercles, aucun nom sur un autre.
      for (const [mot, etiquette, nom] of [
        ['le temps passe', 'Au bout de combien de temps ?', '3 jours'],
        ['le temps passe', 'Au bout de combien de temps relance-t-on ?', '1 jour'],
        ['ça échoue', 'Quel échec ?', 'Article manquant'],
        ['un problème remonte', 'Comment appelle-t-on ce qui remonte ? (facultatif)', 'Colis trop lourd'],
      ]) {
        await ouvrir(mot);
        await ecrire(p, await champVide(p, etiquette), nom);
      }
      for (const [etat, mot] of [['deplie', null], ['replie', 'replié']]) {
        if (mot) await sp.getByText(mot, { exact: false }).first().click();
        await p.attendre(300);
        await p.rienChoisir();
        await centrer(p.symbole(/^Minuterie de bordure\. .*« 3 jours »/));
        await p.capture(`cinq-${etat}`);
        const recouvrements = await libellesQuiSeRecouvrent(p);
        p.verifier(!recouvrements.length, `${etat} : aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);
      }

      // L'aller-retour BPMN.
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:boundaryEvent [^>]*name="Annulation de la commande"[^>]*cancelActivity="false"[^>]*>[\s\S]{0,400}?messageEventDefinition/.test(bpmn.contenu), 'Le BPMN devait porter un message de bordure non interruptif.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'commande.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier((await recit.locator('li[data-imprevu]').count()) === 5, 'Le récit relu devait garder les cinq imprévus.');
      p.verifier(await recit.locator('li[data-imprevu="message"] input[value="Le client"], li[data-imprevu="message"] textarea').count(), 'Le message relu devait garder son partenaire.');
    },
  },
];
