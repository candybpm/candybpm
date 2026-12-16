/** « Une règle, qu'on applique » : la tâche de règle métier, et le document qui porte la règle. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P59',
    titre: 'Une règle, qu’on applique : le mot, la petite table, le coach qui demande où elle est écrite, le barème joint, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etape = recit.locator('li[data-etape]').first();
      const mot = onglet.locator('[data-mot]');
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      await mot.getByText('une règle, qu’on applique', { exact: true }).click();
      await p.attendre(250);
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Calculer la remise');
      await p.attendre(300);
      await p.voir('Où cette règle est-elle écrite ?', etape);
      await p.capture('le-coach-demande', etape);

      // Son conseil suivi : le document lu porte la règle.
      await etape.getByRole('button', { name: /^Avec quoi/ }).click();
      await etape.getByRole('button', { name: 'un document qu’on lit' }).click();
      await p.attendre(250);
      await onglet.keyboard.type('Barème des remises');
      await p.attendre(300);
      await p.nePasVoir('Où cette règle est-elle écrite ?', etape);

      const panneau = await p.lireLeSymbole(/^Tâche de règle métier\./);
      await p.voir('La règle vit à côté du schéma', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      await p.capture('schema', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:businessRuleTask [^>]*name="Calculer la remise"/.test(bpmn.contenu), 'Le BPMN devait porter une businessRuleTask « Calculer la remise ».');
    },
  },
];
