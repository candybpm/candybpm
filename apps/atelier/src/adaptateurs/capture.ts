/**
 * Photographier la page, à la demande de la personne, pour l'avis qu'elle veut envoyer.
 *
 * La page se redessine elle-même en image : une copie de ce qu'on voit, avec ses styles, posée dans un SVG puis peinte
 * sur une toile. Aucune permission d'écran n'est demandée, rien d'autre que l'atelier ne peut y paraître, et rien ne
 * sort du navigateur. La page tient dans un seul fichier, sans police ni image venue d'ailleurs : la copie est complète.
 */

import { texteXml } from './image-svg';

/** Ce qui porte cet attribut n'est jamais dessiné : la fenêtre de l'avis elle-même. */
export const HORS_CAPTURE = 'data-hors-capture';

/** Plus fin que l'écran ne servirait à rien ; plus fin qu'une fois et demie pèserait trop dans un mail. */
const FINESSE_MAX = 1.5;

/** De combien un élément collant s'est décalé pour rester en vue : on le mesure en le décollant un instant, sans rien peindre. */
const decalageDuCollant = (el: HTMLElement): readonly [number, number] => {
  const avant = el.getBoundingClientRect();
  const { position, top, bottom } = el.style;
  Object.assign(el.style, { position: 'relative', top: 'auto', bottom: 'auto' });
  const apres = el.getBoundingClientRect();
  Object.assign(el.style, { position, top, bottom });
  return [avant.left - apres.left, avant.top - apres.top];
};

/** Ce que la copie d'un document perd : ce qu'on a saisi, ce qu'on a déroulé, ce qui colle en haut d'une zone. */
const rendreLEtat = (vrai: Element, copie: Element): void => {
  if (vrai instanceof HTMLInputElement) {
    copie.setAttribute('value', vrai.value);
    copie.toggleAttribute('checked', vrai.checked);
  } else if (vrai instanceof HTMLTextAreaElement) copie.textContent = vrai.value;
  else if (vrai instanceof HTMLOptionElement) copie.toggleAttribute('selected', vrai.selected);
  if (vrai instanceof HTMLElement && getComputedStyle(vrai).position === 'sticky') {
    const [x, y] = decalageDuCollant(vrai);
    Object.assign((copie as HTMLElement).style, { position: 'relative', top: 'auto', bottom: 'auto', translate: `${x}px ${y}px` });
  }
  if (vrai.scrollTop || vrai.scrollLeft)
    for (const enfant of copie.children) (enfant as HTMLElement).style.translate = `${-vrai.scrollLeft}px ${-vrai.scrollTop}px`;
};

const copierLaPage = (largeur: number, hauteur: number): string => {
  const vraie = document.documentElement;
  const copie = vraie.cloneNode(true) as HTMLElement;
  const copies = [...copie.querySelectorAll('*')];
  for (const [i, el] of [...vraie.querySelectorAll('*')].entries()) rendreLEtat(el, copies[i]!);
  if (vraie.scrollTop) (copie.querySelector('body') as HTMLElement).style.translate = `0 ${-vraie.scrollTop}px`;
  for (const inutile of copie.querySelectorAll(`script, link, meta, title, [${HORS_CAPTURE}]`)) inutile.remove();
  // Dans l'image, la racine est le SVG : les styles posés sur celle de la page visent la page copiée.
  for (const style of copie.querySelectorAll('style')) style.textContent = (style.textContent ?? '').replaceAll(':root', 'html');
  const fige = document.createElement('style');
  fige.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }';
  copie.querySelector('head')?.append(fige);
  Object.assign(copie.style, { display: 'block', width: `${largeur}px`, height: `${hauteur}px`, overflow: 'hidden' });
  return texteXml(copie);
};

/** La page telle qu'on la voit, peinte sur une toile. Échoue si le navigateur ne sait pas la redessiner. */
export const photographierLaPage = async (): Promise<HTMLCanvasElement> => {
  const [largeur, hauteur] = [window.innerWidth, window.innerHeight];
  const finesse = Math.min(window.devicePixelRatio || 1, FINESSE_MAX);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}"><foreignObject width="100%" height="100%">${copierLaPage(largeur, hauteur)}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const toile = document.createElement('canvas');
  toile.width = Math.round(largeur * finesse);
  toile.height = Math.round(hauteur * finesse);
  const pinceau = toile.getContext('2d');
  if (!pinceau) throw new Error('toile indisponible');
  pinceau.fillStyle = getComputedStyle(document.body).backgroundColor || '#fff';
  pinceau.fillRect(0, 0, toile.width, toile.height);
  pinceau.drawImage(image, 0, 0, toile.width, toile.height);
  return toile;
};
