/** PR #55 : le bandeau « Ce navigateur ne garde plus votre travail », quand la mémoire du navigateur refuse d'écrire. */

/**
 * Plutôt que de remplir la mémoire jusqu'au dernier octet, on fait refuser l'écriture : un script posé avant le
 * chargement de la page fait lever QuotaExceededError à localStorage.setItem tant que window.__memoirePleine est vrai.
 */
const memoireQuiRefuse = () => {
  const ecrire = Storage.prototype.setItem;
  Storage.prototype.setItem = function (cle, valeur) {
    if (window.__memoirePleine) throw new DOMException('La mémoire est pleine.', 'QuotaExceededError');
    return ecrire.call(this, cle, valeur);
  };
};

const BANDEAU = 'Ce navigateur ne garde plus votre travail (mémoire pleine ou interdite) : il sera perdu à la fermeture de l’onglet. Enregistrez vos processus dans des fichiers, ou dans le dossier partagé.';

const noms = async (p) => {
  await p.onglet.getByRole('combobox', { name: /^Processus$/ }).click();
  const n = await p.onglet.getByRole('listbox').getByRole('option').allInnerTexts();
  await p.onglet.keyboard.press('Escape');
  return n.map((x) => x.trim());
};

export const parcours = [
  {
    id: 'P38',
    titre: 'Mémoire pleine : le bandeau apparaît, puis disparaît à la modification suivante, les processus intacts',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.context().addInitScript(memoireQuiRefuse);
      await onglet.reload();
      await p.attendre(400);
      const avant = await noms(p);
      await p.nePasVoir('Ce navigateur ne garde plus votre travail');

      // La mémoire refuse : une modification (« Nouveau ») fait paraître le bandeau, en alerte.
      await onglet.evaluate(() => (window.__memoirePleine = true));
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      const alerte = onglet.getByRole('alert').filter({ hasText: 'Ce navigateur ne garde plus votre travail' });
      p.verifier(await alerte.count(), 'Le bandeau « Ce navigateur ne garde plus votre travail… » devait apparaître, en alerte.');
      const dit = (await alerte.first().innerText()).replace(/[  ]/g, ' ');
      p.verifier(dit.includes(BANDEAU.replace(/[  ]/g, ' ')), `Le bandeau devait dire : ${BANDEAU} ; il dit : ${dit}`);
      const haut = await alerte.first().evaluate((e) => e.getBoundingClientRect().top);
      p.verifier(haut < 150, `Le bandeau devait apparaître en haut de la page (à ${haut.toFixed(0)} px du haut).`);
      await p.capture('bandeau');

      // La mémoire écrit de nouveau : à la modification suivante, le bandeau disparaît.
      await onglet.evaluate(() => (window.__memoirePleine = false));
      await onglet.getByRole('textbox', { name: 'Nom du processus' }).fill('Processus écrit après la mémoire pleine');
      await p.attendre(300);
      p.verifier(!(await alerte.count()), 'Le bandeau devait disparaître à la modification suivante.');

      // Les processus sont intacts, et gardés : rechargée, la page les retrouve tous, le nouveau compris.
      await onglet.reload();
      await p.attendre(400);
      const apres = await noms(p);
      for (const n of avant) p.verifier(apres.includes(n), `« ${n} » devait être toujours là après le rechargement.`);
      p.verifier(apres.some((n) => n.startsWith('Processus écrit après la mémoire pleine')), `Le processus modifié devait être gardé : ${apres.join(' | ')}.`);
    },
  },
];
