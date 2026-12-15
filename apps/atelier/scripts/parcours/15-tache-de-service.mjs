/** PR #19 (consignes reprises le 13-12) : la tâche de service, « Un logiciel fait quelque chose, seul ». */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

/** La ligne du récit dont le champ « Fait quoi ? » porte `texte`. */
const etapeDuRecit = async (onglet, texte) => {
  const champs = onglet.getByRole('region', { name: 'Le récit' }).getByRole('textbox', { name: 'Fait quoi ?' });
  for (let i = 0; i < (await champs.count()); i++) if ((await champs.nth(i).inputValue()) === texte) return champs.nth(i).locator('xpath=ancestor::li[1]');
  throw new Error(`Le récit n'a pas d'étape « ${texte} ».`);
};

export const parcours = [
  {
    id: 'P15',
    titre: 'Tâche de service : le panneau, la bascule personne / logiciel, le menu, le pas à pas, les exports, la légende',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/^Payer un fournisseur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });

      // La dernière étape est dans le couloir « Logiciel comptable », marquée d'un engrenage ; son panneau la lit.
      p.verifier(await onglet.locator('[data-bande="Logiciel comptable"]').count(), 'Le schéma devait avoir un couloir « Logiciel comptable ».');
      const panneau = await p.lireLeSymbole(/^Tâche de service\. Logiciel comptable/);
      await p.voir('Ce symbole', panneau);
      await p.voir(/^Tâche de service$/, panneau);
      await p.voir('Un rectangle aux coins arrondis, marqué d’un engrenage.', panneau);
      await p.voir('Logiciel comptable fait ce travail seul, sans que personne n’intervienne : « Enregistrer le paiement en comptabilité ».', panneau);
      await p.voir('À retenir', panneau);
      await p.voir('L’engrenage dit qu’un logiciel fait ce travail seul, sans que personne n’intervienne. Son couloir porte le nom du logiciel.', panneau);
      await p.rienChoisir();

      // Le petit rectangle devant « Trésorier · Émettre le virement » : son infobulle, puis la bascule aller-retour.
      const virement = await etapeDuRecit(onglet, 'Émettre le virement');
      const bascule = virement.getByRole('switch', { name: 'Fait automatiquement par un logiciel' }).first();
      p.verifier((await bascule.getAttribute('title')) === 'Une personne fait ce travail. Cliquez si c’est un logiciel qui le fait seul : le rectangle prend un engrenage.', `L'infobulle devait dire « Une personne fait ce travail. Cliquez si c’est un logiciel qui le fait seul : le rectangle prend un engrenage. » ; elle dit « ${await bascule.getAttribute('title')} ».`);
      p.verifier((await bascule.getAttribute('aria-checked')) === 'false', 'Au départ, « Émettre le virement » devait être fait par une personne.');
      await bascule.click();
      await p.attendre(200);
      p.verifier((await bascule.getAttribute('aria-checked')) === 'true', 'Cliqué, le petit rectangle devait passer au logiciel.');
      p.verifier((await bascule.getAttribute('title')) === 'Un logiciel fait ce travail seul. Cliquez si c’est une personne qui le fait.', 'Cliqué, l’infobulle devait devenir « Un logiciel fait ce travail seul. Cliquez si c’est une personne qui le fait. ».');
      p.verifier(await virement.getByRole('combobox', { name: 'Quel logiciel ?' }).first().isVisible(), 'Cliqué, le champ « Qui ? » devait devenir « Quel logiciel ? ».');
      p.verifier(await p.symbole(/^Tâche de service\. Trésorier fait ce travail seul, sans que personne n’intervienne : « Émettre le virement »/).isVisible(), 'Le schéma devait suivre : « Émettre le virement » en tâche de service, avec un engrenage.');
      await bascule.click();
      await p.attendre(200);
      p.verifier((await bascule.getAttribute('aria-checked')) === 'false', 'Recliqué, le petit rectangle devait revenir à la personne.');
      p.verifier(await virement.getByRole('combobox', { name: 'Qui ?' }).first().isVisible(), 'Recliqué, le champ devait redevenir « Qui ? ».');
      p.verifier(await p.symbole(/^Activité\. Trésorier fait ce travail : « Émettre le virement »/).isVisible(), 'Recliqué, le schéma devait revenir à l’activité « Émettre le virement ».');

      // « + Et ensuite ? » : le deuxième choix est « Un logiciel fait quelque chose, seul ».
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      const menu = recit.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      const choix = await menu.getByRole('button').allInnerTexts();
      p.verifier(choix[1]?.startsWith('Un logiciel fait quelque chose, seul'), `Le deuxième choix du menu devait être « Un logiciel fait quelque chose, seul » ; c'est « ${choix[1]} ».`);
      await menu.getByRole('button', { name: /^Un logiciel fait quelque chose, seul/ }).click();
      await recit.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Archiver la facture');
      await recit.getByRole('combobox', { name: 'Quel logiciel ?' }).last().fill('GED');
      await p.attendre(250);
      p.verifier(await onglet.locator('[data-bande="GED"]').count(), 'Un couloir « GED » devait apparaître.');
      p.verifier(await p.symbole(/^Tâche de service\. GED fait ce travail seul, sans que personne n’intervienne : « Archiver la facture »/).isVisible(), 'Le couloir « GED » devait porter un rectangle à engrenage « Archiver la facture ».');

      // Le pas à pas : le logiciel laisse passer le jeton sans que personne n'agisse.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      await (await avancerJusqua(p, 'Répondre « Oui »')).click();
      await (await avancerJusqua(p, 'Logiciel comptable, seul : « Enregistrer le paiement en comptabilité »')).click();
      const zone = p.zoneDuDeroulement();
      await p.voir('Ce qui vient de se passer', zone);
      await p.voir('Logiciel comptable a fait ce travail seul : « Enregistrer le paiement en comptabilité ». Personne n’a eu à agir : une tâche de service laisse passer le jeton dès que le logiciel a fini.', zone);
      await zone.getByRole('button', { name: 'Arrêter' }).click();

      // Les exports.
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const procedure = await p.telecharger(() => onglet.getByRole('button', { name: /^La procédure rédigée/ }).click());
      // La procédure met une espace insécable devant les deux-points : on la lit comme une espace.
      procedure.contenu = procedure.contenu.replace(/[\u00a0\u202f]/g, ' ');
      p.verifier(procedure.contenu.includes('**Logiciel comptable** (logiciel, sans intervention) : Enregistrer le paiement en comptabilité.'), 'La procédure devait contenir « Logiciel comptable (logiciel, sans intervention) : Enregistrer le paiement en comptabilité. ».');
      p.verifier(procedure.contenu.includes('**GED** (logiciel, sans intervention) : Archiver la facture.'), 'La procédure devait contenir « GED (logiciel, sans intervention) : Archiver la facture. ».');
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const bpmn = await p.telecharger(() => onglet.getByRole('button', { name: /^Le schéma en BPMN 2\.0/ }).click());
      const services = [...bpmn.contenu.matchAll(/<bpmn:serviceTask\b[^>]*name="([^"]*)"/g)].map((m) => m[1]);
      p.verifier(services.includes('Enregistrer le paiement en comptabilité') && services.includes('Archiver la facture'), `Le BPMN devait porter deux serviceTask, « Enregistrer le paiement en comptabilité » et « Archiver la facture » ; il porte : ${services.join(', ') || 'aucune'}.`);

      // La légende place « Tâche de service » juste après « Activité ».
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      const legende = await lecture.getByRole('list', { name: 'Les symboles de ce schéma' }).getByRole('button').allInnerTexts();
      const i = legende.findIndex((x) => /^Activité(\s|$)/.test(x));
      p.verifier(i >= 0 && /^Tâche de service(\s|$)/.test(legende[i + 1] ?? ''), `La légende devait placer « Tâche de service » juste après « Activité » ; elle dit : ${legende.join(' | ')}.`);
    },
  },
];
