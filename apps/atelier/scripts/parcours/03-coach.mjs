/** PR #5 : le coach conseille sans bloquer. Le titre reste discret sur la ligne ; le détail vient quand on choisit l'étape. */
import { contient, lisible } from './01-premier-ecran.mjs';

/** Une couleur CSS « rgb(r, g, b) » est-elle un rouge d'alerte ? */
const rouge = (couleur) => {
  const [r, g, b] = (couleur.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  return r > 150 && r > 2 * g && r > 2 * b;
};

export const parcours = [
  {
    id: 'P03',
    titre: 'Coach : « Faire le bilan d’intégration » reçoit un conseil discret, détaillé quand on choisit l’étape, sans rien bloquer',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.getByRole('region', { name: 'Le récit', exact: true });
      const avant = await p.schema().getByRole('button', { name: /« Faire le bilan d’intégration »/ }).count();

      // Une nouvelle étape, à la fin du récit, dont on écrit l'intitulé.
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^Quelqu’un fait quelque chose/ }).click();
      const ligne = recit.locator('li[data-etape][data-choisi]');
      const intitule = ligne.getByRole('textbox', { name: 'Fait quoi ?' });
      p.verifier((await intitule.inputValue()) === '', 'La nouvelle étape devait être choisie, avec un intitulé vide.');
      await intitule.fill('Faire le bilan d’intégration');

      // Choisie, l'étape montre le titre et le détail : pourquoi, et un exemple.
      const titre = ligne.getByText(/est trop vague/);
      await contient(p, ligne, 'Conseil : « faire » est trop vague', 'Le conseil, lu par un lecteur d’écran');
      await contient(p, ligne, 'Un verbe générique cache plusieurs activités différentes ; c’est là que naissent les malentendus.', 'Le détail du conseil');
      await contient(p, ligne, 'Par exemple : Dites précisément ce qui est fait : « Émettre le virement », « Contrôler le montant ».', 'L’exemple du conseil');
      const couleur = await titre.evaluate((e) => getComputedStyle(e).color);
      p.verifier(!rouge(couleur), `Le titre du conseil ne devait jamais être rouge ; il est ${couleur}.`);
      await p.capture('conseil-deplie', ligne);

      // Une autre étape choisie : le titre reste sur la ligne, le détail se replie.
      await recit.getByRole('textbox', { name: 'C’est réussi quand' }).click();
      await p.attendre(150);
      const lignes = recit.locator('li[data-etape]').filter({ hasText: /faire.{1,3}est trop vague/ });
      p.verifier((await lignes.count()) >= 2, 'Les deux « Faire le bilan d’intégration » (l’exemple et la nouvelle) devaient garder le titre du conseil.');
      for (let i = 0; i < (await lignes.count()); i++)
        p.verifier(!lisible(await lignes.nth(i).innerText()).includes('Dites précisément'), 'Une étape qui n’est pas choisie devait replier le détail du conseil.');

      // Rien n'est bloqué : le symbole est dessiné, aucun constat ne s'affiche, le pas à pas se lance.
      const apres = await p.schema().getByRole('button', { name: /« Faire le bilan d’intégration »/ }).count();
      p.verifier(apres === avant + 1, `Le schéma devait dessiner la nouvelle activité malgré le conseil ; ${avant} → ${apres} rectangles « Faire le bilan d’intégration ».`);
      await p.nePasVoir('Ce que le schéma ne peut pas encore dire juste');
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      p.verifier(await p.zoneDuDeroulement().isVisible(), 'Le pas à pas devait se lancer malgré le conseil.');
    },
  },
];
