/** Un « ? » à côté d'un mot l'explique : au survol, à l'appui, au clavier ; Échap le referme. */
export const parcours = [
  {
    id: 'P91',
    titre: 'Un « ? » explique le bénéficiaire, le service responsable et l’avancement',
    jouer: async (p) => {
      const { onglet } = p;
      const cadre = onglet.getByRole('region', { name: 'Le cadre du processus' });
      const bulle = onglet.locator('[data-bulle-ouverte]');
      const aide = (mot) => cadre.getByRole('button', { name: `Que veut dire « ${mot} » ?` });
      p.verifier((await bulle.count()) === 0, 'Rien ne devait s’expliquer sans qu’on le demande.');
      for (const [mot, attendu] of [
        ['Pour le bénéfice de', 'À qui sert le résultat'],
        ['Sous la responsabilité de', 'Le service qui répond du processus'],
        ['Avancement', 'Où en est la description'],
      ]) {
        await aide(mot).click();
        await p.attendre(150);
        p.verifier((await bulle.innerText()).includes(attendu), `« ${mot} » devait s’expliquer : ${await bulle.innerText()}.`);
        const b = await bulle.boundingBox();
        const f = onglet.viewportSize();
        p.verifier(b.x >= 0 && b.y >= 0 && b.x + b.width <= f.width && b.y + b.height <= f.height, `La bulle de « ${mot} » sort de la fenêtre : ${JSON.stringify(b)}.`);
        await p.capture(mot.split(' ').at(-2) ?? 'avancement');
        await onglet.keyboard.press('Escape');
        p.verifier((await bulle.count()) === 0, 'Échap devait refermer la bulle.');
      }
      await onglet.mouse.move(5, 5);
      await aide('Avancement').hover();
      await p.attendre(150);
      p.verifier((await bulle.count()) === 1, 'Au survol, la bulle devait s’ouvrir.');
      await bulle.hover();
      await p.attendre(400);
      p.verifier((await bulle.count()) === 1, 'La souris dans la bulle, elle devait rester.');
      await onglet.mouse.move(5, 5);
      await p.attendre(400);
      p.verifier((await bulle.count()) === 0, 'La souris partie, la bulle devait partir.');
    },
  },
];
