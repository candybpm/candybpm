/** PR #50 : « Et si un message arrive pendant ce travail ? », l'enveloppe posée sur le bord d'une activité. */
import { avancerJusqua, bande, boite, ceQuiSePasse, champ, champVide, choisirEtape, cliquerLePas, ecrire, exporter, lancerLePasAPas, libellesQuiSeRecouvrent, norm, recit } from './32-selon-le-cas.mjs';

/** L'enveloppe du bord est-elle en pointillés (non interruptive) ? */
const pointillee = (symbole) => symbole.locator('circle[stroke-dasharray]').count().then((n) => n > 0);

/** Les piscines dessinées, par leur nom. */
const piscines = (p) => p.schema().evaluate((svg) => [...svg.querySelectorAll('[data-piscine]')].map((e) => e.getAttribute('data-piscine')));

/** La ligne d'imprévu du récit qui porte ce message. */
const imprevu = async (p, message) => (await champ(p, 'Quel message peut arriver pendant ce travail ?', message)).locator('xpath=ancestor::li[1]');

export const parcours = [
  {
    id: 'P35a',
    titre: 'Message pendant un travail : les deux enveloppes de l’achat, s’arrête ou continue, le partenaire',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const r = recit(p);

      // « Question d'un fournisseur » : enveloppe en pointillés, reliée à la piscine du fournisseur, puis « Répondre… ».
      const question = p.symbole(/^Message de bordure non interruptif\. .*« Question d’un fournisseur ».*« Le fournisseur »/);
      p.verifier(await question.count(), 'Sur « Consulter les fournisseurs référencés », une enveloppe non interruptive « Question d’un fournisseur », venue de « Le fournisseur », devait se lire.');
      p.verifier(await pointillee(question), 'L’enveloppe « Question d’un fournisseur » devait être en pointillés.');
      p.verifier(await p.symbole(/« Répondre au fournisseur »/).count(), 'Le chemin de la question devait mener à « Répondre au fournisseur ».');

      // « Besoin annulé » : enveloppe pleine, piscine « Le demandeur », fin « Achat annulé ».
      let annule = p.symbole(/^Message de bordure\. .*« Besoin annulé ».*« Le demandeur »/);
      p.verifier(await annule.count(), 'Sur « Lancer un appel d’offres », une enveloppe interruptive « Besoin annulé », venue de « Le demandeur », devait se lire.');
      p.verifier(!(await pointillee(annule)), 'L’enveloppe « Besoin annulé » devait être pleine (trait continu).');
      p.verifier(await p.symbole(/« Achat annulé »/).count(), 'Le chemin de « Besoin annulé » devait mener à la fin « Achat annulé ».');
      p.verifier((await piscines(p)).includes('Le demandeur') && (await piscines(p)).includes('Le fournisseur'), 'Les piscines « Le fournisseur » et « Le demandeur » devaient être dessinées.');

      // « Ce travail : continue » : l'enveloppe passe en pointillés, la fin disparaît, le récit dit que le travail continue.
      let ligne = await imprevu(p, 'Besoin annulé');
      await ligne.getByRole('group', { name: 'Ce travail :' }).getByRole('radio', { name: 'continue' }).check({ force: true });
      await p.attendre(250);
      annule = p.symbole(/^Message de bordure non interruptif\. .*« Besoin annulé »/);
      p.verifier(await annule.count(), 'En mode « continue », l’enveloppe « Besoin annulé » devait devenir non interruptive.');
      p.verifier(await pointillee(annule), 'En mode « continue », l’enveloppe « Besoin annulé » devait passer en pointillés.');
      p.verifier(!(await p.symbole(/« Achat annulé »/).count()), 'En mode « continue », la fin « Achat annulé » devait disparaître.');
      p.verifier((await r.getByText('Puis le message est traité ; le travail, lui, continue.').count()) === 2, 'Sous « Besoin annulé », le récit devait dire « Puis le message est traité ; le travail, lui, continue. ».');
      await p.capture('continue', p.schema());
      await ligne.getByRole('group', { name: 'Ce travail :' }).getByRole('radio', { name: 's’arrête' }).check({ force: true });
      await p.attendre(250);
      p.verifier(await p.symbole(/^Message de bordure\. .*« Besoin annulé »/).count(), 'Revenu à « s’arrête », l’enveloppe devait redevenir pleine.');

      // La piscine suit le nom du partenaire, puis disparaît quand il est vide ; le coach demande alors avec qui.
      ligne = await imprevu(p, 'Besoin annulé');
      const deQui = ligne.getByRole('combobox', { name: 'Qui envoie ce message, hors du processus ?' }).first();
      await ecrire(p, deQui, 'Le service juridique');
      p.verifier((await piscines(p)).includes('Le service juridique') && !(await piscines(p)).includes('Le demandeur'), `La piscine devait suivre le nom : ${(await piscines(p)).join(', ')}.`);
      await ecrire(p, deQui, '');
      p.verifier(!(await piscines(p)).includes('Le service juridique'), 'Sans partenaire, sa piscine devait disparaître.');
      await p.voir('Avec qui échange-t-on ce message ?', r);
      void onglet;
    },
  },
  {
    id: 'P35b',
    titre: 'Message pendant un travail : quatre imprévus sur une activité, légende, pas à pas, procédure, BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);

      // Sur « Émettre le bon de commande » : un message, un délai, un échec, une relance.
      const poser = [
        ['Et si un message arrive pendant ce travail ?', 'Quel message peut arriver pendant ce travail ?', 'Commande modifiée'],
        ['Et si ça prend trop de temps ?', 'Au bout de combien de temps ?', '3 jours'],
        ['Et si ça échoue ?', 'Quel échec ?', 'Fournisseur fermé'],
        ['Et si on relance en attendant ?', 'Au bout de combien de temps relance-t-on ?', '2 jours'],
      ];
      for (const [question, etiquette, nom] of poser) {
        const ligne = await choisirEtape(p, 'Fait quoi ?', 'Émettre le bon de commande');
        await ligne.getByRole('button', { name: question }).click();
        await p.attendre(200);
        await ecrire(p, await champVide(p, etiquette), nom);
      }
      await p.rienChoisir();
      // L'enveloppe nouvelle est pleine (« s'arrête » par défaut).
      p.verifier(await p.symbole(/^Message de bordure\. .*« Commande modifiée »/).count(), 'L’enveloppe « Commande modifiée » devait se poser sur le bord, interruptive par défaut.');

      // Les quatre symboles du bord ne se chevauchent pas et restent dans le couloir de l'acheteur.
      const bords = [];
      for (const nom of [/« Commande modifiée »/, /« 3 jours »/, /« Fournisseur fermé »/, /« 2 jours »/]) bords.push(await boite(p.symbole(new RegExp(`de bordure.*${nom.source}`)).locator('circle').first()));
      const acheteur = await bande(p, 'Acheteur');
      for (let i = 0; i < bords.length; i++) {
        p.verifier(bords[i].y >= acheteur.y && bords[i].b <= acheteur.b, `Le symbole n° ${i + 1} du bord devait rester dans le couloir « Acheteur ».`);
        for (let j = i + 1; j < bords.length; j++) p.verifier(bords[i].d <= bords[j].x || bords[j].d <= bords[i].x || bords[i].b <= bords[j].y || bords[j].b <= bords[i].y, `Les symboles n° ${i + 1} et ${j + 1} du bord se chevauchent.`);
      }
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);
      // Le schéma déborde de l'écran : on amène l'activité en vue avant de photographier, pour juger à l'œil.
      await p.symbole(/^Activité\. Acheteur fait ce travail : « Émettre le bon de commande »/).evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
      await p.capture('quatre-imprevus');

      // La légende nomme les deux enveloppes du bord.
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      const legende = onglet.getByRole('list', { name: 'Les symboles de ce schéma' });
      await p.voir('Message de bordure non interruptif', legende);
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();

      // Le pas à pas : la question d'un fournisseur se traite à côté, sans arrêter la consultation.
      await lancerLePasAPas(p);
      await avancerJusqua(p, 'Le message arrive, on le traite à côté : « Question d’un fournisseur »');
      await cliquerLePas(p, 'Le message arrive, on le traite à côté : « Question d’un fournisseur »');
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('L’enveloppe en pointillés n’interrompt rien'), `Le pas à pas devait dire que l’enveloppe en pointillés n’interrompt rien ; il dit : ${dit}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // La procédure et le BPMN.
      const procedure = norm((await exporter(p, 'procedure')).contenu);
      p.verifier(procedure.includes('Si ce message arrive pendant le travail (Question d’un fournisseur), envoyé par Le fournisseur hors du processus, on le traite sans arrêter le travail :'), 'La procédure devait dire qu’on traite « Question d’un fournisseur » sans arrêter le travail.');
      p.verifier(procedure.includes('le message est traité ; le travail, lui, continue.'), 'La procédure devait dire « le message est traité ; le travail, lui, continue. ».');
      const bpmn = (await exporter(p, 'bpmn')).contenu;
      const bords2 = [...bpmn.matchAll(/<bpmn:boundaryEvent\b[^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/g)].map((m) => m[0]);
      p.verifier(bords2.some((b) => /cancelActivity="false"/.test(b) && /messageEventDefinition/.test(b)), 'Le BPMN devait contenir un boundaryEvent à messageEventDefinition avec cancelActivity="false".');
      p.verifier(bords2.some((b) => /cancelActivity="true"/.test(b) && /messageEventDefinition/.test(b)), 'Le BPMN devait contenir un boundaryEvent à messageEventDefinition interruptif (cancelActivity="true").');
    },
  },
];
