/** « On rejoint » : un chemin mène à une étape écrite ailleurs, au lieu de la recopier. */

const activite = (id, acteur, libelle) => ({ id, type: 'activite', libelle, acteur, executant: 'personne' });
const question = (id, acteur, libelle, non, fin) => ({
  id,
  type: 'decision',
  libelle,
  acteur,
  chemins: [
    { id: `${id}-oui`, reponse: 'Oui', etapes: [], fin: null },
    { id: `${id}-non`, reponse: 'Non', etapes: non, fin },
  ],
});
/** Vendre un vélo : deux raisons de prévenir le client, dont la seconde n'est pas encore racontée. */
const VELO = {
  format: 'atelier-de-processus/processus',
  version: 1,
  processus: {
    id: 'velo',
    nom: 'Vendre un vélo',
    service: 'Magasin',
    declencheur: 'Un client choisit un vélo',
    resultat: 'Vélo remis',
    beneficiaire: 'Le client',
    etapes: [
      activite('commande', 'Vendeur', 'Prendre la commande'),
      question('stock', 'Vendeur', 'Vélo en stock ?', [activite('prevenir', 'Vendeur', 'Prévenir le client')], { libelle: 'Commande annulée' }),
      activite('controle', 'Atelier', 'Contrôler le vélo'),
      question('conforme', 'Atelier', 'Vélo conforme ?', [], null),
      activite('remise', 'Vendeur', 'Remettre le vélo'),
    ],
    rejeux: [],
  },
  appeles: [],
};
const ouvrirLeVelo = async (p) => {
  await p.onglet.locator('input[type="file"]').first().setInputFiles({ name: 'velo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(VELO)) });
  await p.voir('Vélo conforme ?');
};
const prevenirDuSchema = (p) => p.schema().getByRole('button', { name: /« Prévenir le client »/ });

export const parcours = [
  {
    id: 'P84',
    titre: 'On rejoint une étape écrite ailleurs : le choix au bout du chemin, le schéma, le fichier, l’étape retirée, et retour en arrière',
    jouer: async (p) => {
      const { onglet } = p;
      await ouvrirLeVelo(p);
      const non = onglet.getByRole('group', { name: 'Après « Non » :' }).last();
      const choix = non.getByRole('combobox', { name: 'Étape que l’on rejoint' });
      const rejoint = non.getByRole('radio', { name: 'on rejoint' });

      // 1. Une seule étape convient : un clic suffit, et le clavier aussi.
      await non.scrollIntoViewIfNeeded();
      await p.capture('1-trois-choix', non);
      await rejoint.focus();
      await onglet.keyboard.press('Space');
      await choix.waitFor();
      p.verifier((await choix.inputValue()) === 'prevenir', 'La seule étape possible, « Prévenir le client », devait être choisie d’un clic.');
      const groupes = await choix.evaluate((s) => [...s.querySelectorAll('optgroup')].map((g) => g.label));
      p.verifier(groupes.join() === 'Vélo en stock ? → Non', `La liste devait dire où l’étape est écrite ; elle dit « ${groupes.join(', ')} ».`);
      p.verifier((await prevenirDuSchema(p).count()) === 1, '« Prévenir le client » ne devait être dessiné qu’une fois.');
      await p.attendre(600);
      await p.capture('2-rejoint');

      // 2. Le schéma y mène par une jonction, à droite des deux questions.
      const x = async (nom) => (await p.symbole(nom).boundingBox()).x;
      p.verifier((await x(/« Prévenir le client »/)) > (await x(/« Vélo conforme \?/)), 'L’étape rejointe devait se poser à droite de la seconde question.');

      // 3. Le fichier le garde.
      const fichier = await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
      p.verifier(fichier.contenu.includes('"rejoint"'), 'Le fichier enregistré devait garder le chemin qui rejoint.');

      // 4. Depuis la première question, plusieurs étapes conviennent : rien ne change tant qu'on n'a pas choisi.
      const oui = onglet.getByRole('group', { name: 'Après « Oui » :' }).first();
      await oui.getByText('on rejoint', { exact: true }).click();
      const liste = oui.getByRole('combobox', { name: 'Étape que l’on rejoint' });
      p.verifier((await liste.inputValue()) === '', 'Avec plusieurs étapes possibles, la page devait demander laquelle.');
      const noms = await liste.evaluate((s) => [...s.options].map((o) => o.textContent));
      p.verifier(noms.some((n) => n.startsWith('Remettre le vélo')) && !noms.some((n) => n.startsWith('Contrôler le vélo')), `La liste devait proposer « Remettre le vélo », pas l’étape qui suit déjà ; elle propose ${noms.join(', ')}.`);
      await p.capture('3-laquelle', oui);
      await oui.getByText('on reprend la suite', { exact: true }).click();
      p.verifier((await liste.count()) === 0, 'Revenu à « on reprend la suite », la liste devait disparaître.');

      // 5. L'étape rejointe est retirée : la page le signale et laisse choisir autre chose, puis « Annuler » rend tout.
      await onglet.getByRole('textbox', { name: 'Fait quoi ?' }).and(onglet.locator('[value="Prévenir le client"]')).or(onglet.locator('li[data-etape="prevenir"] textarea')).first().click();
      await onglet.locator('[data-etape="prevenir"]').getByRole('button', { name: 'Supprimer cette étape' }).first().click();
      await p.voir('Un chemin rejoint une étape qui n’existe plus');
      p.verifier(await rejoint.isChecked(), 'Le chemin devait rester sur « on rejoint », à compléter.');
      await p.capture('4-etape-retiree', non);
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(300);
      p.verifier((await choix.inputValue()) === 'prevenir', '« Annuler » devait rendre l’étape et le chemin qui la rejoint.');

      // 6. On change d'avis : le chemin reprend la suite.
      await non.getByText('on reprend la suite', { exact: true }).click();
      p.verifier((await choix.count()) === 0 && !(await rejoint.isChecked()), 'Le chemin devait reprendre la suite.');
    },
  },
];
