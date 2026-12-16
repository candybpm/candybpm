/** PR #7 (et #28 pour le symbole) : où un processus est réutilisé, dit avant qu'on le modifie. */
import { contient, lisible } from './01-premier-ecran.mjs';

/** La zone du voisinage, sous le cadre. Elle n'est pas un repère : on la vise par son nom accessible. */
const voisinage = (p) => p.onglet.locator('[aria-label="Où ce processus est réutilisé"]');

/** Les rubriques montrées, dans l'ordre. */
const rubriques = async (p) => (await voisinage(p).locator('dt').allInnerTexts()).map(lisible);

/** Une couleur « chaude » : plus de rouge que de bleu, nettement. */
const chaude = (couleur) => {
  const [r, , b] = (couleur.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  return r > b + 40;
};

export const parcours = [
  {
    id: 'P05',
    titre: 'Voisinage : « Lancé par », « Et, par ricochet, par », « Lance à son tour », les avertissements, un processus isolé muet',
    jouer: async (p) => {
      const { onglet } = p;

      // « Commander auprès d'un fournisseur » est lancé par l'accueil des Ressources humaines.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const zone = voisinage(p);
      p.verifier(JSON.stringify(await rubriques(p)) === JSON.stringify(['Lancé par']), `Seule la rubrique « Lancé par » devait s’afficher ; on lit : ${(await rubriques(p)).join(', ')}.`);
      const appelant = zone.getByRole('button', { name: /^Accueillir un nouveau collaborateur/ });
      await contient(p, appelant, 'Ressources humaines', 'L’appelant, d’un autre service, devait dire lequel');
      p.verifier((await appelant.getAttribute('title')) === 'Ouvrir ce processus', 'Le nom devait être un bouton « Ouvrir ce processus ».');
      // Le symbole BPMN de l'appel (PR #28), et non plus « ⊞ ».
      p.verifier((await appelant.locator('svg').count()) === 1 && !(await appelant.innerText()).includes('⊞'), 'Le bouton devait porter le symbole BPMN de l’appel, sans « ⊞ ».');

      // Les deux avertissements : la conséquence, puis l'invitation en couleur chaude à prévenir l'autre service.
      await contient(p, zone, 'Ce que vous changez ici change aussi pour eux : ils lisent ce récit tel qu’il est.', 'La conséquence');
      const invitation = zone.getByText('Un autre service en dépend : prévenez-le avant de changer le déclencheur ou le résultat.');
      const [chaudeIci, neutre] = [await invitation.evaluate((e) => getComputedStyle(e).color), await zone.getByText(/^Ce que vous changez ici/).evaluate((e) => getComputedStyle(e).color)];
      p.verifier(chaude(chaudeIci) && chaudeIci !== neutre, `L’invitation à prévenir l’autre service devait être en couleur chaude ; elle est ${chaudeIci} (la phrase d’avant : ${neutre}).`);
      await p.capture('commander', zone);

      // « Et, par ricochet, par » : un nouveau processus qui lance l'accueil lance aussi, par lui, la commande.
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await onglet.getByRole('textbox', { name: 'Nom du processus' }).fill('Ouvrir un site');
      await onglet.getByRole('button', { name: /Raconter la première étape|Et ensuite/ }).first().click();
      await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await onglet.locator('[data-mot]').getByText('un processus décrit ailleurs', { exact: true }).click();
      await p.attendre(250);
      await onglet.getByRole('combobox', { name: 'Processus appelé' }).last().selectOption({ label: 'Accueillir un nouveau collaborateur (Ressources humaines)' });
      p.verifier(JSON.stringify(await rubriques(p)) === JSON.stringify(['Lance à son tour']), `Le nouveau processus devait afficher « Lance à son tour » seul ; on lit : ${(await rubriques(p)).join(', ')}.`);
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      p.verifier(JSON.stringify(await rubriques(p)) === JSON.stringify(['Lancé par', 'Et, par ricochet, par']), `On attendait « Lancé par » puis « Et, par ricochet, par » ; on lit : ${(await rubriques(p)).join(', ')}.`);
      await p.voir('Ouvrir un site', zone);

      // Un nom ouvre ce processus : l'accueil, qui lance la commande et est lui-même lancé.
      await zone.getByRole('button', { name: /^Accueillir un nouveau collaborateur/ }).click();
      await p.attendre(200);
      await contient(p, onglet.getByRole('combobox', { name: /^Processus$/ }), 'Accueillir un nouveau collaborateur', 'Le bouton devait ouvrir l’accueil');
      p.verifier(JSON.stringify(await rubriques(p)) === JSON.stringify(['Lancé par', 'Lance à son tour']), `L’accueil devait montrer « Lancé par » et « Lance à son tour » ; on lit : ${(await rubriques(p)).join(', ')}.`);
      await p.voir('Commander auprès d’un fournisseur', zone);

      // Un processus isolé n'affiche rien.
      await p.choisirProcessus(/Payer un fournisseur/);
      p.verifier(!(await voisinage(p).count()), '« Payer un fournisseur », isolé, ne devait rien afficher du voisinage.');
      await p.nePasVoir('Lancé par');
    },
  },
];
