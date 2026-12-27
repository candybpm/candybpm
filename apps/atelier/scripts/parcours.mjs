/**
 * Les parcours d'usage, rejoués dans un vrai navigateur sur la page construite, ouverte comme un fichier.
 * Usage : node scripts/parcours.mjs [filtre…]   (filtre : un identifiant comme P39, ou un bout de titre)
 *
 * Chaque parcours est ce qu'on aurait demandé à une personne de cliquer pour éprouver une fonction : il part
 * d'un navigateur neuf (exemples à jour, rien de gardé), fait les gestes avec les libellés exacts de la page,
 * et vérifie ce qu'elle montre. Ce qui reste à l'œil humain (la clarté d'une phrase, la beauté d'un écran)
 * ne s'écrit pas ici : les captures du dossier de sortie servent à ce jugement.
 *
 * Les parcours vivent dans scripts/parcours/*.mjs ; chacun exporte `parcours`, une liste de
 * { id, titre, jouer: async (p) => … } ; un parcours peut fixer `ecran`, `langue`, `theme`, `mouvement` ('reduce'). Le script échoue si un seul parcours échoue, et écrit parcours.json.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const page = pathToFileURL(resolve(import.meta.dirname, '..', 'dist', 'index.html')).href;
const sortie = resolve(join(import.meta.dirname, '..', 'apercus', 'parcours'));
mkdirSync(sortie, { recursive: true });
const filtres = process.argv.slice(2);

const dossier = join(import.meta.dirname, 'parcours');
const tous = [];
for (const fichier of readdirSync(dossier).filter((f) => f.endsWith('.mjs')).sort()) {
  const module = await import(pathToFileURL(join(dossier, fichier)).href);
  for (const p of module.parcours) tous.push({ ...p, fichier });
}
const ids = tous.map((p) => p.id);
const doublon = ids.find((id, i) => ids.indexOf(id) !== i);
if (doublon) throw new Error(`Deux parcours portent l'identifiant ${doublon}.`);
const choisis = filtres.length ? tous.filter((p) => filtres.some((f) => p.id === f || p.titre.toLowerCase().includes(f.toLowerCase()))) : tous;

/** L'échec d'une vérification : il dit ce qu'on attendait, dans les mots du parcours. */
class Ecart extends Error {}

/** Les gestes et les vérifications communs, sur un onglet neuf. */
const outils = (onglet, id) => {
  const p = {
    onglet,
    /** Vérifie une condition ; sinon, le parcours s'arrête sur ce message. */
    verifier: (condition, message) => {
      if (!condition) throw new Ecart(message);
    },
    /** Attend qu'un texte soit visible quelque part (ou dans `dans`) : c'est la vérification la plus courante. */
    voir: async (texte, dans = onglet) => {
      const cible = typeof texte === 'string' ? dans.getByText(texte, { exact: false }) : dans.getByText(texte);
      try {
        await cible.first().waitFor({ state: 'visible', timeout: 4000 });
      } catch {
        throw new Ecart(`On devait voir ${texte} ; la page ne le montre pas.`);
      }
      return cible.first();
    },
    /** Vérifie qu'un texte n'est pas visible. */
    nePasVoir: async (texte, dans = onglet) => {
      const cible = typeof texte === 'string' ? dans.getByText(texte, { exact: false }) : dans.getByText(texte);
      const n = await cible.count();
      for (let i = 0; i < n; i++) if (await cible.nth(i).isVisible()) throw new Ecart(`On ne devait pas voir ${texte} ; la page le montre.`);
    },
    /** Le texte de la page, ou d'une zone. */
    texte: async (dans = onglet.locator('body')) => dans.innerText(),
    /** Ouvre un processus de la liste. */
    choisirProcessus: async (nom) => {
      await onglet.getByRole('combobox', { name: /^(Processus|Process)$/ }).click();
      await onglet.getByRole('listbox').getByRole('option', { name: nom }).first().click();
      // Le passage d'un processus à l'autre s'anime : on attend qu'il ait fini, comme le ferait une personne.
      await onglet.waitForTimeout(80);
      await onglet.waitForFunction(() => !document.documentElement.dataset.bascule);
      await onglet.waitForTimeout(200);
    },
    /** Le schéma, et un de ses symboles, par le nom que lit un lecteur d'écran. */
    schema: () => onglet.locator('svg[role="group"]').first(),
    symbole: (nom) => onglet.locator('svg[role="group"]').first().getByRole('button', { name: nom }).first(),
    /**
     * Choisit un symbole du schéma comme le ferait le clavier (le schéma est plus large que l'écran : un clic
     * de souris visé hors champ se perdrait), et rend le panneau « Ce symbole ».
     */
    lireLeSymbole: async (nom) => {
      const s = p.symbole(nom);
      await s.focus();
      await onglet.keyboard.press('Enter');
      await onglet.waitForTimeout(250);
      return onglet.getByRole('complementary', { name: /^(Lire le schéma|Read the diagram)$/ });
    },
    /** Photographie, à juger à l'œil. */
    capture: async (nom, cible = onglet) => {
      const fichier = join(sortie, `${id}-${nom}.png`);
      await cible.screenshot({ path: fichier });
      return fichier;
    },
    /** Intercepte un téléchargement déclenché par `geste`, et en rend le nom et le contenu. */
    telecharger: async (geste) => {
      const [dl] = await Promise.all([onglet.waitForEvent('download', { timeout: 5000 }), geste()]);
      const chemin = join(sortie, `${id}-${dl.suggestedFilename()}`);
      await dl.saveAs(chemin);
      const { readFileSync } = await import('node:fs');
      return { nom: dl.suggestedFilename(), chemin, contenu: readFileSync(chemin, 'utf8') };
    },
    /** Ne plus rien choisir dans le schéma : le panneau revient à la légende, et au bouton du pas à pas. */
    rienChoisir: async () => {
      await onglet.locator('svg[role="group"]').first().click({ position: { x: 5, y: 5 } });
      await onglet.waitForTimeout(200);
    },
    /** Le panneau du pas à pas, une fois lancé. */
    zoneDuDeroulement: () => onglet.locator('[aria-label="Vérifier le processus pas à pas"], [aria-label="Check the process step by step"]').first(),
    attendre: (ms) => onglet.waitForTimeout(ms),
  };
  return p;
};

/** Le guide ne s'impose qu'à la toute première visite : ici, il est dit déjà vu, pour que rien ne recouvre la page. */
const guideDejaVu = () => {
  try {
    localStorage.setItem('atelier-de-processus:guide', '{"statut":"passe","etape":0,"processusId":null}');
  } catch {
    // Sans mémoire, la page s'ouvre sur le guide : le script le dira.
  }
};
const navigateur = await chromium.launch();
const resultats = [];
for (const parcours of choisis) {
  const debut = performance.now();
  const contexte = await navigateur.newContext({
    viewport: parcours.ecran ?? { width: 1600, height: 1000 },
    locale: parcours.langue ?? 'fr-FR',
    colorScheme: parcours.theme ?? 'light',
    reducedMotion: parcours.mouvement ?? 'no-preference',
    acceptDownloads: true,
  });
  if (!parcours.guide) await contexte.addInitScript(guideDejaVu);
  contexte.setDefaultTimeout(6000);
  const onglet = await contexte.newPage();
  const erreurs = [];
  onglet.on('pageerror', (e) => erreurs.push(String(e)));
  onglet.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) erreurs.push(`requête réseau : ${r.url()}`);
  });
  let echec = null;
  try {
    await onglet.goto(page);
    await onglet.waitForTimeout(400);
    await parcours.jouer(outils(onglet, parcours.id));
    if (erreurs.length) throw new Ecart(`La page a signalé : ${erreurs.join(' ; ')}`);
  } catch (e) {
    echec = e instanceof Ecart ? e.message : `${e?.message ?? e}`.split('\n').slice(0, 6).join('\n');
    await onglet.screenshot({ path: join(sortie, `${parcours.id}-echec.png`) }).catch(() => {});
  }
  await contexte.close();
  const duree = Math.round(performance.now() - debut);
  resultats.push({ id: parcours.id, titre: parcours.titre, fichier: parcours.fichier, reussi: echec === null, echec, duree });
  console.log(`${echec === null ? '✓' : '✗'} ${parcours.id} ${parcours.titre} (${(duree / 1000).toFixed(1)} s)${echec ? `\n    ${echec.replaceAll('\n', '\n    ')}` : ''}`);
}
await navigateur.close();

writeFileSync(join(sortie, 'parcours.json'), JSON.stringify(resultats, null, 2));
const rates = resultats.filter((r) => !r.reussi);
console.log(`\n${resultats.length - rates.length} parcours sur ${resultats.length} réussis. Captures et rapport : ${sortie}`);
if (!choisis.length) console.log(`Aucun parcours ne répond à ${filtres.join(', ')}.`);
process.exit(rates.length || !choisis.length ? 1 : 0);
