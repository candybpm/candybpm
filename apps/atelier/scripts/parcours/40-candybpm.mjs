/** Le nom candyBPM et son logo : une version par ambiance, transparente ; l'anneau dans l'onglet. */
import { dansLeMenu } from '../barre.mjs';

/** La version du logo qui se voit, s'il est construit dans la page : son nom et son ambiance. */
const logoVisible = (onglet) =>
  onglet.evaluate(() => {
    const vus = [...document.querySelectorAll('h1 img')].filter((i) => i.getBoundingClientRect().width > 0);
    return vus.map((i) => ({ nom: i.alt, ambiance: i.classList.contains('logo-nuit') ? 'nuit' : 'jour', haut: Math.round(i.getBoundingClientRect().height) }));
  });

export const parcours = [
  {
    id: 'P40',
    titre: 'candyBPM : le nom dans l’onglet et le titre, le logo du jour et celui de la nuit',
    jouer: async (p) => {
      const { onglet } = p;
      p.verifier((await onglet.title()) === 'candyBPM', `L’onglet devait s’appeler « candyBPM » ; il s’appelle « ${await onglet.title()} ».`);
      const titre = onglet.getByRole('heading', { level: 1 });
      p.verifier((await titre.innerText()).trim() === '' || (await titre.innerText()).trim() === 'candyBPM', 'Le titre de la page devait être « candyBPM ».');

      const images = await onglet.locator('h1 img').count();
      if (!images) {
        // Construite sans le dossier logo/ (CI, autre poste) : le nom s'écrit en texte.
        await p.voir('candyBPM', titre);
        return;
      }
      // Le logo porte le nom pour qui ne le voit pas ; une seule version se montre à la fois.
      p.verifier((await titre.getByRole('img', { name: 'candyBPM' }).count()) === 1, 'Une seule image « candyBPM » devait être lue dans le titre.');
      let vus = await logoVisible(onglet);
      p.verifier(vus.length === 1 && vus[0].ambiance === 'jour' && vus[0].nom === 'candyBPM', `Le jour, seul le logo du jour devait se voir ; vu : ${JSON.stringify(vus)}.`);
      p.verifier(vus[0].haut >= 18 && vus[0].haut <= 28, `Le logo devait tenir dans la barre (18 à 28 px de haut) ; il en fait ${vus[0].haut}.`);
      // L'onglet porte l'anneau.
      p.verifier((await onglet.locator('link[rel="icon"]').count()) === 1, 'L’onglet devait porter l’anneau de candyBPM.');
      await p.capture('jour', onglet.locator('header'));

      // La nuit, la version où « BPM » s'éclaircit prend la place.
      await dansLeMenu(onglet, /mode nuit|nuit/i);
      await p.attendre(200);
      vus = await logoVisible(onglet);
      p.verifier(vus.length === 1 && vus[0].ambiance === 'nuit', `La nuit, seul le logo de la nuit devait se voir ; vu : ${JSON.stringify(vus)}.`);
      // Transparent : le coin du logo laisse voir le fond de la barre, pas un rectangle blanc.
      const coin = await onglet.evaluate(async () => {
        const img = [...document.querySelectorAll('h1 img')].find((i) => i.getBoundingClientRect().width > 0);
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return [...g.getImageData(1, 1, 1, 1).data];
      });
      p.verifier(coin[3] === 0, `Le coin du logo devait être transparent ; il est opaque (${coin.join(', ')}).`);
      await p.capture('nuit', onglet.locator('header'));
    },
  },
  {
    id: 'P40b',
    titre: 'candyBPM : un système réglé sur la nuit montre d’emblée le logo de la nuit',
    theme: 'dark',
    jouer: async (p) => {
      if (!(await p.onglet.locator('h1 img').count())) return;
      const vus = await logoVisible(p.onglet);
      p.verifier(vus.length === 1 && vus[0].ambiance === 'nuit', `Sur un système en sombre, seul le logo de la nuit devait se voir ; vu : ${JSON.stringify(vus)}.`);
    },
  },
];
