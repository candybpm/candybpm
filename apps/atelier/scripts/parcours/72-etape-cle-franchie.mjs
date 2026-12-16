/** « Une étape clé est franchie » : l'événement intermédiaire simple, double cercle vide. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P72',
    titre: 'Une étape clé est franchie : le mot, le double cercle vide, le coach qui reconnaît un travail, la lecture, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etape = recit.locator('li[data-etape]').first();
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await p.attendre(500);
      await p.capture('menu', recit);
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On prévient, étape clé franchie/ }).click();
      await p.attendre(250);
      await onglet.locator('[data-mot]').getByText('personne : une étape clé est franchie', { exact: true }).click();
      await p.attendre(250);
      await p.nePasVoir('Un instant, ou un travail ?', etape);
      const nom = etape.getByRole('textbox', { name: 'Quelle étape clé est franchie ?' });
      await nom.fill('Valider la commande');
      await p.attendre(300);
      await p.voir('Une étape clé, ou un travail ?', etape);
      await p.nePasVoir('Qui fait cette étape ?', etape);
      await p.capture('le-coach-doute', etape);

      await nom.fill('Commande validée');
      await p.attendre(300);
      await p.nePasVoir('Une étape clé, ou un travail ?', etape);
      const panneau = await p.lireLeSymbole(/^Événement intermédiaire simple\./);
      await p.voir('il nomme ce qui est acquis', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      await p.capture('schema', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const evenement = /<bpmn:intermediateThrowEvent [^>]*name="Commande validée">([\s\S]*?)<\/bpmn:intermediateThrowEvent>/.exec(bpmn.contenu);
      p.verifier(evenement && !evenement[1].includes('EventDefinition'), 'Le BPMN devait porter un événement intermédiaire sans définition « Commande validée ».');
    },
  },
];
