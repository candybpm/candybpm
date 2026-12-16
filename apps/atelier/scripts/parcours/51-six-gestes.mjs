/** « Et ensuite ? » : six gestes, puis un mot. Le symbole suit le mot, et rien de raconté ne se perd. */
export const parcours = [
  {
    id: 'P51',
    titre: 'Six gestes, puis un mot : le menu, l’attente qui devient une course, les chemins qui se séparent, le mot grisé, au clavier',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const menu = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      const mot = onglet.locator('[data-mot]');
      const ajouter = async (nom) => {
        await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
        await menu.getByRole('button', { name: nom }).click();
        await p.attendre(250);
      };
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: '+ Raconter la première étape' }).click();
      p.verifier((await menu.getByRole('button').count()) === 6, 'Le menu devait proposer six gestes.');
      await p.attendre(300);
      // « Si ça traîne » se cherche ici : le menu dit où cela se raconte.
      await p.voir('Cela se dit sous l’étape concernée', recit.locator('[data-ailleurs]'));
      await p.capture('menu', menu.locator('..'));
      await menu.getByRole('button', { name: /^On attend/ }).click();
      await p.attendre(250);

      // On écrit aussitôt ; puis le mot change, et ce qui est écrit passe dans le bon chemin.
      await onglet.keyboard.type('Accord du client');
      await mot.getByText('une réponse', { exact: true }).click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^Attente d’un message\..*« Accord du client »/).count(), 'Le mot « une réponse » devait poser une enveloppe, sans perdre le texte.');
      await p.capture('on-attend', recit.locator('li[data-etape]').first());
      await mot.getByText('l’un ou l’autre, au premier arrivé', { exact: true }).click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^Passerelle basée sur les événements\./).count(), 'Le mot « l’un ou l’autre » devait poser le losange à pentagone.');
      p.verifier((await recit.getByRole('textbox', { name: 'Qu’attend-on ?' }).first().inputValue()) === 'Accord du client', 'La réponse attendue devait passer dans le premier chemin.');

      // Les chemins se séparent : à la souris, le mot choisi, on écrit la suite sans recliquer.
      await ajouter(/^Les chemins se séparent/);
      await mot.getByText('tous, en même temps', { exact: true }).click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^Passerelle parallèle/).count(), '« tous, en même temps » devait poser le losange marqué d’un +.');
      await mot.getByText('un seul', { exact: true }).click();
      await p.attendre(250);
      await onglet.keyboard.type('Le dossier est-il complet ?');
      p.verifier((await recit.getByRole('textbox', { name: 'Quelle question ?' }).inputValue()) === 'Le dossier est-il complet ?', 'Le mot choisi à la souris, on devait pouvoir écrire aussitôt la question.');
      p.verifier(await mot.getByRole('radio', { name: 'tous, en même temps' }).isDisabled(), 'La question écrite, « tous, en même temps » devait être grisé.');
      await p.voir('Un mot grisé effacerait ce que vous avez déjà raconté.', recit);
      await p.attendre(300);
      await p.capture('les-chemins-se-separent', recit.locator('li[data-etape][data-choisi]'));

      // Au clavier : la flèche passe au mot suivant permis, et le focus reste sur les mots.
      await mot.getByRole('radio', { name: 'un seul' }).focus();
      await onglet.keyboard.press('ArrowRight');
      await p.attendre(250);
      p.verifier(await mot.getByRole('radio', { name: 'un ou plusieurs' }).isChecked(), 'La flèche devait sauter le mot grisé et choisir « un ou plusieurs ».');
      p.verifier(await onglet.evaluate(() => document.activeElement?.closest('[data-mot]') !== null), 'Au clavier, le focus devait rester sur les mots.');
      p.verifier(await p.symbole(/^Passerelle inclusive.*« Le dossier est-il complet \? »/).count(), '« un ou plusieurs » devait poser le losange à rond, avec la même question.');
      await onglet.getByRole('button', { name: 'Annuler' }).first().click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^Passerelle exclusive.*« Le dossier est-il complet \? »/).count(), '« Annuler » devait rendre la décision.');

      // On regroupe, ou l'on réutilise : le cadre devient un rectangle au bord épais.
      await ajouter(/^On regroupe, on réutilise/);
      await mot.getByText('un processus décrit ailleurs', { exact: true }).click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^(Activité d’appel|Appel)/).count(), '« un processus décrit ailleurs » devait poser une activité d’appel.');
      await p.capture('on-reutilise', recit.locator('li[data-etape][data-choisi]'));
    },
  },
];
