/** Écarter un conseil du coach : la personne dit pourquoi, le motif se garde, et le conseil revient si l'étape change. */
export const parcours = [
  {
    id: 'P46',
    titre: 'Écarter un conseil : motif obligatoire, consultable en bas du récit, gardé dans le fichier, de retour si l’étape change, rétabli d’un clic',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      const recit = onglet.locator('[data-recit]');
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await onglet.getByRole('button', { name: /On fait quelque chose/ }).first().click();
      const action = onglet.getByRole('textbox', { name: 'Fait quoi ?' });
      await action.fill('Gérer la facture');
      await p.attendre(200);
      const vague = onglet.locator('[data-conseil="activite-verbe-vague"]');
      await p.voir(/«\s?gérer\s?» est trop vague/, vague);

      // Le motif est obligatoire ; « Le garder » referme sans rien changer.
      await vague.getByRole('button', { name: /^Écarter…/ }).click();
      const motif = vague.getByRole('textbox', { name: 'Pourquoi ne vaut-il pas ici ?' });
      const valider = vague.getByRole('button', { name: 'Écarter ce conseil' });
      p.verifier(await valider.isDisabled(), 'Sans motif, on ne devait pas pouvoir écarter le conseil.');
      await p.attendre(400);
      await p.capture('motif', onglet.locator('li[data-etape]').first());
      await vague.getByRole('button', { name: 'Le garder' }).click();
      p.verifier((await motif.count()) === 0 && (await vague.count()) === 1, '« Le garder » devait refermer la question et laisser le conseil.');
      await vague.getByRole('button', { name: /^Écarter…/ }).click();
      await motif.fill('« Gérer » est le mot de notre logiciel');
      await onglet.keyboard.press('Enter');
      await p.voir('Conseil écarté. Il reste dans « Conseils écartés »');
      p.verifier((await vague.count()) === 0, 'Le conseil écarté ne devait plus s’afficher sur l’étape.');
      p.verifier(await onglet.evaluate(() => Boolean(document.activeElement?.closest('[data-etape]'))), 'Le focus devait rester dans l’étape.');

      // Il se relit en bas du récit, avec son motif.
      const ecartes = onglet.locator('[data-conseils-ecartes]');
      await ecartes.getByText('Conseils écartés').click();
      await p.voir('Motif : « Gérer » est le mot de notre logiciel', ecartes);
      await p.voir('sur « Gérer la facture »', ecartes);
      await ecartes.scrollIntoViewIfNeeded();
      await p.attendre(400);
      await p.capture('ecartes');

      // Le motif part dans le fichier du processus.
      const fichier = await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
      p.verifier(JSON.parse(fichier.contenu).processus.conseilsEcartes?.[0]?.motif === '« Gérer » est le mot de notre logiciel', 'Le fichier devait garder le motif.');

      // L'étape change : le conseil revient, avec la raison d'alors, à confirmer.
      await action.fill('Gérer la facture et l’avoir');
      await p.attendre(200);
      await p.voir('Il avait été écarté, et revient parce que ce qu’il vise a changé.', vague);
      await vague.getByRole('button', { name: /^Écarter…/ }).click();
      p.verifier((await motif.inputValue()) === '« Gérer » est le mot de notre logiciel', 'Le motif d’alors devait être proposé.');
      await p.attendre(400);
      await p.capture('revenu', onglet.locator('li[data-etape]').first());
      await valider.click();
      p.verifier((await vague.count()) === 0, 'Le motif confirmé devait écarter le conseil à nouveau.');

      // Rétabli, il se redit ; « Annuler » l'écarte à nouveau.
      if (!(await ecartes.getByRole('button', { name: /^Rétablir/ }).isVisible())) await ecartes.getByText('Conseils écartés').click();
      await ecartes.getByRole('button', { name: /^Rétablir/ }).click();
      p.verifier((await vague.count()) === 1 && (await ecartes.count()) === 0, '« Rétablir » devait rendre le conseil à son étape.');
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(150);
      p.verifier((await vague.count()) === 0, '« Annuler » devait écarter le conseil à nouveau.');
    },
  },
];
