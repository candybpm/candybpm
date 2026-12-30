/** La poignée entre le récit et le schéma : on la glisse, on la règle au clavier, et la largeur est retenue. */
import { dansLeMenu, ouvrirLeMenu } from '../barre.mjs';

const largeur = (p) => p.onglet.locator('#le-recit').evaluate((e) => Math.round(e.getBoundingClientRect().width));
const poignee = (p) => p.onglet.getByRole('separator', { name: 'Largeur du récit' });
const glisser = async (p, dx) => {
  const b = await poignee(p).boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await p.onglet.mouse.move(x, y);
  await p.onglet.mouse.down();
  await p.onglet.mouse.move(x + dx / 2, y);
  await p.onglet.mouse.move(x + dx, y);
  await p.onglet.mouse.up();
  await p.attendre(120);
};

export const parcours = [
  {
    id: 'P97',
    titre: 'Largeur du récit : glisser la poignée, la régler au clavier, la retrouver, revenir à l’origine',
    ecran: { width: 1440, height: 900 },
    jouer: async (p) => {
      const { onglet } = p;
      const origine = await largeur(p);
      p.verifier(origine === 512, `La largeur d'origine devait être 512 px, pas ${origine}.`);
      await p.capture('origine');

      await glisser(p, 200);
      const entouree = () => poignee(p).evaluate((e) => e === document.activeElement && e.matches(':focus-visible'));
      p.verifier(!(await entouree()), 'Prise à la souris, la poignée ne devait pas s’entourer du cadre bleu du clavier.');
      p.verifier(Math.abs((await largeur(p)) - 712) <= 1, `Glissée de 200 px, la largeur devait être 712 ; elle est ${await largeur(p)}.`);
      await p.capture('elargi');

      // Retenue après un rechargement.
      await onglet.reload();
      await poignee(p).waitFor();
      p.verifier(Math.abs((await largeur(p)) - 712) <= 1, 'La largeur réglée devait être retrouvée au rechargement.');

      // Les bornes : ni le récit ni le schéma ne disparaît.
      await glisser(p, -900);
      p.verifier((await largeur(p)) === 320, `Le récit devait s'arrêter à 320 px ; il fait ${await largeur(p)}.`);
      const deborde = await onglet.locator('#le-recit').evaluate((e) => e.scrollWidth - e.clientWidth);
      p.verifier(deborde <= 0, `Au plus étroit, le récit déborde de ${deborde} px.`);
      await p.capture('etroit');

      // Au clavier.
      await poignee(p).focus();
      await onglet.keyboard.press('ArrowRight');
      await p.attendre(120);
      p.verifier(await entouree(), 'Au clavier, le cadre devait revenir, même après un geste à la souris.');
      p.verifier((await largeur(p)) === 336, 'Une flèche devait élargir le récit de 16 px.');
      p.verifier((await poignee(p).getAttribute('aria-valuenow')) === '336', 'La poignée devait dire la nouvelle largeur.');
      await onglet.keyboard.press('End');
      await p.attendre(120);
      p.verifier((await largeur(p)) === 1440 - 12 - 384, 'Fin devait laisser au schéma ses 384 px.');

      // Une fenêtre plus petite garde sa place au schéma.
      await onglet.setViewportSize({ width: 1100, height: 900 });
      await p.attendre(150);
      p.verifier((await largeur(p)) === 1100 - 12 - 384, 'Dans une fenêtre plus petite, le schéma devait garder ses 384 px.');
      await onglet.setViewportSize({ width: 1440, height: 900 });

      await poignee(p).dblclick();
      await p.attendre(120);
      p.verifier((await largeur(p)) === 512, 'Un double-clic devait rendre la largeur d’origine.');

      // Le récit à droite : la poignée suit, et le geste s'inverse.
      await dansLeMenu(onglet, 'Mettre le récit à droite');
      await glisser(p, -100);
      p.verifier(Math.abs((await largeur(p)) - 612) <= 1, `Récit à droite, glisser vers la gauche devait l'élargir ; il fait ${await largeur(p)}.`);
      await p.capture('a-droite');

      // Récit replié, ou écran étroit : plus de poignée.
      await onglet.getByRole('button', { name: 'Replier le récit, pour laisser toute la place au schéma' }).click();
      p.verifier((await poignee(p).count()) === 0, 'Récit replié, la poignée ne devait plus se voir.');
      await onglet.getByRole('button', { name: 'Déplier le récit' }).click();
      await onglet.setViewportSize({ width: 700, height: 900 });
      p.verifier(!(await poignee(p).isVisible()), 'L’un sous l’autre, la poignée n’a rien à régler.');
    },
  },
];
