/** « Changer en… » : une étape déjà racontée devient autre chose, à sa place ; ce qui se perdrait est dit avant. */
import { etapeDuRecit } from './18-imprevus-de-bordure.mjs';

export const parcours = [
  {
    id: 'P52',
    titre: 'Changer en… : activité en attente, perte annoncée, refusée puis validée, activité prise dans un sous-processus, geste actuel grisé, clavier',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const menu = onglet.getByRole('list', { name: 'Changer en…' });
      const choisie = recit.locator('li[data-etape][data-choisi]').last();
      const nouvelle = async (texte) => {
        await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last().click();
        await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On fait quelque chose/ }).click();
        await p.attendre(250);
        await onglet.keyboard.type(texte);
        await p.attendre(150);
      };
      const ouvrir = async () => {
        await choisie.getByRole('button', { name: 'Changer en…' }).last().click();
        await p.attendre(300);
      };
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);

      // Une activité devient une attente : rien ne se perd, le changement est immédiat.
      await nouvelle('Accord du client');
      await ouvrir();
      p.verifier((await menu.getByRole('button').count()) === 6, 'Les six gestes devaient s’ouvrir, à leur place.');
      p.verifier(await menu.getByRole('button', { name: /^On fait quelque chose/ }).isDisabled(), 'Le geste actuel devait être grisé.');
      p.verifier((await menu.locator('button:disabled').count()) === 1, 'Pour une simple activité, les cinq autres gestes devaient être possibles.');
      await p.capture('menu', choisie);
      await menu.getByRole('button', { name: /^On attend/ }).click();
      await p.attendre(300);
      p.verifier(await p.symbole(/^Attente d’une (date|échéance).*« Accord du client »|^Minuterie.*« Accord du client »|« Accord du client »/).count(), 'Le schéma devait garder « Accord du client ».');
      p.verifier(!(await p.symbole(/^Activité\./).count()), 'L’activité devait avoir laissé la place à une attente.');
      p.verifier((await recit.locator('li[data-etape]').count()) === 1, 'L’étape devait garder sa place, sans doublon.');

      // Une activité avec un document et un délai : on dit ce qui se perdrait, on renonce, puis on valide.
      await nouvelle('Préparer le contrat');
      await choisie.getByRole('button', { name: 'Avec quoi ?' }).click();
      await choisie.getByRole('button', { name: 'un document qu’on produit', exact: true }).click();
      await p.attendre(200);
      await onglet.keyboard.type('Contrat');
      await choisie.getByRole('button', { name: 'Et si… ?' }).click();
      await choisie.getByRole('button', { name: 'le temps passe', exact: true }).click();
      await p.attendre(200);
      await onglet.keyboard.type('8 jours');
      await ouvrir();
      await menu.getByRole('button', { name: /^On attend/ }).click();
      await p.attendre(300);
      const question = choisie.locator('[data-pertes]');
      await p.voir('un imprévu', question);
      await p.voir('un document', question);
      p.verifier(await question.evaluate((e) => e === document.activeElement), 'Le focus devait suivre la question posée.');
      await p.capture('ce-qui-se-perdrait', choisie);
      await question.getByRole('button', { name: 'Garder l’étape telle quelle' }).click();
      await p.attendre(200);
      p.verifier(await p.symbole(/^Activité\..*« Préparer le contrat »/).count(), 'Renoncer devait tout laisser en place.');
      await ouvrir();
      await menu.getByRole('button', { name: /^On attend/ }).click();
      await question.getByRole('button', { name: 'Changer quand même' }).click();
      await p.attendre(300);
      p.verifier(await p.symbole(/^Attente d’une échéance\..*« Préparer le contrat »/).count(), 'Validé, l’étape devait devenir une attente.');
      await onglet.getByRole('button', { name: 'Annuler' }).first().click();
      await p.attendre(300);
      p.verifier(await p.symbole(/^Activité\..*« Préparer le contrat »/).count(), '« Annuler » devait rendre l’activité.');
      p.verifier(await p.symbole(/^Minuterie de bordure\./).count(), '« Annuler » devait rendre aussi son délai.');

      // Dite comme un message, elle ne perd rien : elle reste un travail, d'envoi cette fois.
      await (await etapeDuRecit(onglet, 'Préparer le contrat')).champ.click();
      await ouvrir();
      await menu.getByRole('button', { name: /^On prévient/ }).click();
      await p.attendre(300);
      p.verifier(await p.symbole(/^Tâche d’envoi\..*« Préparer le contrat »/).count(), 'Avec un document et un délai, l’étape devait devenir un travail d’envoi.');
      p.verifier(await p.symbole(/^Minuterie de bordure\./).count(), 'Le travail d’envoi devait garder son délai.');
      await onglet.getByRole('button', { name: 'Annuler' }).first().click();
      await p.attendre(300);

      // Plus grosse que prévu : l'activité entre dans un sous-processus, avec son document et son délai.
      await (await etapeDuRecit(onglet, 'Préparer le contrat')).champ.click();
      await ouvrir();
      await menu.getByRole('button', { name: /^On regroupe/ }).click();
      await p.attendre(300);
      await onglet.keyboard.type('Contractualiser');
      await p.attendre(300);
      p.verifier(await p.symbole(/^Sous-processus déplié\..*« Contractualiser »/).count(), 'On devait pouvoir nommer aussitôt le sous-processus.');
      p.verifier(await p.symbole(/^Activité\..*« Préparer le contrat »/).count(), 'L’activité devait être dans le cadre.');
      p.verifier(await p.symbole(/^Minuterie de bordure\./).count(), 'Son délai devait l’avoir suivie.');
      await p.capture('regroupee');

      // Échap referme le menu et rend le focus à son bouton.
      await ouvrir();
      await menu.getByRole('button', { name: /^On attend/ }).focus();
      await onglet.keyboard.press('Escape');
      p.verifier(!(await menu.count()), 'Échap devait refermer le menu.');
      p.verifier((await onglet.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Changer en…', 'Échap devait rendre le focus au bouton.');
    },
  },
];
