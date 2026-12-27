/**
 * Audit d'accessibilité de la page construite, ouverte comme un fichier, sans serveur ni réseau.
 * Usage : node scripts/audit-rgaa.mjs [dossier de sortie]
 *
 * Deux sortes de contrôles, rapportés critère RGAA 4.1 par critère :
 * - axe-core, dans un vrai navigateur (contrastes compris), sur chaque état de l'écran, en thème clair et
 *   sombre, en français et en anglais ;
 * - ce qu'axe ne voit pas : le parcours au clavier (tout atteindre, voir où l'on est, ne jamais rester coincé),
 *   la page à 320 px de large, la langue et le titre de la page, l'espacement du texte, les mouvements réduits.
 *
 * Le résultat s'écrit dans audit.json ; le script échoue s'il reste une violation ou un contrôle en défaut.
 */
import { dansCeProcessus, dansLeMenu } from './barre.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const page = pathToFileURL(resolve(import.meta.dirname, '..', 'dist', 'index.html')).href;
const sortie = resolve(process.argv[2] ?? join(import.meta.dirname, '..', 'apercus'));
mkdirSync(sortie, { recursive: true });
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const BPMN_D_UN_AUTRE_OUTIL = resolve(import.meta.dirname, '..', '..', '..', 'tests', 'appui', 'bpmn', 'autre-outil.bpmn');

/** Les règles d'axe qui correspondent aux critères RGAA 4.1 (WCAG 2.1 niveaux A et AA). */
const ETIQUETTES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Le guide ne s'impose qu'à la toute première visite : ici, il est dit déjà vu, pour que rien ne recouvre la page. */
const guideDejaVu = () => {
  try {
    localStorage.setItem('atelier-de-processus:guide', '{"statut":"passe","etape":0,"processusId":null}');
  } catch {
    // Sans mémoire, la page s'ouvre sur le guide : le script le dira.
  }
};
const navigateur = await chromium.launch();
const violations = [];
const defauts = [];
const etats = [];

// Les en-têtes collants (titre et acteurs du récit) se posent dans le flux le temps d'axe : sinon, tout champ
// qui défile dessous passe pour une cible « en partie masquée » (2.5.8). Ce recouvrement passager relève du focus
// non masqué (2.4.11), que la passe clavier vérifie, elle, sur la page telle qu'elle est.
const auditer = async (onglet, etat) => {
  await onglet.addScriptTag({ path: AXE });
  const resultat = await onglet.evaluate(async (etiquettes) => {
    const collants = [...document.querySelectorAll('.entete-collante')];
    for (const e of collants) e.style.position = 'relative';
    try {
      // eslint-disable-next-line no-undef
      return (await axe.run(document, { runOnly: { type: 'tag', values: etiquettes }, resultTypes: ['violations'] })).violations.map((v) => ({
        regle: v.id,
        impact: v.impact,
        aide: v.help,
        cibles: v.nodes.slice(0, 4).map((n) => n.target.join(' ')),
        details: v.nodes.slice(0, 4).map((n) => ({ html: n.html.slice(0, 600), resume: n.failureSummary, voisins: [...n.any, ...n.all, ...n.none].flatMap((c) => c.relatedNodes.map((r) => r.html.slice(0, 200))).slice(0, 4) })),
        nombre: v.nodes.length,
      }));
    } finally {
      for (const e of collants) e.style.position = '';
    }
  }, ETIQUETTES);
  etats.push(etat);
  for (const v of resultat) violations.push({ etat, ...v });
};

for (const [theme, langue] of [['light', 'fr-FR'], ['dark', 'en-GB']]) {
  const fr = langue.startsWith('fr');
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme, locale: langue });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  onglet.on('pageerror', (e) => defauts.push(`${theme} : erreur de page ${e}`));
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  const nom = (texteFr, texteEn) => (fr ? texteFr : texteEn);
  const choisirProcessus = async (re) => {
    await onglet.getByRole('combobox', { name: /^(Processus|Process)$/ }).click();
    await onglet.getByRole('listbox').getByRole('option', { name: re }).click();
    await onglet.waitForTimeout(80);
    await onglet.waitForFunction(() => !document.documentElement.dataset.bascule);
    await onglet.waitForTimeout(300);
  };

  // 8.3, 8.4, 8.5, 8.6 : la langue et le titre de la page.
  const [lang, titre] = await onglet.evaluate(() => [document.documentElement.lang, document.title]);
  if (!lang) defauts.push(`${theme} : la page n'a pas de langue (8.3)`);
  if (!titre.trim()) defauts.push(`${theme} : la page n'a pas de titre (8.5)`);

  await auditer(onglet, `${theme} · ouverture`);

  await onglet.getByRole('combobox', { name: /^(Processus|Process)$/ }).click();
  await onglet.waitForTimeout(200);
  await auditer(onglet, `${theme} · liste des processus`);
  await onglet.keyboard.press('Escape');

  await choisirProcessus(/Commander|Order from/);
  await auditer(onglet, `${theme} · piscine et flux de message`);
  // Au clavier, comme le ferait une personne sans souris.
  await onglet.getByRole('button', { name: /^(Événement intermédiaire de message émis|Intermediate message throw event)/ }).first().focus();
  await onglet.keyboard.press('Enter');
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · lecture d'un symbole`);

  await onglet.locator('svg[role="group"]').click({ position: { x: 5, y: 5 } });
  await onglet.getByRole('button', { name: /Les symboles de ce schéma|The symbols in this diagram/ }).click();
  await onglet.getByRole('list', { name: /Les symboles de ce schéma|The symbols in this diagram/ }).getByRole('button').first().click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · légende`);

  // Une boucle à trois réponses, puis l'exemple rendu tel qu'il était.
  await choisirProcessus(/Payer un fournisseur|Pay a supplier/);
  await onglet.getByRole('button', { name: /^\+ (Une autre réponse possible|Another possible answer)$/ }).first().click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · boucle à trois réponses`);
  await onglet.getByRole('button', { name: /^(Annuler|Undo)$/ }).click();

  await choisirProcessus(/Accueillir|Welcome/);
  await onglet.getByRole('button', { name: /Vérifier pas à pas|Check step by step/ }).click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · déroulement`);
  await onglet.keyboard.press('Escape');

  await onglet.locator('[data-menu="processus"] > summary').click();
  await onglet.waitForTimeout(200);
  await auditer(onglet, `${theme} · menu Ce processus`);
  await onglet.keyboard.press('Escape');

  await onglet.locator('[data-menu="menu"] > summary').click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · menu au bout de la barre`);
  await onglet.keyboard.press('Escape');

  await onglet.locator('header summary', { hasText: /^v\d/ }).click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · à propos et version`);
  await onglet.keyboard.press('Escape');

  // Le guide : sa fenêtre d'accueil, puis la carte posée contre le nom à écrire. On quitte, et l'on revient à l'exemple.
  await dansLeMenu(onglet, 'Guide');
  await onglet.waitForTimeout(3400);
  await auditer(onglet, `${theme} · accueil du guide`);
  await onglet.getByRole('dialog').getByRole('button', { name: /^(Commencer le guide|Start the guide)$/ }).click();
  await onglet.waitForTimeout(900);
  await auditer(onglet, `${theme} · carte du guide`);
  await onglet.getByRole('button', { name: /^(Quitter le guide|Leave the guide)$/ }).click();
  await choisirProcessus(/Accueillir|Welcome/);

  // Donner un avis : la fenêtre avec sa capture, puis le mail préparé. Le lien du mail est retenu, aucune messagerie ne s'ouvre.
  await onglet.evaluate(() => document.addEventListener('click', (e) => e.target.closest?.('a[href^="mailto:"]') && e.preventDefault(), true));
  await onglet.getByRole('button', { name: /^(Donner un avis|Give feedback)$/ }).click();
  const avis = onglet.getByRole('dialog');
  await avis.getByRole('textbox').fill(nom('Une flèche traverse une étape', 'An arrow crosses a step'));
  await avis.getByRole('checkbox').check();
  await avis.locator('canvas').waitFor();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · donner un avis`);
  await avis.getByRole('button', { name: /^(Préparer le mail|Prepare the email)$/ }).click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · avis, le mail préparé`);
  await onglet.keyboard.press('Escape');

  await dansCeProcessus(onglet, /^(Supprimer|Delete)$/);
  await onglet.waitForTimeout(200);
  await auditer(onglet, `${theme} · confirmation`);
  await onglet.keyboard.press('Escape');

  // Renommer partout, une fois un nom choisi et les conséquences affichées.
  await onglet.getByRole('combobox', { name: /^(Processus|Process)$/ }).click();
  await onglet.getByRole('button', { name: /^(Renommer partout|Rename everywhere)/ }).click();
  const fenetre = onglet.getByRole('dialog');
  await fenetre.locator('select').selectOption('Manager');
  await fenetre.locator('input[list]').fill(nom('Chargé RH', 'HR officer'));
  await fenetre.getByRole('checkbox').first().check();
  await onglet.waitForTimeout(200);
  await auditer(onglet, `${theme} · renommer partout`);
  await onglet.keyboard.press('Escape');

  // L'import d'un schéma BPMN d'un autre outil, et son rapport déplié.
  await onglet.locator('input[type="file"]').setInputFiles(BPMN_D_UN_AUTRE_OUTIL);
  await onglet.locator('summary', { hasText: /points à revoir|points to review/ }).click();
  await onglet.waitForTimeout(200);
  await auditer(onglet, `${theme} · rapport d'import BPMN`);
  await onglet.getByRole('button', { name: /^(Compris|Got it)$/ }).click();

  // Écarter un conseil : la question du motif, puis la liste des conseils écartés, dépliée.
  await onglet.getByRole('button', { name: /^(Nouveau|New)$/ }).click();
  await onglet.waitForTimeout(300);
  const recit = onglet.locator('[data-recit]');
  await recit.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite|Tell the first step|\+ What next/ }).last().click();
  // La recherche avec ses mots, et ses propositions ; puis la planche de tous les symboles, une règle dépliée.
  await recit.getByRole('textbox', { name: /^(Ou dites-le avec vos mots|Or say it in your own words)$/ }).fill(nom('on attend la réponse, 8 jours au plus', 'we wait for the answer, 8 days at most'));
  await onglet.waitForTimeout(200);
  await auditer(onglet, `${theme} · chercher avec ses mots`);
  await recit.getByRole('textbox', { name: /^(Ou dites-le avec vos mots|Or say it in your own words)$/ }).fill('xylophone');
  await recit.getByRole('button', { name: /^(Voir tous les symboles|See all the symbols)$/ }).click();
  await onglet.locator('[data-planche] [data-symbole] button').first().click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · planche des symboles`);
  await onglet.keyboard.press('Escape');
  await onglet.getByRole('button', { name: /On fait quelque chose|We do something/ }).first().click();
  // « Changer en… » ouvert : les six gestes, dont celui de l'étape, grisé.
  await onglet.getByRole('button', { name: /^(Changer en…|Change into…)$/ }).first().click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · changer une étape en autre chose`);
  await onglet.keyboard.press('Escape');
  // Ce qui peut arriver à tout moment : son bloc, sous le récit, et son cadre pointillé ; puis on le retire.
  await onglet.getByRole('button', { name: /^(À tout moment, si… \?|At any time, if…\?)$/ }).click();
  await onglet.keyboard.type(nom('le client annule', 'the customer cancels'));
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · ce qui peut arriver à tout moment`);
  await onglet.getByRole('button', { name: /^(Retirer ce qui peut arriver à tout moment|Remove what can happen at any time)$/ }).click();
  await onglet.waitForTimeout(200);
  await onglet.locator('li[data-etape] textarea').first().click();
  const conseil = onglet.locator('li[data-etape] [data-conseil]').first();
  await conseil.getByRole('button', { name: /^(Écarter|Dismiss)…/ }).click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · motif d'un conseil écarté`);
  await conseil.getByRole('textbox').fill(nom('C’est le mot de notre métier', 'It is the word of our trade'));
  await onglet.keyboard.press('Enter');
  await onglet.locator('[data-conseils-ecartes] summary').click();
  await onglet.waitForTimeout(300);
  await auditer(onglet, `${theme} · conseils écartés`);

  // 8.7 : changer de langue change celle de la page.
  await dansLeMenu(onglet, fr ? /English/i : /français/i);
  await onglet.waitForTimeout(300);
  const autre = await onglet.evaluate(() => document.documentElement.lang);
  if (autre === lang) defauts.push(`${theme} : la langue de la page ne suit pas celle de l'interface (${lang} → ${autre}) (8.7)`);
  await auditer(onglet, `${theme} · autre langue`);
  void nom;
  await contexte.close();
}

// 12.8, 10.7, 12.13 : le parcours au clavier. Tout ce qui se focalise a un nom, se voit, et la tabulation avance.
{
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  const vus = [];
  let immobile = 0;
  for (let i = 0; i < 160; i++) {
    await onglet.keyboard.press('Tab');
    const f = await onglet.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      // Un bouton radio masqué se montre par sa pastille, l'étiquette qui l'entoure.
      const montre = e.matches('.sr-only') ? e.closest('label') ?? e : e;
      const s = getComputedStyle(montre);
      const contour = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
      // Un symbole du schéma montre son halo, un rectangle qui devient opaque.
      const halo = montre.querySelector?.(':scope > .halo');
      const visible = contour || (halo !== null && halo !== undefined && getComputedStyle(halo).opacity !== '0');
      const r = montre.getBoundingClientRect();
      const nom = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent?.trim() || e.getAttribute('title') || e.getAttribute('placeholder') || (e.labels?.[0]?.textContent ?? '');
      // 2.4.11 : l'élément qui prend le focus n'est pas caché tout entier sous un en-tête collant ou un panneau.
      const points = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]];
      const apparent = points.some(([x, y]) => {
        const sous = document.elementFromPoint(x, y);
        return sous !== null && (montre.contains(sous) || sous.contains(montre));
      });
      return { cle: `${e.tagName}${e.id ? '#' + e.id : ''}:${nom.slice(0, 50)}:${Math.round(r.x)},${Math.round(r.y)}`, nom: nom.trim(), visible, apparent, dedans: r.width > 0 && r.height > 0 };
    });
    if (!f) continue;
    if (vus.at(-1) === f.cle) immobile += 1;
    vus.push(f.cle);
    if (!f.nom) defauts.push(`clavier : un élément focalisable sans nom (${f.cle}) (11.1, 11.9)`);
    if (!f.visible) defauts.push(`clavier : la prise de focus ne se voit pas sur ${f.cle} (10.7)`);
    if (f.dedans && !f.apparent) defauts.push(`clavier : l'élément qui a le focus est caché sous un autre (${f.cle}) (WCAG 2.4.11)`);
    if (!f.dedans) defauts.push(`clavier : le focus va sur un élément invisible (${f.cle}) (12.8)`);
  }
  if (immobile > 3) defauts.push(`clavier : la tabulation reste bloquée (${immobile} fois sur place) (12.9)`);
  if (new Set(vus).size < 40) defauts.push(`clavier : seulement ${new Set(vus).size} éléments atteints en 160 tabulations`);
  await contexte.close();
}

// 10.11 : à 320 px de large, la page se lit sans défilement horizontal ; seul le schéma, un dessin, peut défiler.
{
  const contexte = await navigateur.newContext({ viewport: { width: 320, height: 640 }, locale: 'fr-FR' });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  const large = await onglet.evaluate(() => document.documentElement.scrollWidth);
  if (large > 320) defauts.push(`320 px : la page défile horizontalement (${large} px) (10.11)`);
  await onglet.screenshot({ path: join(sortie, 'audit-320.png'), fullPage: false });
  await auditer(onglet, 'clair · 320 px');
  await contexte.close();
}

// 10.12 : l'espacement du texte augmenté ne fait rien perdre ; la photographie se vérifie à l'œil.
{
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  await onglet.addStyleTag({
    content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }',
  });
  await onglet.waitForTimeout(300);
  await onglet.screenshot({ path: join(sortie, 'audit-espacement.png') });
  await contexte.close();
}

// 10.2 et 10.3 : sans feuilles de style, le contenu reste présent et se lit dans un ordre qui a du sens.
// La page entière est photographiée sans styles, et son texte écrit dans l'ordre du document : les deux se relisent à l'œil.
{
  const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR' });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  const avant = await onglet.evaluate(() => document.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]').length);
  await onglet.evaluate(() => {
    for (const e of document.querySelectorAll('style, link[rel="stylesheet"]')) e.remove();
    for (const e of document.querySelectorAll('[style]')) e.removeAttribute('style');
    for (const e of document.querySelectorAll('[class]')) e.removeAttribute('class');
  });
  await onglet.waitForTimeout(300);
  const apres = await onglet.evaluate(() => document.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]').length);
  if (apres !== avant) defauts.push(`sans styles : ${avant - apres} commandes disparaissent (10.2)`);
  writeFileSync(join(sortie, 'audit-sans-styles.txt'), await onglet.evaluate(() => document.body.innerText));
  await onglet.screenshot({ path: join(sortie, 'audit-sans-styles.png'), fullPage: true });
  await contexte.close();
}

// 13.8 : les mouvements réduits sont respectés : aucune animation ne dure.
{
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', reducedMotion: 'reduce' });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  await onglet.getByRole('button', { name: /Vérifier pas à pas/ }).click();
  await onglet.waitForTimeout(300);
  const animees = await onglet.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter((e) => {
        const s = getComputedStyle(e);
        const duree = (v) => Math.max(...v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000)));
        return (s.animationName !== 'none' && duree(s.animationDuration) > 10) || duree(s.transitionDuration) > 200;
      })
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').slice(0, 3).join('.')}`),
  );
  if (animees.length) defauts.push(`mouvements réduits : des éléments s'animent encore (${animees.join(', ')}) (13.8)`);
  await contexte.close();
}

await navigateur.close();
const bilan = { etats, violations, defauts };
writeFileSync(join(sortie, 'audit.json'), JSON.stringify(bilan, null, 2));
console.log(JSON.stringify({ sortie, etats: etats.length, violations: violations.length, defauts }, null, 2));
for (const v of violations) console.log(`- [${v.impact}] ${v.regle} (${v.nombre}) · ${v.etat} · ${v.aide} · ${v.cibles.join(' | ')}`);
if (violations.length || defauts.length) process.exitCode = 1;
