/**
 * Photographie la page construite, ouverte comme un fichier, sans serveur ni réseau.
 * Usage : node scripts/apercu.mjs [dossier de sortie]
 * Le navigateur est celui que Playwright a déjà installé sur le poste.
 */
import { dansCeProcessus, dansLeMenu } from './barre.mjs';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const page = pathToFileURL(resolve(import.meta.dirname, '..', 'dist', 'index.html')).href;
const sortie = resolve(process.argv[2] ?? join(import.meta.dirname, '..', 'apercus'));
mkdirSync(sortie, { recursive: true });

/** Le guide ne s'impose qu'à la toute première visite : ici, il est dit déjà vu, pour que rien ne recouvre la page. */
const guideDejaVu = () => {
  try {
    localStorage.setItem('atelier-de-processus:guide', '{"statut":"passe","etape":0,"processusId":null}');
  } catch {
    // Sans mémoire, la page s'ouvre sur le guide : le script le dira.
  }
};
const navigateur = await chromium.launch();
const requetes = [];
const erreurs = [];
for (const [theme, langue, droite] of [['light', 'fr-FR', false], ['dark', 'en-GB', true]]) {
  const contexte = await navigateur.newContext({ viewport: { width: 1480, height: 940 }, colorScheme: theme, locale: langue, deviceScaleFactor: 2 });
  await contexte.addInitScript(guideDejaVu);
  const onglet = await contexte.newPage();
  onglet.on('request', (r) => !r.url().startsWith('file:') && !r.url().startsWith('data:') && requetes.push(r.url()));
  onglet.on('pageerror', (e) => erreurs.push(String(e)));
  onglet.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await onglet.goto(page);
  await onglet.waitForTimeout(400);
  if (droite) await dansLeMenu(onglet, 'Move the story to the right');
  await onglet.screenshot({ path: join(sortie, `${theme}-1-ouverture.png`) });
  await onglet.getByRole('button', { name: /Accueillir le collaborateur|Welcome the employee/ }).first().click();
  await onglet.waitForTimeout(400);
  await onglet.screenshot({ path: join(sortie, `${theme}-2-lecture.png`) });
  await onglet.getByRole('button', { name: /\+ (Insérer une étape juste après|Insert a step right after)/ }).click();
  await onglet.waitForTimeout(400);
  await onglet.screenshot({ path: join(sortie, `${theme}-3-ensuite.png`) });
  const issue = onglet.getByRole('group', { name: /Après « Non »|After “No”/ });
  await issue.scrollIntoViewIfNeeded();
  await onglet.locator('li', { has: issue }).first().screenshot({ path: join(sortie, `${theme}-4-issue.png`) });
  const conseil = onglet.getByText(/« faire » est trop vague|“do” is too vague|is too vague/).first();
  if (await conseil.count()) {
    await conseil.click();
    await onglet.waitForTimeout(300);
    await onglet.locator('li', { has: conseil }).last().screenshot({ path: join(sortie, `${theme}-5-conseil.png`) });
  }
  await onglet.keyboard.press('Escape');
  await onglet.locator('[data-menu="processus"] > summary').click();
  await onglet.waitForTimeout(300);
  await onglet.screenshot({ path: join(sortie, `${theme}-6-export.png`), clip: { x: 0, y: 0, width: 1100, height: 300 } });
  await onglet.keyboard.press('Escape');
  await onglet.getByLabel(/Où ce processus est réutilisé|Where this process is reused/).getByRole('button', { name: /Commander auprès d’un fournisseur|Order from a supplier/ }).click();
  await onglet.waitForTimeout(300);
  await onglet.getByRole('region', { name: /^(Le cadre du processus|The frame of the process)$/ }).screenshot({ path: join(sortie, `${theme}-7-reutilise.png`) });
  await onglet.locator('svg[role="group"]').click({ position: { x: 5, y: 5 } });
  await onglet.waitForTimeout(200);
  await onglet.getByRole('complementary').last().screenshot({ path: join(sortie, `${theme}-8a-legende-repliee.png`) });
  await onglet.getByRole('button', { name: /Les symboles de ce schéma|The symbols in this diagram/ }).click();
  await onglet.getByRole('list', { name: /Les symboles de ce schéma|The symbols in this diagram/ }).getByRole('button', { name: /^(Passerelle exclusive|Exclusive gateway)$/ }).click();
  await onglet.waitForTimeout(400);
  await onglet.screenshot({ path: join(sortie, `${theme}-8-legende.png`) });
  // La page tient dans la fenêtre : seuls les panneaux défilent, jamais la page entière.
  const [haut, fenetre] = await onglet.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
  if (haut > fenetre) erreurs.push(`${theme} : la page dépasse la fenêtre (${haut} px pour ${fenetre})`);
  const choisirProcessus = async (nom) => {
    await onglet.getByRole('combobox', { name: /^(Processus|Process)$/ }).click();
    await onglet.getByRole('listbox').getByRole('option', { name: nom }).click();
    await onglet.waitForTimeout(80);
    await onglet.waitForFunction(() => !document.documentElement.dataset.bascule);
  };
  await choisirProcessus(/Accueillir un nouveau collaborateur|Welcome a new employee/);
  await onglet.getByRole('button', { name: /Vérifier pas à pas|Check step by step/ }).click();
  const prochain = () => onglet.getByRole('complementary', { name: /Vérifier le processus pas à pas|Check the process step by step/ }).getByRole('list').getByRole('button');
  for (let i = 0; i < 3; i++) await prochain().first().click();
  await onglet.waitForTimeout(400);
  await onglet.screenshot({ path: join(sortie, `${theme}-9-deroulement.png`) });
  // La reprise : le processus de paiement refait son rapprochement tant que la facture n'est pas conforme.
  await onglet.reload();
  await onglet.waitForTimeout(300);
  await onglet.getByRole('combobox', { name: /^(Processus|Process)$/ }).click();
  await onglet.waitForTimeout(250);
  await onglet.screenshot({ path: join(sortie, `${theme}-0-liste.png`), clip: { x: 0, y: 0, width: 900, height: 420 } });
  await onglet.getByRole('listbox').getByRole('option', { name: /Payer un fournisseur|Pay a supplier/ }).click();
  await onglet.waitForTimeout(80);
  await onglet.waitForFunction(() => !document.documentElement.dataset.bascule);
  await onglet.waitForTimeout(400);
  await onglet.screenshot({ path: join(sortie, `${theme}-10-reprise.png`) });
  await onglet.getByRole('button', { name: /^(Replier le récit|Fold the story away)/ }).click();
  await onglet.waitForTimeout(300);
  await onglet.screenshot({ path: join(sortie, `${theme}-11-recit-replie.png`) });
  // La tâche de service : le logiciel comptable enregistre seul le paiement.
  const service = onglet.getByRole('button', { name: /^(Tâche de service|Service task)\./ });
  await service.scrollIntoViewIfNeeded();
  const boite = await service.boundingBox();
  if (!boite) erreurs.push(`${theme} : la tâche de service n'est pas dessinée`);
  else await onglet.screenshot({ path: join(sortie, `${theme}-13-logiciel.png`), clip: { x: boite.x - 30, y: boite.y - 40, width: boite.width + 60, height: boite.height + 80 } });
  await onglet.getByRole('button', { name: /^(Déplier le récit|Unfold the story)$/ }).click();
  await dansCeProcessus(onglet, /^(Supprimer|Delete)$/);
  await onglet.keyboard.type(langue.startsWith('fr') ? 'SUPPRIMER' : 'DELETE');
  await onglet.waitForTimeout(300);
  await onglet.screenshot({ path: join(sortie, `${theme}-12-confirmer.png`) });
  await onglet.keyboard.press('Escape');
  // Le sous-processus : le comptable justifie les comptes, deux étapes dans un cadre, puis repliées en un « + ».
  await choisirProcessus(/Clôturer le mois|Close the month/);
  await onglet.waitForTimeout(400);
  if (!(await onglet.locator('[data-cadre]').count())) erreurs.push(`${theme} : le cadre du sous-processus n'est pas dessiné`);
  await onglet.screenshot({ path: join(sortie, `${theme}-15-sous-processus.png`) });
  await onglet.getByRole('radio', { name: /^(replié|collapsed)$/ }).check({ force: true });
  await onglet.waitForTimeout(300);
  if (!(await onglet.getByRole('button', { name: /^(Sous-processus replié|Collapsed sub-process)\./ }).count())) erreurs.push(`${theme} : le sous-processus replié n'est pas dessiné`);
  await onglet.screenshot({ path: join(sortie, `${theme}-16-sous-processus-replie.png`) });
  await contexte.close();
}

// Le dossier partagé, avec le vrai accès aux fichiers du navigateur. Seul le sélecteur de dossier, qui demande une
// personne, est remplacé par un dossier propre au navigateur ; la page est servie par Playwright, sans serveur.
{
  const contexte = await navigateur.newContext({ viewport: { width: 1300, height: 800 }, locale: 'fr-FR' });
  await contexte.addInitScript(guideDejaVu);
  await contexte.route('https://atelier.essai/**', (r) => r.fulfill({ path: resolve(import.meta.dirname, '..', 'dist', 'index.html'), contentType: 'text/html' }));
  await contexte.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Processus-partages', { create: true });
  });
  const onglet = await contexte.newPage();
  onglet.on('pageerror', (e) => erreurs.push(`dossier : ${e}`));
  const statut = async () => (await onglet.getByRole('status').allInnerTexts()).join(' ');
  const alerte = async () => (await onglet.getByRole('alert').allInnerTexts()).join(' ');
  const attendre = (cond, quoi) => onglet.waitForFunction(cond, null, { timeout: 3000 }).catch(() => erreurs.push(`dossier : ${quoi}`));
  // Le collègue change un champ du fichier, comme dans un éditeur de texte.
  const collegue = (champ, valeur) =>
    onglet.evaluate(async ([champ, valeur]) => {
      const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('Processus-partages');
      for await (const e of d.values()) {
        const j = JSON.parse(await (await e.getFile()).text());
        j.processus[champ] = valeur;
        const w = await e.createWritable();
        await w.write(JSON.stringify(j, null, 2));
        await w.close();
      }
    }, [champ, valeur]);
  const fichiers = () => onglet.evaluate(async () => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('Processus-partages');
    const noms = [];
    for await (const e of d.values()) noms.push(e.name);
    return noms;
  });
  await onglet.goto('https://atelier.essai/');
  await onglet.locator('[data-menu="menu"] > summary').click();
  await onglet.getByRole('button', { name: /^Dossier partagé…/ }).click();
  await attendre(() => document.body.textContent.includes('0 processus lu'), 'le dossier vide n’est pas lu');
  await onglet.getByRole('button', { name: 'Enregistrer' }).click();
  await attendre(() => document.body.textContent.includes('Enregistré'), 'l’enregistrement n’est pas confirmé');
  await collegue('resultat', 'Changé par le collègue');
  await onglet.getByRole('button', { name: 'Processus-partages' }).click();
  await attendre(() => document.body.textContent.includes('1 mis à jour'), `la relecture ne met pas à jour (${await statut()})`);
  await collegue('resultat', 'Changé encore');
  await onglet.getByLabel('Nom du processus').fill('Accueillir un nouveau collaborateur en CDI');
  await onglet.getByRole('button', { name: 'Enregistrer' }).click();
  await attendre(() => document.body.textContent.includes('a changé dans le dossier'), 'un enregistrement croisé n’est pas refusé');
  await onglet.screenshot({ path: join(sortie, 'light-14-dossier-croise.png'), clip: { x: 0, y: 0, width: 1300, height: 160 } });
  await onglet.getByRole('button', { name: 'Garder les deux' }).click();
  await onglet.getByRole('button', { name: 'Enregistrer' }).click();
  await attendre(() => document.body.textContent.includes('Enregistré'), 'la copie n’est pas enregistrée');
  if ((await fichiers()).length !== 2) erreurs.push(`dossier : deux fichiers attendus, ${(await fichiers()).length} trouvés`);
  await onglet.reload();
  await onglet.getByRole('button', { name: /^Rouvrir/ }).click();
  await attendre(() => document.body.textContent.includes('2 processus lus'), 'le dossier n’est pas rouvert');
  if (await alerte()) erreurs.push(`dossier : faux conflit au retour (${await alerte()})`);
  await contexte.close();
}
await navigateur.close();
console.log(JSON.stringify({ sortie, requetes, erreurs }, null, 2));
if (requetes.length || erreurs.length) process.exitCode = 1;
