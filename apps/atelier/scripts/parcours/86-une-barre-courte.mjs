/** La barre du haut a un budget : ce qui sert à chaque instant s'y voit, le reste se range dans deux menus. */
import { ouvrirLeMenu, parSonTitre } from '../barre.mjs';

const visibles = (onglet) =>
  onglet.locator('header').evaluate((h) => [...h.querySelectorAll('button, summary, label')].filter((e) => e.checkVisibility() && !e.closest('details > div')).map((e) => (e.getAttribute('aria-label') ?? e.textContent).trim()));

export const parcours = [
  {
    id: 'P92',
    titre: 'Une barre courte : neuf commandes au plus, le reste dans « Ce processus » et « Menu », au clavier aussi et sur un téléphone',
    jouer: async (p) => {
      const { onglet } = p;
      const barre = await visibles(onglet);
      p.verifier(barre.length <= 9, `La barre devait montrer neuf commandes au plus ; elle en montre ${barre.length} : ${barre.join(', ')}.`);
      p.verifier(barre.includes('Donner un avis'), '« Donner un avis » devait rester visible dans la barre.');
      await p.capture('barre', onglet.locator('header'));

      const noms = async (menu) => (await menu.getByRole('button').evaluateAll((l) => l.map((b) => b.querySelector('.block').textContent))).join(' · ');
      const processus = await ouvrirLeMenu(onglet, 'processus');
      p.verifier((await noms(processus)) === 'Le schéma en BPMN 2.0 · Le schéma en image · La procédure rédigée · Supprimer', `« Ce processus » propose : ${await noms(processus)}.`);
      await p.attendre(300);
      await p.capture('ce-processus');
      const menu = await ouvrirLeMenu(onglet, 'menu');
      p.verifier((await processus.getAttribute('open')) === null, 'Ouvrir un menu devait refermer l’autre.');
      for (const nom of ['Passer en mode nuit', 'Switch to English', 'Mettre le récit à droite', 'Guide']) await menu.getByRole('button', { name: parSonTitre(nom) }).waitFor();
      await p.attendre(300);
      await p.capture('menu');

      // Au clavier : une fenêtre ouverte depuis le menu rend le focus au menu.
      await menu.getByRole('button', { name: parSonTitre('Guide') }).focus();
      await onglet.keyboard.press('Enter');
      await onglet.getByRole('dialog').waitFor();
      p.verifier((await menu.getAttribute('open')) === null, 'Une entrée choisie devait refermer le menu.');
      await onglet.keyboard.press('Escape');
      p.verifier(await onglet.evaluate(() => document.activeElement?.matches('[data-menu="menu"] > summary')), 'La fenêtre fermée, le focus devait revenir à « Menu ».');

      // Sur un téléphone, chaque menu tient dans l'écran.
      await onglet.setViewportSize({ width: 320, height: 700 });
      for (const lequel of ['processus', 'menu']) {
        const boite = await (await ouvrirLeMenu(onglet, lequel)).locator('> div').boundingBox();
        p.verifier(boite.x >= 0 && boite.x + boite.width <= 320, `À 320 px, le menu « ${lequel} » sort de l’écran : de ${boite.x} à ${boite.x + boite.width}.`);
        await p.attendre(300);
        await p.capture(`telephone-${lequel}`);
        await onglet.keyboard.press('Escape');
      }
    },
  },
];
