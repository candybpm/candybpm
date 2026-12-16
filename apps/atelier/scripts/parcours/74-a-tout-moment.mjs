/** « À tout moment, si… ? » : le sous-processus d'événement, interruptif ou non, hors de la suite des étapes. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P74',
    titre: 'À tout moment : le client annule, tout s’arrête ; un délai, traité à côté ; le cadre pointillé, le coach, le pas à pas, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      p.verifier(!(await recit.getByRole('button', { name: 'À tout moment, si… ?' }).count()), 'Un récit vide ne devait pas proposer « À tout moment ».');
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await p.attendre(300);
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      const etape = recit.locator('li[data-etape]').first();
      await etape.locator('input').first().fill('Magasinier');
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Préparer la commande');

      const ajouter = recit.getByRole('button', { name: 'À tout moment, si… ?' });
      await ajouter.scrollIntoViewIfNeeded();
      await p.capture('le-bouton');
      await ajouter.click();
      await p.attendre(300);
      const annule = recit.locator('[data-a-tout-moment]').first();
      await p.voir('Qu’est-ce qui peut arriver à tout moment ?', annule);
      // Le champ a le focus : on écrit tout de suite ce qui arrive.
      await onglet.keyboard.type('le client annule');
      await annule.locator('[data-partenaire] input').fill('Client');
      await annule.getByLabel('Qui ?').first().fill('Vendeur');
      await annule.getByRole('button', { name: /Que fait-on alors/ }).click();
      await p.attendre(250);
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      await annule.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Rembourser le client');
      await p.nePasVoir('Qu’est-ce qui peut arriver à tout moment ?', annule);
      await p.voir('tout s’arrête. S’en charge', annule);
      await p.voir('Puis le processus finit là.', annule);
      await annule.getByRole('textbox', { name: 'Qu’est-ce qui peut arriver ?' }).click();
      await p.attendre(250);
      await p.capture('tout-s-arrete', annule);
      const panneau = await p.lireLeSymbole(/^Sous-processus d’événement interruptif, par un message\./);
      await p.voir('tout ce qui est en cours s’arrête', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      await p.capture('schema', p.schema());

      // Un second événement, le temps, qui n'arrête rien.
      await ajouter.click();
      await p.attendre(300);
      await onglet.keyboard.type('60 jours depuis la demande');
      const delai = recit.locator('[data-a-tout-moment]').nth(1);
      await delai.getByText('une date, un délai', { exact: true }).click();
      await delai.getByText('continue', { exact: true }).click();
      await p.attendre(300);
      await p.voir('le processus continue. S’en charge', delai);
      await p.voir('Que fait-on si cela arrive ?', delai);
      p.verifier(!(await delai.locator('[data-partenaire]').count()), 'Une date ne vient de personne.');
      await p.capture('a-cote', delai);
      await p.rienChoisir();
      p.verifier((await p.schema().locator('g[data-cadre]').count()) === 2, 'Le schéma devait montrer deux cadres.');
      await p.capture('deux-cadres', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier((bpmn.contenu.match(/triggeredByEvent="true"/g) ?? []).length === 2, 'Le BPMN devait porter deux sous-processus d’événement.');
      p.verifier((bpmn.contenu.match(/isInterrupting="false"/g) ?? []).length === 1, 'Un seul des deux n’interrompt pas.');

      await delai.getByRole('button', { name: 'Retirer ce qui peut arriver à tout moment' }).click();
      await p.attendre(250);
      p.verifier((await recit.locator('[data-a-tout-moment]').count()) === 1, 'Le délai devait partir.');
    },
  },
];
