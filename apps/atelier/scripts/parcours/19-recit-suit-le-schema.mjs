/**
 * PR #24 (revu en PR #38) : le récit suit le schéma. Le bloc choisi monte en haut du récit et s'éclaire
 * (fond, filet violet, halo), le reste passe en gris sans pâlir ; Entrée passe au champ suivant.
 * Le rendu du projecteur (couleur du filet, douceur du gris) reste à juger sur les captures.
 */

/** Ce que le projecteur fait d'un bloc : éclairé (halo), éteint (désaturé), ou neutre. */
const eclairage = (bloc) =>
  bloc.evaluate((e) => {
    const s = getComputedStyle(e);
    return { eteint: s.filter.includes('saturate'), eclaire: s.boxShadow !== 'none', opacite: s.opacity };
  });

/** L'écart entre le haut d'un bloc et le haut utile du récit (sous son en-tête collant), en pixels. */
const ecartAuHaut = (bloc) =>
  bloc.evaluate((e) => {
    let defile = e.parentElement;
    while (defile && !(defile.scrollHeight > defile.clientHeight && /(auto|scroll)/.test(getComputedStyle(defile).overflowY))) defile = defile.parentElement;
    const marge = parseFloat(getComputedStyle(e).scrollMarginTop) || 0;
    const auBout = defile ? Math.abs(defile.scrollTop + defile.clientHeight - defile.scrollHeight) < 2 : false;
    return { ecart: e.getBoundingClientRect().top - (defile.getBoundingClientRect().top + marge), auBout };
  });

/** Attend que le défilement doux se pose : deux mesures identiques de suite. */
const attendreLeDefilement = async (p, bloc) => {
  let avant = null;
  for (let i = 0; i < 20; i++) {
    const { ecart } = await ecartAuHaut(bloc);
    if (avant !== null && Math.abs(ecart - avant) < 0.5) return;
    avant = ecart;
    await p.attendre(80);
  }
};

/**
 * Le nom accessible et la valeur du champ qui a le focus, après Entrée. Depuis un champ à suggestions (« Qui ? »),
 * l'atelier ne passe au suivant qu'à l'image suivante : on la laisse venir.
 */
const champActif = async (onglet) => (await onglet.waitForTimeout(80), onglet.evaluate(() => [document.activeElement?.getAttribute('aria-label') ?? '', document.activeElement?.value ?? '']));

export const parcours = [
  {
    id: 'P19',
    titre: 'Le récit suit le schéma : le bloc choisi monte et s’éclaire, Entrée passe au champ suivant',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/^Payer un fournisseur/);
      const recit = onglet.locator('[data-recit]');
      // L'étape « Émettre le virement » est la seule à porter un échec ; l'étape de secours, dedans, vient après elle.
      const virement = recit.locator('[data-etape]').filter({ has: onglet.getByRole('textbox', { name: 'Quel échec ?' }) }).first();
      const imprevu = recit.locator('[data-imprevu]').filter({ has: onglet.getByRole('textbox', { name: 'Quel échec ?' }) }).first();

      // Cliquer « Émettre le virement » dans le schéma : son bloc monte en haut du récit et s'éclaire, le reste s'éteint.
      await p.symbole(/^Activité\. Trésorier fait ce travail : « Émettre le virement »/).click();
      await attendreLeDefilement(p, virement);
      p.verifier((await virement.getAttribute('data-choisi')) !== null, 'Le bloc « Trésorier · Émettre le virement » devait être celui que le schéma a choisi.');
      const haut = await ecartAuHaut(virement);
      p.verifier(Math.abs(haut.ecart) <= 4, `Le bloc « Trésorier · Émettre le virement » devait arriver en haut du récit, sous son en-tête ; il en est à ${Math.round(haut.ecart)} px.`);
      let e = await eclairage(virement);
      p.verifier(e.eclaire && !e.eteint, 'Le bloc choisi devait s’éclairer (halo), sans être désaturé.');
      const autre = recit.locator('[data-etape]').first();
      e = await eclairage(autre);
      p.verifier(e.eteint, 'Les autres étapes devaient passer en gris (désaturées).');
      p.verifier(e.opacite === '1', `Les autres étapes devaient garder leur clarté (opacité 1, RGAA 3.2) ; opacité : ${e.opacite}.`);
      await p.capture('projecteur', onglet);

      // Une étape éteinte, survolée, reprend ses couleurs.
      await autre.hover();
      await p.attendre(300);
      p.verifier(!(await eclairage(autre)).eteint, 'Survolée, une étape éteinte devait reprendre ses couleurs.');

      // L'éclair fait monter le bloc « Si ça échoue : Virement rejeté par la banque ».
      await p.symbole(/^Erreur de bordure\. Si le travail « Émettre le virement » échoue/).click();
      await attendreLeDefilement(p, imprevu);
      await p.voir('Si ça échoue :', imprevu);
      const hautImprevu = await ecartAuHaut(imprevu);
      p.verifier(Math.abs(hautImprevu.ecart) <= 4 || hautImprevu.auBout, `Le bloc « Si ça échoue » devait monter en haut du récit ; il en est à ${Math.round(hautImprevu.ecart)} px.`);
      // L'éclair choisit l'étape qui le porte : le bloc de l'imprévu, dedans, reste en couleurs.
      p.verifier(!(await eclairage(imprevu)).eteint, 'Le bloc « Si ça échoue » ne devait pas être éteint.');
      await p.capture('eclair', onglet);

      // Le curseur dans « Virement rejeté par la banque » : seul le cadre de l'imprévu s'éclaire ; puis, dans « Émettre le virement », toute l'étape.
      const echec = imprevu.getByRole('textbox', { name: 'Quel échec ?' });
      await echec.click();
      await p.attendre(450); // les transitions du projecteur durent 260 ms
      p.verifier((await eclairage(imprevu)).eclaire, 'Le curseur dans « Virement rejeté par la banque », le cadre de l’imprévu devait s’éclairer.');
      p.verifier(!(await eclairage(virement)).eclaire, 'Le curseur dans l’imprévu, l’étape qui le porte ne devait pas s’éclairer tout entière.');
      const faitQuoi = virement.getByRole('textbox', { name: 'Fait quoi ?' }).first();
      await faitQuoi.click();
      await p.attendre(450);
      e = await eclairage(virement);
      p.verifier(e.eclaire && !e.eteint, 'Le curseur dans « Émettre le virement », toute l’étape devait s’éclairer.');
      p.verifier(!(await eclairage(imprevu)).eteint, 'L’étape éclairée, l’imprévu qu’elle porte ne devait pas s’éteindre.');

      // Entrée passe au champ suivant : de l'échec à « Trésorier », puis à « Demander au fournisseur ses coordonnées bancaires ».
      await echec.focus();
      await onglet.keyboard.press('Enter');
      let [nom, valeur] = await champActif(onglet);
      p.verifier(nom === 'Qui ?' && valeur === 'Trésorier', `Entrée, depuis « Virement rejeté par la banque », devait mener à « Trésorier » (Qui ?) ; le focus est sur « ${nom} » (${valeur}).`);
      await onglet.keyboard.press('Enter');
      [nom, valeur] = await champActif(onglet);
      p.verifier(nom === 'Fait quoi ?' && valeur === 'Demander au fournisseur ses coordonnées bancaires', `Entrée, depuis « Trésorier », devait mener à « Demander au fournisseur ses coordonnées bancaires » ; le focus est sur « ${nom} » (${valeur}).`);
      p.verifier((await echec.inputValue()) === 'Virement rejeté par la banque', 'Entrée ne devait rien changer au texte de l’échec.');

      // Depuis le nom du processus, Entrée mène au champ que Tab choisirait. Le recensement disait « Tout commence
      // quand » ; depuis que le déclencheur est sur le fil du récit (PR #28), c'est « Pour le bénéfice de »
      // (Atelier.test.tsx, « Entrée passe au champ suivant, comme Tab »).
      await onglet.getByRole('textbox', { name: 'Nom du processus', exact: true }).focus();
      await onglet.keyboard.press('Enter');
      [nom] = await champActif(onglet);
      p.verifier(nom === 'Pour le bénéfice de', `Entrée, depuis le nom du processus, devait mener à « Pour le bénéfice de », le champ suivant ; le focus est sur « ${nom} ».`);
      p.verifier((await onglet.getByRole('textbox', { name: 'Nom du processus', exact: true }).inputValue()) === 'Payer un fournisseur', 'Entrée ne devait pas couper le nom du processus.');
    },
  },
];
