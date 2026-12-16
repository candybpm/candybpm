/** PR #14, #15 (et #17) : la liste des processus, la barre du schéma, la page qui ne défile pas, la suppression confirmée. */

const liste = (p) => p.onglet.getByRole('combobox', { name: /^(Processus|Process)$/, exact: true });

/** Les mesures du défilement : la page, le récit, la zone du schéma. */
const mesures = (p) =>
  p.onglet.evaluate(() => {
    const recit = document.getElementById('le-recit');
    const schema = document.querySelector('#le-schema .overflow-auto');
    return {
      hauteurDuDocument: document.documentElement.scrollHeight,
      hauteurDeLaFenetre: innerHeight,
      pageDefilee: scrollY,
      recit: recit?.scrollTop ?? -1,
      schema: schema?.scrollTop ?? -1,
    };
  });

/** Fait tourner la molette au centre d'un élément. */
const molette = async (p, element, dy = 300) => {
  const r = await element.boundingBox();
  await p.onglet.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.onglet.mouse.wheel(0, dy);
  await p.attendre(250);
};

/** Ouvre la confirmation de suppression du processus ouvert ; rend la boîte de dialogue. */
const demanderLaSuppression = async (p, nom = /^(Supprimer|Delete)$/) => {
  await p.onglet.locator('header').getByRole('button', { name: nom }).click();
  const boite = p.onglet.getByRole('dialog');
  await boite.waitFor({ state: 'visible', timeout: 3000 });
  return boite;
};

export const parcours = [
  {
    id: 'P10a',
    titre: 'Liste « Processus » : vers le bas, groupée par service, à la souris puis au clavier (↓, Entrée, Échap)',
    jouer: async (p) => {
      const { onglet } = p;
      // À la souris.
      await liste(p).click();
      const boite = onglet.getByRole('listbox', { name: 'Processus' });
      await boite.waitFor({ state: 'visible', timeout: 3000 });
      const bouton = await liste(p).boundingBox();
      const deroule = await boite.boundingBox();
      p.verifier(deroule.y >= bouton.y + bouton.height - 1, `La liste devait s’ouvrir sous le bouton (bouton en bas à ${Math.round(bouton.y + bouton.height)} px, liste en haut à ${Math.round(deroule.y)} px).`);
      const groupes = await boite.getByRole('group').evaluateAll((g) => g.map((x) => x.getAttribute('aria-label')));
      p.verifier(JSON.stringify(groupes) === JSON.stringify(['Achats', 'Comptabilité', 'Ressources humaines']), `La liste devait être groupée par service : Achats, Comptabilité, Ressources humaines ; elle montre ${groupes.join(', ')}.`);
      const compta = await boite.getByRole('group', { name: 'Comptabilité' }).getByRole('option').allInnerTexts();
      p.verifier(compta.some((t) => t.includes('Payer un fournisseur')) && compta.some((t) => t.includes('Clôturer le mois')), `Le groupe Comptabilité devait contenir « Payer un fournisseur » et « Clôturer le mois » ; il contient ${compta.join(', ')}.`);
      await p.capture('liste-ouverte');
      await boite.getByRole('option', { name: 'Payer un fournisseur' }).click();
      await p.voir('Payer un fournisseur', liste(p));
      p.verifier((await liste(p).getAttribute('aria-expanded')) === 'false', 'Un processus choisi, la liste devait se refermer.');

      // Au clavier : ↓ ouvre, ↓ descend, Entrée choisit. La souris s'écarte d'abord : survolée, une option devient l'option active.
      await onglet.mouse.move(1500, 950);
      await liste(p).focus();
      await onglet.keyboard.press('ArrowDown');
      await p.attendre(100);
      p.verifier((await liste(p).getAttribute('aria-expanded')) === 'true', '↓ sur le bouton « Processus » devait ouvrir la liste.');
      const actif = async () => onglet.evaluate((id) => document.getElementById(id)?.innerText.trim(), await liste(p).getAttribute('aria-activedescendant'));
      p.verifier((await actif()) === 'Payer un fournisseur', `La liste ouverte au clavier devait se placer sur le processus ouvert ; elle est sur « ${await actif()} ».`);
      await onglet.keyboard.press('ArrowDown');
      await p.attendre(100);
      const suivant = await actif();
      await onglet.keyboard.press('Enter');
      await p.attendre(200);
      await p.voir(suivant, liste(p));
      p.verifier((await liste(p).getAttribute('aria-expanded')) === 'false', 'Entrée devait choisir et refermer la liste.');

      // Échap referme sans rien choisir.
      await onglet.keyboard.press('ArrowDown');
      await onglet.keyboard.press('ArrowDown');
      await onglet.keyboard.press('Escape');
      p.verifier((await liste(p).getAttribute('aria-expanded')) === 'false', 'Échap devait refermer la liste.');
      await p.voir(suivant, liste(p));
    },
  },
  {
    id: 'P10b',
    titre: 'Barre du schéma : replier le récit, plein écran (schéma, légende, pas à pas), fond plein au-dessus des acteurs',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      const replier = onglet.getByRole('button', { name: 'Replier le récit, pour laisser toute la place au schéma' });

      // La barre flottante a un fond plein, et rien du schéma ne passe par-dessus.
      const barre = replier.locator('xpath=..');
      const fond = await barre.evaluate((e) => getComputedStyle(e).backgroundColor);
      p.verifier(!/rgba\(.*,\s*0(\.\d+)?\)$/.test(fond) && fond !== 'transparent', `La barre du schéma devait avoir un fond plein ; son fond est ${fond}.`);
      // Le schéma défilé vers le bas, ses couloirs et la colonne des acteurs passent sous la barre : on vise trois
      // points de la barre (à l'écart des coins arrondis), et c'est elle qu'on doit toucher.
      await onglet.locator('#le-schema .overflow-auto').evaluate((e) => e.scrollTo(0, 120));
      await p.attendre(150);
      const dessus = await barre.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return [[r.left + 10, r.top + 10], [r.right - 10, r.bottom - 10], [r.left + r.width / 2, r.top + r.height / 2]].every(([x, y]) => e.contains(document.elementFromPoint(x, y)));
      });
      p.verifier(dessus, 'La barre du schéma devait passer au-dessus du schéma défilé (colonne des acteurs comprise).');
      const schema = await p.schema().boundingBox();
      const place = await barre.boundingBox();
      p.verifier(place.x < schema.x + 160, 'La barre devait se tenir en haut à gauche, au-dessus de la colonne des acteurs.');
      await p.capture('barre', onglet.locator('#le-schema'));

      // Le premier bouton replie le récit, puis le rouvre.
      await replier.click();
      await p.attendre(200);
      p.verifier(!(await recit.count()), 'Le premier bouton de la barre devait replier le récit.');
      const deplier = onglet.getByRole('button', { name: 'Déplier le récit' });
      p.verifier((await deplier.getAttribute('aria-pressed')) === 'true', 'Replié, le bouton devait s’appeler « Déplier le récit » et être enfoncé.');
      await deplier.click();
      await p.attendre(200);
      p.verifier(await recit.isVisible(), 'Le second clic devait rouvrir le récit.');

      // Le second met le schéma en plein écran : la légende et le pas à pas y sont.
      await onglet.getByRole('button', { name: 'Schéma en plein écran' }).click();
      await p.attendre(300);
      const plein = () => onglet.evaluate(() => document.fullscreenElement?.id ?? null);
      p.verifier((await plein()) === 'le-schema', `Le plein écran devait porter sur la zone du schéma ; il porte sur ${await plein()}.`);
      const dedans = (selecteur) => onglet.evaluate((s) => Boolean(document.fullscreenElement?.querySelector(s)), selecteur);
      p.verifier(await dedans('svg[role="group"]'), 'En plein écran, le schéma devait y être.');
      p.verifier(await dedans('[aria-label="Lire le schéma"]'), 'En plein écran, le panneau de la légende (« Lire le schéma ») devait y être.');
      p.verifier(!(await onglet.getByRole('button', { name: 'Replier le récit, pour laisser toute la place au schéma' }).count()), 'En plein écran, le bouton qui replie le récit n’a plus lieu d’être.');
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      await p.attendre(200);
      p.verifier(await dedans('[aria-label="Dérouler le processus"]'), 'En plein écran, le pas à pas devait s’y dérouler.');
      await p.capture('plein-ecran');
      // Échap est une touche du navigateur, que le pilotage sans fenêtre ne transmet pas : on sort par le bouton.
      await onglet.getByRole('button', { name: 'Quitter le plein écran (Échap)' }).click();
      await p.attendre(300);
      p.verifier((await plein()) === null, '« Quitter le plein écran » devait rendre la page.');
    },
  },
  {
    id: 'P10c',
    titre: 'La page ne défile pas : seul le panneau survolé défile, en 1600×1000, 1250×760, 1100×700, 1480×940',
    jouer: async (p) => {
      const { onglet } = p;
      // La légende ouverte : elle ne doit pas allonger la page.
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await p.attendre(200);
      for (const [largeur, hauteur] of [[1600, 1000], [1250, 760], [1100, 700], [1480, 940]]) {
        await onglet.setViewportSize({ width: largeur, height: hauteur });
        await p.attendre(250);
        const ecran = `${largeur}×${hauteur}`;
        const recit = onglet.locator('#le-recit');
        const zoneDuSchema = onglet.locator('#le-schema .overflow-auto');
        await recit.evaluate((e) => (e.scrollTop = 0));
        await zoneDuSchema.evaluate((e) => (e.scrollTop = 0));
        let m = await mesures(p);
        p.verifier(m.hauteurDuDocument <= m.hauteurDeLaFenetre, `En ${ecran}, la page devait tenir dans la fenêtre ; elle mesure ${m.hauteurDuDocument} px pour ${m.hauteurDeLaFenetre}.`);

        // Molette au-dessus du schéma : le schéma défile, ni le récit ni la page.
        await molette(p, zoneDuSchema);
        m = await mesures(p);
        p.verifier(m.schema > 0, `En ${ecran}, la molette au-dessus du schéma devait le faire défiler.`);
        p.verifier(m.recit === 0, `En ${ecran}, la molette au-dessus du schéma ne devait pas faire défiler le récit (défilé de ${m.recit} px).`);
        p.verifier(m.pageDefilee === 0, `En ${ecran}, la page ne devait pas défiler (défilée de ${m.pageDefilee} px).`);

        // Molette au-dessus du récit : le récit défile, le schéma reste où il est.
        const avant = m.schema;
        await molette(p, recit);
        m = await mesures(p);
        p.verifier(m.recit > 0, `En ${ecran}, la molette au-dessus du récit devait le faire défiler.`);
        p.verifier(m.schema === avant, `En ${ecran}, la molette au-dessus du récit ne devait pas faire défiler le schéma.`);
        p.verifier(m.pageDefilee === 0 && m.hauteurDuDocument <= m.hauteurDeLaFenetre, `En ${ecran}, la page ne devait toujours pas défiler.`);
        await p.capture(`page-${largeur}x${hauteur}`);
      }
    },
  },
  {
    id: 'P10d',
    titre: 'Supprimer : seul SUPPRIMER confirme ; Échap et « Annuler » referment sans rien supprimer',
    jouer: async (p) => {
      const { onglet } = p;
      const nom = 'Accueillir un nouveau collaborateur';
      const present = async () => {
        await liste(p).click();
        const n = await onglet.getByRole('listbox').getByRole('option', { name: nom }).count();
        await onglet.keyboard.press('Escape');
        return n === 1;
      };

      let boite = await demanderLaSuppression(p);
      await p.voir(`Supprimer « ${nom} » ?`, boite);
      await p.voir('Le processus, son récit et ses cas réels rejoués disparaissent de l’atelier.', boite);
      const confirmer = boite.getByRole('button', { name: 'Supprimer définitivement' });
      const champ = boite.getByRole('textbox', { name: 'Pour confirmer, tapez SUPPRIMER :' });
      for (const mot of ['supprimer', 'SUPPRIME', 'OUI', 'DELETE']) {
        await champ.fill(mot);
        p.verifier(await confirmer.isDisabled(), `« Supprimer définitivement » devait rester grisé après avoir tapé « ${mot} ».`);
      }
      await champ.press('Enter');
      p.verifier(await boite.isVisible(), 'Entrée avec un mot faux ne devait rien supprimer ni refermer.');
      await p.capture('confirmation', boite);

      // Échap referme sans rien supprimer.
      await onglet.keyboard.press('Escape');
      await p.attendre(150);
      p.verifier(!(await boite.count()), 'Échap devait refermer la confirmation.');
      p.verifier(await present(), 'Après Échap, le processus devait être toujours là.');

      // « Annuler » aussi.
      boite = await demanderLaSuppression(p);
      await boite.getByRole('button', { name: 'Annuler' }).click();
      await p.attendre(150);
      p.verifier(!(await boite.count()), '« Annuler » devait refermer la confirmation.');
      p.verifier(await present(), 'Après « Annuler », le processus devait être toujours là.');

      // SUPPRIMER confirme.
      boite = await demanderLaSuppression(p);
      await boite.getByRole('textbox').fill('SUPPRIMER');
      p.verifier(await confirmer.isEnabled(), '« Supprimer définitivement » devait s’activer avec SUPPRIMER.');
      await confirmer.click();
      await p.attendre(200);
      p.verifier(!(await present()), 'Confirmé par SUPPRIMER, le processus devait disparaître de la liste.');
    },
  },
  {
    id: 'P10e',
    titre: 'Supprimer en anglais : seul DELETE confirme',
    langue: 'en-GB',
    jouer: async (p) => {
      const { onglet } = p;
      const boite = await demanderLaSuppression(p, 'Delete');
      await p.voir('Delete “Welcome a new employee”?', boite);
      const confirmer = boite.getByRole('button', { name: 'Delete for good' });
      const champ = boite.getByRole('textbox', { name: 'To confirm, type DELETE:' });
      await champ.fill('SUPPRIMER');
      p.verifier(await confirmer.isDisabled(), 'En anglais, SUPPRIMER ne devait pas confirmer.');
      await champ.fill('DELETE');
      p.verifier(await confirmer.isEnabled(), 'En anglais, DELETE devait confirmer.');
      await confirmer.click();
      await p.attendre(200);
      await liste(p).click();
      p.verifier(!(await onglet.getByRole('listbox').getByRole('option', { name: 'Welcome a new employee' }).count()), 'Confirmé par DELETE, le processus devait disparaître de la liste.');
    },
  },
  {
    id: 'P10f',
    titre: 'Jusqu’à 1760 px de large, Annuler, Rétablir et Supprimer sont des icônes nommées, « Donner un avis » garde ses mots, et la barre tient sur une ligne à 1600',
    ecran: { width: 1250, height: 760 },
    jouer: async (p) => {
      const { onglet } = p;
      const barre = onglet.locator('header');
      for (const largeur of [1250, 1600]) {
        await onglet.setViewportSize({ width: largeur, height: 1000 });
        await p.attendre(200);
        for (const nom of ['Annuler', 'Rétablir', 'Supprimer']) {
          const bouton = barre.getByRole('button', { name: nom, exact: true });
          p.verifier((await bouton.count()) === 1, `Le bouton « ${nom} » devait garder son nom pour les lecteurs d’écran.`);
          const texte = (await bouton.innerText()).trim();
          p.verifier(texte === '', `En ${largeur} px, « ${nom} » devait n’être qu’une icône ; il affiche « ${texte} ».`);
        }
        const avis = (await barre.getByRole('button', { name: 'Donner un avis', exact: true }).innerText()).trim();
        p.verifier(avis === 'Donner un avis', `En ${largeur} px, « Donner un avis » devait rester écrit ; on lit « ${avis} ».`);
      }
      const hauteur = (await barre.boundingBox()).height;
      p.verifier(hauteur < 60, `En 1600 px, la barre devait tenir sur une ligne ; elle fait ${hauteur} px de haut.`);
      // Au-delà de 1760 px, les mots reviennent.
      await onglet.setViewportSize({ width: 1800, height: 1000 });
      await p.attendre(200);
      for (const nom of ['Annuler', 'Rétablir', 'Supprimer']) {
        const texte = (await barre.getByRole('button', { name: nom, exact: true }).innerText()).trim();
        p.verifier(texte === nom, `En 1800 px, le bouton devait afficher « ${nom} » ; il affiche « ${texte} ».`);
      }
    },
  },
];
