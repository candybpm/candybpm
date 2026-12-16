/** Une réponse, puis un délai : le coach demande « l'un puis l'autre ? », et le mot « l'un ou l'autre » répond. */
export const parcours = [
  {
    id: 'P53',
    titre: 'L’un puis l’autre, ou l’un ou l’autre ? Le coach pose la question, le mot du geste y répond',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etapes = recit.locator('li[data-etape]');
      const mot = onglet.locator('[data-mot]');
      const attendre = async (nature, texte) => {
        await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
        await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On attend/ }).click();
        await p.attendre(250);
        // « Une date, un délai » est déjà choisi : on ne touche au mot que s'il ne convient pas.
        if (nature) await mot.getByText(nature, { exact: true }).click();
        await p.attendre(250);
        await onglet.keyboard.type(texte);
        await p.attendre(250);
      };
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);

      // Le schéma dit « puis » : le coach demande si c'est bien ce que l'on veut dire.
      await attendre('une réponse', 'Réponse du client');
      await attendre(null, '8 jours');
      await p.voir('L’un puis l’autre, ou l’un ou l’autre ?', etapes.last());
      await p.capture('le-coach-demande', recit);

      // On suit son conseil : le mot sur la première attente, le délai dans son second chemin, l'étape en trop retirée.
      await etapes.first().getByRole('textbox', { name: 'Attend quoi ?' }).click();
      await p.attendre(200);
      await mot.getByText('l’un ou l’autre, au premier arrivé', { exact: true }).click();
      await p.attendre(250);
      const champs = etapes.first().getByRole('textbox', { name: 'Qu’attend-on ?' });
      p.verifier((await champs.nth(0).inputValue()) === 'Réponse du client', 'La réponse attendue devait rester, dans le premier chemin.');
      await champs.nth(1).fill('8 jours');
      const enTrop = etapes.last();
      await enTrop.getByRole('textbox', { name: 'Attend quoi ?' }).click();
      await p.attendre(200);
      await enTrop.getByRole('button', { name: 'Supprimer cette étape' }).click();
      await p.attendre(300);
      p.verifier((await etapes.count()) === 1, `Il devait rester une seule étape ; il en reste ${await etapes.count()}.`);
      p.verifier(await p.symbole(/^Passerelle basée sur les événements\./).count(), 'Le schéma devait montrer le losange à pentagone.');
      await p.nePasVoir('L’un puis l’autre, ou l’un ou l’autre ?', recit);
      await p.capture('l-un-ou-l-autre', p.schema());
      await p.capture('le-mot', etapes.first());
    },
  },
];
