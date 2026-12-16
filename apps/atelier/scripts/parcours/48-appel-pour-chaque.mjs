/** Un autre processus, appelé une fois pour chaque élément d'une liste. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P48',
    titre: 'Un autre processus pour chaque établissement : l’appel répété, ses barres à côté du « + », sa lecture, la légende, le BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await onglet.locator('[data-mot]').getByText('un processus décrit ailleurs', { exact: true }).click();
      await p.attendre(250);
      const appel = onglet.locator('li[data-etape]').first();
      await appel.locator('input').first().fill('Gestionnaire de paie');
      const choix = appel.locator('select').first();
      await choix.selectOption({ index: 1 });
      const nom = (await choix.locator('option:checked').innerText()).replace(/ \(.*\)$/, '');

      await appel.getByRole('button', { name: 'Plusieurs fois ?' }).click();
      await appel.getByRole('button', { name: 'pour chaque élément d’une liste' }).click();
      await p.voir('Pour chaque quoi ?', appel);
      await appel.getByRole('textbox', { name: 'Pour chaque quoi ?' }).fill('établissement');
      await appel.getByRole('combobox', { name: 'Dans quel ordre ?' }).selectOption({ label: 'l’un après l’autre' });
      await p.attendre(300);

      // Changer de processus appelé garde la répétition.
      await choix.selectOption({ index: 2 });
      await choix.selectOption({ index: 1 });
      const boite = p.symbole(/^Appel multi-instance, séquentiel\./);
      p.verifier((await boite.locator('[data-repetition="a-la-suite"]').count()) === 1, 'L’appel devait porter trois barres couchées.');
      const panneau = await p.lireLeSymbole(/^Appel multi-instance, séquentiel\./);
      await p.voir('Ce processus se déroule une fois pour chaque « établissement », l’un après l’autre', panneau);
      await p.voir(nom, panneau);
      await p.attendre(400);
      await p.capture('appel');

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:callActivity [^>]*>\s*<bpmn:documentation>Pour chaque : établissement<[\s\S]*?<bpmn:multiInstanceLoopCharacteristics [^>]*isSequential="true"/.test(bpmn.contenu), 'Le BPMN devait porter la boucle multi-instance sur l’appel.');

      await p.rienChoisir();
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await lecture.getByRole('list', { name: 'Les symboles de ce schéma' }).getByRole('button', { name: /^Appel multi-instance, séquentiel/ }).click();
      await p.voir('le processus appelé se déroule une fois pour chaque élément d’une liste', lecture);

      // « Ne le faire qu'une fois » : les barres partent, l'appel reste.
      await appel.getByRole('button', { name: 'Ne le faire qu’une fois' }).click();
      await p.attendre(250);
      p.verifier((await p.schema().locator('[data-repetition]').count()) === 0, 'Les barres devaient partir.');
      p.verifier((await choix.inputValue()) !== '', 'Le processus appelé devait rester choisi.');
    },
  },
];
