/** Les bascules d'ambiance animées : l'encre de la nuit qui s'étend depuis le menu, la langue qui passe en fondu. */
import { dansLeMenu, ouvrirLeMenu } from '../barre.mjs';

/** Ce que montre la racine de la page : thème, langue, et la bascule en cours s'il y en a une. */
const racine = (onglet) =>
  onglet.evaluate(() => ({ theme: document.documentElement.dataset.theme, langue: document.documentElement.lang, bascule: document.documentElement.dataset.bascule ?? null }));

export const parcours = [
  {
    id: 'P41',
    titre: 'Jour ↔ nuit en cercle d’encre, français ↔ anglais en fondu : l’effet se joue, puis la page est dans le bon état',
    jouer: async (p) => {
      const { onglet } = p;
      await dansLeMenu(onglet, 'Passer en mode nuit');
      // Le navigateur photographie l'ancienne page, puis applique le changement à l'image suivante.
      await p.attendre(80);
      // Pendant l'effet, la page sait quelle bascule se joue ; le thème, lui, est déjà le nouveau.
      let r = await racine(onglet);
      p.verifier(r.bascule === 'encre' && r.theme === 'nuit', `Pendant la bascule vers la nuit, on attendait l’encre en cours et le thème nuit ; vu ${JSON.stringify(r)}.`);
      await p.capture('encre-en-cours');
      await p.attendre(800);
      r = await racine(onglet);
      p.verifier(r.bascule === null && r.theme === 'nuit', `Après l’effet, la page devait être de nuit, sans bascule en cours ; vu ${JSON.stringify(r)}.`);
      // L'entrée dit maintenant l'inverse.
      await (await ouvrirLeMenu(onglet, 'menu')).getByRole('button', { name: 'Passer en mode jour' }).waitFor();
      await onglet.keyboard.press('Escape');

      await dansLeMenu(onglet, /Switch to English/);
      await p.attendre(80);
      r = await racine(onglet);
      p.verifier(r.bascule === 'langue' && r.langue === 'en', `Pendant la bascule de langue, on attendait le fondu en cours et la page en anglais ; vu ${JSON.stringify(r)}.`);
      await p.attendre(700);
      r = await racine(onglet);
      p.verifier(r.bascule === null && r.langue === 'en', `Après le fondu, la page devait être en anglais, sans bascule en cours ; vu ${JSON.stringify(r)}.`);
      await p.voir('The story, step by step');

      // Revenir au jour, au clavier : l'encre part du menu.
      await (await ouvrirLeMenu(onglet, 'menu')).getByRole('button', { name: 'Switch to day mode' }).focus();
      await onglet.keyboard.press('Enter');
      await p.attendre(800);
      r = await racine(onglet);
      p.verifier(r.theme === 'jour' && r.bascule === null, `Au clavier, le retour au jour devait se faire ; vu ${JSON.stringify(r)}.`);
    },
  },
  {
    id: 'P41b',
    titre: 'Moins de mouvement demandé par le système : les bascules se font d’un coup, sans effet',
    mouvement: 'reduce',
    jouer: async (p) => {
      const { onglet } = p;
      await dansLeMenu(onglet, 'Passer en mode nuit');
      let r = await racine(onglet);
      p.verifier(r.bascule === null && r.theme === 'nuit', `Sans mouvement, la nuit devait venir d’un coup, sans bascule animée ; vu ${JSON.stringify(r)}.`);
      await dansLeMenu(onglet, /Switch to English/);
      r = await racine(onglet);
      p.verifier(r.bascule === null && r.langue === 'en', `Sans mouvement, l’anglais devait venir d’un coup ; vu ${JSON.stringify(r)}.`);
    },
  },
];
