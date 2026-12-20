/**
 * Allège les deux logos embarqués dans la page : de logo/candyBPM-clair.png et candyBPM-sombre.png, il tire une image
 * WebP de 48 px de haut, un peu plus de deux fois sa taille à l'écran (22 px). De l'anneau, il tire l'icône de l'onglet,
 * en PNG de 32 px, que tout navigateur sait lire. Les originaux ne changent pas.
 * Usage : node scripts/logos.mjs, une fois, et après chaque changement du logo. Le dossier logo/ n'est pas versionné.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const HAUTEUR = 48;
const dossier = resolve(import.meta.dirname, '..', '..', '..', 'logo');
const navigateur = await chromium.launch();
const onglet = await navigateur.newPage();
for (const { de, vers, hauteur, type } of [
  { de: 'candyBPM-clair.png', vers: `candyBPM-clair-${HAUTEUR}.webp`, hauteur: HAUTEUR, type: 'image/webp' },
  { de: 'candyBPM-sombre.png', vers: `candyBPM-sombre-${HAUTEUR}.webp`, hauteur: HAUTEUR, type: 'image/webp' },
  { de: 'candyBPM-anneau-64.png', vers: 'candyBPM-anneau-32.png', hauteur: 32, type: 'image/png' },
]) {
  const png = `data:image/png;base64,${readFileSync(resolve(dossier, de)).toString('base64')}`;
  const allegee = await onglet.evaluate(
    async ([source, hauteur, type]) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const toile = document.createElement('canvas');
      toile.height = hauteur;
      toile.width = Math.round((image.naturalWidth * hauteur) / image.naturalHeight);
      const dessin = toile.getContext('2d');
      dessin.imageSmoothingQuality = 'high';
      dessin.drawImage(image, 0, 0, toile.width, toile.height);
      return toile.toDataURL(type, 0.92);
    },
    [png, hauteur, type],
  );
  if (!allegee.startsWith(`data:${type}`)) throw new Error(`Ce navigateur ne sait pas écrire du ${type}`);
  const octets = Buffer.from(allegee.split(',')[1], 'base64');
  writeFileSync(resolve(dossier, vers), octets);
  console.log(`${vers} : ${octets.length} octets`);
}
await navigateur.close();
