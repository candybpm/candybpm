/** PR #12 : Alt + ↓ et Alt + ↑ passent d'une étape du récit à l'autre, chemins compris, et la montrent dans le schéma. */

/** Où est le focus : l'étape du récit qui le contient, l'étape choisie, et le symbole choisi dans le schéma. */
const ouEstOn = (p) =>
  p.onglet.evaluate(() => {
    const etape = document.activeElement?.closest('[data-etape]');
    const choisi = document.querySelector('svg[role="group"] g[data-noeud][aria-pressed="true"]');
    const zone = choisi?.closest('.overflow-auto')?.getBoundingClientRect();
    const r = choisi?.querySelector('.halo')?.getBoundingClientRect();
    return {
      etape: etape?.getAttribute('data-etape') ?? null,
      choisie: document.querySelector('[data-recit] [data-choisi]')?.getAttribute('data-etape') ?? null,
      symbole: choisi?.getAttribute('aria-label') ?? null,
      // Le symbole choisi est amené dans la partie visible du schéma.
      visible: Boolean(r && zone && r.right > zone.left && r.left < zone.right && r.bottom > zone.top && r.top < zone.bottom),
    };
  });

export const parcours = [
  {
    id: 'P09',
    titre: 'Clavier entre les étapes du récit : Alt + ↓ / Alt + ↑, chemins compris, étape montrée dans le schéma',
    jouer: async (p) => {
      const { onglet } = p;
      // « Accueillir un nouveau collaborateur » : une activité, puis un parallèle dont les chemins ont leurs étapes.
      await onglet.getByRole('textbox', { name: 'Fait quoi ?' }).first().focus();
      let ici = await ouEstOn(p);
      p.verifier(/Créer le dossier du collaborateur/.test(ici.symbole ?? ''), `Le focus dans la première étape devait la choisir dans le schéma ; le symbole choisi est « ${ici.symbole} ».`);

      // Alt + ↓ : l'étape suivante, le parallèle « En même temps ».
      const parcourues = [ici.etape];
      const attendus = [/Passerelle parallèle/, /Préparer le plan d’intégration/, /Appel d’un processus.*Commander auprès d’un fournisseur/, /Ouvrir les accès/];
      for (const attendu of attendus) {
        await onglet.keyboard.press('Alt+ArrowDown');
        await p.attendre(120);
        ici = await ouEstOn(p);
        p.verifier(ici.etape !== null && !parcourues.includes(ici.etape), `Alt + ↓ devait mener à une nouvelle étape du récit ; le focus est resté sur ${ici.etape}.`);
        p.verifier(ici.choisie === ici.etape, `L’étape atteinte au clavier devait être choisie dans le récit (choisie : ${ici.choisie}, focus : ${ici.etape}).`);
        p.verifier(attendu.test(ici.symbole ?? ''), `Après Alt + ↓, le schéma devait montrer ${attendu} ; il montre « ${ici.symbole} ».`);
        p.verifier(ici.visible, `Le symbole « ${ici.symbole} » devait être dans la partie visible du schéma.`);
        parcourues.push(ici.etape);
      }
      await p.capture('chemin-atteint');

      // Alt + ↑ : on revient sur ses pas, étape par étape.
      for (const etape of parcourues.slice(0, -1).reverse()) {
        await onglet.keyboard.press('Alt+ArrowUp');
        await p.attendre(120);
        ici = await ouEstOn(p);
        p.verifier(ici.etape === etape, `Alt + ↑ devait revenir à l’étape ${etape} ; le focus est sur ${ici.etape}.`);
        p.verifier(ici.choisie === etape, `L’étape revenue au clavier devait être choisie (choisie : ${ici.choisie}).`);
      }
      // En haut, Alt + ↑ ne sort pas du récit.
      await onglet.keyboard.press('Alt+ArrowUp');
      await p.attendre(100);
      p.verifier((await ouEstOn(p)).etape === parcourues[0], 'Sur la première étape, Alt + ↑ devait laisser le focus où il est.');

      // Le raccourci est écrit dans le récit, sous son titre (au bas de la liste des étapes).
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      const aide = recit.getByText('pour passer d’une étape à l’autre');
      p.verifier(await aide.isVisible(), 'Le récit devait indiquer le raccourci « Alt + ↑ ↓ pour passer d’une étape à l’autre ».');
      const ligne = (await aide.evaluate((e) => e.closest('p')?.innerText ?? '')).replace(/\s+/g, ' ');
      p.verifier(/Alt \+ ↑ ?↓ pour passer d’une étape à l’autre/.test(ligne), `L’aide du raccourci devait dire « Alt + ↑ ↓ pour passer d’une étape à l’autre » ; elle dit « ${ligne} ».`);
      const titre = await recit.getByRole('heading', { name: 'Le récit, étape par étape' }).boundingBox();
      const place = await aide.boundingBox();
      p.verifier(titre && place && place.y > titre.y, 'L’aide du raccourci devait se trouver sous le titre « Le récit, étape par étape ».');
    },
  },
];
