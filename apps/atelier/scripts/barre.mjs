/** Les deux menus de la barre, pour les scripts : « Ce processus » et « Menu ». */
const MENUS = { processus: '[data-menu="processus"]', menu: '[data-menu="menu"]' };

/** Ouvre un menu de la barre, s'il ne l'est pas déjà, et le rend. */
export const ouvrirLeMenu = async (onglet, lequel) => {
  const menu = onglet.locator(MENUS[lequel]);
  if ((await menu.getAttribute('open')) === null) await menu.locator('> summary').click();
  return menu;
};
/** Une entrée se lit d'un trait, son titre, ce qui y attend, puis son aide : on la cherche par son titre, sans rien qui y attende. */
export const parSonTitre = (titre) => (typeof titre === 'string' ? new RegExp(`^${titre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?!\\s*\\d)(\\s|$)`) : titre);
/** Choisit une entrée : le menu s'ouvre, on clique, il se referme. */
const choisir = (lequel) => async (onglet, titre) => (await ouvrirLeMenu(onglet, lequel)).getByRole('button', { name: parSonTitre(titre) }).click();
export const dansLeMenu = choisir('menu');
export const dansCeProcessus = choisir('processus');
