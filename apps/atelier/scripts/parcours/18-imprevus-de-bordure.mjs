/** PR #23 : les imprévus posés sur le bord d'une activité, la minuterie et l'erreur. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

/** La ligne du récit dont le champ « Fait quoi ? » porte `texte`. */
export const etapeDuRecit = async (onglet, texte) => {
  const champs = onglet.getByRole('region', { name: 'Le récit' }).getByRole('textbox', { name: 'Fait quoi ?' });
  for (let i = 0; i < (await champs.count()); i++) if ((await champs.nth(i).inputValue()) === texte) return { champ: champs.nth(i), ligne: champs.nth(i).locator('xpath=ancestor::li[1]') };
  throw new Error(`Le récit n'a pas d'étape « ${texte} ».`);
};

/**
 * La boîte d'un symbole du schéma, en coordonnées du SVG : sa position (translate) et la taille de son halo, qui
 * déborde de 7 de chaque côté (Schema.tsx). Le cadre de l'élément, lui, engloberait aussi son libellé.
 */
const boite = async (p, nom) => {
  p.verifier(await p.symbole(nom).count(), `Le schéma devait montrer ${nom}.`);
  return p.symbole(nom).evaluate((g) => {
    const [, x, y] = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute('transform')).map(Number);
    const halo = g.querySelector('rect.halo');
    const l = -Number(halo.getAttribute('x')) - 7;
    const h = -Number(halo.getAttribute('y')) - 7;
    return { x: x - l, y: y - h, width: 2 * l, height: 2 * h };
  });
};

export const parcours = [
  {
    id: 'P18',
    titre: 'Imprévus : minuterie et erreur sur le bord, ajouter et retirer un délai, le pas à pas, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/^Payer un fournisseur/);
      await onglet.getByRole('button', { name: 'Replier le récit, pour laisser toute la place au schéma' }).click();
      await p.attendre(250);

      // Sur le bord bas de « Demander une facture rectifiée au fournisseur », la minuterie « 15 jours sans réponse ».
      const minuterie = /^Minuterie de bordure\. Si le travail « Demander une facture rectifiée au fournisseur » dépasse le délai « 15 jours sans réponse »/;
      const eclair = /^Erreur de bordure\. Si le travail « Émettre le virement » échoue sur « Virement rejeté par la banque »/;
      const rectifiee = await boite(p, /^Activité\. Comptable fait ce travail : « Demander une facture rectifiée au fournisseur »/);
      const horloge = await boite(p, minuterie);
      const surLeBordBas = (b, a) => Math.abs(b.y + b.height / 2 - (a.y + a.height)) <= 2 && b.x >= a.x && b.x + b.width <= a.x + a.width;
      p.verifier(surLeBordBas(horloge, rectifiee), 'L’horloge « 15 jours sans réponse » devait être posée sur le bord bas de « Demander une facture rectifiée au fournisseur ».');
      // Sur « Émettre le virement », l'éclair « Virement rejeté par la banque ».
      const virement = await boite(p, /^Activité\. Trésorier fait ce travail : « Émettre le virement »/);
      const leclair = await boite(p, eclair);
      p.verifier(surLeBordBas(leclair, virement), 'L’éclair « Virement rejeté par la banque » devait être posé sur le bord bas de « Émettre le virement ».');
      // Les couleurs (horloge bleue, éclair rouge) sont à juger sur la capture.
      await p.capture('bordures', p.schema());

      // Les panneaux nomment les deux symboles.
      let panneau = await p.lireLeSymbole(minuterie);
      await p.voir(/^Minuterie de bordure$/, panneau);
      panneau = await p.lireLeSymbole(eclair);
      await p.voir(/^Erreur de bordure$/, panneau);
      await p.rienChoisir();

      // Le récit rouvert, on ajoute un délai à « Émettre le virement », avec ce qu'on fait à la place.
      await onglet.getByRole('button', { name: 'Déplier le récit' }).click();
      const { champ, ligne } = await etapeDuRecit(onglet, 'Émettre le virement');
      await champ.click();
      await ligne.getByRole('button', { name: 'Et si… ?' }).click();
      await ligne.getByRole('button', { name: 'le temps passe', exact: true }).click();
      await ligne.getByRole('textbox', { name: 'Au bout de combien de temps ?' }).fill('3 jours sans débit');
      await ligne.getByRole('button', { name: '+ Que fait-on à la place ?' }).click();
      await ligne.getByRole('button', { name: /^On fait quelque chose/ }).click();
      const delai = ligne.getByRole('listitem').filter({ hasText: 'Si ça prend trop de temps :' });
      await delai.getByRole('textbox', { name: 'Fait quoi ?' }).last().fill('Appeler la banque');
      await p.attendre(250);
      const seconde = /^Minuterie de bordure\. Si le travail « Émettre le virement » dépasse le délai « 3 jours sans débit »/;
      const [b1, b2] = [await boite(p, eclair), await boite(p, seconde)];
      // Le recensement disait « à droite de l'éclair » ; la géométrie a changé exprès depuis (geometrie.ts : « le premier
      // à droite », les suivants plus à gauche, pour que leurs verticales ne croisent pas le chemin du premier).
      const virementApres = await boite(p, /^Activité\. Trésorier fait ce travail : « Émettre le virement »/);
      p.verifier(surLeBordBas(b2, virementApres), 'La seconde horloge, « 3 jours sans débit », devait se poser sur le bord bas de « Émettre le virement ».');
      p.verifier(b2.x + b2.width <= b1.x, 'La seconde horloge, « 3 jours sans débit », devait se poser à gauche de l’éclair, sans le chevaucher.');
      p.verifier(await p.symbole(/^Activité\. Trésorier fait ce travail : « Appeler la banque »/).isVisible(), 'Le schéma devait montrer « Appeler la banque » après la seconde horloge.');

      // La croix à droite de « Si ça prend trop de temps : » retire ce délai, et son horloge.
      await delai.getByRole('button', { name: 'Retirer cet imprévu' }).first().click();
      await p.attendre(250);
      p.verifier(!(await p.symbole(seconde).count()), 'Retiré, le délai « 3 jours sans débit » ne devait plus avoir d’horloge dans le schéma.');
      p.verifier(await p.symbole(eclair).isVisible(), 'Retirer le délai ne devait pas retirer l’éclair.');

      // Le pas à pas, sur un cas nommé : après « Non », le travail à refaire et son délai sont deux issues possibles.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const zone = p.zoneDuDeroulement();
      const cas = zone.getByRole('textbox', { name: 'Cas réel suivi' });
      await cas.fill('Essai');
      // Entrée fait avancer depuis le choix proposé : on y ramène le focus, resté dans le champ du cas.
      await cas.evaluate((e) => e.blur());
      await zone.getByRole('list', { name: 'Que se passe-t-il maintenant ?' }).getByRole('button').first().focus();
      await (await avancerJusqua(p, 'Répondre « Non »')).click();
      await p.attendre(150);
      const issues = (await zone.getByRole('list', { name: 'Que se passe-t-il maintenant ?' }).getByRole('button').allInnerTexts()).map((t) => t.replace(/[\u00a0\u202f]/g, ' ').trim());
      const attendues = ['Comptable : « Demander une facture rectifiée au fournisseur »', 'Ça prend trop de temps : « 15 jours sans réponse »'];
      p.verifier(issues.join('|') === attendues.join('|'), `Après « Répondre « Non » », le pas à pas devait proposer ${attendues.map((x) => `« ${x} »`).join(' et ')} ; il propose : ${issues.join(' | ')}.`);
      await p.voir('Pour avancer, choisissez :', zone);
      await p.capture('pas-a-pas');
      await zone.getByRole('button', { name: 'Arrêter' }).click();

      // Le BPMN porte les deux événements de bord, chacun accroché à son activité.
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const bpmn = await p.telecharger(() => onglet.getByRole('button', { name: /^Le schéma en BPMN 2\.0/ }).click());
      const bords = [...bpmn.contenu.matchAll(/<bpmn:boundaryEvent\b[^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/g)].map((m) => m[0]);
      p.verifier(bords.some((b) => b.includes('name="15 jours sans réponse"') && b.includes('timerEventDefinition')), 'Le BPMN devait porter un boundaryEvent minuterie « 15 jours sans réponse ».');
      p.verifier(bords.some((b) => b.includes('name="Virement rejeté par la banque"') && b.includes('errorEventDefinition')), 'Le BPMN devait porter un boundaryEvent erreur « Virement rejeté par la banque ».');
      p.verifier(bords.every((b) => /attachedToRef="[^"]+"/.test(b)), 'Chaque boundaryEvent devait être accroché à une activité (attachedToRef).');
      p.verifier(!bpmn.contenu.includes('3 jours sans débit'), 'Le délai retiré, « 3 jours sans débit », ne devait plus être dans le BPMN.');
    },
  },
];
