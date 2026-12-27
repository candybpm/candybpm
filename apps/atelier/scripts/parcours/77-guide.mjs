/**
 * Le guide : à la première visite, une fenêtre d'accueil ; puis une carte se pose à côté de ce qu'il faut toucher et
 * n'avance que lorsque le processus a changé. Ces parcours partent sans rien de gardé : le guide s'y propose de lui-même.
 */
import { dansLeMenu } from '../barre.mjs';
const carte = (onglet) => onglet.getByRole('region', { name: 'Guide', exact: true });

/** La carte ne recouvre pas ce qu'elle montre, tient dans la fenêtre, et son bec touche le halo. */
const bienPosee = async (p, quoi) => {
  await p.attendre(700);
  const g = await p.onglet.evaluate(() => {
    const boite = (e) => {
      const r = e?.getBoundingClientRect();
      return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    };
    const c = document.querySelector('.guide-carte');
    return { carte: boite(c), halo: boite(document.querySelector('.guide-halo')), bec: boite(document.querySelector('.guide-bec')), cote: c?.dataset.cote ?? null, entete: document.querySelector('header').getBoundingClientRect().bottom, l: innerWidth, h: innerHeight };
  });
  p.verifier(g.carte, `${quoi} : la carte du guide devait être à l’écran.`);
  p.verifier(g.carte.left >= 0 && g.carte.top >= 0 && g.carte.right <= g.l && g.carte.bottom <= g.h, `${quoi} : la carte devait tenir dans la fenêtre : ${JSON.stringify(g.carte)}.`);
  if (g.halo && g.halo.bottom > g.entete) p.verifier(g.carte.top >= g.entete, `${quoi} : la carte ne devait pas recouvrir l’en-tête.`);
  p.verifier(g.halo, `${quoi} : ce qu’il faut toucher devait être entouré.`);
  const recouvre = g.carte.left < g.halo.right && g.carte.right > g.halo.left && g.carte.top < g.halo.bottom && g.carte.bottom > g.halo.top;
  p.verifier(!recouvre, `${quoi} : la carte ne devait pas recouvrir ce qu’elle montre : carte ${JSON.stringify(g.carte)}, halo ${JSON.stringify(g.halo)}.`);
  p.verifier(g.cote && g.bec, `${quoi} : la carte devait pointer ce qu’elle montre d’un bec.`);
  // Le bec, large de 20 px une fois tourné, part du bord de la carte et s'arrête à moins de 22 px du halo : court et droit.
  const cx = (g.bec.left + g.bec.right) / 2;
  const cy = (g.bec.top + g.bec.bottom) / 2;
  const ecart = { droite: g.carte.left - g.halo.right, gauche: g.halo.left - g.carte.right, bas: g.carte.top - g.halo.bottom, haut: g.halo.top - g.carte.bottom }[g.cote];
  p.verifier(ecart >= 0 && ecart <= 22, `${quoi} : la carte devait se poser tout contre sa cible, à ${g.cote} : ${Math.round(ecart)} px.`);
  const enFace = g.cote === 'droite' || g.cote === 'gauche' ? cy >= g.halo.top && cy <= g.halo.bottom : cx >= g.halo.left && cx <= g.halo.right;
  p.verifier(enFace, `${quoi} : le bec devait faire face à ce qu’il montre.`);
  return g;
};

const jouerLeGuide = async (p, mots) => {
  const { onglet } = p;
  const accueil = onglet.getByRole('dialog', { name: mots.accueil });
  await accueil.waitFor({ state: 'visible' });
  await p.attendre(3400);
  await p.capture('0-accueil');
  await accueil.getByRole('button', { name: mots.commencer }).click();
  const c = carte(onglet);

  await p.voir(mots.etapes[0], c);
  await bienPosee(p, 'Étape 1');
  await p.capture('1-nom');
  await onglet.getByRole('textbox', { name: mots.champNom }).fill(mots.nom);
  await onglet.keyboard.press('Enter');

  await p.voir(mots.etapes[1], c);
  await bienPosee(p, 'Étape 2, le bouton');
  await p.capture('2a-premiere-etape');
  await onglet.locator('[data-recit]').getByRole('button', { name: mots.raconter }).click();
  await p.voir(mots.choisissez, c);
  await bienPosee(p, 'Étape 2, le geste');
  await p.capture('2b-geste');
  await onglet.getByRole('list', { name: mots.menu }).getByRole('button', { name: mots.faire }).click();
  await p.voir(mots.ecrivez, c);
  await bienPosee(p, 'Étape 2, la saisie');
  const etape = onglet.locator('[data-recit] li[data-etape]').first();
  await etape.getByRole('combobox').first().fill(mots.qui);
  // Tant qu'on écrit, le guide attend : il ne passe à la suite qu'une fois la phrase finie.
  await etape.getByRole('textbox', { name: mots.faitQuoi }).pressSequentially(mots.quoi, { delay: 25 });
  await p.voir(mots.etapes[1], c);
  await p.capture('2c-saisie');
  await onglet.keyboard.press('Enter');

  await p.voir(mots.etapes[2], c);
  await bienPosee(p, 'Étape 3');
  await p.capture('3-schema');
  await (await p.lireLeSymbole(mots.symbole)).waitFor();

  await p.voir(mots.etapes[3], c);
  await bienPosee(p, 'Étape 4, le bouton');
  await p.capture('4a-ensuite');
  await onglet.locator('[data-guide="ensuite"]').last().click();
  await bienPosee(p, 'Étape 4, le geste');
  await p.capture('4b-geste');
  await onglet.locator('[data-recit] [data-geste="separer"]').click();
  await bienPosee(p, 'Étape 4, la saisie');
  await onglet.keyboard.type(mots.question, { delay: 20 });
  await p.capture('4c-question');
  await onglet.keyboard.press('Enter');

  await p.voir(mots.etapes[4], c);
  await bienPosee(p, 'Étape 5, le bouton');
  await p.capture('5a-derouler');
  await onglet.getByRole('button', { name: mots.derouler }).click();
  await bienPosee(p, 'Étape 5, le pas');
  await p.capture('5b-pas');
  await p.zoneDuDeroulement().getByRole('list').getByRole('button').first().click();

  await p.voir(mots.etapes[5], c);
  await bienPosee(p, 'Étape 6');
  await p.capture('6-garder');
  await c.getByRole('button', { name: mots.terminer }).click();
  await p.voir(mots.bravo, c);
  await p.attendre(350);
  await p.capture('7-bravo');
  await c.getByRole('button', { name: mots.fermer }).click();
  await p.attendre(200);
  p.verifier((await c.count()) === 0, 'Le guide fermé, sa carte devait disparaître.');
  return accueil;
};

const FR = {
  accueil: 'Vous racontez, le schéma se dessine',
  commencer: 'Commencer le guide',
  etapes: ['Donnez un nom au processus', 'Racontez la première étape', 'Lisez le schéma', 'Et si ça dépend ?', 'Vérifiez le processus', 'Gardez votre travail'],
  champNom: 'Nom du processus',
  nom: 'Rembourser une note de frais',
  raconter: '+ Raconter la première étape',
  choisissez: 'Choisissez « On fait quelque chose »',
  menu: 'Que se passe-t-il ensuite ?',
  faire: /^On fait quelque chose/,
  ecrivez: 'Écrivez qui, puis fait quoi',
  qui: 'Le salarié',
  faitQuoi: 'Fait quoi ?',
  quoi: 'Déposer sa note de frais',
  symbole: /Déposer sa note de frais/,
  question: 'Montant justifié ?',
  derouler: 'Vérifier pas à pas',
  terminer: 'Terminer le guide',
  bravo: 'Bravo, votre premier processus est raconté',
  fermer: 'Fermer le guide',
};

export const parcours = [
  {
    id: 'P77',
    titre: 'Le guide, à la première visite : six gestes, la carte posée contre ce qu’elle montre, chaque étape acquise par le geste',
    guide: true,
    jouer: async (p) => {
      const { onglet } = p;
      const avant = await onglet.getByRole('combobox', { name: 'Processus', exact: true }).innerText();
      const accueil = await jouerLeGuide(p, FR);
      // Le guide a travaillé sur un processus d'essai : celui qui était ouvert n'a pas bougé, et reste dans la liste.
      await p.choisirProcessus(avant.trim());
      await p.voir('Accueillir un nouveau collaborateur');
      // Vu une fois, il ne s'impose plus ; son bouton le rouvre.
      await onglet.reload();
      await p.attendre(500);
      p.verifier((await accueil.count()) === 0, 'À la deuxième visite, le guide ne devait plus s’ouvrir seul.');
      await dansLeMenu(onglet, 'Guide');
      await accueil.waitFor({ state: 'visible' });
      await onglet.keyboard.press('Escape');
      await p.attendre(200);
      p.verifier((await accueil.count()) === 0, 'Échap devait refermer l’accueil du guide.');
    },
  },
  {
    id: 'P78',
    titre: 'Le guide se refuse, se quitte et se reprend : « Plus tard », un autre processus ouvert, la page rechargée, une étape passée',
    guide: true,
    jouer: async (p) => {
      const { onglet } = p;
      const accueil = onglet.getByRole('dialog', { name: FR.accueil });
      // Montré, c'est vu : la page rechargée sans y répondre, il ne revient pas.
      await accueil.waitFor({ state: 'visible' });
      await onglet.reload();
      await p.attendre(500);
      p.verifier((await accueil.count()) === 0, 'Montré une fois, le guide ne devait plus s’ouvrir seul.');
      await dansLeMenu(onglet, 'Guide');
      await accueil.getByRole('button', { name: 'Plus tard' }).click();
      await p.attendre(200);
      p.verifier((await carte(onglet).count()) === 0, '« Plus tard » ne devait rien lancer.');
      await onglet.reload();
      await p.attendre(500);
      p.verifier((await accueil.count()) === 0, 'Refusé une fois, le guide ne devait plus s’ouvrir seul.');

      await dansLeMenu(onglet, 'Guide');
      await accueil.getByRole('button', { name: FR.commencer }).click();
      const c = carte(onglet);
      await p.voir(FR.etapes[0], c);
      await onglet.getByRole('textbox', { name: FR.champNom }).fill('Essai du guide');
      await onglet.keyboard.press('Enter');
      await p.voir(FR.etapes[1], c);

      // Ailleurs, le guide ne montre rien du processus ouvert : il propose de revenir au sien.
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      await p.voir('Le guide suit votre processus d’essai, « Essai du guide ».', c);
      p.verifier((await onglet.locator('.guide-halo').count()) === 0, 'Sur un autre processus, rien ne devait être entouré.');
      await p.capture('ailleurs');
      await c.getByRole('button', { name: 'Y revenir' }).click();
      await p.voir(FR.etapes[1], c);

      // La page rechargée, le guide commencé attend dans le menu ; on l'y reprend où l'on en était.
      await onglet.reload();
      await p.attendre(600);
      p.verifier((await carte(onglet).count()) === 0 && (await accueil.count()) === 0, 'Un guide laissé en route ne devait pas revenir de lui-même.');
      await p.capture('en-attente');
      await dansLeMenu(onglet, 'Guide');
      await accueil.getByRole('button', { name: 'Reprendre où j’en étais' }).click();
      await p.voir(FR.etapes[1], carte(onglet));
      await carte(onglet).getByRole('button', { name: 'Passer cette étape' }).click();
      await p.voir(FR.etapes[2], carte(onglet));
      // Sans étape racontée, le guide montre le schéma entier.
      await p.voir('Cliquez un de ses symboles', carte(onglet));

      // Le bouton de l'en-tête propose de reprendre ou de recommencer ; quitter referme tout.
      await dansLeMenu(onglet, 'Guide');
      await p.voir('Reprendre où j’en étais', accueil);
      await accueil.getByRole('button', { name: 'Reprendre où j’en étais' }).click();
      await carte(onglet).getByRole('button', { name: 'Quitter le guide' }).click();
      await p.attendre(200);
      p.verifier((await carte(onglet).count()) === 0, '« Quitter le guide » devait retirer la carte.');
    },
  },
  {
    id: 'P79',
    titre: 'Le guide en anglais, la nuit, le récit à droite : la carte se pose de l’autre côté',
    guide: true,
    langue: 'en-GB',
    theme: 'dark',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.getByRole('dialog').getByRole('button', { name: 'Later' }).click();
      await dansLeMenu(onglet, 'Move the story to the right');
      await dansLeMenu(onglet, 'Guide');
      await onglet.getByRole('dialog').getByRole('button', { name: 'Start the guide' }).click();
      const g = await bienPosee(p, 'Step 1');
      p.verifier(g.cote === 'gauche', `Le récit à droite, la carte devait se poser à gauche du nom : ${g.cote}.`);
      await p.capture('1-nuit');
      await onglet.getByRole('textbox', { name: 'Process name' }).fill('Refund an expense claim');
      await onglet.keyboard.press('Enter');
      await p.voir('Tell the first step', carte(onglet));
      await bienPosee(p, 'Step 2');
      await p.capture('2-nuit');
    },
  },
  {
    id: 'P80',
    titre: 'Le guide sur un écran étroit : la carte se cale en bas, sans bec, et ne cache pas ce qu’elle montre',
    guide: true,
    ecran: { width: 390, height: 780 },
    jouer: async (p) => {
      const { onglet } = p;
      const accueil = onglet.getByRole('dialog', { name: FR.accueil });
      await p.attendre(3200);
      await p.capture('0-accueil');
      const boite = await accueil.boundingBox();
      p.verifier(boite.x >= 0 && boite.x + boite.width <= 390, `L’accueil devait tenir dans 390 px : ${JSON.stringify(boite)}.`);
      await accueil.getByRole('button', { name: FR.commencer }).click();
      await p.voir(FR.etapes[0], carte(onglet));
      await p.attendre(700);
      const g = await onglet.evaluate(() => {
        const r = (s) => document.querySelector(s)?.getBoundingClientRect().toJSON() ?? null;
        return { carte: r('.guide-carte'), halo: r('.guide-halo'), bec: document.querySelector('.guide-bec') !== null };
      });
      p.verifier(!g.bec, 'Sur un écran étroit, la carte n’a pas de bec.');
      p.verifier(g.carte.left >= 0 && g.carte.right <= 390 && g.carte.bottom <= 780, `La carte devait tenir dans l’écran : ${JSON.stringify(g.carte)}.`);
      p.verifier(g.halo && (g.halo.bottom <= g.carte.top || g.halo.top >= g.carte.bottom), 'La carte ne devait pas cacher le nom à écrire.');
      await p.capture('1-nom');
    },
  },
  {
    id: 'P82',
    titre: 'Le guide sur un petit portable (1280 × 720) : la carte trouve sa place à chaque étape',
    guide: true,
    ecran: { width: 1280, height: 720 },
    jouer: (p) => jouerLeGuide(p, FR),
  },
  {
    id: 'P81',
    titre: 'L’en-tête tient sur une ligne dès 1280 px, guide compris ; les boutons sans mot gardent leur nom',
    ecran: { width: 1280, height: 800 },
    jouer: async (p) => {
      const { onglet } = p;
      // Le pire cas : un nom long, et un processus modifié depuis son enregistrement, que l'en-tête signale.
      const nom = onglet.getByRole('textbox', { name: 'Nom du processus' });
      await nom.fill('Accueillir et accompagner un nouveau collaborateur pendant ses trois premiers mois');
      await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
      await nom.fill('Accueillir et accompagner un nouveau collaborateur pendant ses trois premiers mois ici');
      await p.voir('Modifié', onglet.locator('header'));
      for (const largeur of [1280, 1365, 1366, 1440, 1499, 1500, 1536, 1600, 1680, 1759, 1760, 1840, 1920, 1999, 2000, 2199, 2200, 2560]) {
        await onglet.setViewportSize({ width: largeur, height: 800 });
        await p.attendre(200);
        const hauteur = await onglet.locator('header').evaluate((e) => e.getBoundingClientRect().height);
        p.verifier(hauteur < 64, `À ${largeur} px, l’en-tête devait tenir sur une ligne : ${Math.round(hauteur)} px de haut.`);
        const marge = await onglet.locator('header').evaluate((e) => [...e.children].at(-1).getBoundingClientRect().left - [...e.children].at(-2).getBoundingClientRect().right);
        p.verifier(marge >= 16, `À ${largeur} px, il devait rester de la place dans l’en-tête, pour une police un peu plus large : ${Math.round(marge)} px.`);
        for (const nom of ['Nouveau', 'Enregistrer', 'Donner un avis']) {
          p.verifier(await onglet.getByRole('button', { name: nom, exact: true }).isVisible(), `À ${largeur} px, le bouton « ${nom} » devait rester dans l’en-tête, sous ce nom.`);
        }
        await onglet.screenshot({ path: (await p.capture(`entete-${largeur}`)), clip: { x: 0, y: 0, width: largeur, height: 120 } });
      }
    },
  },
];
