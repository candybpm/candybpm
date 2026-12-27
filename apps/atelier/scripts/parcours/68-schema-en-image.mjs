/** Le schéma en image : un .svg qui se suffit, à poser dans GitLab, et la procédure qui le montre. */

/** Ouvre le fichier comme le ferait GitLab, dans une balise img, sur une page sombre ; rend sa taille. */
const poserDansUnePage = async (p, contenu, nom) => {
  const page = await p.onglet.context().newPage();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.setContent(`<body style="margin:20px;background:#1f1e24"><img style="max-width:100%" src="data:image/svg+xml;base64,${Buffer.from(contenu).toString('base64')}"></body>`);
  const taille = await page.locator('img').evaluate(async (i) => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
  await p.capture(nom, page);
  await page.close();
  return taille;
};

const seSuffit = (p, svg) => {
  const reste = svg.match(/var\(|color-mix|class=|data-|tabindex|href=|foreignObject/);
  p.verifier(!reste, `L’image devait se suffire ; il y reste « ${reste?.[0]} ».`);
};

export const parcours = [
  {
    id: 'P68',
    titre: 'Exporter le schéma en image : il s’ouvre seul, et la procédure sort avec lui',
    jouer: async (p) => {
      const { onglet } = p;
      const menu = onglet.locator('[data-menu="processus"] > summary');
      await menu.click();
      await p.attendre(400);
      await p.capture('menu');
      const image = await p.telecharger(() => onglet.getByRole('button', { name: /^Le schéma en image/ }).click());
      p.verifier(image.nom === 'accueillir-un-nouveau-collaborateur.svg', `L’image s’appelle ${image.nom}.`);
      seSuffit(p, image.contenu);
      const [l, h] = await poserDansUnePage(p, image.contenu, 'dans-une-page');
      const ecran = await p.schema().evaluate((s) => [s.width.baseVal.value, s.height.baseVal.value]);
      p.verifier(Math.abs(l - ecran[0]) <= 1 && Math.abs(h - ecran[1]) <= 1, `L’image devait avoir la taille du schéma, ${ecran} ; elle fait ${l},${h}.`);

      const recus = [];
      onglet.on('download', (d) => recus.push(d));
      await menu.click();
      await onglet.getByRole('button', { name: /^La procédure rédigée/ }).click();
      await p.attendre(800);
      const noms = recus.map((d) => d.suggestedFilename());
      p.verifier(noms.join() === 'accueillir-un-nouveau-collaborateur.md,accueillir-un-nouveau-collaborateur.svg', `La procédure et son image devaient sortir ensemble ; on a reçu : ${noms.join(', ')}.`);
    },
  },
  {
    id: 'P68b',
    titre: 'Exporter le schéma en image, en anglais et la nuit : la même image, aux couleurs du jour',
    langue: 'en-GB',
    theme: 'dark',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.locator('[data-menu="processus"] > summary').click();
      const image = await p.telecharger(() => onglet.getByRole('button', { name: /^The diagram as a picture/ }).click());
      seSuffit(p, image.contenu);
      p.verifier(image.contenu.includes('#141823') && !image.contenu.includes('#151821'), 'L’image devait garder les couleurs du jour.');
      await poserDansUnePage(p, image.contenu, 'depuis-la-nuit');
    },
  },
];
