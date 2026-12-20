import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Le logo candyBPM n'est pas versionné : il vit dans le dossier logo/ du poste du propriétaire. Présent, il entre
 * dans la page en données (une version pour le jour, une pour la nuit, et l'anneau pour l'onglet) ; absent (CI,
 * autre poste), la page affiche le nom en texte et se construit pareil.
 */
const dossierDuLogo = resolve(import.meta.dirname, '..', '..', 'logo');
const enDonnees = (nom: string): string | null => {
  const chemin = resolve(dossierDuLogo, nom);
  return existsSync(chemin) ? `data:image/${nom.endsWith('.webp') ? 'webp' : 'png'};base64,${readFileSync(chemin).toString('base64')}` : null;
};
// Allégés par scripts/logos.mjs ; à défaut, les PNG, plus lourds d'une trentaine de kilo-octets à eux deux.
const jour = enDonnees('candyBPM-clair-48.webp') ?? enDonnees('candyBPM-clair-64.png');
const nuit = enDonnees('candyBPM-sombre-48.webp') ?? enDonnees('candyBPM-sombre-64.png');
const anneau = enDonnees('candyBPM-anneau-32.png') ?? enDonnees('candyBPM-anneau-64.png');
const logo = jour && nuit ? { jour, nuit } : null;

/** La version publiée (package.json à la racine) et le jour de la construction : la page les affiche dans « À propos ». */
const version = (JSON.parse(readFileSync(resolve(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as { version: string }).version;
const construite = new Date().toISOString().slice(0, 10);

const iconeDeLOnglet = (): Plugin => ({
  name: 'icone-de-l-onglet',
  transformIndexHtml: (html) => (anneau ? html.replace('</title>', `</title>\n    <link rel="icon" type="image/png" href="${anneau}" />`) : html),
});

/** La version s'écrit aussi dans l'en-tête de la page : on la lit sans l'ouvrir, et l'export public la contrôle. */
const versionEnTete = (): Plugin => ({
  name: 'version-en-tete',
  transformIndexHtml: (html) => html.replace('</title>', `</title>\n    <meta name="candybpm-version" content="${version}" />`),
});

/**
 * La page circule seule, sans le dépôt : elle porte donc en tête la mention exigée par la licence (la ligne
 * « Required Notice: » de LICENSE.md), l'adresse de cette licence, et les mentions des composants embarqués.
 */
const racine = resolve(import.meta.dirname, '..', '..');
const mentionsEnTete = (): Plugin => ({
  name: 'mentions-en-tete',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => {
      const licence = readFileSync(resolve(racine, 'LICENSE.md'), 'utf8');
      const mention = licence.split('\n').find((l) => l.startsWith('Required Notice:'));
      const adresse = /<(https:\/\/polyformproject\.org\/licenses\/[^>]+)>/.exec(licence)?.[1];
      if (!mention || !adresse) throw new Error('LICENSE.md : mention « Required Notice: » ou adresse de la licence introuvable');
      const tiers = readFileSync(resolve(racine, 'MENTIONS-TIERCES.md'), 'utf8').replaceAll('-->', '');
      const enTete = `<!--\n${mention}\ncandyBPM — licence PolyForm Shield 1.0.0 : ${adresse}\n\n${tiers}-->\n`;
      return html.replace(/^<!doctype html>\n?/i, (d) => `${d.trimEnd()}\n${enTete}`);
    },
  },
});

/** L'adresse de contact ne sort pas en clair (voir adaptateurs/avis.ts) : un outil qui la recomposerait arrête la construction. */
const sansAdresseEnClair = (): Plugin => ({
  name: 'sans-adresse-en-clair',
  enforce: 'post',
  writeBundle: ({ dir }) => {
    if (dir && /@candybpm\.com/i.test(readFileSync(resolve(dir, 'index.html'), 'utf8'))) throw new Error('L’adresse de contact est en clair dans la page construite');
  },
});

// Un seul fichier HTML en sortie : la page s'ouvre sans serveur et ne charge rien d'ailleurs (règle 6).
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), iconeDeLOnglet(), versionEnTete(), mentionsEnTete(), sansAdresseEnClair()],
  define: { __LOGO__: JSON.stringify(logo), __VERSION__: JSON.stringify({ numero: version, construite }) },
  build: { outDir: 'dist', emptyOutDir: true },
});
