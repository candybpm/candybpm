/** « Pour chaque établissement » : toutes les étapes d'un sous-processus, refaites pour chaque élément d'une liste. */
import { exporter } from './20-pour-chaque.mjs';

const barresDuCadre = (p) => p.schema().evaluate((svg) => svg.querySelector('g[data-cadre] [data-repetition]')?.getAttribute('data-repetition') ?? null);

export const parcours = [
  {
    id: 'P47',
    titre: 'Pour chaque établissement : un sous-processus entier refait, ses barres, sa lecture, replié, le pas à pas, la légende, l’aller-retour BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const suite = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);

      // Le sous-processus « Calculer l'effectif de l'établissement », chez la paie.
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await suite.getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await p.attendre(250);
      const sp = onglet.locator('li[data-etape]').first();
      const champs = sp.locator('input, textarea');
      await champs.nth(0).fill('Gestionnaire de paie');
      await champs.nth(1).fill('Calculer l’effectif de l’établissement');

      // « Plusieurs fois ? »
      await sp.getByRole('button', { name: 'Plusieurs fois ?' }).click();
      await sp.getByRole('button', { name: 'pour chaque élément d’une liste' }).click();
      await p.voir('Pour chaque quoi ?', sp);
      await sp.getByRole('textbox', { name: 'Pour chaque quoi ?' }).fill('établissement');
      await p.nePasVoir('Pour chaque quoi ?', sp);

      // Ses étapes.
      for (const geste of ['Extraire les effectifs du mois', 'Appliquer les règles de décompte', 'Contrôler le total']) {
        await sp.getByRole('button', { name: /Quelle est la première étape du sous-processus|Et ensuite \?/ }).first().click();
        await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
        await p.attendre(200);
        await sp.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill(geste);
      }
      // Et la suite, hors du cadre.
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await onglet.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Consolider l’effectif de l’entreprise');
      await p.attendre(300);
      p.verifier((await barresDuCadre(p)) === 'en-meme-temps', 'Le cadre devait porter trois barres debout.');
      await sp.getByRole('combobox', { name: 'Dans quel ordre ?' }).first().selectOption({ label: 'l’un après l’autre' });
      await p.attendre(250);
      p.verifier((await barresDuCadre(p)) === 'a-la-suite', 'Les barres du cadre devaient se coucher.');

      // Le cadre se lit, et sa fin dit qu'elle ne vaut que pour un établissement.
      const panneau = await p.lireLeSymbole(/^Fin du sous-processus\./);
      await p.voir('Elle n’achève le travail que pour un « établissement »', panneau);
      await p.schema().locator('g[data-cadre] text').click();
      await p.voir('Sous-processus multi-instance, séquentiel', panneau);
      await p.voir('Tout le sous-processus est refait pour chaque « établissement », l’un après l’autre', panneau);
      await p.attendre(400);
      await p.capture('deplie');
      await p.capture('recit', sp);

      // Replié : les barres se posent à côté du « + ».
      await sp.getByText('replié', { exact: false }).first().click();
      await p.attendre(300);
      const boite = p.symbole(/^Sous-processus multi-instance, séquentiel\./);
      p.verifier((await boite.locator('[data-repetition="a-la-suite"]').count()) === 1, 'Replié, le rectangle devait garder ses barres.');
      await p.capture('replie', p.schema());
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(250);

      // L'aller-retour BPMN, puis le pas à pas.
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:subProcess [^>]*>\s*<bpmn:documentation>Pour chaque : établissement<[\s\S]*?<bpmn:multiInstanceLoopCharacteristics [^>]*isSequential="true"/.test(bpmn.contenu), 'Le BPMN devait porter la boucle multi-instance sur le sous-processus.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'effectifs.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier((await barresDuCadre(p)) === 'a-la-suite', 'Le schéma relu devait garder les barres du cadre.');
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      for (let i = 0; i < 4 && !(await onglet.getByText('On en suit un seul ici', { exact: false }).count()); i++) {
        await p.zoneDuDeroulement().getByRole('button', { name: /Commencer|Entrer dans le sous-processus|Calculer/ }).first().click();
        await p.attendre(200);
      }
      await p.voir('Ce cadre est refait pour chaque « établissement », l’un après l’autre', p.zoneDuDeroulement());
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // La légende.
      await p.rienChoisir();
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await lecture.getByRole('list', { name: 'Les symboles de ce schéma' }).getByRole('button', { name: /^Sous-processus multi-instance, séquentiel/ }).click();
      await p.voir('toutes ses étapes sont refaites pour chaque élément d’une liste', lecture);
      await p.attendre(300);
      await p.capture('legende');
    },
  },
];
