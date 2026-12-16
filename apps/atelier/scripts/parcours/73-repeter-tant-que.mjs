/** « Plusieurs fois ? », puis « tant que ce n'est pas fini » : la boucle standard, une flèche en boucle. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P73',
    titre: 'Répéter tant que : la question, la condition, la flèche en boucle, le coach, un sous-processus entier, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etape = recit.locator('li[data-etape]').first();
      const nouveau = async () => {
        await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
        await p.attendre(300);
        await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
        await p.attendre(300);
      };
      const tantQue = async () => {
        await etape.getByRole('button', { name: 'Plusieurs fois ?' }).last().click();
        await p.attendre(200);
      };
      await nouveau();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      await etape.locator('input').first().fill('Vendeur');
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Rappeler le client');
      await tantQue();
      await p.capture('la-question', etape);
      await etape.getByRole('button', { name: 'tant que ce n’est pas fini' }).click();
      await p.attendre(300);
      // Le champ a le focus : on écrit tout de suite la condition. D'ici là, le coach la demande.
      await p.voir('Tant que quoi ?', etape);
      await onglet.keyboard.type('il ne répond pas');
      await p.attendre(300);
      await p.nePasVoir('Tant que quoi ?', etape);
      p.verifier(!(await etape.getByRole('combobox', { name: 'Dans quel ordre ?' }).count()), 'Une boucle n’a pas d’ordre à choisir.');
      await p.capture('la-condition', etape);

      const panneau = await p.lireLeSymbole(/^Activité en boucle\./);
      await p.voir('refait tant que « il ne répond pas »', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      p.verifier((await p.schema().locator('[data-repetition="tant-que"]').count()) === 1, 'Le rectangle devait porter la flèche en boucle.');
      await p.capture('schema', p.schema());
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:standardLoopCharacteristics [^>]*>\s*<bpmn:loopCondition>il ne répond pas<\/bpmn:loopCondition>/.test(bpmn.contenu), 'Le BPMN devait porter la boucle standard et sa condition.');

      // « Ne le faire qu'une fois » : la flèche part, la question revient.
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).click();
      await etape.getByRole('button', { name: 'Ne le faire qu’une fois' }).click();
      await p.attendre(250);
      p.verifier((await p.schema().locator('[data-repetition]').count()) === 0, 'La flèche en boucle devait partir.');
      p.verifier(await etape.getByRole('button', { name: 'Plusieurs fois ?' }).isVisible(), 'La question devait revenir.');

      // Un sous-processus entier : la flèche se pose en bas du cadre, puis à côté du « + ».
      await nouveau();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await onglet.locator('[data-mot]').getByText('des étapes, sous un nom', { exact: true }).click();
      await p.attendre(300);
      await tantQue();
      await etape.getByRole('button', { name: 'tant que ce n’est pas fini' }).last().click();
      await p.attendre(250);
      await onglet.keyboard.type('le prix est refusé');
      await p.attendre(300);
      await p.capture('sous-processus', etape);
      p.verifier((await p.schema().locator('g[data-cadre] [data-repetition="tant-que"]').count()) === 1, 'Le cadre devait porter la flèche en boucle.');
      await p.capture('cadre', p.schema());
    },
  },
];
