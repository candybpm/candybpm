/** L'exemple, tant que personne n'y a touché, parle la langue de l'écran : au bouton « EN », comme à l'ouverture par `?lang=`. */

const nomDuProcessus = (onglet) => onglet.getByRole('textbox', { name: /^(Nom du processus|Process name)$/ }).inputValue();

export const parcours = [
  {
    id: 'P43',
    titre: 'L’exemple intact passe en anglais avec l’écran, et revient en français à l’ouverture par ?lang=fr ; retouché, il ne bouge plus',
    jouer: async (p) => {
      const { onglet } = p;
      let nom = await nomDuProcessus(onglet);
      p.verifier(nom === 'Accueillir un nouveau collaborateur', `Au premier lancement, l’exemple devait être en français ; le nom dit « ${nom} ».`);

      await onglet.getByRole('button', { name: /Switch to English/ }).click();
      await p.attendre(700);
      nom = await nomDuProcessus(onglet);
      p.verifier(nom === 'Welcome a new employee', `Après « EN », le processus ouvert devait s’appeler « Welcome a new employee » ; il dit « ${nom} ».`);
      await p.symbole(/Welcome the employee/).waitFor();
      p.verifier(!(await onglet.getByRole('button', { name: /^Undo/ }).isEnabled()), 'La traduction de l’exemple ne devait pas laisser de geste à annuler.');
      await p.choisirProcessus(/^Order from a supplier/);
      await p.capture('exemple-en-anglais');

      // Rouvert par le site français, l'exemple gardé en anglais revient en français.
      const adresse = onglet.url().split('?')[0];
      await onglet.goto(`${adresse}?lang=fr`);
      await p.attendre(400);
      nom = await nomDuProcessus(onglet);
      p.verifier(nom === 'Accueillir un nouveau collaborateur', `Rouvert par ?lang=fr, l’exemple devait être en français ; le nom dit « ${nom} ».`);

      // Retouché, ce n'est plus l'exemple : la langue de l'écran change, le texte de la personne reste.
      const champ = onglet.getByRole('textbox', { name: 'Nom du processus', exact: true });
      await champ.fill('Accueillir une stagiaire');
      await onglet.getByRole('button', { name: /Switch to English/ }).click();
      await p.attendre(700);
      nom = await nomDuProcessus(onglet);
      p.verifier(nom === 'Accueillir une stagiaire', `Une fois retouché, le processus devait garder son nom ; il dit « ${nom} ».`);
      await p.voir('The story, step by step');
    },
  },
];
