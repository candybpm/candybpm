/** Rempli, un champ dit encore ce qu'il est : la phrase garde son verbe, et la question revient au-dessus du nom. */
export const parcours = [
  {
    id: 'P76',
    titre: 'Une activité remplie se lit encore : « Client fait : », le verbe suit le symbole, « Qui ? » revient quand on vise le nom',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: '+ Raconter la première étape' }).click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(300);
      const etape = recit.locator('li[data-etape]').first();
      const nom = etape.getByRole('combobox').first();
      const travail = etape.getByRole('textbox', { name: 'Fait quoi ?' });
      const bulle = () =>
        etape.locator('.rappel').first().evaluate((e) => {
          const c = getComputedStyle(e, '::before').content;
          return c === 'none' ? null : c;
        });

      await nom.focus();
      p.verifier((await bulle()) === null, 'Vide, la case dit déjà « Qui ? » : la bulle ne devait pas le répéter.');
      await nom.fill('Client');
      p.verifier((await bulle())?.includes('Qui ?'), `Pendant la saisie, « Qui ? » devait revenir au-dessus du nom : ${await bulle()}.`);
      await p.capture('saisie', etape);
      await travail.fill('Signer le devis');
      await onglet.mouse.move(0, 0);
      p.verifier((await bulle()) === null, 'Ailleurs, la bulle devait s’effacer.');
      const lie = etape.locator('[data-fait]');
      p.verifier((await lie.innerText()) === 'fait :', `La phrase devait dire « fait : » : ${await lie.innerText()}.`);
      await p.capture('rempli', etape);

      for (const [mot, verbe] of [
        ['une personne, à l’écran', 'fait à l’écran :'],
        ['une personne, à la main', 'fait à la main :'],
        ['une règle, qu’on applique', 'applique la règle :'],
        ['un logiciel, seul', 'fait automatiquement :'],
      ]) {
        await etape.getByText(mot, { exact: true }).click();
        await p.attendre(200);
        p.verifier((await lie.innerText()) === verbe, `« ${mot} » devait donner « ${verbe} » : ${await lie.innerText()}.`);
      }
      await nom.hover();
      p.verifier((await bulle())?.includes('Quel logiciel ?'), `Au survol, « Quel logiciel ? » devait revenir : ${await bulle()}.`);
      await p.capture('logiciel', etape);
    },
  },
];
