/** « Sinon », le flux par défaut : la personne désigne le chemin, le schéma barre sa flèche et l'explique. */

const ajouter = async (p, bouton, sorte) => {
  await bouton.click();
  await p.attendre(150);
  await p.onglet.getByRole('button', { name: new RegExp(sorte) }).first().click();
  await p.attendre(200);
};

const ecrire = async (p, champ, texte) => {
  await champ.fill(texte);
  await p.attendre(80);
};

export const parcours = [
  {
    id: 'P45',
    titre: 'Sinon : le coach le demande sans rien marquer, un clic barre la flèche, un seul par question, le pas à pas et la légende l’expliquent',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      const recit = onglet.locator('[data-recit]');
      await ajouter(p, recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last(), 'Les chemins se séparent');
      await ecrire(p, onglet.getByRole('textbox', { name: 'Quelle question ?' }), 'Quel type d’achat ?');
      await recit.getByRole('button', { name: '+ Une autre réponse possible' }).click();
      await p.attendre(200);
      const reponses = recit.getByRole('textbox', { name: 'Réponse' });
      for (const [i, mot] of ['Fournitures', 'Matériel', 'Autre'].entries()) await ecrire(p, reponses.nth(i), mot);
      for (const faire of ['Commander au catalogue', 'Demander trois devis', 'Examiner la demande']) {
        await ajouter(p, recit.getByRole('button', { name: '+ Que se passe-t-il sur ce chemin ?' }).first(), 'On fait quelque chose');
        await ecrire(p, onglet.getByRole('textbox', { name: 'Fait quoi ?' }).and(onglet.locator(':focus')), faire);
      }

      // Le coach pose la question ; rien n'est marqué à la place de la personne.
      const sinon = recit.getByRole('button', { name: 'Sinon', exact: true });
      const barrees = p.schema().locator('[data-par-defaut]');
      p.verifier((await sinon.count()) === 3, `Chaque réponse devait proposer « Sinon » ; il y en a ${await sinon.count()}.`);
      p.verifier((await barrees.count()) === 0, 'Aucune flèche ne devait être barrée avant qu’on le demande.');
      await p.voir('« Autre » : est-ce le chemin par défaut ?');

      // Un clic barre la flèche ; la phrase du récit change, et la réponse écrite reste.
      await sinon.nth(2).click();
      await p.attendre(600);
      p.verifier((await barrees.count()) === 1, 'Une flèche, et une seule, devait être barrée.');
      await p.voir('Dans tous les autres cas', recit);
      p.verifier((await reponses.nth(2).inputValue()) === 'Autre', 'La réponse « Autre » devait rester écrite.');
      await p.nePasVoir('« Autre » : est-ce le chemin par défaut ?');
      await p.rienChoisir();
      await p.capture('recit', recit);
      await p.capture('fleche-barree', p.schema());

      // Un seul par question : le désigner ailleurs le lève ici. « Annuler » revient en un geste.
      await sinon.nth(0).click();
      await p.attendre(200);
      const presses = await sinon.evaluateAll((l) => l.map((b) => b.getAttribute('aria-pressed')).join());
      p.verifier(presses === 'true,false,false', `Un seul « Sinon » devait être enfoncé, le premier ; on lit ${presses}.`);
      p.verifier((await barrees.count()) === 1, 'Il ne devait toujours y avoir qu’une flèche barrée.');
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(200);
      p.verifier((await sinon.nth(2).getAttribute('aria-pressed')) === 'true', '« Annuler » devait rendre « Sinon » au troisième chemin, d’un coup.');

      // Sans mot à lui, le chemin se comprend encore, et le losange le dit.
      await ecrire(p, reponses.nth(2), '');
      await p.lireLeSymbole(/^Passerelle exclusive\. La question « Quel type d’achat \? »/);
      await p.voir('Si aucune autre réponse ne convient, on suit le chemin par défaut');
      await p.attendre(500);
      await p.capture('lecture');

      // La légende a son entrée, qui entoure le losange.
      await p.rienChoisir();
      const panneau = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await panneau.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await panneau.getByRole('button', { name: /^Flux de séquence par défaut/ }).click();
      await p.voir('Le petit trait dit « sinon »', panneau);
      p.verifier((await onglet.locator('.halo.designe').count()) === 1, 'Le losange d’où part la flèche barrée devait être entouré.');
      await p.attendre(600);
      await p.capture('legende');

      // Pas à pas : le chemin par défaut est un choix, et le récit dit pourquoi on le suit.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const zone = p.zoneDuDeroulement();
      await zone.getByRole('button', { name: 'Suivre le chemin par défaut : aucune autre réponse ne convient' }).click();
      await p.voir('aucune des autres réponses ne convient', zone);
      await p.attendre(500);
      await p.capture('pas-a-pas');
    },
  },
];
