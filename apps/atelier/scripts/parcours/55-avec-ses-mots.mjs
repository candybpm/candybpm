/** « Ou dites-le avec vos mots » : on décrit ce qui se passe, l'atelier propose, la personne choisit. */
export const parcours = [
  {
    id: 'P55',
    titre: 'Avec ses mots : une étape précise, une relance sous l’étape d’avant, ce qui se raconte ailleurs, rien de reconnu, au clavier',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const champ = recit.getByRole('textbox', { name: 'Ou dites-le avec vos mots' });
      const propositions = recit.getByRole('list', { name: 'Propositions' });
      const ouvrir = async () => {
        await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
        await p.attendre(250);
      };
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);

      // Le second scénario de la recette : la bonne attente, du premier coup.
      await ouvrir();
      await champ.fill('on attend la réponse du client, ou 8 jours');
      await p.attendre(150);
      p.verifier((await propositions.getByRole('listitem').count()) <= 3, 'Trois propositions au plus étaient attendues.');
      p.verifier((await recit.locator('li[data-etape]').count()) === 0, 'Écrire ne devait rien poser.');
      p.verifier(await propositions.evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight), 'Les propositions devaient se voir sans faire défiler.');
      await p.capture('propositions', recit.locator('[data-recherche]').locator('..'));
      await propositions.getByRole('button', { name: /^On attend : l’un ou l’autre, au premier arrivé/ }).click();
      await p.attendre(300);
      p.verifier(await p.symbole(/^Passerelle basée sur les événements\./).count(), 'La proposition choisie devait poser le losange à pentagone.');

      // Le troisième : « si ça traîne » se pose sous la validation, pas dans une étape de plus.
      await ouvrir();
      await recit.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      await onglet.keyboard.type('Valider la facture');
      const avant = await recit.locator('li[data-etape]').count();
      await ouvrir();
      await champ.fill('si ça traîne, on relance au bout de 3 jours');
      await p.attendre(150);
      const relance = propositions.getByRole('button', { name: /le temps passe, et l’on relance/ });
      await p.voir('sous « Valider la facture »', propositions);
      await p.capture('sous-l-etape', recit.locator('[data-recherche]'));
      // Au clavier : Entrée mène à la première proposition sans la poser ; une seconde la choisit.
      await champ.press('Enter');
      p.verifier(await relance.evaluate((e) => e === document.activeElement), 'Entrée devait mener à la première proposition.');
      p.verifier(!(await p.symbole(/^Minuterie de bordure non interruptive/).count()), 'Une seule Entrée ne devait rien poser.');
      await onglet.keyboard.press('Enter');
      await p.attendre(300);
      p.verifier(await p.symbole(/^Minuterie de bordure non interruptive\./).count(), 'La relance devait se poser en pointillés sur le bord de la validation.');
      p.verifier((await recit.locator('li[data-etape]').count()) === avant, 'La relance ne devait pas ajouter d’étape.');
      await onglet.keyboard.type('3 jours');
      p.verifier(await p.symbole(/^Minuterie de bordure non interruptive\..*« 3 jours »/).count(), 'La relance posée, on devait pouvoir écrire aussitôt son délai.');
      await p.capture('relance-posee', p.schema());

      // Ce qui se raconte ailleurs le dit, sans bouton ; des mots inconnus l'avouent, et mènent à la planche.
      await ouvrir();
      await champ.fill('tous les lundis');
      await p.voir('Une date ou un rythme se dit en haut du récit', propositions);
      p.verifier((await propositions.getByRole('button', { name: /Une date ou un rythme/ }).count()) === 0, 'Ce qui se raconte ailleurs ne devait pas être un bouton.');
      await champ.fill('xylophone');
      await p.voir('Aucun geste reconnu dans ces mots.', recit.locator('[data-rien]'));
      await recit.getByRole('button', { name: 'Voir tous les symboles' }).click();
      await p.attendre(300);
      p.verifier(await onglet.getByRole('dialog', { name: 'Tous les symboles de l’atelier' }).isVisible(), 'La planche devait s’ouvrir.');
      await onglet.keyboard.press('Escape');
      await p.attendre(200);
      p.verifier(await recit.getByRole('button', { name: 'Voir tous les symboles' }).evaluate((e) => e === document.activeElement), 'La planche fermée, le focus devait revenir d’où elle a été ouverte.');
    },
  },
];
