/** « Et si… ? », une condition devient vraie pendant tout un sous-processus : la feuille lignée posée sur le bord du cadre. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, champVide, cliquerLePas, ceQuiSePasse, ecrire, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

const pointillee = (symbole) => symbole.locator('circle[stroke-dasharray]').count().then((n) => n > 0);

export const parcours = [
  {
    id: 'P64',
    titre: 'Une condition devient vraie pendant tout un sous-processus : il s’arrête ou continue, le coach, six événements, replié, le pas à pas, l’aller-retour BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const suite = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      const centrer = (symbole) => symbole.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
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
      await sp.locator('input, textarea').nth(0).fill('Acheteur');
      await sp.locator('input, textarea').nth(1).fill('Réapprovisionner');
      for (const geste of ['Choisir les articles', 'Comparer les prix', 'Commander']) await faire(sp, /Quelle est la première étape du sous-processus|Et ensuite \?/, geste);

      const ouvrir = async (mot) => {
        await sp.locator('input, textarea').nth(1).click();
        await p.attendre(200);
        await sp.getByRole('button', { name: 'Et si… ?' }).last().click();
        await p.attendre(200);
        if (mot) await sp.getByRole('button', { name: mot, exact: true }).last().click();
        await p.attendre(250);
      };
      // Les cinq mots ; la condition arrête le sous-processus par défaut, et l'on écrit aussitôt laquelle.
      await ouvrir();
      await p.capture('les-cinq-mots', sp);
      await sp.getByRole('button', { name: 'une condition devient vraie', exact: true }).last().click();
      await p.attendre(250);
      await onglet.keyboard.type('Le budget est dépassé');
      const condition = sp.locator('li[data-imprevu="condition"]');
      await p.voir('on l’arrête là et l’on fait plutôt', condition);
      await p.voir('Le sous-processus :', condition);
      await p.nePasVoir('de la part de :', condition);
      await p.attendre(300);
      let bord = p.symbole(/^Condition de bordure\. .*« Le budget est dépassé »/);
      p.verifier(await bord.count(), 'La feuille lignée devait se poser sur le bord du cadre, interruptive par défaut.');
      p.verifier(!(await pointillee(bord)), 'Par défaut, le double cercle devait être en trait plein.');

      // « continue » : pointillés, et le coach demande qu'en faire.
      await condition.getByText('continue', { exact: true }).click();
      await p.attendre(300);
      bord = p.symbole(/^Condition de bordure non interruptive\. .*« Le budget est dépassé »/);
      p.verifier((await bord.count()) && (await pointillee(bord)), '« continue » devait passer le double cercle en pointillés.');
      await p.voir('Que fait-on quand elle devient vraie ?', sp);
      await p.voir('Puis ce chemin s’arrête là ; le sous-processus, lui, continue.', condition);
      await faire(condition, /Que fait-on alors/, 'Trancher', 'Direction');
      await p.attendre(300);
      await p.rienChoisir();
      await centrer(bord);
      await p.capture('il-continue');
      const panneau = await p.lireLeSymbole(/^Condition de bordure non interruptive\./);
      await p.voir('il faut la surveiller pendant toutes ces étapes', panneau);
      await p.capture('lecture', panneau);

      const pas = 'La condition devient vraie, on s’en occupe à côté : « Le budget est dépassé »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('ce qui est en cours dans le cadre y reste'), `Le pas à pas devait dire que le cadre continue ; il dit : ${dit}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
      await p.attendre(200);

      // Avec les cinq autres : six cercles, aucun nom sur un autre, déplié comme replié.
      for (const [mot, etiquette, nom] of [
        ['un message arrive', 'Quel message peut arriver pendant toutes ces étapes ?', 'Rupture chez le fournisseur'],
        ['le temps passe', 'Au bout de combien de temps ?', '5 jours'],
        ['le temps passe', 'Au bout de combien de temps relance-t-on ?', '2 jours'],
        ['ça échoue', 'Quel échec ?', 'Aucun devis'],
        ['un problème remonte', 'Comment appelle-t-on ce qui remonte ? (facultatif)', 'Prix anormal'],
      ]) {
        await ouvrir(mot);
        await ecrire(p, await champVide(p, etiquette), nom);
      }
      await sp.getByRole('combobox', { name: 'Qui envoie ce message, hors du processus ?' }).fill('Le fournisseur');
      p.verifier(!(await sp.getByRole('button', { name: 'Et si… ?' }).count()), 'Les six événements posés, « Et si… ? » devait disparaître.');
      for (const [etat, mot] of [['deplie', null], ['replie', 'replié']]) {
        if (mot) await sp.getByText(mot, { exact: false }).first().click();
        await p.attendre(300);
        await p.rienChoisir();
        await centrer(p.symbole(/^Minuterie de bordure non interruptive\./));
        await p.capture(`six-${etat}`);
        const recouvrements = await libellesQuiSeRecouvrent(p);
        p.verifier(!recouvrements.length, `${etat} : aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);
      }

      // L'aller-retour BPMN.
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const bords = [...bpmn.contenu.matchAll(/<bpmn:boundaryEvent\b[^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/g)].map((m) => m[0]);
      p.verifier(bords.some((b) => /cancelActivity="false"/.test(b) && /<bpmn:condition>Le budget est dépassé</.test(b)), 'Le BPMN devait porter une condition de bordure non interruptive.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'stock.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier((await recit.locator('li[data-imprevu]').count()) === 6, 'Le récit relu devait garder les six imprévus.');
      p.verifier((await recit.locator('li[data-imprevu="condition"]').count()) === 1, 'Le récit relu devait garder la condition.');
    },
  },
];
