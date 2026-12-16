/** « Et si… ? » sous un appel : le processus appelé échoue, et l'on dit ici ce qu'on fait alors. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, cliquerLePas, ceQuiSePasse, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

export const parcours = [
  {
    id: 'P65',
    titre: 'Le processus appelé échoue : l’éclair sur le bord de l’appel, la lecture, le coach, le pas à pas, pour chaque, l’aller-retour BPMN',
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

      // Deux mots sous « Et si… ? », l'échec et le temps qui passe : on les montre avant de choisir.
      await appel.getByRole('button', { name: 'Et si… ?' }).click();
      await p.attendre(200);
      await p.voir('Pendant que ce processus se déroule, il peut arriver que…', appel);
      await p.capture('le-mot', appel);
      await appel.getByRole('button', { name: 'ça échoue', exact: true }).click();
      await p.attendre(250);
      const echec = appel.locator('li[data-imprevu="echec"]');
      await p.voir('Si ce processus échoue :', echec);
      await p.voir('on ne le poursuit pas et l’on fait plutôt', echec);
      await p.voir('Qu’est-ce qui échoue ?', appel);
      await echec.getByRole('textbox', { name: 'Quel échec ?' }).fill('Compte bancaire refusé');
      await p.nePasVoir('Qu’est-ce qui échoue ?', appel);
      p.verifier(await appel.getByRole('button', { name: 'Et si… ?' }).count(), 'L’échec posé, « Et si… ? » devait encore proposer le temps qui passe.');

      await echec.getByRole('button', { name: /\+ / }).last().click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      const secours = echec.locator('li[data-etape]').last();
      await secours.locator('input, textarea').nth(0).fill('Service RH');
      await echec.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Demander un autre compte');
      await p.attendre(300);

      const bord = p.symbole(/^Erreur de bordure\. /);
      await p.rienChoisir();
      await centrer(bord);
      await p.capture('au-bord');
      const panneau = await p.lireLeSymbole(/^Erreur de bordure\./);
      await p.voir(`Si le processus appelé « ${nom} » échoue sur « Compte bancaire refusé »`, panneau);
      await p.voir('Ce qu’on fait alors se décrit ici, et non dans le processus appelé.', panneau);
      await p.capture('lecture', panneau);

      const pas = 'Le processus appelé échoue : « Compte bancaire refusé »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('L’erreur posée sur le bord de l’appel le rattrape'), `Le pas à pas devait dire que l’appel rattrape l’échec ; il dit : ${dit}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
      await p.attendre(200);

      // Répété pour chaque élément d'une liste : les barres, le « + » et l'éclair tiennent ensemble.
      await choix.click();
      await appel.getByRole('button', { name: 'Plusieurs fois ?' }).first().click();
      await appel.getByRole('button', { name: 'pour chaque élément d’une liste' }).click();
      await appel.getByRole('textbox', { name: 'Pour chaque quoi ?' }).fill('établissement');
      await p.attendre(300);
      await p.rienChoisir();
      await centrer(bord);
      await p.capture('pour-chaque');
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const id = bpmn.contenu.match(/<bpmn:callActivity id="([^"]+)"/)?.[1];
      p.verifier(new RegExp(`<bpmn:boundaryEvent [^>]*attachedToRef="${id}" cancelActivity="true"[^>]*>[\\s\\S]*?<bpmn:errorEventDefinition`).test(bpmn.contenu), 'Le BPMN devait porter l’erreur de bordure, attachée à l’appel.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'paie.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      const relu = recit.locator('li[data-imprevu="echec"]').first();
      p.verifier((await relu.getByRole('textbox', { name: 'Quel échec ?' }).inputValue()) === 'Compte bancaire refusé', 'Le récit relu devait garder l’échec de l’appel.');
    },
  },
];
