/** « Renommer partout » : l'atelier montre, la personne coche et valide. Rien ne se décide à sa place. */

const ouvrirLaFenetre = async (onglet) => {
  await onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
  await onglet.getByRole('button', { name: 'Renommer partout…' }).click();
  return onglet.getByRole('dialog', { name: 'Renommer partout' });
};

export const parcours = [
  {
    id: 'P44',
    titre: 'Renommer partout : deux noms proches signalés, rien de coché d’avance, seuls les endroits cochés changent, « Annuler » défait tout',
    jouer: async (p) => {
      const { onglet } = p;
      // Un collègue a écrit « Comptables » là où les autres disent « Comptable ».
      await p.choisirProcessus(/^Clôturer le mois/);
      const qui = onglet.getByRole('combobox', { name: 'Qui', exact: false }).first();
      p.verifier((await qui.inputValue()) === 'Comptable', `La première étape de « Clôturer le mois » devait être au comptable ; elle dit « ${await qui.inputValue()} ».`);
      await qui.fill('Comptables');
      await p.attendre(200);

      let fenetre = await ouvrirLaFenetre(onglet);
      await fenetre.getByText('« Comptable » et « Comptables »').or(fenetre.getByText('« Comptables » et « Comptable »')).waitFor();
      await p.attendre(500);
      await p.capture('noms-proches');
      await fenetre.getByRole('button', { name: 'Garder « Comptable »', exact: true }).click();
      const cases = fenetre.getByRole('checkbox');
      p.verifier((await cases.count()) === 1 && !(await cases.first().isChecked()), '« Garder » devait préparer le remplacement sans rien cocher.');
      p.verifier(await fenetre.getByRole('button', { name: 'Renommer', exact: true }).isDisabled(), 'Sans endroit coché, on ne devait pas pouvoir valider.');
      await cases.first().check();
      await fenetre.getByText('« Comptables » devient « Comptable » à cet endroit.').waitFor();
      await p.capture('consequences');
      await fenetre.getByRole('button', { name: 'Renommer à un endroit' }).click();
      p.verifier((await qui.inputValue()) === 'Comptable', 'Après validation, l’étape devait être au « Comptable ».');

      // Le même nom dans deux processus : on n'en change qu'un.
      fenetre = await ouvrirLaFenetre(onglet);
      await fenetre.getByRole('combobox', { name: 'Nom à remplacer' }).selectOption('Le fournisseur');
      await fenetre.getByRole('combobox', { name: 'Nouveau nom' }).fill('Le prestataire');
      p.verifier((await fenetre.getByRole('checkbox', { checked: true }).count()) === 0, 'Aucun endroit ne devait être coché d’avance.');
      await fenetre.getByRole('checkbox', { name: /^Commander auprès/ }).check();
      await p.capture('un-endroit-sur-trois');
      await fenetre.getByRole('button', { name: 'Renommer à un endroit' }).click();
      await p.voir('« Le fournisseur » est devenu « Le prestataire » dans : « Commander auprès d’un fournisseur ».');
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.choisirProcessus(/^Commander auprès/);
      p.verifier((await onglet.locator('main input').evaluateAll((l) => l.filter((c) => c.value === 'Le prestataire').length)) === 0, '« Annuler » devait rendre « Le fournisseur » d’un coup.');

      // Au clavier : la tabulation reste dans la fenêtre, Échap la referme et rend le focus.
      fenetre = await ouvrirLaFenetre(onglet);
      for (let i = 0; i < 12; i++) {
        await onglet.keyboard.press('Tab');
        p.verifier(await onglet.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), 'La tabulation est sortie de la fenêtre.');
      }
      await onglet.keyboard.press('Escape');
      p.verifier((await fenetre.count()) === 0, 'Échap devait refermer la fenêtre.');
      p.verifier((await onglet.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Processus', 'Le focus devait revenir sur la liste des processus.');
    },
  },
];
