/** Une boucle à trois réponses : « Le client accepte le devis ? » Oui, à revoir, ou non. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

const activite = (id, acteur, libelle) => ({ id, type: 'activite', libelle, acteur, executant: 'personne' });
/** Réparer un vélo : le devis se refait tant qu'il ne convient pas. Que le client refuse n'est pas encore raconté. */
const REPARER = {
  format: 'atelier-de-processus/processus',
  version: 1,
  processus: {
    id: 'reparer',
    nom: 'Réparer un vélo',
    service: 'Magasin',
    declencheur: 'Un client dépose son vélo',
    resultat: 'Vélo réparé',
    beneficiaire: 'Le client',
    etapes: [
      {
        id: 'accord', type: 'reprise', libelle: 'Le client accepte le devis ?', acteur: 'Vendeur', sortie: 'Oui', retour: 'À revoir',
        chemins: [
          { id: 'corps', etapes: [activite('devis', 'Atelier', 'Établir le devis')] },
          { id: 'corrections', etapes: [activite('noter', 'Vendeur', 'Noter ce qui ne convient pas')] },
        ],
      },
      activite('reparer-le-velo', 'Atelier', 'Réparer le vélo'),
      activite('prevenir', 'Vendeur', 'Prévenir le client'),
    ],
    rejeux: [],
  },
  appeles: [],
};

export const parcours = [
  {
    id: 'P86',
    titre: 'Une boucle à trois réponses : ajouter « Non », raconter ce qu’on fait, dire où elle mène, le schéma, le pas à pas, la procédure, le fichier, et la retirer',
    jouer: async (p) => {
      const { onglet } = p;
      const deposer = (contenu) => onglet.locator('input[type="file"]').first().setInputFiles({ name: 'reparer.json', mimeType: 'application/json', buffer: Buffer.from(contenu) });
      await deposer(JSON.stringify(REPARER));
      const boucle = onglet.locator('li[data-etape="accord"]');
      await boucle.waitFor();
      const controle = () => p.symbole(/^Passerelle exclusive, contrôle de boucle/);
      const exporter = async (nom) => {
        await onglet.locator('summary', { hasText: /^Exporter/ }).click();
        return (await p.telecharger(() => onglet.getByRole('menuitem', { name: nom }).or(onglet.getByRole('button', { name: nom })).first().click())).contenu;
      };

      // 1. À deux réponses, rien ne change, sinon la proposition d'en ajouter une.
      const ajouter = boucle.getByRole('button', { name: '+ Une autre réponse possible' });
      p.verifier((await ajouter.count()) === 1, 'La boucle devait proposer une autre réponse, une seule fois.');
      p.verifier((await boucle.getByRole('button', { name: 'Retirer ce chemin' }).count()) === 0, 'Le travail et les corrections ne devaient pas pouvoir se retirer.');

      // 2. On ajoute « Non », au clavier, et l'on raconte ce qu'on fait alors.
      await ajouter.focus();
      await onglet.keyboard.press('Enter');
      await boucle.getByRole('textbox', { name: 'Réponse', exact: true }).fill('Non');
      const chemin = boucle.locator('[data-chemin]').filter({ has: onglet.getByRole('group', { name: 'Après « Non » :' }) });
      p.verifier((await chemin.getByRole('button', { name: 'Sinon' }).count()) === 0, 'Le contrôle d’une boucle ne devait pas proposer « Sinon ».');
      await chemin.getByRole('button', { name: 'Que se passe-t-il sur ce chemin ?' }).click();
      await chemin.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /On fait quelque chose/ }).click();
      await p.attendre(200);
      await onglet.keyboard.type('Rendre le vélo en l’état');

      // 3. Par défaut, elle reprend la suite ; on dit que le processus s'arrête là.
      const apres = chemin.getByRole('group', { name: 'Après « Non » :' });
      p.verifier(await apres.getByRole('radio', { name: 'on reprend la suite' }).isChecked(), 'Une réponse neuve devait reprendre la suite.');
      await apres.getByText('le processus se termine sur', { exact: true }).click();
      await apres.getByRole('textbox').fill('Vélo rendu sans réparation');
      await p.attendre(600);
      await boucle.scrollIntoViewIfNeeded();
      await p.capture('1-recit', boucle);
      await p.capture('2-schema', p.schema());

      // 4. Un seul losange porte les trois réponses, et sa lecture les dit.
      const dit = await controle().getAttribute('aria-label');
      p.verifier(/Oui.*À revoir.*Non/.test(dit) && dit.includes('on sort de la boucle par un autre chemin'), `Le contrôle devait dire ses trois réponses ; il dit « ${dit} ».`);
      p.verifier((await p.schema().getByRole('button', { name: /^Passerelle exclusive/ }).count()) === 2, 'Le schéma ne devait avoir que deux losanges : l’entrée de la boucle et le contrôle.');
      p.verifier((await p.schema().getByRole('button', { name: /Vélo rendu sans réparation/ }).count()) >= 1, 'Le schéma devait montrer la fin « Vélo rendu sans réparation ».');

      // 5. « On rejoint » est proposé, vers ce qui suit la boucle, jamais vers ce qu'on refait.
      await apres.getByText('on rejoint', { exact: true }).click();
      const liste = apres.getByRole('combobox', { name: 'Étape que l’on rejoint' });
      await liste.waitFor();
      const noms = (await liste.evaluate((s) => [...s.options].map((o) => o.textContent))).join(' / ');
      p.verifier(noms.includes('Prévenir le client') && !noms.includes('Établir le devis') && !noms.includes('Noter ce qui'), `La liste devait proposer « Prévenir le client », pas le travail refait ; elle propose ${noms}.`);
      // Une seule étape convenait : elle est choisie d'un clic, et « Annuler » rend la fin.
      p.verifier((await liste.inputValue()) === 'prevenir', 'La seule étape possible devait être choisie d’un clic.');
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(300);
      p.verifier((await apres.getByRole('textbox').inputValue()) === 'Vélo rendu sans réparation', '« Annuler » devait rendre la fin de « Non ».');

      // 6. Le pas à pas emprunte la troisième réponse.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      await (await avancerJusqua(p, 'Répondre « Non »')).click();
      await p.voir('le jeton sort de la boucle', p.zoneDuDeroulement());
      await onglet.getByRole('button', { name: 'Arrêter' }).click();

      // 7. La procédure et le BPMN la portent.
      const procedure = (await exporter(/La procédure rédigée/)).replace(/[\u00a0\u202f]/g, ' ');
      for (const ligne of ['Si la réponse est « À revoir » :', 'Si la réponse est « Non »', 'Rendre le vélo en l’état', 'Vélo rendu sans réparation']) p.verifier(procedure.includes(ligne), `La procédure devait dire « ${ligne} ».`);
      const bpmn = await exporter(/Le schéma en BPMN 2.0/);
      for (const reponse of ['Oui', 'À revoir', 'Non']) p.verifier(new RegExp(`<bpmn:sequenceFlow [^>]*name="${reponse}"`).test(bpmn), `Le BPMN devait porter une flèche « ${reponse} ».`);

      // 8. Le fichier la garde : la réponse, ses étapes et sa fin.
      const fichier = await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
      const autre = JSON.parse(fichier.contenu).processus.etapes[0].chemins[2];
      p.verifier(autre?.reponse === 'Non' && autre.fin?.libelle === 'Vélo rendu sans réparation', 'Le fichier enregistré devait garder la troisième réponse et sa fin.');

      // 9. Sur un écran étroit, rien ne déborde.
      const taille = onglet.viewportSize();
      await onglet.setViewportSize({ width: 320, height: 900 });
      await p.attendre(300);
      p.verifier((await onglet.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'À 320 px, la page ne devait pas déborder.');
      await onglet.setViewportSize(taille);

      // 10. La croix la retire ; « Annuler » la rend.
      await chemin.getByRole('button', { name: 'Retirer ce chemin' }).click();
      await p.attendre(300);
      p.verifier((await chemin.count()) === 0 && !(await controle().getAttribute('aria-label')).includes('on sort de la boucle'), 'La boucle devait retrouver ses deux réponses.');
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.attendre(300);
      p.verifier((await chemin.count()) === 1, '« Annuler » devait rendre la troisième réponse.');
    },
  },
];
