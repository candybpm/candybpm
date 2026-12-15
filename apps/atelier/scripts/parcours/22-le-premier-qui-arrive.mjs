/** PR #27 : « On attend le premier qui arrive », la passerelle basée sur les événements. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';
import { exporter } from './20-pour-chaque.mjs';

/** Les noms accessibles des symboles du schéma, dans l'ordre du document. */
export const nomsDesSymboles = (p) => p.schema().getByRole('button').evaluateAll((s) => s.map((e) => e.getAttribute('aria-label') ?? ''));

/** L'élément est-il, au moins en partie, dans la fenêtre ? */
export const dansLaFenetre = (locator) =>
  locator.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.height > 0;
  });

export const parcours = [
  {
    id: 'P22a',
    titre: 'On attend le premier qui arrive : le schéma, le panneau, le pas à pas, le coach, la légende, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });

      // Deux chemins partent du losange à pentagone : l'enveloppe, et l'horloge suivie de la relance ; ils se rejoignent sur un losange à croix, puis la fin.
      const noms = await nomsDesSymboles(p);
      const rang = (debut) => noms.findIndex((n) => n.startsWith(debut));
      const attendus = [
        'Passerelle basée sur les événements. Acheteur attend 2 événements à la fois.',
        'Attente d’un message. Si ce message arrive en premier, « Accusé de réception »',
        'Attente d’une échéance. Si cette échéance arrive en premier, « 5 jours sans accusé de réception »',
        'Activité. Acheteur fait ce travail : « Relancer le fournisseur par téléphone ».',
        'Passerelle exclusive, en jonction.',
        'Événement de fin. Le processus a atteint son résultat : « Commande émise ».',
      ];
      const rangs = attendus.map((a) => noms.findIndex((n, i) => n.startsWith(a) && i > rang(attendus[0]) - 1));
      p.verifier(rangs.every((r) => r >= 0), `Le schéma devait montrer, après « Émettre le bon de commande » : ${attendus.filter((_, i) => rangs[i] < 0).join(' / ')}.`);
      p.verifier(rangs.every((r, i) => i === 0 || r > rangs[i - 1]), 'Les symboles de l’attente devaient se suivre : losange à pentagone, enveloppe, horloge, relance, losange à croix, fin.');

      // 1. Le losange se lit « Passerelle basée sur les événements » ; le bloc du récit qui le raconte remonte à l'écran.
      const course = recit.locator('li[data-etape]').filter({ hasText: 'attend le premier de ces événements :' }).first();
      await recit.getByRole('textbox', { name: 'Tout commence quand' }).focus();
      const panneau = await p.lireLeSymbole(/^Passerelle basée sur les événements/);
      await p.voir('Passerelle basée sur les événements', panneau);
      await p.voir('Le premier qui arrive l’emporte', panneau);
      await p.attendre(600);
      p.verifier(await dansLaFenetre(course.getByText('attend le premier de ces événements :')), 'Le bloc « Acheteur attend le premier de ces événements : » devait remonter dans la fenêtre du récit.');
      await p.capture('projecteur');

      // 2. Le pas à pas propose les deux événements ; seul le chemin choisi est suivi.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const zone = p.zoneDuDeroulement();
      const delai = await avancerJusqua(p, '« 5 jours sans accusé de réception » arrive en premier');
      p.verifier(await zone.getByRole('button', { name: '« Accusé de réception » arrive en premier' }).isVisible(), 'Le pas à pas devait proposer aussi « « Accusé de réception » arrive en premier ».');
      await delai.click();
      await p.voir('c’est « 5 jours sans accusé de réception » qui arrive en premier', zone);
      p.verifier(!(await zone.getByRole('button', { name: '« Accusé de réception » arrive en premier' }).count()), 'Après le délai, l’accusé de réception ne devait plus être attendu.');
      await (await avancerJusqua(p, 'Acheteur : « Relancer le fournisseur par téléphone »')).click();
      await (await avancerJusqua(p, 'Arriver au bout : « Commande émise »')).click();
      await p.voir('Le processus est allé au bout : plus aucun jeton ne circule.', zone);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // 3. Une nouvelle attente au bout du fil : le coach demande « Qu’attend-on ? », apostrophe typographique.
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await recit.getByRole('button', { name: /^On attend le premier qui arrive/ }).click();
      await p.attendre(250);
      const neuve = recit.locator('li[data-etape]').filter({ hasText: 'attend le premier de ces événements :' }).last();
      await p.voir('Conseil : Qu’attend-on ?', neuve);
      const chemins = neuve.getByRole('textbox', { name: 'Qu’attend-on ?' });
      const natures = neuve.getByRole('button', { name: 'Une réponse, ou une date, un délai' });
      const nature = async (i) => ((await natures.nth(i).getAttribute('title')).startsWith('On attend une réponse') ? 'enveloppe' : 'horloge');
      p.verifier((await nature(0)) === 'enveloppe' && (await nature(1)) === 'horloge', 'Une nouvelle attente devait proposer une enveloppe, puis une horloge.');
      // Un délai borne l'attente : pas de « Et si rien n'arrive ? ».
      await p.nePasVoir('Et si rien n’arrive ?', neuve);

      // 4. Le second chemin passe sur l'enveloppe : plus aucun délai, le coach demande « Et si rien n'arrive ? ».
      // On choisit d'abord l'étape (clic dans son premier champ) : sur une étape non choisie, le premier clic
      // sur l'enveloppe se perd, ce que P22b garde en vue.
      await chemins.nth(0).click();
      await p.attendre(150);
      await natures.nth(1).click();
      await p.attendre(200);
      p.verifier((await nature(1)) === 'enveloppe', 'Cliqué, le second chemin devait passer sur l’enveloppe.');
      await p.voir('Et si rien n’arrive ?', neuve);
      // Le premier passe sur l'horloge : un délai borne de nouveau l'attente.
      await natures.nth(0).click();
      await p.attendre(200);
      p.verifier((await nature(0)) === 'horloge', 'Cliqué, le premier chemin devait passer sur l’horloge.');
      await p.nePasVoir('Et si rien n’arrive ?', neuve);
      await chemins.nth(0).fill('3 jours sans nouvelles');
      await chemins.nth(1).fill('Réponse du transporteur');
      await p.attendre(200);
      await p.nePasVoir('Qu’attend-on ?', neuve.getByRole('paragraph'));
      p.verifier(await p.symbole(/^Attente d’un message\. Si ce message arrive en premier, « Réponse du transporteur »/).isVisible(), 'Le schéma devait montrer l’enveloppe « Réponse du transporteur ».');
      p.verifier(await p.symbole(/^Attente d’une échéance\. Si cette échéance arrive en premier, « 3 jours sans nouvelles »/).isVisible(), 'Le schéma devait montrer l’horloge « 3 jours sans nouvelles ».');

      // 5. « + Un autre événement possible » ajoute un troisième chemin.
      await neuve.getByRole('button', { name: '+ Un autre événement possible' }).click();
      await p.attendre(200);
      p.verifier((await chemins.count()) === 3, `L’attente devait avoir trois chemins ; elle en a ${await chemins.count()}.`);
      await chemins.nth(2).fill('Colis refusé');

      // 6. Sous un chemin, « le processus se termine sur » : une fin apparaît au bout de ce chemin.
      const issue = neuve.getByRole('group', { name: 'Après « 3 jours sans nouvelles » :' });
      // Le bouton radio est masqué derrière son libellé : on clique le libellé, comme une personne.
      await issue.getByText('le processus se termine sur').click();
      p.verifier(await issue.getByRole('radio', { name: 'le processus se termine sur' }).isChecked(), '« le processus se termine sur » devait être choisi.');
      await issue.getByRole('textbox', { name: 'Nom de cette issue' }).fill('Livraison abandonnée');
      await p.attendre(250);
      p.verifier(await p.symbole(/^Événement de fin\. Le processus s’arrête sur ce chemin : « Livraison abandonnée »/).isVisible(), 'Une fin « Livraison abandonnée » devait apparaître au bout du chemin « 3 jours sans nouvelles ».');
      await p.capture('nouvelle-attente', p.schema());

      // 7. La légende nomme la passerelle ; le BPMN la porte, avec ses événements d'attente.
      await p.rienChoisir();
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      const entree = lecture.getByRole('list', { name: 'Les symboles de ce schéma' }).getByRole('button', { name: /^Passerelle basée sur les événements/ });
      p.verifier(await entree.isVisible(), 'La légende devait contenir « Passerelle basée sur les événements ».');
      await entree.click();
      await p.voir('2 symboles de ce genre sont entourés dans le schéma.', lecture);

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const passerelles = bpmn.contenu.match(/<bpmn:eventBasedGateway\b/g) ?? [];
      p.verifier(passerelles.length === 2, `Le BPMN devait porter deux eventBasedGateway ; il en porte ${passerelles.length}.`);
      for (const nom of ['Réponse du transporteur', 'Accusé de réception']) {
        const ev = bpmn.contenu.match(new RegExp(`<bpmn:intermediateCatchEvent [^>]*name="${nom}"[^>]*>[\\s\\S]*?</bpmn:intermediateCatchEvent>`))?.[0] ?? '';
        p.verifier(ev.includes('<bpmn:messageEventDefinition'), `Le BPMN devait porter « ${nom} » en intermediateCatchEvent à message.`);
      }
      for (const nom of ['3 jours sans nouvelles', '5 jours sans accusé de réception']) {
        const ev = bpmn.contenu.match(new RegExp(`<bpmn:intermediateCatchEvent [^>]*name="${nom}"[^>]*>[\\s\\S]*?</bpmn:intermediateCatchEvent>`))?.[0] ?? '';
        p.verifier(ev.includes('<bpmn:timerEventDefinition'), `Le BPMN devait porter « ${nom} » en intermediateCatchEvent à minuterie.`);
      }
    },
  },
  {
    id: 'P22b',
    titre: 'On attend le premier qui arrive : un seul clic change l’horloge en enveloppe, même sur une étape non choisie',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await recit.getByRole('button', { name: /^On attend le premier qui arrive/ }).click();
      await p.attendre(250);
      const neuve = recit.locator('li[data-etape]').filter({ hasText: 'attend le premier de ces événements :' }).last();
      const second = neuve.getByRole('button', { name: 'Une réponse, ou une date, un délai' }).nth(1);
      p.verifier((await second.getAttribute('title')).startsWith('On attend une date'), 'Le second chemin d’une nouvelle attente devait commencer sur l’horloge.');
      // Le geste tel qu'une personne le fait : un clic, à la souris, sur l'horloge du second chemin.
      // (Constaté le 14-12 : au moment du clic, l'étape devient choisie, son conseil se déplie au-dessus,
      // l'horloge descend de 32 px sous le pointeur, et le clic se perd.)
      await second.scrollIntoViewIfNeeded();
      const avant = await second.boundingBox();
      await second.click();
      await p.attendre(250);
      const apres = await second.boundingBox();
      await p.capture('apres-un-clic');
      p.verifier(
        (await second.getAttribute('title')).startsWith('On attend une réponse'),
        `Un clic sur l’horloge du second chemin devait la changer en enveloppe ; elle reste une horloge (le bouton est passé de y = ${Math.round(avant.y)} à y = ${Math.round(apres.y)} pendant le clic).`,
      );
    },
  },
];
