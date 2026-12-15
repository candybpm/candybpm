/** PR #14, #15, #16 : rejouer un cas réel dans le pas à pas, garder un écart ou un rejeu conforme, et le retrouver partout. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

const numeroDuPas = async (p) => Number((await p.texte(p.zoneDuDeroulement())).match(/pas (\d+)/)?.[1] ?? NaN);
/** Le champ « Cas réel suivi » montre-t-il tout son texte ? */
const enEntier = (champ) => champ.evaluate((e) => e.scrollWidth <= e.clientWidth + 1);

export const parcours = [
  {
    id: 'P12',
    titre: 'Rejouer un cas réel : nom en entier, écart gardé sans fermer, changement de cas, rejeu conforme, liste, coach, procédure',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Payer un fournisseur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      // Le coach invite à rejouer un cas réel dès trois étapes.
      await p.voir('Rejouez un cas réel', recit);

      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const zone = p.zoneDuDeroulement();
      const champ = zone.getByRole('textbox', { name: 'Cas réel suivi' });
      p.verifier((await champ.getAttribute('placeholder')) === 'facultatif : quel cas réel ? (ex. facture Dupont du 2 décembre)', 'Le champ « Cas réel suivi » devait proposer « facultatif : quel cas réel ? (ex. facture Dupont du 2 décembre) ».');

      // Avancer de quelques pas, puis nommer le cas, avec une faute corrigée en route : le déroulement ne repart pas.
      for (let i = 0; i < 3; i++) {
        await onglet.keyboard.press('Enter');
        await p.attendre(100);
      }
      const pas = await numeroDuPas(p);
      p.verifier(pas === 4, `Après trois Entrée, on devait être au pas 4 ; l'en-tête dit le pas ${pas}.`);
      await champ.click();
      await onglet.keyboard.type('Facture Dupnt');
      await onglet.keyboard.press('Backspace');
      await onglet.keyboard.press('Backspace');
      await onglet.keyboard.type('ont du 2 décembre');
      p.verifier((await champ.inputValue()) === 'Facture Dupont du 2 décembre', `Le nom du cas devait être « Facture Dupont du 2 décembre » ; il vaut « ${await champ.inputValue()} ».`);
      p.verifier((await numeroDuPas(p)) === pas, `Corriger le nom avant de garder un rejeu ne devait pas faire repartir le déroulement (pas ${await numeroDuPas(p)} au lieu de ${pas}).`);
      p.verifier(await enEntier(champ), 'Le nom du cas devait rester visible en entier, sans être tronqué.');

      // « Ça ne s'est pas passé ainsi » : une remarque, puis « Garder cet écart ».
      await zone.getByRole('button', { name: 'Ça ne s’est pas passé ainsi' }).click();
      const remarque = zone.getByRole('textbox', { name: 'Qu’est-ce qui s’est passé à la place ?' });
      const garder = zone.getByRole('button', { name: 'Garder cet écart' });
      p.verifier(await garder.isDisabled(), '« Garder cet écart » devait rester grisé tant que la remarque est vide.');
      await remarque.fill('on a relancé le fournisseur avant de payer');
      await garder.click();
      await p.attendre(200);

      // Le panneau reste ouvert, le message sur sa ligne, les boutons pour garder le cas disparaissent.
      p.verifier(await zone.isVisible(), 'Après « Garder cet écart », le panneau du pas à pas devait rester ouvert.');
      const message = zone.getByRole('status');
      await p.voir('L’écart constaté sur « Facture Dupont du 2 décembre » est gardé avec le processus. Vous pouvez poursuivre, ou changer le nom pour suivre un autre cas depuis le début.', message);
      const boiteChamp = await champ.boundingBox();
      const boiteMessage = await message.boundingBox();
      p.verifier(boiteMessage.y >= boiteChamp.y + boiteChamp.height - 1, 'Le message devait être sur sa propre ligne, sous le champ du cas.');
      p.verifier(!(await zone.getByRole('button', { name: 'Ça ne s’est pas passé ainsi' }).count()), 'Une fois l’écart gardé, « Ça ne s’est pas passé ainsi » devait disparaître.');
      p.verifier(!(await garder.count()), 'Une fois l’écart gardé, « Garder cet écart » devait disparaître.');
      p.verifier((await numeroDuPas(p)) === pas, 'Garder l’écart ne devait pas faire repartir le déroulement.');
      await p.capture('ecart-garde', zone);

      // Le cas apparaît sous le cadre, dans « Cas réels rejoués ».
      const rejoues = recit.getByRole('region', { name: 'Cas réels rejoués' });
      await p.voir('Facture Dupont du 2 décembre', rejoues);
      await p.voir('écart : on a relancé le fournisseur avant de payer', rejoues);
      await p.nePasVoir('Rejouez un cas réel', recit);
      await p.voir('Un cas réel ne suit pas le récit', recit);

      // Changer le nom après un rejeu gardé : retour au pas 1, le message disparaît, le curseur reste dans le champ.
      await champ.fill('Facture de Jean');
      await p.attendre(200);
      p.verifier((await numeroDuPas(p)) === 1, `Changer le nom après un rejeu gardé devait ramener au pas 1 ; l'en-tête dit le pas ${await numeroDuPas(p)}.`);
      p.verifier(!(await zone.getByRole('status').count()), 'Le nom changé, le message de l’écart gardé devait disparaître.');
      p.verifier(await champ.evaluate((e) => document.activeElement === e), 'Le nom changé, le curseur devait rester dans le champ « Cas réel suivi ».');
      p.verifier(await enEntier(champ), 'Le nouveau nom devait rester visible en entier.');
      await p.voir('Ça ne s’est pas passé ainsi', zone);

      // Jusqu'au bout, puis « C'est bien ce qui s'est passé ».
      // Le curseur est dans le champ : un premier pas à la souris rend le focus aux boutons, puis Entrée avance.
      await zone.getByRole('list', { name: 'Que se passe-t-il maintenant ?' }).getByRole('button').first().click();
      await (await avancerJusqua(p, /^Arriver au bout/)).click();
      const conforme = zone.getByRole('button', { name: 'C’est bien ce qui s’est passé : garder ce rejeu' });
      p.verifier(await conforme.evaluate((e) => document.activeElement === e), 'Au bout d’un cas suivi, « C’est bien ce qui s’est passé : garder ce rejeu » devait avoir le focus.');
      await conforme.click();
      await p.attendre(200);
      await p.voir('Le rejeu de « Facture de Jean » est gardé avec le processus. Pour suivre un autre cas, changez son nom : le déroulement repart du début.', zone.getByRole('status'));
      p.verifier(!(await conforme.count()), 'Le rejeu gardé, le bouton pour le garder devait disparaître.');
      await p.voir('Facture de Jean', rejoues);
      await p.voir('suivi jusqu’au bout', rejoues);

      // La procédure exportée contient une section « Cas réels rejoués ».
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const procedure = (await p.telecharger(() => onglet.getByRole('menuitem', { name: /La procédure rédigée/ }).or(onglet.getByRole('button', { name: /La procédure rédigée/ })).first().click())).contenu.replace(/[  ]/g, ' ');
      p.verifier(procedure.includes('## Cas réels rejoués'), 'La procédure devait contenir une section « Cas réels rejoués ».');
      p.verifier(/Facture Dupont du 2 décembre.*: écart constaté : on a relancé le fournisseur avant de payer/.test(procedure), 'La procédure devait dire l’écart constaté sur « Facture Dupont du 2 décembre ».');
      p.verifier(/Facture de Jean.*: le récit l’a suivi jusqu’au bout/.test(procedure), 'La procédure devait dire que « Facture de Jean » a été suivi jusqu’au bout.');

      // Modifier une étape : le déroulement s'arrête, et les cas sont signalés « le récit a changé depuis ».
      const faitQuoi = recit.getByRole('textbox', { name: 'Fait quoi ?' }).first();
      await faitQuoi.fill(`${await faitQuoi.inputValue()} reçue`);
      await p.attendre(250);
      p.verifier(!(await zone.isVisible().catch(() => false)), 'Modifier une étape devait arrêter le déroulement.');
      const anciens = await rejoues.getByText('le récit a changé depuis').count();
      p.verifier(anciens === 2, `Après une modification du récit, les deux cas devaient être signalés « le récit a changé depuis » ; ${anciens} le sont.`);
      await p.voir('Le récit a changé depuis le dernier cas rejoué', recit);
      await p.capture('rejeux', rejoues);
    },
  },
];
