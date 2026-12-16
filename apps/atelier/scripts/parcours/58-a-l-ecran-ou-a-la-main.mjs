/** « Une personne, à l'écran » et « à la main » : la tâche utilisateur et la tâche manuelle. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P58',
    titre: 'À l’écran, ou à la main : les quatre mots de « On fait quelque chose », leurs marques, le coach, la lecture, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const etapes = recit.locator('li[data-etape]');
      const mot = onglet.locator('[data-mot]');
      const faire = async (nature, texte) => {
        await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
        await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
        await p.attendre(250);
        if (nature) await mot.getByText(nature, { exact: true }).click();
        await p.attendre(250);
        await etapes.last().getByRole('textbox', { name: 'Fait quoi ?' }).fill(texte);
        await p.attendre(250);
      };
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);
      await faire(null, 'Accueillir la personne');
      await faire('une personne, à l’écran', 'Enregistrer son arrivée');
      await faire('un logiciel, seul', 'Activer le badge');
      await faire('une personne, à la main', 'Saisir le numéro du badge');

      // Taper au clavier n'est pas la main de la notation : le coach le demande, sans rien changer.
      await p.voir('Vraiment sans logiciel ?', etapes.last());
      await p.capture('le-coach-demande', etapes.last());
      await etapes.last().getByRole('textbox', { name: 'Fait quoi ?' }).fill('Remettre le badge');
      await p.attendre(300);
      await p.nePasVoir('Vraiment sans logiciel ?', etapes.last());

      const panneau = await p.lireLeSymbole(/^Tâche manuelle\./);
      await p.voir('sans aucun logiciel', panneau);
      await p.capture('main', panneau);
      await p.rienChoisir();
      const second = await p.lireLeSymbole(/^Tâche utilisateur\./);
      await p.voir('marqué d’un petit personnage', second);
      await p.capture('ecran', second);
      await p.rienChoisir();
      await p.capture('schema', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      for (const balise of ['task', 'userTask', 'serviceTask', 'manualTask']) p.verifier(new RegExp(`<bpmn:${balise} `).test(bpmn.contenu), `Le BPMN devait porter un ${balise}.`);
    },
  },
];
