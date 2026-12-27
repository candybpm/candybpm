/** D'un processus à l'autre : le récit glisse et se déroule, le schéma se dessine, l'en-tête reste en place. */
import { contient } from './01-premier-ecran.mjs';

const bascule = (onglet) => onglet.evaluate(() => document.documentElement.dataset.bascule ?? null);
const liste = (onglet) => onglet.getByRole('combobox', { name: 'Processus', exact: true });
const choisir = async (onglet, nom) => {
  await liste(onglet).click();
  await onglet.getByRole('listbox').getByRole('option', { name: nom }).click();
};
/** Les animations en cours, figées à un instant : ce que montre la capture ne dépend pas de la vitesse du poste. */
const figerA = (onglet, ms) =>
  onglet.evaluate((ms) => {
    const vues = document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith('::view-transition'));
    for (const a of vues) {
      a.pause();
      a.currentTime = ms;
    }
    return vues.map((a) => a.effect.pseudoElement);
  }, ms);
const reprendre = (onglet) => onglet.evaluate(() => document.getAnimations().forEach((a) => a.effect?.pseudoElement?.startsWith('::view-transition') && a.finish()));

export const parcours = [
  {
    id: 'P89',
    titre: 'Passer d’un processus à l’autre : récit et schéma s’animent, puis le nouveau processus est là, lu depuis son début',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.locator('#le-recit').evaluate((e) => e.scrollTo(0, 400));
      await choisir(onglet, /Payer un fournisseur/);
      await onglet.waitForFunction(() => document.getAnimations().some((a) => a.effect?.pseudoElement === '::view-transition-new(schema)'));
      const vues = await figerA(onglet, 330);
      for (const zone of ['recit', 'schema']) p.verifier(vues.includes(`::view-transition-new(${zone})`), `La zone « ${zone} » devait s’animer ; vu : ${vues.join(', ')}.`);
      p.verifier((await bascule(onglet)) === 'processus', 'Le passage devait être en cours.');
      await p.capture('en-cours');
      await reprendre(onglet);
      await onglet.waitForFunction(() => !document.documentElement.dataset.bascule);
      await contient(p, liste(onglet), 'Payer un fournisseur', 'La liste devait nommer le nouveau processus');
      p.verifier((await onglet.locator('#le-recit').evaluate((e) => e.scrollTop)) === 0, 'Le nouveau récit devait se lire depuis son début.');

      // Deux changements coup sur coup : le dernier demandé l'emporte, et rien ne reste en suspens.
      await onglet.evaluate(() => {
        const ouvrir = (nom) => {
          document.querySelector('[role=combobox][aria-haspopup=listbox]').click();
          return new Promise((r) => setTimeout(() => r([...document.querySelectorAll('[role=option]')].find((o) => o.textContent.includes(nom)).click()), 40));
        };
        return ouvrir('Commander auprès').then(() => new Promise((r) => setTimeout(r, 60))).then(() => ouvrir('Accueillir un nouveau'));
      });
      await p.attendre(1100);
      p.verifier((await bascule(onglet)) === null, 'Après deux passages rapprochés, rien ne devait rester en cours.');
      await contient(p, liste(onglet), 'Accueillir un nouveau', 'Le dernier processus demandé devait être ouvert');
    },
  },
  {
    id: 'P89b',
    titre: 'Moins de mouvement demandé par le système : le processus change d’un coup',
    mouvement: 'reduce',
    jouer: async (p) => {
      const { onglet } = p;
      await choisir(onglet, /Payer un fournisseur/);
      p.verifier((await bascule(onglet)) === null, 'Sans mouvement, aucune bascule ne devait se jouer.');
      await contient(p, liste(onglet), 'Payer un fournisseur', 'Le processus devait changer aussitôt');
    },
  },
];
