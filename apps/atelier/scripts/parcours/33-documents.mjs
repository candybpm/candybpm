/** PR #47 et #48 : les documents qui circulent, feuilles au coin plié reliées aux activités par des pointillés. */
import { norm, avancerJusqua, bande, boite, ceQuiSePasse, choisirEtape, cliquerLePas, exporter, lancerLePasAPas, recit } from './32-selon-le-cas.mjs';

/**
 * Les feuilles du schéma : leur nom écrit, leur boîte, et leurs pointillés (longueur, et sens : la pointe est au
 * bout du tracé). `versLaFeuille` : la pointe monte vers la feuille, l'activité produit le document.
 */
const feuilles = (p) =>
  p.schema().evaluate((svg) =>
    [...svg.querySelectorAll('g[data-document]')].map((g) => {
      const trait = g.querySelector('path');
      const longueur = trait.getTotalLength();
      const debut = trait.getPointAtLength(0);
      const fin = trait.getPointAtLength(longueur);
      const feuille = g.querySelector('g[transform]').getBoundingClientRect();
      const texte = g.querySelector('text');
      return {
        nom: texte?.textContent.trim() ?? '',
        italique: texte?.getAttribute('font-style') === 'italic',
        longueur,
        versLaFeuille: fin.y < debut.y,
        haut: feuille.top,
        bas: feuille.bottom,
        gauche: feuille.left,
        droite: feuille.right,
      };
    }),
  );

const feuille = async (p, debut) => {
  const toutes = await feuilles(p);
  const f = toutes.find((x) => x.nom.startsWith(debut));
  p.verifier(f !== undefined, `Le schéma devait poser une feuille « ${debut}… » ; il pose : ${toutes.map((x) => x.nom || '(sans nom)').join(' | ') || 'aucune'}.`);
  return f;
};

export const parcours = [
  {
    id: 'P33a',
    titre: 'Documents : les feuilles des exemples, leur lecture, la légende, le pas à pas, les exports',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Payer un fournisseur/);
      // Deux feuilles au-dessus de « Rapprocher… », dont les pointillés descendent vers l'activité, à 24 px.
      const rapprocher = await boite(p.symbole(/« Rapprocher la facture et la commande »/));
      for (const nom of ['Facture', 'Bon d']) {
        const f = await feuille(p, nom);
        p.verifier(!f.versLaFeuille, `La pointe des pointillés de « ${nom}… » devait aller vers l’activité : elle la lit.`);
        p.verifier(Math.abs(f.longueur - 24) <= 1, `Les pointillés de « ${nom}… » devaient mesurer 24 px ; ils en mesurent ${f.longueur.toFixed(1)}.`);
        p.verifier(f.bas <= rapprocher.y, `La feuille « ${nom}… » devait être au-dessus de « Rapprocher la facture et la commande ».`);
      }
      await p.capture('payer', p.schema());

      // La lecture dit que ces pièces viennent d'ailleurs.
      const panneau = await p.lireLeSymbole(/« Rapprocher la facture et la commande »/);
      await p.voir('Elle s’appuie sur le document « Facture », venu d’ailleurs : aucune étape de ce processus ne le produit.', panneau);
      await p.voir('Elle s’appuie sur le document « Bon de commande », venu d’ailleurs', panneau);

      // La légende a son entrée « Objet de données ».
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await p.voir('Objet de données', onglet.getByRole('list', { name: 'Les symboles de ce schéma' }));
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();

      // Le pas à pas dit ce qui a été lu, et que le document ne porte pas le jeton.
      await lancerLePasAPas(p);
      await (await avancerJusqua(p, 'Comptable : « Rapprocher la facture et la commande »')).click();
      const dit = await ceQuiSePasse(p);
      p.verifier(/Pour ce travail, on s’est appuyé sur .*Facture.*Bon de commande/.test(dit), `Le pas à pas devait dire sur quoi l’on s’est appuyé ; il dit : ${dit}`);
      p.verifier(dit.includes('Un document ne porte pas le jeton'), `Le pas à pas devait dire que le document ne porte pas le jeton ; il dit : ${dit}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // L'export BPMN et la procédure de « Payer… » : des objets de données lus.
      const bpmn = await exporter(p, 'bpmn');
      p.verifier(/<bpmn:dataObjectReference\b[^>]*name="Facture"/.test(bpmn.contenu), 'Le BPMN devait contenir un dataObjectReference « Facture ».');
      p.verifier(/<bpmn:dataInputAssociation\b/.test(bpmn.contenu), 'Le BPMN devait relier la facture à l’activité par une dataInputAssociation.');
      const procedure = await exporter(p, 'procedure');
      p.verifier(norm(procedure.contenu).includes('S’appuie sur le document : Facture.'), 'La procédure devait dire « S’appuie sur le document : Facture. ».');

      // « Commander… » : la feuille « Bon de commande » est produite, la pointe monte vers elle.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const bon = await feuille(p, 'Bon de commande');
      const emettre = await boite(p.symbole(/^Activité\. Acheteur fait ce travail : « Émettre le bon de commande »/));
      p.verifier(bon.versLaFeuille, 'Au-dessus de « Émettre le bon de commande », la pointe des pointillés devait aller vers la feuille : l’activité la produit.');
      p.verifier(bon.bas <= emettre.y, 'La feuille « Bon de commande » devait être au-dessus de « Émettre le bon de commande ».');
      const bpmn2 = await exporter(p, 'bpmn');
      p.verifier(/<bpmn:dataOutputAssociation\b/.test(bpmn2.contenu), 'Le BPMN de « Commander… » devait contenir une dataOutputAssociation.');
      const procedure2 = await exporter(p, 'procedure');
      p.verifier(norm(procedure2.contenu).includes('Produit le document : Bon de commande.'), 'La procédure devait dire « Produit le document : Bon de commande. ».');
    },
  },
  {
    id: 'P33b',
    titre: 'Documents : en ajouter, le nommer, changer son sens, le faire reprendre, le produire deux fois, le retirer',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const r = recit(p);

      // « On produit un document » : une feuille sans nom, et le coach demande laquelle.
      let ligne = await choisirEtape(p, 'Fait quoi ?', 'Consulter les fournisseurs référencés');
      await ligne.getByRole('button', { name: 'Avec quoi ?' }).click();
      await ligne.getByRole('button', { name: 'un document qu’on produit', exact: true }).click();
      await p.attendre(200);
      await p.voir('Quel document ?', r);
      const anonyme = await feuille(p, 'document ?');
      p.verifier(anonyme.italique, 'La feuille sans nom devait écrire « document ? » en italique.');

      // On la nomme « Devis » : la feuille prend son nom, la pointe monte vers elle.
      await ligne.getByRole('combobox', { name: 'Quel document ?' }).first().fill('Devis');
      await p.attendre(200);
      let devis = await feuille(p, 'Devis');
      p.verifier(devis.versLaFeuille, 'Produit, le devis devait recevoir la pointe des pointillés.');
      await p.nePasVoir('Quel document ?', r);

      // Passer de « On produit » à « On s'appuie sur » retourne la pointe.
      const sens = onglet.getByRole('combobox', { name: 'Ce document est-il lu ou produit ?' }).first();
      await sens.selectOption({ label: 'On s’appuie sur' });
      await p.attendre(200);
      devis = await feuille(p, 'Devis');
      p.verifier(!devis.versLaFeuille, 'Lu, le devis devait envoyer la pointe vers l’activité.');
      await sens.selectOption({ label: 'On produit' });
      await p.attendre(200);

      // « Émettre le bon de commande », plus loin, s'appuie sur le devis : chacune des deux lectures le dit.
      ligne = await choisirEtape(p, 'Fait quoi ?', 'Émettre le bon de commande');
      await ligne.getByRole('button', { name: 'Avec quoi ?' }).click();
      await ligne.getByRole('button', { name: 'un document qu’on lit', exact: true }).click();
      await p.attendre(200);
      await ligne.getByRole('combobox', { name: 'Quel document ?' }).last().fill('Devis');
      await p.attendre(200);
      let panneau = await p.lireLeSymbole(/« Consulter les fournisseurs référencés »/);
      await p.voir(/Elle produit le document « Devis », repris par .*Émettre le bon de commande/, panneau);
      // (La lecture de « Consulter… » cite aussi « Émettre le bon de commande » : on vise le début du nom.)
      panneau = await p.lireLeSymbole(/^Activité\. Acheteur fait ce travail : « Émettre le bon de commande »/);
      await p.voir(/Elle s’appuie sur le document « Devis », produit par l’étape .*Consulter les fournisseurs référencés/, panneau);

      // « Répondre au fournisseur » produit aussi un « Devis » : le coach demande si c'est une ressaisie.
      ligne = await choisirEtape(p, 'Fait quoi ?', 'Répondre au fournisseur');
      await ligne.getByRole('button', { name: 'Avec quoi ?' }).click();
      await ligne.getByRole('button', { name: 'un document qu’on produit', exact: true }).click();
      await p.attendre(200);
      await ligne.getByRole('combobox', { name: 'Quel document ?' }).first().fill('Devis');
      await p.attendre(200);
      await p.voir('Ce document est produit deux fois', r);
      await p.voir('la seconde la ressaisit sans doute', r);
      const avant = (await feuilles(p)).filter((f) => f.nom === 'Devis').length;

      // La croix retire la pièce du récit et du schéma.
      ligne = await choisirEtape(p, 'Fait quoi ?', 'Répondre au fournisseur');
      const docs = await onglet.getByRole('combobox', { name: 'Quel document ?' }).count();
      await ligne.getByRole('button', { name: 'Retirer ce document' }).first().click();
      await p.attendre(200);
      p.verifier((await onglet.getByRole('combobox', { name: 'Quel document ?' }).count()) === docs - 1, 'La croix devait retirer le document du récit.');
      p.verifier((await feuilles(p)).filter((f) => f.nom === 'Devis').length === avant - 1, 'La croix devait retirer la feuille du schéma.');
      await p.nePasVoir('Ce document est produit deux fois', r);

      // Une feuille sur la rangée du bas : « Lancer un appel d'offres », couloir « Responsable achats ».
      ligne = await choisirEtape(p, 'Fait quoi ?', 'Lancer un appel d’offres');
      await ligne.getByRole('button', { name: 'Avec quoi ?' }).click();
      await ligne.getByRole('button', { name: 'un document qu’on produit', exact: true }).click();
      await p.attendre(200);
      await ligne.getByRole('combobox', { name: 'Quel document ?' }).first().fill('Cahier des charges');
      await p.attendre(200);
      await p.rienChoisir();
      const cahier = await feuille(p, 'Cahier');
      const couloir = await bande(p, 'Responsable achats');
      p.verifier(couloir !== null, 'Le schéma devait avoir un couloir « Responsable achats ».');
      p.verifier(cahier.haut >= couloir.y + 4, `La feuille « Cahier des charges » devait garder sa marge sous la ligne du couloir (haut de la feuille ${cahier.haut.toFixed(0)}, ligne ${couloir.y.toFixed(0)}).`);
      p.verifier(cahier.bas <= couloir.b, 'La feuille « Cahier des charges » devait rester dans son couloir.');
      // L'espacement des feuilles (« tous les docs sont serrés », PR #48) se juge sur la capture.
      await p.capture('feuilles', p.schema());
    },
  },
];
