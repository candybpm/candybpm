/** Un champ se voit : vide, il a l'air d'une case à compléter ; rempli, un pointillé dit qu'on peut le changer. */
export const parcours = [
  {
    id: 'P54',
    titre: 'Les champs se voient : « Qui ? » à compléter, puis rempli et toujours modifiable, de jour comme de nuit',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const aspect = (champ) =>
        champ.evaluate((e) => {
          const s = getComputedStyle(e);
          return { fond: s.backgroundColor !== 'rgba(0, 0, 0, 0)', trait: s.borderBottomStyle, visible: s.borderBottomColor !== 'rgba(0, 0, 0, 0)' };
        });
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: '+ Raconter la première étape' }).click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On attend/ }).click();
      await p.attendre(300);
      const etape = recit.locator('li[data-etape]').first();
      const qui = etape.getByRole('combobox', { name: 'Qui ?' });

      const vide = await aspect(qui);
      p.verifier(vide.fond && vide.trait === 'solid' && vide.visible, `Vide, « Qui ? » devait avoir un fond et un trait plein : ${JSON.stringify(vide)}.`);
      await p.capture('vide', etape);
      await qui.fill('Client');
      await etape.getByRole('textbox', { name: 'Attend quoi ?' }).click();
      await p.attendre(400);
      const rempli = await aspect(qui);
      p.verifier(!rempli.fond && rempli.trait === 'dotted' && rempli.visible, `Rempli, « Client » devait garder un pointillé : ${JSON.stringify(rempli)}.`);
      await p.capture('rempli', etape);
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      await p.attendre(400);
      await p.capture('recit-rempli');
      await onglet.getByRole('button', { name: 'Passer en mode nuit' }).click();
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(500);
      await p.capture('nuit');
    },
  },
];
