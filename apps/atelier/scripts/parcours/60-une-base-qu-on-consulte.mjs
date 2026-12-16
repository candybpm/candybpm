/** « Une base, un registre » : l'entrepôt de données, le cylindre qu'on consulte ou met à jour. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P60',
    titre: 'Une base, un registre : le mot, le cylindre, le nom que demande le coach, consulter ou mettre à jour, la recherche, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etape = recit.locator('li[data-etape]').first();
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(250);
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Noter la commande');

      // Le mot pose un cylindre sans nom, que le coach relève ; on écrit aussitôt son nom.
      await etape.getByRole('button', { name: /^Avec quoi/ }).click();
      await etape.getByRole('button', { name: 'une base, un registre', exact: true }).click();
      await p.attendre(300);
      await p.voir('Quelle base ?', etape);
      await onglet.keyboard.type('Fichier clients');
      await p.attendre(300);
      await p.nePasVoir('Quelle base ?', etape);

      // La pointe des pointillés suit le sens : vers l'activité qui consulte, vers le cylindre qu'on met à jour.
      const monte = () =>
        p.schema().evaluate((svg) => {
          const trait = svg.querySelector('g[data-document] path');
          return trait.getPointAtLength(trait.getTotalLength()).y < trait.getPointAtLength(0).y;
        });
      p.verifier(!(await monte()), 'Consultée, la base devait envoyer la pointe vers l’activité.');
      await etape.getByRole('combobox', { name: 'Cette base est-elle consultée ou mise à jour ?' }).selectOption({ label: 'On met à jour' });
      await p.attendre(300);
      p.verifier(await monte(), 'Mise à jour, la base devait recevoir la pointe.');

      // Un document à côté : la feuille et le cylindre se distinguent.
      await etape.getByRole('button', { name: /^Avec quoi/ }).click();
      await etape.getByRole('button', { name: 'un document qu’on lit', exact: true }).click();
      await p.attendre(250);
      await onglet.keyboard.type('Bon');
      await p.attendre(300);
      await p.capture('recit', etape);

      const panneau = await p.lireLeSymbole(/« Noter la commande »/);
      await p.voir('Elle met à jour la base « Fichier clients ».', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      await p.capture('schema', p.schema());
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      const legende = onglet.getByRole('list', { name: 'Les symboles de ce schéma' });
      await p.voir('Entrepôt de données', legende);
      await p.capture('legende', legende);

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:dataStoreReference [^>]*name="Fichier clients"/.test(bpmn.contenu), 'Le BPMN devait porter une dataStoreReference « Fichier clients ».');
      p.verifier(/<bpmn:dataStore [^>]*name="Fichier clients"/.test(bpmn.contenu), 'Le BPMN devait déclarer l’entrepôt « Fichier clients ».');

      // Avec ses mots : « on met à jour le stock » se pose sous l'étape d'avant, dans le bon sens.
      await recit.getByRole('button', { name: /\+ Et ensuite \?/ }).last().click();
      await p.attendre(250);
      await recit.getByRole('textbox', { name: 'Ou dites-le avec vos mots' }).fill('on met à jour le stock');
      await p.attendre(150);
      await recit.getByRole('list', { name: 'Propositions' }).getByRole('button', { name: /une base, un registre, qu’on met à jour/ }).click();
      await p.attendre(300);
      await onglet.keyboard.type('Stock');
      await p.attendre(300);
      const sens = recit.getByRole('combobox', { name: 'Cette base est-elle consultée ou mise à jour ?' }).last();
      p.verifier((await sens.inputValue()) === 'produit', 'La base trouvée par « met à jour » devait se poser mise à jour.');
      await p.lireLeSymbole(/Elle met à jour la base « Stock »/);
      await p.rienChoisir();
      await p.capture('deux-bases-et-un-document', p.schema());
    },
  },
];
