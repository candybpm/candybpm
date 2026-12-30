/**
 * Embarque dans le dépôt les icônes Lucide dont l'interface se sert, lues dans le jeu Iconify
 * installé en outil de développement (@iconify-json/lucide, licence ISC). Rien n'est chargé à
 * l'exécution : la page reste un fichier autonome, sans réseau (règle 6).
 * Usage : node scripts/icones.mjs, après avoir ajouté un nom à UTILISEES.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const UTILISEES = [
  'arrow-down', 'arrow-left-right', 'arrow-up', 'arrow-up-right', 'check', 'chevron-down', 'chevron-right', 'circle-question-mark', 'compass', 'corner-down-right', 'download', 'folder-open', 'folder-sync', 'folder-tree', 'history',
  'languages', 'layout-dashboard', 'list-checks', 'maximize-2', 'message-circle', 'message-circle-heart', 'minimize-2', 'moon', 'panel-left-close', 'panel-left-open', 'panel-right-close',
  'panel-right-open', 'party-popper', 'pencil', 'pin', 'pin-off', 'play', 'plus', 'redo-2', 'replace', 'rotate-ccw', 'save', 'scan', 'sun', 'trash-2',
  'triangle-alert', 'undo-2', 'users', 'x', 'zoom-in', 'zoom-out',
];

const exiger = createRequire(import.meta.url);
const jeu = JSON.parse(readFileSync(exiger.resolve('@iconify-json/lucide/icons.json'), 'utf8'));
const paquet = JSON.parse(readFileSync(exiger.resolve('@iconify-json/lucide/package.json'), 'utf8'));
const corps = (nom) => {
  if (jeu.icons[nom]) return jeu.icons[nom].body;
  const alias = jeu.aliases?.[nom];
  if (alias) return corps(alias.parent);
  throw new Error(`Icône inconnue dans Lucide : ${nom}`);
};

const lignes = UTILISEES.map((nom) => `  '${nom}': ${JSON.stringify(corps(nom))},`);
const sortie = resolve(import.meta.dirname, '..', 'src', 'composants', 'icones-lucide.ts');
writeFileSync(
  sortie,
  `/**
 * Fichier écrit par scripts/icones.mjs, à ne pas modifier à la main.
 * Icônes Lucide, licence ${paquet.license}, lues dans le jeu Iconify @iconify-json/lucide ${paquet.version}.
 */
export const ICONES = {
${lignes.join('\n')}
} as const;

export type NomDIcone = keyof typeof ICONES;
`,
);
console.log(`${UTILISEES.length} icônes écrites dans ${sortie}`);
