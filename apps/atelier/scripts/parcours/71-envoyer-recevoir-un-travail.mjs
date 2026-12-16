/** « Un travail d'envoi », « un travail de réception » : les tâches d'envoi et de réception, dites du message. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P71',
    titre: 'Un instant, ou un travail : réceptionner un colis, envoyer un recommandé qui tarde, leurs enveloppes, le retour à l’instant, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etapes = recit.locator('li[data-etape]');
      const menu = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);

      // On attend une réponse : un instant, ou un vrai travail ?
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await menu.getByRole('button', { name: /^On attend/ }).click();
      await p.attendre(250);
      const colis = etapes.first();
      await p.nePasVoir('Un instant, ou un travail ?', colis);
      await onglet.locator('[data-mot]').getByText('une réponse', { exact: true }).click();
      await p.attendre(250);
      await p.voir('Un instant, ou un travail ?', colis);
      await p.capture('la-question', colis);
      await onglet.locator('[data-precision]').getByText('un travail de réception, qui peut tarder', { exact: true }).click();
      await p.attendre(250);
      await colis.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Réceptionner le colis');
      await colis.getByRole('combobox', { name: /^Qui envoie ce message/ }).fill('Transporteur');
      await onglet.keyboard.press('Tab');
      await p.attendre(250);

      // On prévient quelqu'un : le recommandé se prépare, et peut tarder.
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await menu.getByRole('button', { name: /^On prévient/ }).click();
      await p.attendre(250);
      const courrier = etapes.nth(1);
      await onglet.locator('[data-precision]').getByText('un travail d’envoi, qui peut tarder', { exact: true }).click();
      await p.attendre(250);
      await courrier.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Envoyer le recommandé');
      await courrier.getByRole('combobox', { name: /^À qui part ce message/ }).fill('Client');
      await onglet.keyboard.press('Tab');
      await courrier.getByRole('button', { name: /^Et si/ }).click();
      await courrier.getByRole('button', { name: 'le temps passe' }).click();
      await p.attendre(250);
      await onglet.keyboard.type('2 jours');
      await p.attendre(300);

      // Ce travail porte un imprévu : le ramener à un instant l'effacerait, le mot est grisé.
      p.verifier(await onglet.locator('[data-precision]').getByRole('radio', { name: 'le message part' }).isDisabled(), '« le message part » devait être grisé : l’étape porte un délai.');
      await p.capture('un-envoi-qui-tarde', courrier);

      const panneau = await p.lireLeSymbole(/^Tâche d’envoi\./);
      await p.voir('C’est un travail, pas un instant', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      await p.capture('schema', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:receiveTask [^>]*name="Réceptionner le colis"/.test(bpmn.contenu), 'Le BPMN devait porter une receiveTask « Réceptionner le colis ».');
      p.verifier(/<bpmn:sendTask [^>]*name="Envoyer le recommandé"/.test(bpmn.contenu), 'Le BPMN devait porter une sendTask « Envoyer le recommandé ».');
      p.verifier((bpmn.contenu.match(/<bpmn:messageFlow /g) ?? []).length === 2, 'Le BPMN devait relier chaque travail à son partenaire par un flux de message.');
    },
  },
];
