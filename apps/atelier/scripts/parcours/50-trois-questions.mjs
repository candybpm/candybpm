/** Trois questions au plus sous une étape : « Et si… ? », « Plusieurs fois ? », « Avec quoi ? ». */
export const parcours = [
  {
    id: 'P50',
    titre: 'Trois questions sous une étape : la question, puis le mot ; le temps qui passe arrête ou laisse continuer ; clavier',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const etape = onglet.locator('li[data-etape]', { has: onglet.getByRole('textbox', { name: 'Fait quoi ?' }) }).last();
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).first().click();
      await p.attendre(200);
      const questions = etape.locator('[data-questions]');
      const noms = async (ou) => (await ou.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
      const trois = await noms(questions);
      p.verifier(JSON.stringify(trois) === JSON.stringify(['Et si… ?', 'Plusieurs fois ?', 'Avec quoi ?']), `Trois questions, dans cet ordre, étaient attendues ; on lit ${trois.join(', ')}.`);
      await p.capture('trois-questions', etape);

      // « Et si… ? » ouvre ses mots, au clavier comme à la souris ; Échap referme et rend le focus à la question.
      const etSi = questions.getByRole('button', { name: 'Et si… ?' });
      await etSi.press('Enter');
      const mots = questions.locator('[data-mots]');
      p.verifier((await noms(mots)).join(', ') === 'le temps passe, ça échoue, un message arrive, une condition devient vraie', 'Les quatre mots de « Et si… ? » étaient attendus.');
      await p.attendre(300);
      await p.capture('et-si', etape);
      await onglet.keyboard.press('Tab');
      await onglet.keyboard.press('Escape');
      p.verifier(!(await mots.count()), 'Échap devait refermer les mots.');
      p.verifier(await etSi.evaluate((e) => e === document.activeElement), 'Échap devait rendre le focus à « Et si… ? ».');

      // Le temps passe : l'horloge pleine, puis en pointillés quand le travail continue. Le délai écrit reste.
      await etSi.click();
      await mots.getByRole('button', { name: 'le temps passe' }).click();
      await p.attendre(250);
      await onglet.keyboard.type('3 jours sans nouvelles');
      await p.attendre(250);
      p.verifier(await p.symbole(/^Minuterie de bordure\. .*3 jours sans nouvelles/).count(), 'Le mot choisi, on devait pouvoir écrire aussitôt le délai, et l’horloge paraître en trait plein.');
      await p.capture('le-temps-passe', etape);
      await etape.getByText('continue, et l’on relance', { exact: true }).click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^Minuterie de bordure non interruptive\. .*3 jours sans nouvelles/).count(), '« continue » devait passer l’horloge en pointillés, sans perdre le délai.');
      await p.capture('on-relance', etape);
      await onglet.getByRole('button', { name: 'Annuler' }).first().click();
      await p.attendre(250);
      p.verifier(await p.symbole(/^Minuterie de bordure\. .*3 jours sans nouvelles/).count(), '« Annuler » devait rendre l’horloge en trait plein.');

      // « Avec quoi ? » : deux documents, une base et une précision.
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).first().click();
      await questions.getByRole('button', { name: 'Avec quoi ?' }).click();
      p.verifier((await noms(mots)).join(', ') === 'un document qu’on lit, un document qu’on produit, une base, un registre, une précision', 'Les quatre mots de « Avec quoi ? » étaient attendus.');
      await p.attendre(300);
      await p.capture('avec-quoi', etape);
    },
  },
];
