/** Un champ se voit : vide, il a l'air d'une case à compléter ; rempli, le même trait dit qu'on peut le changer. */
import { dansLeMenu } from '../barre.mjs';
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

      // Là où l'on écrit : un cadre, et rien d'autre dessous.
      const cadre = await qui.evaluate(async (e) => {
        e.focus();
        await new Promise((r) => setTimeout(r, 300));
        const s = getComputedStyle(e);
        return { contour: s.outlineStyle, trait: s.borderBottomColor };
      });
      p.verifier(cadre.contour === 'solid' && cadre.trait === 'rgba(0, 0, 0, 0)', `Le champ actif devait avoir un seul cadre : ${JSON.stringify(cadre)}.`);
      await p.capture('actif', etape);
      await onglet.evaluate(() => document.activeElement?.blur());
      await p.attendre(300);

      const vide = await aspect(qui);
      p.verifier(vide.fond && vide.trait === 'solid' && vide.visible, `Vide, « Qui ? » devait avoir un fond et un trait plein : ${JSON.stringify(vide)}.`);
      await p.capture('vide', etape);
      await qui.fill('Client');
      await etape.getByRole('textbox', { name: 'Attend quoi ?' }).click();
      await p.attendre(400);
      const rempli = await aspect(qui);
      p.verifier(!rempli.fond && rempli.trait === 'solid' && rempli.visible, `Rempli, « Client » devait garder le même trait : ${JSON.stringify(rempli)}.`);
      await p.capture('rempli', etape);
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      await p.attendre(400);
      await p.capture('recit-rempli');
      await dansLeMenu(onglet, 'Passer en mode nuit');
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(500);
      await p.capture('nuit');
    },
  },
];
