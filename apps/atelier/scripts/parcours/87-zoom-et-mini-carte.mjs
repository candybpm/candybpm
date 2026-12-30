/** Un grand schéma : on l'agrandit, on le réduit, on le voit en entier, et la mini-carte dit où l'on est. */
import { nomsPerdus } from './84-noms-des-couloirs-en-vue.mjs';

const zoneDe = (p) => p.onglet.locator('.feuille-du-schema');
const lireZoom = (p) => p.onglet.locator('[data-zoom]').evaluate((e) => Number(e.dataset.zoom));
const defile = (zone) => zone.evaluate((z) => ({ gauche: z.scrollLeft, haut: z.scrollTop, plusLarge: z.scrollWidth - z.clientWidth, plusHaut: z.scrollHeight - z.clientHeight }));
const bouton = (p, name) => p.onglet.getByRole('button', { name, exact: true });

/** Un geste vif vers la gauche, lâché en plein mouvement ; rend le défilement au moment du lâcher. */
const lancerLeSchema = async (p, zone) => {
  const z = await zone.boundingBox();
  const [x, y] = [z.x + z.width / 2, z.y + z.height / 2];
  await p.onglet.mouse.move(x, y);
  await p.onglet.mouse.down();
  for (let i = 1; i <= 6; i++) {
    await p.onglet.mouse.move(x - 20 * i, y);
    await p.attendre(12);
  }
  // Lu dans la page, à l'instant du lâcher : lu d'ici, l'élan aurait déjà commencé.
  await zone.evaluate((el) => el.addEventListener('pointerup', () => { el.dataset.lache = String(el.scrollLeft); }, { once: true, capture: true }));
  await p.onglet.mouse.up();
  return { x: x - 120, y, lache: Number(await zone.getAttribute('data-lache')) };
};

export const parcours = [
  {
    id: 'P93',
    titre: 'Grand schéma : agrandir, réduire, tout voir, et se déplacer par la mini-carte',
    ecran: { width: 1280, height: 720 },
    jouer: async (p) => {
      const { onglet } = p;
      const zone = zoneDe(p);
      const carte = onglet.locator('[data-mini-carte]');
      p.verifier(await carte.isVisible(), 'Le schéma dépasse du cadre : la mini-carte devait se voir.');
      await p.capture('ouverture');

      // La mini-carte mène où l'on clique, et son cadre suit.
      const b = await carte.locator('svg').boundingBox();
      await onglet.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.6);
      await p.attendre(100);
      const mene = await defile(zone);
      p.verifier(mene.gauche > 100, `Un clic à droite de la mini-carte devait y mener ; défilement : ${mene.gauche} px.`);
      const milieu = await carte.locator('[data-zone-visible]').evaluate((r) => { const q = r.getBoundingClientRect(); return (q.left + q.right) / 2; });
      p.verifier(mene.gauche >= mene.plusLarge - 1 || Math.abs(milieu - (b.x + b.width * 0.7)) < 4, 'Le cadre de la mini-carte devait venir sous le clic.');

      // Glisser déplace le schéma sans rien choisir.
      const z = await zone.boundingBox();
      const choisis = () => onglet.locator('svg[role="group"] [data-noeud][aria-pressed="true"]').count();
      await onglet.mouse.move(z.x + z.width / 2, z.y + z.height / 2);
      await onglet.mouse.down();
      await onglet.mouse.move(z.x + z.width / 2 + 120, z.y + z.height / 2, { steps: 5 });
      // La main s'arrête avant de lâcher : pas d'élan.
      await p.attendre(150);
      await onglet.mouse.up();
      const glisse = await defile(zone);
      p.verifier(Math.abs(mene.gauche - glisse.gauche - Math.min(120, mene.gauche)) < 3, `Glisser de 120 px devait déplacer d'autant ; ${mene.gauche} puis ${glisse.gauche}.`);
      p.verifier((await choisis()) === 0, 'Glisser ne devait choisir aucun symbole.');

      // Les boutons.
      await bouton(p, 'Agrandir le schéma').click();
      p.verifier((await lireZoom(p)) === 125, 'Un cran de plus devait donner 125 %.');
      await p.capture('agrandi');
      // Assez agrandi, les noms des couloirs restent en vue.
      const { fautes } = await nomsPerdus(zone);
      p.verifier(!fautes.length, `Agrandi, le nom de ces couloirs sortait de la vue : ${fautes.join(', ')}.`);
      await onglet.getByRole('button', { name: /revenir à 100/ }).click();
      p.verifier((await lireZoom(p)) === 100, 'Le pourcentage devait ramener à 100 %.');
      await bouton(p, 'Montrer tout le schéma').click();
      await p.attendre(100);
      const entier = await defile(zone);
      p.verifier(entier.plusLarge <= 0 && entier.plusHaut <= 0, `Tout le schéma devait tenir ; il dépasse de ${entier.plusLarge} × ${entier.plusHaut} px.`);
      p.verifier(!(await carte.count()), 'Tout est visible : la mini-carte ne devait plus être là.');
      await p.capture('tout-voir');

      // Un symbole se choisit toujours d'un clic, réduit comme agrandi.
      await onglet.locator('svg[role="group"] [data-noeud]').nth(1).click();
      p.verifier((await choisis()) === 1, 'Réduit, un clic sur un symbole devait le choisir.');
    },
  },
  {
    id: 'P94',
    titre: 'Grand schéma : Ctrl et la molette agrandissent sous le pointeur ; au clavier, rien ne reste sous la mini-carte',
    ecran: { width: 1280, height: 720 },
    theme: 'dark',
    jouer: async (p) => {
      const { onglet } = p;
      const zone = zoneDe(p);
      const cible = onglet.locator('svg[role="group"] [data-noeud]').nth(2);
      const centre = async () => { const r = await cible.locator('.halo').boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      const [x, y] = await centre();
      await onglet.mouse.move(x, y);
      await onglet.keyboard.down('Control');
      for (let i = 0; i < 3; i++) await onglet.mouse.wheel(0, -40);
      await onglet.keyboard.up('Control');
      await p.attendre(150);
      p.verifier((await lireZoom(p)) > 120, 'Ctrl et la molette devaient agrandir.');
      const [x2, y2] = await centre();
      // En haut et à gauche, le schéma ne peut pas défiler au-delà de son bord.
      const ici = await defile(zone);
      p.verifier((ici.gauche === 0 || Math.abs(x2 - x) < 4) && (ici.haut === 0 || Math.abs(y2 - y) < 4), `Le symbole sous le pointeur devait y rester ; il va de ${x},${y} à ${x2},${y2}.`);
      const avant = await lireZoom(p);
      await onglet.mouse.wheel(0, 60);
      await p.attendre(100);
      p.verifier((await lireZoom(p)) === avant, 'La molette seule fait défiler, sans changer la taille.');
      await p.capture('agrandi-nuit');

      const caches = await zone.evaluate(async (z) => {
        const fautes = [];
        for (const n of z.querySelectorAll('svg[role="group"] [data-noeud]')) {
          n.focus();
          await new Promise((r) => requestAnimationFrame(() => r()));
          const c = document.querySelector('[data-mini-carte]')?.getBoundingClientRect();
          const h = n.querySelector('.halo').getBoundingClientRect();
          if (c && h.left < c.right && h.right > c.left && h.top < c.bottom && h.bottom > c.top) fautes.push(n.getAttribute('aria-label').slice(0, 40));
        }
        return fautes;
      });
      p.verifier(!caches.length, `Au clavier, la mini-carte recouvrait : ${caches.join(' ; ')}.`);
    },
  },
  {
    id: 'P95',
    titre: 'Grand schéma : lâché en plein geste, il continue sur son élan, ralentit et s’arrête ; un appui le retient',
    ecran: { width: 1280, height: 720 },
    jouer: async (p) => {
      const { onglet } = p;
      const zone = zoneDe(p);
      // Agrandi, il a la place de glisser.
      await bouton(p, 'Agrandir le schéma').click();
      await bouton(p, 'Agrandir le schéma').click();
      await zone.evaluate((z) => { z.scrollLeft = 0; });
      const { lache } = await lancerLeSchema(p, zone);
      await p.attendre(2500);
      const fin = await defile(zone);
      p.verifier(fin.gauche > lache + 30, `Lâché en plein geste, le schéma devait continuer ; ${lache} puis ${fin.gauche} px.`);
      await p.attendre(200);
      p.verifier((await defile(zone)).gauche === fin.gauche, 'Le schéma devait finir par s’arrêter.');

      // Appuyer pendant l'élan l'arrête, sans rien choisir.
      await zone.evaluate((z) => { z.scrollLeft = 0; });
      await lancerLeSchema(p, zone);
      await onglet.mouse.down();
      const retenu = (await defile(zone)).gauche;
      await p.attendre(300);
      p.verifier((await defile(zone)).gauche === retenu, 'Un appui devait arrêter le schéma sur place.');
      await onglet.mouse.up();
      p.verifier((await onglet.locator('svg[role="group"] [data-noeud][aria-pressed="true"]').count()) === 0, 'Retenir le schéma ne devait choisir aucun symbole.');
    },
  },
  {
    id: 'P96',
    titre: 'Moins de mouvement demandé par le système : le schéma s’arrête où on le lâche',
    ecran: { width: 1280, height: 720 },
    mouvement: 'reduce',
    jouer: async (p) => {
      const zone = zoneDe(p);
      await zone.evaluate((z) => { z.scrollLeft = 0; });
      const { lache } = await lancerLeSchema(p, zone);
      await p.attendre(400);
      p.verifier(lache > 0 && (await defile(zone)).gauche === lache, 'Sans mouvement, le schéma devait rester où on le lâche.');
    },
  },
];
