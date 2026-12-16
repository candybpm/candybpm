/** « Si tout cela prend trop de temps » : un délai et une relance posés sur tout un sous-processus. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P49',
    titre: 'Le temps d’un sous-processus : un délai qui arrête toutes ses étapes, une relance à côté, la lecture, le pas à pas, replié, l’aller-retour BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const suite = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);

      // Le sous-processus « Instruire le dossier », et ses deux étapes.
      await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
      await suite.getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await p.attendre(250);
      const sp = onglet.locator('li[data-etape]').first();
      await sp.locator('input, textarea').nth(0).fill('Instructeur');
      await sp.locator('input, textarea').nth(1).fill('Instruire le dossier');
      for (const geste of ['Étudier les pièces', 'Consulter le service technique', 'Rédiger l’avis']) {
        await sp.getByRole('button', { name: /Quelle est la première étape du sous-processus|Et ensuite \?/ }).first().click();
        await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
        await p.attendre(200);
        await sp.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill(geste);
      }
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await onglet.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Notifier la décision');

      // « Et si… ? », le temps passe, pour tout le sous-processus.
      await sp.locator('input, textarea').nth(1).click();
      await p.attendre(200);
      const imprevu = (nature) => sp.locator(`li[data-imprevu="${nature}"]`);
      await sp.getByRole('button', { name: 'Et si… ?' }).last().click();
      await sp.getByRole('button', { name: 'le temps passe', exact: true }).last().click();
      await p.voir('Si tout cela prend trop de temps', imprevu('delai'));
      await p.voir('on l’arrête là et l’on fait plutôt', imprevu('delai'));
      await imprevu('delai').getByRole('textbox', { name: 'Au bout de combien de temps ?' }).fill('30 jours');
      await imprevu('delai').getByRole('button', { name: /Que fait-on/ }).click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await imprevu('delai').locator('li[data-etape]').locator('input, textarea').nth(0).fill('Chef de service');
      await imprevu('delai').getByRole('textbox', { name: 'Fait quoi ?' }).fill('Reprendre le dossier');

      // Le délai déjà prévu, « le temps passe » pose la relance.
      await sp.locator('input, textarea').nth(1).click();
      await p.attendre(200);
      await sp.getByRole('button', { name: 'Et si… ?' }).last().click();
      await sp.getByRole('button', { name: 'le temps passe', exact: true }).last().click();
      await p.voir('on relance, sans arrêter le sous-processus', imprevu('relance'));
      await imprevu('relance').getByRole('textbox', { name: 'Au bout de combien de temps relance-t-on ?' }).fill('10 jours');
      await imprevu('relance').getByRole('button', { name: 'Que fait-on pour relancer ?' }).click();
      await suite.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await imprevu('relance').locator('li[data-etape]').locator('input, textarea').nth(0).fill('Accueil');
      await imprevu('relance').getByRole('textbox', { name: 'Fait quoi ?' }).fill('Relancer l’instructeur');
      await p.voir('le sous-processus, lui, continue', imprevu('relance'));
      await p.attendre(400);
      await p.capture('recit', sp);
      await p.capture('deplie');

      // La lecture du cercle posé sur le cadre.
      const panneau = await p.lireLeSymbole(/^Minuterie de bordure\./);
      await p.voir('toutes ses étapes ensemble, on l’arrête, quelle que soit l’étape atteinte', panneau);

      // Replié : les deux minuteries passent sur la boîte.
      await sp.getByText('replié', { exact: false }).first().click();
      await p.attendre(300);
      await p.capture('replie', p.schema());
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(250);

      // L'aller-retour BPMN.
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:boundaryEvent [^>]*name="30 jours"[^>]*cancelActivity="true"/.test(bpmn.contenu), 'Le délai devait interrompre le sous-processus.');
      p.verifier(/<bpmn:boundaryEvent [^>]*name="10 jours"[^>]*cancelActivity="false"/.test(bpmn.contenu), 'La relance ne devait pas l’interrompre.');
      await onglet.locator('input[type="file"]').setInputFiles({ name: 'instruction.bpmn', mimeType: 'application/xml', buffer: Buffer.from(bpmn.contenu) });
      await p.attendre(500);
      p.verifier((await recit.locator('li[data-imprevu="delai"]').count()) === 1 && (await recit.locator('li[data-imprevu="relance"]').count()) === 1, 'Le récit relu devait garder le délai et la relance.');

      // Le pas à pas : on relance, puis le temps est écoulé.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const zone = p.zoneDuDeroulement();
      const relancer = zone.getByRole('button', { name: /Relancer sans attendre la fin/ });
      for (let i = 0; i < 4 && !(await relancer.count()); i++) {
        await zone.getByRole('button', { name: /Commencer|Entrer dans le sous-processus/ }).first().click();
        await p.attendre(200);
      }
      await relancer.first().click();
      await p.voir('ce qui est en cours dans le cadre y reste', zone);
      await p.attendre(300);
      await p.capture('relance');
      await zone.getByRole('button', { name: /Le sous-processus prend trop de temps/ }).first().click();
      await p.voir('l’interrompt tout entier', zone);
      await p.attendre(300);
      await p.capture('delai');
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();
    },
  },
];
