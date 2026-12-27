/** Descendre dans le schéma ne fait pas perdre le nom des couloirs : il suit la part visible du sien. */

/** À chaque hauteur de défilement, les noms qui sortent du cadre ou de leur couloir alors qu'on voit assez de celui-ci. */
export const nomsPerdus = (zone) =>
  zone.evaluate(async (z) => {
    const fautes = [];
    let suivis = 0;
    const cadre = z.getBoundingClientRect();
    const fond = z.scrollHeight - z.clientHeight;
    for (let i = 0; i <= 12; i++) {
      z.scrollTo({ top: (fond * i) / 12, left: i % 2 ? 300 : 0, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => r()));
      const haut = cadre.top + parseFloat(getComputedStyle(z).paddingTop);
      for (const g of z.querySelectorAll('g[data-bande]')) {
        const nom = g.getAttribute('data-bande');
        const bande = g.querySelector('rect').getBoundingClientRect();
        const dessin = z.querySelector(`[data-nom-de-bande="${CSS.escape(nom)}"]`);
        const vu = Math.min(bande.bottom, cadre.bottom) - Math.max(bande.top, haut);
        if (vu < dessin.getBoundingClientRect().height + 20) continue;
        const r = dessin.querySelector('text').getBoundingClientRect();
        const enVue = r.top >= Math.max(bande.top, cadre.top) - 1 && r.bottom <= Math.min(bande.bottom, cadre.bottom) + 1 && r.left >= cadre.left && r.right <= cadre.right;
        if (!enVue) fautes.push(`${nom} à ${Math.round(z.scrollTop)} px`);
        const decalage = (r.top + r.bottom) / 2 - (bande.top + bande.bottom) / 2;
        if (Math.abs(decalage) > 12) suivis++;
      }
    }
    return { fautes, suivis, fond };
  });

const parcoursA = (id, quoi, ecran) => ({
  id,
  titre: `Descendre dans le schéma, ${quoi} : le nom de chaque couloir reste en vue`,
  ecran,
  jouer: async (p) => {
    const zone = p.schema().locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " overflow-auto ")][1]');
    const { fautes, suivis, fond } = await nomsPerdus(zone);
    p.verifier(fond > 100, `Le schéma devait dépasser du cadre en hauteur ; il dépasse de ${fond} px.`);
    p.verifier(!fautes.length, `Le nom de ces couloirs sortait de la vue : ${fautes.join(', ')}.`);
    p.verifier(suivis > 0, 'Au moins un nom devait quitter le milieu de son couloir pour rester en vue.');
    await zone.evaluate((z) => z.scrollTo({ top: 150, left: 300, behavior: 'instant' }));
    await p.capture('en-descendant', zone);
  },
});

export const parcours = [parcoursA('P90', 'sur un écran d’ordinateur peu haut', { width: 1440, height: 560 }), parcoursA('P90b', 'sur une tablette', { width: 1024, height: 700 })];
