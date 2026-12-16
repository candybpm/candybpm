/** La planche : tous les symboles que l'atelier sait dessiner, rangés par la façon de les raconter. */
export const parcours = [
  {
    id: 'P56',
    titre: 'La planche de tous les symboles : ouverte depuis la légende, rangée par geste, une règle à la fois, refermée',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      await p.rienChoisir();
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await p.attendre(250);
      await p.capture('legende', lecture);
      await lecture.getByRole('button', { name: 'Tous les symboles', exact: true }).click();
      await p.attendre(350);
      const planche = onglet.getByRole('dialog', { name: 'Tous les symboles de l’atelier' });
      p.verifier((await planche.locator('[data-rayon]').count()) === 12, 'Douze rayons étaient attendus : six gestes, trois questions, ce qui arrive à tout moment, le début et la fin, ce que l’atelier pose.');
      await p.voir('dans ce schéma', planche.locator('[data-symbole="ouverture-evenements"]'));
      await p.nePasVoir('dans ce schéma', planche.locator('[data-symbole="escalade"]'));
      await p.capture('planche', planche);

      const pentagone = planche.locator('[data-symbole="ouverture-evenements"]');
      await pentagone.getByRole('button').click();
      await p.attendre(200);
      p.verifier((await pentagone.getByRole('button').getAttribute('aria-expanded')) === 'true', 'Le symbole choisi devait se déplier.');
      p.verifier((await pentagone.innerText()).length > 150, 'Sa règle de lecture devait se lire.');
      await p.capture('une-regle', planche);
      await planche.locator('[data-symbole="activite"]').getByRole('button').click();
      p.verifier((await planche.locator('[aria-expanded="true"]').count()) === 1, 'Une seule règle à la fois devait être dépliée.');
      // La dernière est atteignable sans que rien déborde.
      await planche.locator('[data-symbole="flux-de-message"]').scrollIntoViewIfNeeded();
      p.verifier(await planche.evaluate((e) => [...e.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1)), 'Rien ne devait dépasser de la planche.');
      await p.capture('bas', planche);
      await onglet.keyboard.press('Escape');
      await p.attendre(200);
      p.verifier(!(await planche.count()), 'Échap devait refermer la planche.');
      p.verifier(await lecture.getByRole('button', { name: 'Tous les symboles', exact: true }).evaluate((e) => e === document.activeElement), 'Le focus devait revenir au bouton de la légende.');
    },
  },
  {
    id: 'P56b',
    titre: 'La planche à 320 px : une colonne, rien ne dépasse',
    ecran: { width: 320, height: 640 },
    jouer: async (p) => {
      const { onglet } = p;
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await lecture.getByRole('button', { name: 'Tous les symboles', exact: true }).click();
      await p.attendre(350);
      const planche = onglet.getByRole('dialog', { name: 'Tous les symboles de l’atelier' });
      p.verifier(await planche.evaluate((e) => e.getBoundingClientRect().right <= innerWidth && [...e.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1)), 'Rien ne devait dépasser.');
      await p.capture('320', planche);
    },
  },
];
