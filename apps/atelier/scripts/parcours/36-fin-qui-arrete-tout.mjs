/** PR #52 : la fin qui arrête tout, disque plein, qui emporte les jetons encore en cours. */
import { ajouterEtape, avancerJusqua, avancerSans, ceQuiSePasse, champ, champVide, cliquerLePas, ecrire, exporter, lancerLePasAPas, norm, recit } from './32-selon-le-cas.mjs';

/** Le disque plein d'une fin terminale : un second cercle, rempli, dans le premier. */
const disquePlein = (symbole) => symbole.locator('circle[r="9"]').count().then((n) => n > 0);

export const parcours = [
  {
    id: 'P36a',
    titre: 'Fin qui arrête tout : « Achat annulé », la bascule, le pas à pas qui emporte l’autre jeton',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      let fin = p.symbole(/^Événement de fin terminal\. .*« Achat annulé »/);
      p.verifier(await fin.count(), '« Achat annulé » devait être une fin terminale.');
      p.verifier(await disquePlein(fin), '« Achat annulé » devait porter un disque plein.');

      // La bascule, sous « Besoin annulé » : disque plein ↔ cercle vide.
      const ligne = (await champ(p, 'Quel message peut arriver pendant ce travail ?', 'Besoin annulé')).locator('xpath=ancestor::li[1]');
      const enCours = ligne.getByRole('group', { name: 'Ce qui est encore en cours ailleurs :' });
      await enCours.getByRole('radio', { name: 'va à son terme' }).check({ force: true });
      await p.attendre(250);
      fin = p.symbole(/^Événement de fin\. .*« Achat annulé »/);
      p.verifier(await fin.count(), 'Avec « va à son terme », « Achat annulé » devait redevenir une fin ordinaire.');
      p.verifier(!(await disquePlein(fin)), 'Avec « va à son terme », « Achat annulé » devait être un cercle vide.');
      await enCours.getByRole('radio', { name: 's’arrête aussi' }).check({ force: true });
      await p.attendre(250);
      p.verifier(await disquePlein(p.symbole(/^Événement de fin terminal\. .*« Achat annulé »/)), 'Avec « s’arrête aussi », le disque plein devait revenir.');

      // Le pas à pas : une question d'un fournisseur reste à traiter quand le besoin est annulé.
      await lancerLePasAPas(p);
      await (await avancerJusqua(p, 'Le message arrive, on le traite à côté : « Question d’un fournisseur »')).click();
      await p.attendre(120);
      // La réponse au fournisseur reste en suspens : on fait avancer tout le reste.
      const enSuspens = /Répondre au fournisseur|Le message arrive/;
      await (await avancerSans(p, 'Répondre « Oui »', enSuspens)).click();
      await p.attendre(120);
      await (await avancerSans(p, 'Le message arrive et arrête le travail : « Besoin annulé »', /Répondre au fournisseur|Responsable achats/)).click();
      await p.attendre(120);
      await cliquerLePas(p, 'Arriver au bout et tout arrêter : « Achat annulé »');
      const dit = norm(await ceQuiSePasse(p));
      p.verifier(dit.includes('emporte l’autre jeton encore en cours'), `Le pas à pas devait dire que la fin emporte l’autre jeton encore en cours ; il dit : ${dit}`);
      await p.voir('Le processus est allé au bout : plus aucun jeton ne circule.', p.zoneDuDeroulement());
      p.verifier(!(await p.schema().locator('[data-jeton]').count()), 'Le schéma devait se vider de ses jetons.');
      await p.capture('vide');
      void onglet;
    },
  },
  {
    id: 'P36b',
    titre: 'Fin qui arrête tout : dans une branche « en même temps », au bout du processus, dans le BPMN',
    jouer: async (p) => {
      const { onglet } = p;
      const r = recit(p);
      // Dans l'accueil, branche « D'un côté » : une question, et « Oui » termine le processus.
      const branche = (await champ(p, 'Fait quoi ?', 'Préparer le plan d’intégration')).locator('xpath=ancestor::li[3]');
      await ajouterEtape(p, branche.getByRole('button', { name: '+ Et ensuite ?' }).first(), 'Les chemins se séparent');
      await ecrire(p, await champVide(p, 'Quelle question ?'), 'Le poste est-il maintenu ?');
      const decision = (await champ(p, 'Quelle question ?', 'Le poste est-il maintenu ?')).locator('xpath=ancestor::li[1]');
      const reponses = decision.getByRole('textbox', { name: 'Réponse' });
      if (!(await reponses.nth(0).inputValue())) await ecrire(p, reponses.nth(0), 'Oui');
      if (!(await reponses.nth(1).inputValue())) await ecrire(p, reponses.nth(1), 'Non');
      const apres = decision.getByRole('group', { name: `Après « ${await reponses.nth(0).inputValue()} » :` });
      await apres.getByRole('radio', { name: 'le processus se termine sur' }).check({ force: true });
      await p.attendre(200);
      await ecrire(p, apres.getByRole('textbox', { name: 'Nom de cette issue' }), 'Poste supprimé');

      // D'office à disque plein, sans bascule à faire, et rien n'est signalé.
      await p.voir('Les autres branches menées en même temps s’arrêtent aussi : on n’attend plus personne.', decision);
      const fin = p.symbole(/^Événement de fin terminal\. .*« Poste supprimé »/);
      p.verifier(await fin.count(), 'La fin « Poste supprimé », dans une branche « en même temps », devait être d’office une fin terminale.');
      p.verifier(await disquePlein(fin), 'La fin « Poste supprimé » devait porter un disque plein.');
      await p.nePasVoir('Ce que le schéma ne peut pas encore dire juste');
      await p.nePasVoir('Un travail mené en même temps que d’autres peut arrêter le processus.');

      // Le BPMN porte la fin terminale.
      await p.rienChoisir();
      const bpmn = await exporter(p, 'bpmn');
      p.verifier(/<bpmn:terminateEventDefinition\b/.test(bpmn.contenu), 'Le BPMN devait contenir une terminateEventDefinition.');

      // Au bout de l'accueil, la relance du service informatique peut encore tourner (elle part à côté d'« Ouvrir les
      // accès » et peut lui survivre) : une fin qui arrête tout y a un effet, le coach se tait (coach.ts, arretsSansEffet).
      let acheve = onglet.getByRole('group', { name: 'S’achève :' });
      await acheve.getByRole('radio', { name: 'en arrêtant tout' }).check({ force: true });
      await p.attendre(250);
      await p.nePasVoir('Cette fin n’a rien d’autre à arrêter', r);

      // Au bout de « Payer un fournisseur », rien ne part à côté : là, le coach dit que la fin n'a rien d'autre à arrêter.
      await p.choisirProcessus(/Payer un fournisseur/);
      acheve = onglet.getByRole('group', { name: 'S’achève :' });
      await acheve.getByRole('radio', { name: 'en arrêtant tout' }).check({ force: true });
      await p.attendre(250);
      await p.voir('Cette fin n’a rien d’autre à arrêter', recit(p));
    },
  },
];
