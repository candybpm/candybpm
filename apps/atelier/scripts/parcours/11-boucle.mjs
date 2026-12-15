/** PR #13 (éprouvée en PR #14) : la boucle « On vérifie, et l'on refait si ce n'est pas bon ». */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

/** Les nombres d'un tracé SVG, par paires : le premier point et le dernier. */
const extremites = (d) => {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  return { depart: [n[0], n[1]], arrivee: [n.at(-2), n.at(-1)] };
};
/** La position d'un symbole du schéma (son translate). */
const position = async (symbole) => (await symbole.getAttribute('transform')).match(/-?\d+(\.\d+)?/g).map(Number);

/** Exporte le processus ouvert par le menu « Exporter ». */
const exporter = async (p, nom) => {
  await p.onglet.locator('summary', { hasText: /^Exporter/ }).click();
  return p.telecharger(() => p.onglet.getByRole('menuitem', { name: nom }).or(p.onglet.getByRole('button', { name: nom })).first().click());
};

export const parcours = [
  {
    id: 'P11a',
    titre: 'Boucle de « Payer un fournisseur » : le récit, les deux losanges, la flèche de retour, le pas à pas, les exports',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Payer un fournisseur/);

      // Le récit se lit dans l'ordre où la boucle se vit.
      const boucle = onglet.locator('[data-recit] li[data-etape]').first();
      const texte = (await boucle.innerText()).replace(/\s+/g, ' ');
      const ordre = ['Un travail à refaire tant que le contrôle n’est pas bon :', 'On fait :', 'vérifie :', 'Si la réponse est', ': on poursuit la suite du processus.', ': on corrige d’abord, si besoin :', 'puis on refait le travail ci-dessus.'];
      let depuis = -1;
      for (const morceau of ordre) {
        const ici = texte.indexOf(morceau, depuis + 1);
        p.verifier(ici > depuis, `Le récit de la boucle devait dire « ${morceau} », après ce qui précède ; il dit : ${texte.slice(0, 300)}…`);
        depuis = ici;
      }
      p.verifier((await boucle.getByRole('textbox', { name: 'Quel contrôle ?' }).inputValue()) === 'La facture est-elle conforme ?', 'Le contrôle de la boucle devait être « La facture est-elle conforme ? ».');
      p.verifier((await boucle.getByRole('textbox', { name: 'Réponse qui fait poursuivre' }).inputValue()) === 'Oui', 'La réponse qui fait poursuivre devait être « Oui ».');
      p.verifier((await boucle.getByRole('textbox', { name: 'Réponse qui fait recommencer' }).inputValue()) === 'Non', 'La réponse qui fait recommencer devait être « Non ».');

      // Le schéma : un losange à croix à l'entrée, un losange de contrôle, et une flèche qui revient vers la gauche.
      const entree = p.symbole(/^Passerelle exclusive, entrée de boucle/);
      const controle = p.symbole(/^Passerelle exclusive, contrôle de boucle/);
      p.verifier((await entree.count()) === 1 && (await controle.count()) === 1, 'Le schéma devait montrer un losange d’entrée de boucle et un losange de contrôle.');
      const [xEntree, yEntree] = await position(entree);
      const [xControle] = await position(controle);
      p.verifier(xEntree < xControle, 'Le losange d’entrée devait précéder le contrôle, à sa gauche.');
      const traces = await p.schema().locator(':scope > path:not([data-flux])').evaluateAll((es) => es.map((e) => e.getAttribute('d')));
      const retour = traces.map(extremites).find(({ depart, arrivee }) => Math.abs(arrivee[0] - xEntree) < 30 && Math.abs(arrivee[1] - yEntree) < 40 && depart[0] > arrivee[0] + 100);
      p.verifier(retour, 'Une flèche devait revenir de la droite jusqu’au losange d’entrée de la boucle.');
      // Que ce retour se lise bien comme une boucle reste à l'œil : voir la capture.
      await p.capture('schema', p.schema());

      // Le pas à pas : « Répondre « Non » et recommencer », puis « Revenir au début de la boucle ».
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      await (await avancerJusqua(p, 'Répondre « Non » et recommencer')).click();
      await p.voir('le jeton repart en arrière, par les corrections s’il y en a, pour un nouveau tour.', p.zoneDuDeroulement());
      await (await avancerJusqua(p, 'Revenir au début de la boucle')).click();
      await p.voir('Le jeton est revenu à l’entrée de la boucle : le même travail va être refait.', p.zoneDuDeroulement());
      // Et la boucle se quitte par « Oui ».
      await (await avancerJusqua(p, 'Répondre « Oui »')).click();
      await p.voir('le jeton sort de la boucle et le processus continue.', p.zoneDuDeroulement());
      await onglet.getByRole('button', { name: 'Arrêter' }).click();

      // L'export BPMN porte les deux passerelles et la flèche de retour.
      const bpmn = (await exporter(p, /Le schéma en BPMN 2.0/)).contenu;
      const passerelle = (nom) => bpmn.match(new RegExp(`<bpmn:exclusiveGateway id="([^"]+)"[^>]*name="${nom}"`))?.[1];
      const idControle = passerelle('La facture est-elle conforme \\?');
      p.verifier(idControle, 'Le BPMN devait porter une passerelle exclusive nommée « La facture est-elle conforme ? ».');
      const passerelles = [...bpmn.matchAll(/<bpmn:exclusiveGateway id="([^"]+)"/g)].map((m) => m[1]);
      p.verifier(passerelles.length >= 2, `Le BPMN devait porter au moins deux passerelles exclusives (entrée et contrôle) ; il en porte ${passerelles.length}.`);
      // La boucle : en suivant les flux depuis le contrôle, on revient au contrôle, en passant par une autre passerelle (l'entrée).
      const flux = [...bpmn.matchAll(/<bpmn:sequenceFlow id="[^"]+"[^>]*sourceRef="([^"]+)"[^>]*targetRef="([^"]+)"/g)].map((m) => ({ de: m[1], vers: m[2] }));
      const cycle = (sans) => {
        const vus = new Set();
        for (let file = flux.filter((f) => f.de === idControle).map((f) => f.vers); file.length; ) {
          const id = file.pop();
          if (id === idControle) return true;
          if (vus.has(id) || id === sans) continue;
          vus.add(id);
          file.push(...flux.filter((f) => f.de === id).map((f) => f.vers));
        }
        return false;
      };
      p.verifier(cycle(null), 'Dans le BPMN, les flux partis du contrôle devaient pouvoir y revenir : la boucle manque.');
      p.verifier(passerelles.some((g) => g !== idControle && !cycle(g)), 'Dans le BPMN, le retour de la boucle devait passer par la passerelle d’entrée.');

      // La procédure rédigée raconte la boucle.
      // La procédure met des espaces insécables devant les deux-points : on les lit comme des espaces.
      const procedure = (await exporter(p, /La procédure rédigée/)).contenu.replace(/[\u00a0\u202f]/g, ' ');
      for (const ligne of ['À refaire tant que le contrôle n’est pas bon :', '**Comptable** vérifie : La facture est-elle conforme ?', 'Si la réponse est « Oui », on poursuit.', 'Si la réponse est « Non » :', '↺ On refait depuis le début de ce bloc.'])
        p.verifier(procedure.includes(ligne), `La procédure devait dire « ${ligne} ».`);
    },
  },
  {
    id: 'P11b',
    titre: 'Ajouter une boucle par « + Et ensuite ? » : le récit, le schéma, le coach qui signale une boucle sans correction',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      p.verifier(!(await p.symbole(/^Passerelle exclusive, entrée de boucle/).count()), '« Accueillir un nouveau collaborateur » ne devait pas avoir de boucle au départ.');
      // Le dernier « Et ensuite ? » du récit est celui du fil principal, après la dernière étape.
      await recit.getByRole('button', { name: /Et ensuite \?/ }).last().click();
      await recit.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /On vérifie, et l’on refait si ce n’est pas bon/ }).click();
      await p.attendre(250);
      await p.voir('Un travail à refaire tant que le contrôle n’est pas bon :', recit);
      p.verifier(await p.symbole(/^Passerelle exclusive, entrée de boucle/).isVisible(), 'La boucle ajoutée devait dessiner un losange d’entrée de boucle.');
      p.verifier(await p.symbole(/^Passerelle exclusive, contrôle de boucle/).isVisible(), 'La boucle ajoutée devait dessiner un losange de contrôle.');
      await p.voir('Dites ce que l’on refait', recit);

      // Un travail dans la boucle, un contrôle, mais aucune correction : le coach le signale.
      await recit.getByRole('button', { name: /Quel travail peut avoir à être refait \?/ }).click();
      await recit.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).getByRole('button', { name: /Quelqu’un fait quelque chose/ }).click();
      await p.attendre(200);
      await onglet.keyboard.type('Vérifier les pièces du dossier');
      await recit.getByRole('textbox', { name: 'Quel contrôle ?' }).last().fill('Le dossier est-il complet ?');
      await p.attendre(250);
      await p.voir('Qu’est-ce qui change entre deux tours ?', recit);
      await p.capture('boucle-ajoutee');
    },
  },
];
