/** Un intitulé trop long pour sa boîte : le schéma le coupe, le coach montre ce qu'on en lit. */
export const parcours = [
  {
    id: 'P66',
    titre: 'L’intitulé ne tient pas dans sa boîte : le coach montre ce qu’on en lit ; raccourci, le conseil part ; le détail va dans une précision',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      const etape = recit.locator('li[data-etape]').first();
      await etape.locator('input, textarea').first().fill('Assistante');
      const quoi = etape.getByRole('textbox', { name: 'Fait quoi ?' });
      const titre = 'L’intitulé ne tient pas dans sa boîte';

      // Sept mots, mais trop de signes : rien ne bloque la saisie, le coach prévient.
      await quoi.fill('Réceptionner les justificatifs complémentaires manquants du client');
      await p.attendre(300);
      await p.voir(titre, etape);
      await p.voir('Dans le schéma, on lit seulement « Réceptionner les justificatifs', etape);
      const dessine = (await p.schema().textContent()) ?? '';
      p.verifier(dessine.includes('…'), `Le schéma devait couper l’intitulé par « … » ; il écrit : ${dessine}`);
      p.verifier((await quoi.inputValue()).endsWith('du client'), 'Le récit devait garder l’intitulé entier.');
      await p.capture('trop-long');

      // Plus court, le conseil part ; le détail se range dans une précision.
      await quoi.fill('Réceptionner les pièces manquantes');
      await p.attendre(300);
      await p.nePasVoir(titre, etape);
      await etape.getByRole('button', { name: 'Avec quoi ?' }).click();
      await etape.getByRole('button', { name: 'une précision', exact: true }).click();
      await p.attendre(200);
      await onglet.keyboard.type('Les justificatifs complémentaires du client');
      await p.attendre(300);
      await p.rienChoisir();
      await p.capture('raccourci');
    },
  },
];
