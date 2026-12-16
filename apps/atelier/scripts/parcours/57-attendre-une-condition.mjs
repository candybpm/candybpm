/** « On attend qu'une condition soit vraie » : l'événement conditionnel, seul puis en course avec un délai. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P57',
    titre: 'On attend qu’une condition soit vraie : le mot, le schéma, sa lecture, le coach, puis « le stock remonte, ou 8 jours »',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etape = recit.locator('li[data-etape]').first();
      const mot = onglet.locator('[data-mot]');
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On attend/ }).click();
      await p.attendre(250);
      await mot.getByText('qu’une condition soit vraie', { exact: true }).click();
      await p.attendre(250);
      const champ = etape.getByRole('textbox', { name: 'Attend quoi ?' });
      p.verifier((await champ.getAttribute('placeholder')) === 'le stock passe sous 10', 'L’exemple devait être celui d’une condition.');
      await p.voir('attend que :', etape);

      // Une condition qui parle d'une réponse : le coach pose la question, il ne change rien.
      await champ.fill('le client confirme');
      await p.attendre(300);
      await p.voir('Quelqu’un vous préviendra-t-il ?', etape);
      await p.capture('le-coach-demande', recit);
      await champ.fill('le stock passe sous 10');
      await p.attendre(300);
      await p.nePasVoir('Quelqu’un vous préviendra-t-il ?', etape);
      await p.capture('une-condition', etape);

      const panneau = await p.lireLeSymbole(/^Attente d’une condition\./);
      await p.voir('une condition, personne ne l’annonce', panneau);
      await p.capture('lecture');
      await p.rienChoisir();

      // Au premier arrivé : la condition garde sa place, un délai lui fait face.
      await champ.click();
      await p.attendre(200);
      await mot.getByText('l’un ou l’autre, au premier arrivé', { exact: true }).click();
      await p.attendre(250);
      const natures = etape.getByRole('combobox', { name: 'Une réponse, une date ou une condition' });
      p.verifier((await natures.nth(0).inputValue()) === 'condition' && (await natures.nth(1).inputValue()) === 'echeance', 'La condition devait garder le premier chemin, un délai prendre le second.');
      const champs = etape.getByRole('textbox', { name: 'Qu’attend-on ?' });
      await champs.nth(0).fill('le stock remonte');
      await champs.nth(1).fill('8 jours');
      await p.attendre(250);
      p.verifier(await p.symbole(/^Attente d’une condition\. Si cette condition devient vraie en premier, « le stock remonte »/).isVisible(), 'Le schéma devait montrer la condition derrière le losange.');
      await p.capture('en-course', etape);
      await p.capture('en-course-schema', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:conditionalEventDefinition [^>]*>\s*<bpmn:condition>le stock remonte<\/bpmn:condition>/.test(bpmn.contenu), 'Le BPMN devait porter un conditionalEventDefinition avec sa condition.');
    },
  },
];
