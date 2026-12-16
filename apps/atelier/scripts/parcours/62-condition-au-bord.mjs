/** « Et si… ? », une condition devient vraie : la feuille lignée posée sur le bord d'une activité. */
import { exporter } from './20-pour-chaque.mjs';
import { avancerJusqua, champVide, choisirEtape, cliquerLePas, ceQuiSePasse, ecrire, lancerLePasAPas, libellesQuiSeRecouvrent, norm } from './32-selon-le-cas.mjs';

const pointillee = (symbole) => symbole.locator('circle[stroke-dasharray]').count().then((n) => n > 0);

export const parcours = [
  {
    id: 'P62',
    titre: 'Une condition devient vraie pendant le travail : il s’arrête ou continue, le coach, cinq imprévus, la recherche, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const ligne = await choisirEtape(p, 'Fait quoi ?', 'Émettre le bon de commande');
      const etSi = ligne.getByRole('button', { name: 'Et si… ?' });
      await etSi.click();
      await p.attendre(250);
      await p.capture('les-quatre-mots', ligne);
      await ligne.getByRole('button', { name: 'une condition devient vraie', exact: true }).click();
      await p.attendre(250);
      await p.voir('Quelle condition surveille-t-on ?', ligne);
      const condition = ligne.locator('[data-imprevu="condition"]');
      await p.nePasVoir('de la part de :', condition);

      // Le mot choisi, on écrit aussitôt la condition ; elle arrête le travail.
      await onglet.keyboard.type('Le budget est dépassé');
      await p.attendre(300);
      let bord = p.symbole(/^Condition de bordure\. .*« Le budget est dépassé »/);
      p.verifier(await bord.count(), 'La feuille lignée devait se poser sur le bord, interruptive par défaut.');
      p.verifier(!(await pointillee(bord)), 'Par défaut, le double cercle devait être en trait plein.');

      // « continue » : pointillés, et le coach demande qu'en faire.
      await condition.getByText('continue', { exact: true }).click();
      await p.attendre(300);
      bord = p.symbole(/^Condition de bordure non interruptive\. .*« Le budget est dépassé »/);
      p.verifier((await bord.count()) && (await pointillee(bord)), '« continue » devait passer le double cercle en pointillés.');
      await p.voir('Puis ce chemin s’arrête là ; le travail, lui, continue.', condition);
      await p.voir('Que fait-on quand elle devient vraie ?', ligne);
      await p.capture('le-travail-continue', ligne);
      const panneau = await p.lireLeSymbole(/^Condition de bordure non interruptive\./);
      await p.voir('Personne ne l’annonce : il faut la surveiller.', panneau);
      await p.capture('lecture', panneau);

      // Avec un délai, une relance, un échec et un message : cinq cercles, aucun nom sur un autre.
      for (const [mot, etiquette, nom] of [
        ['un message arrive', 'Quel message peut arriver pendant ce travail ?', 'Commande modifiée'],
        ['le temps passe', 'Au bout de combien de temps ?', '3 jours'],
        ['ça échoue', 'Quel échec ?', 'Fournisseur fermé'],
        ['le temps passe', 'Au bout de combien de temps relance-t-on ?', '2 jours'],
      ]) {
        const l = await choisirEtape(p, 'Fait quoi ?', 'Émettre le bon de commande');
        await l.getByRole('button', { name: 'Et si… ?' }).click();
        await l.getByRole('button', { name: mot, exact: true }).click();
        await p.attendre(200);
        await ecrire(p, await champVide(p, etiquette), nom);
      }
      p.verifier(!(await ligne.getByRole('button', { name: 'Et si… ?' }).count()), 'Les cinq imprévus posés, « Et si… ? » devait disparaître.');
      await p.rienChoisir();
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);
      await p.symbole(/^Activité\. Acheteur fait ce travail : « Émettre le bon de commande »/).evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
      await p.capture('cinq-imprevus');

      // Le pas à pas : un second jeton part s'en occuper.
      const pas = 'La condition devient vraie, on s’en occupe à côté : « Le budget est dépassé »';
      await lancerLePasAPas(p);
      await avancerJusqua(p, pas);
      await cliquerLePas(p, pas);
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('La feuille lignée en pointillés n’interrompt rien'), `Le pas à pas devait dire que rien n’est interrompu ; il dit : ${dit}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const bords = [...bpmn.contenu.matchAll(/<bpmn:boundaryEvent\b[^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/g)].map((m) => m[0]);
      p.verifier(bords.some((b) => /cancelActivity="false"/.test(b) && /<bpmn:condition>Le budget est dépassé</.test(b)), 'Le BPMN devait porter un boundaryEvent conditionnel non interruptif.');

      // Avec ses mots, la recherche la pose sous l'étape d'avant.
      const recit = onglet.locator('[data-recit]');
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await p.attendre(250);
      await recit.getByRole('textbox', { name: 'Ou dites-le avec vos mots' }).fill('le stock passe sous 10 pendant la préparation');
      await p.voir('une condition devient vraie', recit.getByRole('list', { name: 'Propositions' }));
      await p.capture('recherche', recit.getByRole('list', { name: 'Propositions' }));
    },
  },
];
