/** PR #3 : le premier écran. Les phrases à trous, « Et ensuite ? », la lecture d'un symbole, le refus expliqué. */

/** Le texte tel qu'on le lit : espaces insécables et retours à la ligne ramenés à une espace. */
export const lisible = (texte) => texte.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Vérifie qu'une zone contient un texte, à l'espace insécable près ; sinon dit ce qu'on lisait à la place. */
export const contient = async (p, zone, attendu, quoi = '') => {
  // innerText rend les capitales d'affichage (text-transform) ; textContent, les mots tels qu'écrits.
  const lu = lisible(await zone.innerText());
  const ecrit = lisible((await zone.textContent()) ?? '');
  p.verifier(lu.includes(lisible(attendu)) || ecrit.includes(lisible(attendu)), `${quoi ? `${quoi} : o` : 'O'}n devait lire « ${attendu} » ; on lit « ${lu.slice(0, 400)}${lu.length > 400 ? '…' : ''} ».`);
};

/** Le champ du récit qui porte ce nom accessible et cette valeur (la valeur d'un champ n'est pas un texte de la page). */
export const champ = async (p, nom, valeur) => {
  const champs = p.onglet.getByRole('textbox', { name: nom, exact: true });
  const n = await champs.count();
  for (let i = 0; i < n; i++) if ((await champs.nth(i).inputValue()) === valeur) return champs.nth(i);
  throw new Error(`Aucun champ « ${nom} » ne contient « ${valeur} ».`);
};

/** Le rectangle d'un élément, arrondi. */
export const rectangle = async (cible) => {
  const r = await cible.evaluate((e) => {
    const { left, top, right, bottom, width, height } = e.getBoundingClientRect();
    return { left, top, right, bottom, width, height };
  });
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v)]));
};

/** Attend, sans pause fixe, qu'une condition mesurée dans la page devienne vraie (un défilement doux prend du temps). */
export const finirPar = async (p, condition, message, delai = 3000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    if (await condition()) return;
    await p.attendre(80);
  }
  p.verifier(await condition(), message);
};

/** L'élément `cible` est-il entièrement visible dans la zone qui défile `zone` ? */
export const dansLaVue = async (cible, zone) => {
  const [c, z] = [await rectangle(cible), await rectangle(zone)];
  return c.left >= z.left - 1 && c.right <= z.right + 1 && c.top >= z.top - 1 && c.bottom <= z.bottom + 1;
};

export const parcours = [
  {
    id: 'P01',
    titre: 'Premier écran : phrases à trous, « Et ensuite ? », lecture d’un symbole, refus de suppression expliqué',
    jouer: async (p) => {
      const { onglet } = p;
      // Aucune erreur dans la console, dès le chargement : on écoute, puis on recharge la page.
      const console_ = [];
      onglet.on('console', (m) => m.type() === 'error' && console_.push(m.text()));
      await onglet.reload();
      await p.attendre(400);

      // Le cadre : quatre phrases à trous. Le début et la fin ouvrent et ferment désormais le fil du récit (PR #28),
      // le bénéficiaire et le service restent dans le cadre.
      const cadre = onglet.getByRole('region', { name: 'Le cadre du processus' });
      for (const phrase of ['Pour le bénéfice de', 'Sous la responsabilité de'])
        p.verifier(await cadre.getByRole('textbox', { name: phrase }).isVisible(), `Le cadre devait demander « ${phrase} ___ ».`);
      const recit = onglet.getByRole('region', { name: 'Le récit', exact: true });
      const debut = recit.getByRole('textbox', { name: 'Tout commence quand' });
      const fin = recit.getByRole('textbox', { name: 'C’est réussi quand' });
      p.verifier((await debut.isVisible()) && (await fin.isVisible()), 'Le récit devait s’ouvrir sur « Tout commence quand ___ » et se fermer sur « C’est réussi quand ___ ».');
      p.verifier((await rectangle(debut)).top < (await rectangle(fin)).top, '« Tout commence quand » devait venir avant « C’est réussi quand ».');

      // Une question se lit « <Acteur> se demande : ___ ».
      const question = await champ(p, 'Quelle question ?', 'La période d’essai est-elle concluante ?');
      const ligne = onglet.locator('li[data-etape]').filter({ has: question }).last();
      const qui = ligne.getByRole('combobox', { name: 'Qui ?' }).first();
      p.verifier((await qui.inputValue().catch(async () => qui.innerText())).includes('Manager'), 'La question devait être posée par « Manager ».');
      const seDemande = ligne.getByText('se demande :', { exact: true }).first();
      const [rQui, rDit, rQuestion] = [await rectangle(qui), await rectangle(seDemande), await rectangle(question)];
      // La question suit « se demande : », sur la même ligne ou dessous quand elle est longue.
      const ensuite = rQuestion.left > rDit.left || rQuestion.top >= rDit.bottom - 2;
      p.verifier(rQui.left < rDit.left && ensuite, `La ligne devait se lire « Manager se demande : … » ; positions (gauche, haut) : ${rQui.left},${rQui.top} ; ${rDit.left},${rDit.top} ; ${rQuestion.left},${rQuestion.top}.`);

      // « Et ensuite ? » ouvre des choix dits en clair, chacun avec le symbole qu'il produira.
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      const menu = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      await p.voir('Une question se pose', menu);
      await p.voir('Plusieurs choses avancent en même temps', menu);
      const choix = menu.getByRole('button');
      const n = await choix.count();
      p.verifier(n >= 10, `« Et ensuite ? » devait offrir une dizaine de choix ; il en offre ${n}.`);
      for (let i = 0; i < n; i++)
        p.verifier((await choix.nth(i).locator('svg').count()) === 1, `Le choix « ${lisible(await choix.nth(i).innerText())} » devait montrer le symbole qu’il produira.`);
      await p.capture('et-ensuite', menu);
      await recit.getByRole('button', { name: '− Fermer' }).click();
      p.verifier(!(await menu.count()), '« Fermer » devait refermer les choix.');

      // Un clic sur un symbole : son nom BPMN, sa forme, ce qu'il dit ici, la règle à retenir.
      const losange = p.symbole(/^Passerelle exclusive\. La question « La période d’essai/);
      await losange.scrollIntoViewIfNeeded();
      await losange.click();
      const panneau = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      for (const attendu of ['Ce symbole', 'Passerelle exclusive', 'Un losange marqué d’une croix.', 'La question « La période d’essai est-elle concluante ? » se pose.', 'À retenir', 'Un losange à croix est un aiguillage : un seul des chemins qui en sortent est suivi.'])
        await contient(p, panneau, attendu, 'Le panneau du symbole');
      // … et le récit montre l'étape correspondante.
      await finirPar(p, async () => (await ligne.getAttribute('data-choisi')) === 'true' && (await dansLaVue(ligne.locator('[data-tete]').first(), recit)), 'Choisi dans le schéma, le losange devait montrer sa question dans le récit, éclairée et à l’écran.');

      // Choisir une étape dans le récit la montre dans le schéma.
      await (await champ(p, 'Fait quoi ?', 'Ouvrir les accès')).click();
      const rectangleOuvrir = p.symbole(/« Ouvrir les accès »/);
      await finirPar(p, async () => (await rectangleOuvrir.getAttribute('aria-pressed')) === 'true', 'Choisie dans le récit, l’étape « Ouvrir les accès » devait être choisie dans le schéma.');

      // Supprimer un processus encore appelé : le refus est expliqué, et rien ne disparaît.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      await onglet.getByRole('button', { name: 'Supprimer', exact: true }).click();
      await onglet.getByRole('textbox', { name: 'Pour confirmer, tapez SUPPRIMER :' }).fill('SUPPRIMER');
      await onglet.getByRole('button', { name: 'Supprimer définitivement' }).click();
      const refus = onglet.getByRole('alert').filter({ hasText: 'Impossible de supprimer' });
      await contient(p, refus, 'Impossible de supprimer « Commander auprès d’un fournisseur » : il est encore appelé par « Accueillir un nouveau collaborateur ». Retirez d’abord ces appels.', 'Le refus');
      await refus.getByRole('button', { name: 'Compris' }).click();
      await contient(p, onglet.getByRole('combobox', { name: /^Processus$/ }), 'Commander auprès d’un fournisseur', 'Après le refus, le processus devait rester ouvert');

      p.verifier(!console_.length, `La console ne devait signaler aucune erreur ; elle dit : ${console_.join(' ; ')}`);
    },
  },
];
