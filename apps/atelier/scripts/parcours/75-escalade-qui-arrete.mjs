/** Un problème remonte et arrête le sous-processus : la fin escalade dans le cadre, l'escalade de bordure au trait plein. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, cliquerLePas, ceQuiSePasse, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

const pointillee = (symbole) => symbole.locator('circle[stroke-dasharray]').count().then((n) => n > 0);

export const parcours = [
  {
    id: 'P75',
    titre: 'Un problème remonte et arrête le sous-processus : un seul choix, le symbole de l’étape suit, ce qui la suit est signalé, replié, le pas à pas, l’aller-retour BPMN, et retour en arrière',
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
      const plusLoin = /Quelle est la première étape du sous-processus|Et ensuite \?/;

      // L'acheteur chiffre la commande, fait remonter un prix trop haut, puis rédige le bon.
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await suite.getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await p.attendre(250);
      const sp = onglet.locator('li[data-etape]').first();
      await sp.locator('input, textarea').nth(0).fill('Acheteur');
      await sp.locator('input, textarea').nth(1).fill('Chiffrer la commande');
      await faire(sp, plusLoin, 'Calculer le prix');
      await sp.getByRole('button', { name: plusLoin }).last().click();
      await suite.getByRole('button', { name: /^On prévient/ }).click();
      await p.attendre(250);
      await onglet.locator('[data-mot]').getByText('le responsable, d’un problème', { exact: true }).click();
      await p.attendre(250);
      await sp.getByRole('textbox', { name: 'Quel problème fait-on remonter ?' }).fill('Le prix dépasse ma délégation');
      await faire(sp, plusLoin, 'Rédiger le bon');

      // « Et si… ? », un problème remonte : on le traite à côté, comme avant, tant qu'on ne dit rien.
      await sp.locator('input, textarea').nth(1).click();
      await p.attendre(200);
      await sp.getByRole('button', { name: 'Et si… ?' }).last().click();
      await sp.getByRole('button', { name: 'un problème remonte', exact: true }).last().click();
      await p.attendre(250);
      const escalade = sp.locator('li[data-imprevu="escalade"]');
      await p.voir('on le traite à côté, sans arrêter le sous-processus :', escalade);
      p.verifier(await p.symbole(/^Événement intermédiaire d’escalade émis/).count(), 'Sans rien dire, l’étape devait rester un double cercle : le sous-processus continue.');
      p.verifier(await pointillee(p.symbole(/^Escalade de bordure non interruptive/)), 'Sans rien dire, l’escalade du bord devait rester en pointillés.');
      await faire(escalade, /Qui le traite, et que fait-on/, 'Accepter ou refuser', 'Directeur');
      await p.attendre(250);
      await p.capture('il-continue', sp);

      // « s'arrête » : un seul clic, et les deux symboles changent.
      await escalade.getByText('s’arrête', { exact: true }).click();
      await p.attendre(300);
      await p.voir('on arrête là le sous-processus, et l’on fait plutôt :', escalade);
      await p.voir('fait remonter un problème, et le sous-processus s’arrête :', sp);
      const fin = p.symbole(/^Événement de fin escalade\. .*« Le prix dépasse ma délégation »/);
      const bord = p.symbole(/^Escalade de bordure interruptive\./);
      p.verifier(await fin.count(), 'L’étape qui fait remonter le problème devait devenir une fin escalade.');
      p.verifier((await bord.count()) && !(await pointillee(bord)), 'L’escalade du bord devait passer au trait plein.');

      // Ce qui suivait ne sera jamais fait : l'outil le dit, et propose quoi faire.
      await p.voir('« Rédiger le bon » n’est jamais atteinte.');
      await p.voir('Juste avant elle, un problème remonte et arrête le sous-processus.');
      await p.capture('ce-qui-suit-est-signale', recit);
      const apres = sp.locator('li[data-etape]').filter({ has: onglet.locator('textarea, input') }).filter({ hasText: 'Acheteur' }).last();
      await apres.getByRole('textbox', { name: 'Fait quoi ?' }).click();
      await apres.getByRole('button', { name: 'Supprimer cette étape' }).click();
      await p.attendre(300);
      await p.nePasVoir('Juste avant elle, un problème remonte');
      await faire(recit, /\+ Et ensuite \?/, 'Passer la commande', 'Acheteur');
      await p.attendre(300);
      await p.rienChoisir();
      await centrer(bord);
      await p.capture('il-s-arrete');
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);
      let panneau = await p.lireLeSymbole(/^Événement de fin escalade/);
      await p.voir('Ce n’est pas un échec : le travail n’est pas raté, il change de mains.', panneau);
      await p.capture('lecture-de-la-fin', panneau);
      panneau = await p.lireLeSymbole(/^Escalade de bordure interruptive/);
      await p.voir('Le trait plein dit qu’elle l’interrompt', panneau);

      // Le pas à pas : le jeton quitte le cadre par son bord.
      await p.rienChoisir();
      const pas = 'Acheteur fait remonter, et le sous-processus s’arrête : « Le prix dépasse ma délégation »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('Le jeton quitte le sous-processus et part sur le chemin de qui doit le traiter'), `Le pas à pas devait dire que le jeton quitte le cadre ; il dit : ${dit}`);
      await p.capture('pas-a-pas');
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
      await p.attendre(200);

      // L'aller-retour BPMN garde les deux symboles.
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:endEvent\b[^>]*name="Le prix dépasse ma délégation"[^>]*>[\s\S]*?<bpmn:escalationEventDefinition/.test(bpmn.contenu), 'Le BPMN devait porter une fin escalade.');
      p.verifier(/<bpmn:boundaryEvent\b[^>]*cancelActivity="true"[^>]*>[\s\S]*?<bpmn:escalationEventDefinition/.test(bpmn.contenu), 'Le BPMN devait porter une escalade de bordure interruptive.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'achat.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier(await fin.count(), 'Le récit relu devait garder la fin escalade.');
      p.verifier(await bord.count(), 'Le récit relu devait garder l’escalade interruptive.');

      // Replié, l'escalade se pose sur la boîte ; puis « continue » rend tout comme avant.
      const relu = recit.locator('li[data-etape]').first();
      await relu.getByText('replié', { exact: false }).first().click();
      await p.attendre(300);
      await p.capture('replie');
      p.verifier(await bord.count(), 'Replié, le sous-processus devait garder son escalade au trait plein.');
      await relu.getByText('déplié', { exact: false }).first().click();
      await relu.locator('li[data-imprevu="escalade"]').getByText('continue', { exact: true }).click();
      await p.attendre(300);
      p.verifier(!(await fin.count()) && !(await bord.count()), '« continue » devait retirer la fin escalade et le trait plein.');
      p.verifier(await p.symbole(/^Événement intermédiaire d’escalade émis/).count(), '« continue » devait rendre à l’étape son double cercle.');
    },
  },
];
