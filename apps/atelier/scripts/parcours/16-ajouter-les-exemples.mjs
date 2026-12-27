/** PR #20 : « Ajouter les exemples » ajoute les exemples à jour sans rien remplacer, et « Annuler » défait l'ajout d'un coup. */
import { dansCeProcessus } from '../barre.mjs';

/** Les noms de la liste « Processus », dans l'ordre affiché. */
const lesProcessus = async (onglet) => {
  await onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
  const noms = await onglet.getByRole('listbox', { name: 'Processus' }).getByRole('option').allInnerTexts();
  await onglet.keyboard.press('Escape');
  return noms.map((n) => n.trim());
};

export const parcours = [
  {
    id: 'P16',
    titre: '« Ajouter les exemples » : rien n’est remplacé, les homonymes sont marqués, « Annuler » défait tout',
    jouer: async (p) => {
      const { onglet } = p;
      const champ = (nom) => onglet.getByRole('textbox', { name: nom, exact: true });

      // Un atelier qui a déjà vécu : « Payer un fournisseur » retouché, « Clôturer le mois » supprimé.
      await p.choisirProcessus(/^Payer un fournisseur/);
      await champ('C’est réussi quand').fill('Fournisseur payé, version de la maison');
      await p.choisirProcessus(/^Clôturer le mois/);
      await dansCeProcessus(onglet, 'Supprimer');
      await onglet.getByRole('textbox', { name: /Pour confirmer, tapez SUPPRIMER/ }).fill('SUPPRIMER');
      await onglet.getByRole('button', { name: 'Supprimer définitivement' }).click();
      await p.attendre(200);
      const avant = await lesProcessus(onglet);
      p.verifier(avant.length === 3 && !avant.includes('Clôturer le mois'), `Avant l'ajout, trois processus étaient attendus, sans « Clôturer le mois » ; la liste dit : ${avant.join(', ')}.`);

      // Le geste est tout en bas de la liste, sous un trait, hors des processus.
      await onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
      const liste = onglet.getByRole('listbox', { name: 'Processus' });
      const ajouter = onglet.getByRole('button', { name: 'Ajouter les exemples' });
      p.verifier(!(await liste.getByRole('button', { name: 'Ajouter les exemples' }).count()), '« Ajouter les exemples » ne devait pas être une option de la liste des processus.');
      const [bl, ba] = [await liste.boundingBox(), await ajouter.boundingBox()];
      p.verifier(ba.y >= bl.y + bl.height - 1, '« Ajouter les exemples » devait être sous la liste des processus.');
      const trait = await ajouter.evaluate((b) => getComputedStyle(b.parentElement).borderTopWidth);
      p.verifier(parseFloat(trait) > 0, `« Ajouter les exemples » devait être sous un trait ; la bordure haute de son bloc mesure ${trait}.`);
      p.verifier((await ajouter.getAttribute('title')) === 'Ajoute les processus d’exemple de cette version, à côté des vôtres : rien n’est remplacé.', `L'aide de « Ajouter les exemples » devait dire « … rien n’est remplacé. » ; elle dit « ${await ajouter.getAttribute('title')} ».`);
      await ajouter.click();

      // Quatre exemples ajoutés, dont trois homonymes marqués « exemple à jour ».
      await p.voir('4 processus d’exemple ajoutés. 3 portaient le nom d’un de vos processus : ils sont marqués « exemple à jour ».');
      const apres = await lesProcessus(onglet);
      const attendus = [
        'Payer un fournisseur',
        'Payer un fournisseur (exemple à jour)',
        'Commander auprès d’un fournisseur',
        'Commander auprès d’un fournisseur (exemple à jour)',
        'Accueillir un nouveau collaborateur',
        'Accueillir un nouveau collaborateur (exemple à jour)',
        'Clôturer le mois',
      ];
      const manquants = attendus.filter((n) => !apres.includes(n));
      p.verifier(!manquants.length && apres.length === 7, `Après l'ajout, la liste devait compter ces sept processus : ${attendus.join(', ')} ; elle dit : ${apres.join(', ')}.`);
      p.verifier(!apres.includes('Clôturer le mois (exemple à jour)'), '« Clôturer le mois », absent de l’atelier, ne devait pas être marqué « exemple à jour ».');
      // « Annuler », tout de suite, défait l'ajout d'un coup. (Ouvrir un processus compte aussi comme un pas
      // d'historique : on annule donc avant d'en ouvrir un, puis « Rétablir » rend l'ajout.)
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(200);
      const defait = await lesProcessus(onglet);
      p.verifier(defait.join('|') === avant.join('|'), `« Annuler » devait rendre la liste d'avant (${avant.join(', ')}) ; elle dit : ${defait.join(', ')}.`);
      await onglet.getByRole('button', { name: 'Rétablir', exact: true }).click();
      await p.attendre(200);
      p.verifier((await lesProcessus(onglet)).length === 7, '« Rétablir » devait rendre les sept processus.');

      // Rien n'est remplacé : notre version de « Payer un fournisseur » garde sa retouche ; l'exemple à jour, celle d'origine.
      await p.choisirProcessus(/^Payer un fournisseur$/);
      p.verifier((await champ('C’est réussi quand').inputValue()) === 'Fournisseur payé, version de la maison', 'Notre « Payer un fournisseur » devait garder sa retouche.');
      await p.choisirProcessus(/^Payer un fournisseur \(exemple à jour\)$/);
      p.verifier((await champ('C’est réussi quand').inputValue()) === 'Fournisseur payé et prévenu', '« Payer un fournisseur (exemple à jour) » devait porter le résultat d’origine, « Fournisseur payé et prévenu ».');
    },
  },
];
