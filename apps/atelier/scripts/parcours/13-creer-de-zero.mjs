/** Réponse du 12-12 : créer un processus de zéro, guidé par le coach, le schéma se dessinant au fil du récit. */

export const parcours = [
  {
    id: 'P13',
    titre: 'Créer un processus de zéro : le coach guide, le schéma suit, le fichier se rouvre',
    jouer: async (p) => {
      const { onglet } = p;
      const champ = (nom) => onglet.getByRole('textbox', { name: nom, exact: true });
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      const schema = p.schema();
      const symboles = async () => schema.getByRole('button').count();

      // Un processus vide s'ouvre : rien n'est écrit, le schéma n'a que le début et la fin.
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.voir('Processus sans nom', onglet.getByRole('combobox', { name: 'Processus', exact: true }));
      p.verifier((await champ('Nom du processus').inputValue()) === '', 'Le nom du nouveau processus devait être vide.');
      await p.voir('Racontez le processus comme vous l’expliqueriez à un nouvel arrivant', recit);
      p.verifier((await symboles()) === 2, `Un processus vierge devait montrer deux symboles, le début et la fin ; on en compte ${await symboles()}.`);
      p.verifier(await p.symbole(/^Événement de début\. Tout commence quand : le déclencheur reste à écrire\./).isVisible(), 'Le schéma vierge devait montrer le début, « le déclencheur reste à écrire ».');
      p.verifier(await p.symbole(/^Événement de fin\. Le processus a atteint son résultat : le résultat reste à écrire\./).isVisible(), 'Le schéma vierge devait montrer la fin, « le résultat reste à écrire ».');
      // Entre le début et la fin du récit, la perle vide : la place de la première étape.
      const lignes = recit.getByRole('list').first().locator(':scope > li');
      p.verifier((await lignes.count()) === 3, `Le fil d'un récit vierge devait avoir trois lignes (début, perle vide, fin) ; il en a ${await lignes.count()}.`);
      p.verifier(await lignes.nth(1).getByRole('button', { name: '+ Raconter la première étape' }).isVisible(), 'Entre le début et la fin, on devait voir « + Raconter la première étape ».');
      await p.capture('vierge');

      // Le coach explique chaque champ vide, avec un exemple.
      const conseils = [
        ['Conseil : Donnez un nom au processus', 'Par exemple : « Rembourser une note de frais ».'],
        ['Conseil : Pour qui ce processus crée-t-il de la valeur ?', 'Par exemple : « Le collaborateur », « Le client ».'],
        ['Conseil : Qu’est-ce qui déclenche le processus ?', 'Par exemple : « Note de frais déposée ».'],
        ['Conseil : Quel résultat le processus produit-il ?', 'Par exemple : « Collaborateur remboursé ».'],
      ];
      for (const [titre, exemple] of conseils) {
        await p.voir(titre, recit);
        await p.voir(exemple, recit);
      }

      // Remplir le cadre : chaque conseil se tait, le début et la fin du schéma prennent les mots.
      await champ('Nom du processus').fill('Rembourser une note de frais');
      await champ('Tout commence quand').fill('Note de frais déposée');
      await champ('C’est réussi quand').fill('Collaborateur remboursé');
      await champ('Pour le bénéfice de').fill('Le collaborateur');
      await p.attendre(200);
      for (const [titre] of conseils) await p.nePasVoir(titre, recit);
      p.verifier(await p.symbole('Événement de début. Tout commence quand : « Note de frais déposée ».').isVisible(), 'Le début du schéma devait porter « Note de frais déposée ».');
      p.verifier(await p.symbole('Événement de fin. Le processus a atteint son résultat : « Collaborateur remboursé ».').isVisible(), 'La fin du schéma devait porter « Collaborateur remboursé ».');
      await p.voir('Rembourser une note de frais', onglet.getByRole('combobox', { name: 'Processus', exact: true }));

      // La première étape : le coach demande qui, et quoi ; le schéma pose une activité à décrire.
      await recit.getByRole('button', { name: '+ Raconter la première étape' }).click();
      await recit.getByRole('button', { name: /^Quelqu’un fait quelque chose/ }).click();
      p.verifier(await p.symbole(/^Activité\. Quelqu’un \(acteur à préciser\) fait ce travail : à décrire\./).isVisible(), 'Une activité « à décrire », acteur à préciser, devait apparaître dans le schéma.');
      await p.voir('Conseil : Qui fait cette étape ?', recit);
      await p.voir('Par exemple : Un rôle, pas une personne : « Manager », « Comptabilité ».', recit);
      await p.voir('Conseil : Dites ce qui est fait', recit);
      await p.voir('Par exemple : « Valider la demande ».', recit);
      await recit.getByRole('combobox', { name: 'Qui ?' }).last().fill('Collaborateur');
      await recit.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Déposer la note et ses justificatifs');
      await p.attendre(200);
      await p.nePasVoir('Conseil : Qui fait cette étape ?', recit);
      p.verifier(await p.symbole(/^Activité\. Collaborateur fait ce travail : « Déposer la note et ses justificatifs »/).isVisible(), 'Le schéma devait montrer l’activité « Déposer la note et ses justificatifs » de Collaborateur.');
      p.verifier(await onglet.locator('[data-bande="Collaborateur"]').count(), 'Le schéma devait ouvrir un couloir « Collaborateur ».');

      // « + Et ensuite ? » : une seconde étape, chez un autre acteur ; le schéma suit, avec un second couloir.
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await recit.getByRole('button', { name: /^Quelqu’un fait quelque chose/ }).click();
      await recit.getByRole('combobox', { name: 'Qui ?' }).last().fill('Manager');
      await recit.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Valider la note de frais');
      await p.attendre(200);
      p.verifier(await p.symbole(/^Activité\. Manager fait ce travail : « Valider la note de frais »/).isVisible(), 'Le schéma devait montrer l’activité « Valider la note de frais » de Manager.');
      p.verifier(await onglet.locator('[data-bande="Manager"]').count(), 'Le schéma devait ouvrir un second couloir, « Manager ».');
      p.verifier((await symboles()) === 4, `Le schéma devait compter quatre symboles (début, deux activités, fin) ; il en compte ${await symboles()}.`);
      await p.capture('deux-etapes', schema);

      // « Enregistrer » télécharge le fichier du processus.
      const fichier = await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
      p.verifier(fichier.nom === 'rembourser-une-note-de-frais.processus.json', `Le fichier devait s'appeler rembourser-une-note-de-frais.processus.json ; il s'appelle ${fichier.nom}.`);
      const json = JSON.parse(fichier.contenu);
      p.verifier(json.processus?.nom === 'Rembourser une note de frais' && json.processus?.etapes?.length === 2, 'Le fichier devait contenir le processus nommé, avec ses deux étapes.');
      await p.voir('Enregistré', onglet.getByRole('banner'));

      // Supprimé de l'atelier, il revient par « Ouvrir… », tel qu'on l'a raconté.
      await onglet.getByRole('button', { name: 'Supprimer', exact: true }).click();
      await onglet.getByRole('textbox', { name: /Pour confirmer, tapez SUPPRIMER/ }).fill('SUPPRIMER');
      await onglet.getByRole('button', { name: 'Supprimer définitivement' }).click();
      await p.attendre(200);
      await onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
      p.verifier(!(await onglet.getByRole('listbox').getByRole('option', { name: /Rembourser une note de frais/ }).count()), 'Supprimé, le processus ne devait plus être dans la liste.');
      await onglet.keyboard.press('Escape');
      await onglet.locator('input[type="file"]').setInputFiles(fichier.chemin);
      await p.attendre(300);
      p.verifier((await champ('Nom du processus').inputValue()) === 'Rembourser une note de frais', 'Rouvert par « Ouvrir… », le processus « Rembourser une note de frais » devait s’afficher.');
      p.verifier(await p.symbole(/^Activité\. Manager fait ce travail : « Valider la note de frais »/).isVisible(), 'Rouvert, le schéma devait retrouver l’activité « Valider la note de frais ».');
    },
  },
];
