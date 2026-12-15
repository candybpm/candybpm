/** PR #9, #11 : dérouler pas à pas, jetons sur les flèches, choix, clavier, parallèle, fin, arrêt sur modification. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

/** La liste des choix du pas à pas : « Que se passe-t-il maintenant ? ». */
const choix = (p) => p.zoneDuDeroulement().getByRole('list', { name: 'Que se passe-t-il maintenant ?' }).getByRole('button');

/** Le numéro du pas affiché dans l'en-tête du panneau (« pas 3 »). */
const numeroDuPas = async (p) => Number((await p.texte(p.zoneDuDeroulement())).match(/pas (\d+)/)?.[1] ?? NaN);

/** Vérifie que le focus est sur le premier bouton de choix, comme à chaque pas. */
const focusSurLePremier = async (p, quand) => {
  const premier = await choix(p).first().innerText();
  const actif = await p.onglet.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
  p.verifier(actif === premier.trim(), `${quand}, le focus devait être sur le premier bouton (« ${premier.trim()} ») ; il est sur « ${actif} ».`);
};

export const parcours = [
  {
    id: 'P07',
    titre: 'Dérouler pas à pas : jetons, symboles entourés, clavier, parallèle, fin, arrêt sur modification',
    jouer: async (p) => {
      const { onglet } = p;
      const jetons = () => onglet.locator('[data-jeton]').count();
      // « Accueillir un nouveau collaborateur » est ouvert d'office : il a un parallèle à trois chemins et une décision.
      await p.voir('Accueillir un nouveau collaborateur', onglet.getByRole('combobox', { name: 'Processus', exact: true }));
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const zone = p.zoneDuDeroulement();

      // Le panneau : à gauche ce qui vient de se passer, à droite les boutons pour avancer.
      await p.voir('Ce qui vient de se passer', zone);
      await p.voir('Pour avancer, cliquez :', zone);
      await p.voir('Tout commence : « Contrat signé ».', zone);
      await p.voir('Entrée fait avancer ; vous pouvez aussi cliquer le symbole entouré dans le schéma.', zone);
      const gauche = await zone.getByText('Ce qui vient de se passer').boundingBox();
      const droite = await zone.getByText('Pour avancer, cliquez :').boundingBox();
      p.verifier(gauche && droite && gauche.x < droite.x, '« Ce qui vient de se passer » devait être à gauche de « Pour avancer, cliquez : ».');

      // Un jeton sur la première flèche, et le symbole à franchir entouré.
      p.verifier((await jetons()) === 1, `Au départ, un seul jeton devait être dessiné ; on en compte ${await jetons()}.`);
      const entoure = onglet.locator('g[data-noeud]:has(> rect.halo.designe)');
      p.verifier((await entoure.count()) === 1, `Au départ, un seul symbole devait être entouré ; on en compte ${await entoure.count()}.`);
      p.verifier(/Créer le dossier du collaborateur/.test((await entoure.first().getAttribute('aria-label')) ?? ''), 'Le symbole entouré devait être « Créer le dossier du collaborateur ».');
      await focusSurLePremier(p, 'Au pas 1');

      // Entrée fait avancer.
      await onglet.keyboard.press('Enter');
      await p.voir('Chargé RH a fait ce travail : « Créer le dossier du collaborateur ».', zone);
      p.verifier((await numeroDuPas(p)) === 2, `Après Entrée, on devait être au pas 2 ; l'en-tête dit le pas ${await numeroDuPas(p)}.`);
      await focusSurLePremier(p, 'Au pas 2');

      // Cliquer le symbole entouré dans le schéma le franchit : ici, l'ouverture du parallèle.
      p.verifier(/Passerelle parallèle/.test((await entoure.first().getAttribute('aria-label')) ?? ''), 'Au pas 2, le symbole entouré devait être la passerelle parallèle.');
      await entoure.first().click();
      await p.voir('Le jeton se divise en 3', zone);
      p.verifier((await jetons()) === 3, `Après l'ouverture du parallèle, trois jetons devaient être dessinés ; on en compte ${await jetons()}.`);
      await p.voir('Pour avancer, choisissez :', zone);
      await focusSurLePremier(p, 'Au pas 3');
      await p.capture('parallele');

      // Les chemins avancent dans un ordre libre : le troisième d'abord, puis le deuxième, puis le premier.
      await choix(p).filter({ hasText: 'Ouvrir les accès' }).first().click();
      await p.voir('La jonction parallèle attend : 1 chemin sur 3 est arrivé.', zone);
      await focusSurLePremier(p, 'Après un premier chemin arrivé');
      await choix(p).filter({ hasText: 'Dérouler « Commander auprès d’un fournisseur »' }).first().click();
      await p.voir('La jonction parallèle attend : 2 chemins sur 3 sont arrivés.', zone);
      await choix(p).filter({ hasText: 'Préparer le plan d’intégration' }).first().click();
      await (await avancerJusqua(p, 'Réunir les chemins terminés')).click();
      await p.voir('Les 3 chemins sont terminés', zone);

      // La décision : « Répondre « Oui » » et « Répondre « Non » » sont proposés ensemble.
      const oui = await avancerJusqua(p, 'Répondre « Oui »');
      p.verifier((await choix(p).filter({ hasText: 'Répondre « Non »' }).count()) === 1, 'À la décision, « Répondre « Non » » devait être proposé à côté de « Répondre « Oui » ».');
      await oui.click();
      await p.voir('La période d’essai est-elle concluante ?', zone);

      // Jusqu'au bout : plus de jeton, un bouton « Recommencer » plein, qui a le focus.
      await (await avancerJusqua(p, 'Arriver au bout : « Collaborateur opérationnel »')).click();
      await p.voir('Le processus est allé au bout : plus aucun jeton ne circule.', zone);
      p.verifier((await jetons()) === 0, `Au bout, aucun jeton ne devait rester ; on en compte ${await jetons()}.`);
      const recommencer = zone.getByRole('button', { name: 'Recommencer' });
      p.verifier((await recommencer.count()) === 2, 'Au bout, un bouton « Recommencer » devait s’ajouter à celui de l’en-tête.');
      const focus = await onglet.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
      p.verifier(focus === 'Recommencer', `Au bout, le focus devait être sur « Recommencer » ; il est sur « ${focus} ».`);
      await p.capture('au-bout');

      // « Recommencer » repart du pas 1.
      await recommencer.last().click();
      await p.voir('Tout commence : « Contrat signé ».', zone);
      p.verifier((await numeroDuPas(p)) === 1, 'Après « Recommencer », on devait revenir au pas 1.');

      // Toute modification du récit arrête le déroulement.
      await onglet.keyboard.press('Enter');
      const champ = onglet.getByRole('textbox', { name: 'Fait quoi ?' }).first();
      await champ.fill(`${await champ.inputValue()} complet`);
      await p.attendre(200);
      p.verifier(!(await zone.isVisible().catch(() => false)), 'Modifier une étape du récit devait arrêter le déroulement : le panneau est resté ouvert.');
      p.verifier((await jetons()) === 0, 'Le déroulement arrêté, aucun jeton ne devait rester dans le schéma.');
      // Le champ a choisi l'étape : le panneau montre « Ce symbole » ; rien choisi, le bouton du pas à pas revient.
      await p.rienChoisir();
      p.verifier(await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).isVisible(), 'Le déroulement arrêté, le bouton « Dérouler pas à pas » devait revenir.');
    },
  },
];
