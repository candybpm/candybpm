/** Le service qui répond du processus : ceux des autres processus se proposent, on choisit ou l'on écrit. */
import { createRequire } from 'node:module';

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const jouer = (d) => async (p) => {
  const { onglet } = p;
  await onglet.getByRole('button', { name: d.nouveau, exact: true }).first().click();
  const champ = onglet.getByRole('textbox', { name: d.champ, exact: true });
  const liste = onglet.getByRole('group', { name: d.liste, exact: true });
  await champ.fill('');
  await onglet.getByRole('textbox', { name: d.beneficiaire, exact: true }).click();
  p.verifier((await liste.count()) === 0, 'Hors du champ, rien ne devait être proposé.');

  const suivant = onglet.locator('#le-recit h2').nth(1);
  const avant = await suivant.boundingBox();
  await champ.click();
  await liste.waitFor();
  const proposes = await liste.getByRole('button').allInnerTexts();
  p.verifier(proposes.length >= 2 && new Set(proposes).size === proposes.length, `Les services des exemples devaient se proposer, une fois chacun ; on lit ${proposes.join(', ')}.`);
  p.verifier((await suivant.boundingBox()).y === avant.y, 'La liste ne devait pas déplacer la page.');
  await p.attendre(300);
  await p.capture('proposes');
  for (const b of await liste.getByRole('button').all()) await b.click({ trial: true });
  const cadre = await liste.boundingBox();
  p.verifier(cadre.x >= 0 && cadre.x + cadre.width <= onglet.viewportSize().width, 'La liste devait tenir dans la largeur de l’écran.');
  await onglet.addScriptTag({ path: AXE });
  const defauts = await onglet.evaluate(() => window.axe.run(document.querySelector('#le-recit')).then((r) => r.violations.map((v) => `${v.id} : ${v.nodes[0].target}`)));
  p.verifier(defauts.length === 0, `axe signale ${defauts.join(' ; ')}`);

  // Quelques lettres suffisent, sans accents ni majuscules ; un clic écrit le nom exact.
  const vise = proposes.at(-1);
  await champ.pressSequentially(vise.slice(0, 5).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase());
  p.verifier((await liste.getByRole('button').allInnerTexts()).join() === vise, `Seul « ${vise} » devait rester.`);
  await liste.getByRole('button', { name: vise, exact: true }).click();
  p.verifier((await champ.inputValue()) === vise, `Le service devait être « ${vise} ».`);
  p.verifier((await liste.count()) === 0, 'Une fois choisi, la liste devait se fermer.');
  await p.capture('choisi');

  // Au clavier : Tab va dans la liste, Entrée choisit ; Échap ferme sans rien changer ; on peut en écrire un autre.
  await onglet.getByRole('textbox', { name: d.beneficiaire, exact: true }).focus();
  await onglet.keyboard.press('Enter');
  await liste.waitFor();
  await onglet.keyboard.press('Tab');
  await onglet.keyboard.press('Enter');
  p.verifier((await champ.inputValue()) === proposes[0], `Au clavier, le service devait devenir « ${proposes[0]} ».`);
  await champ.fill('Z');
  await champ.fill('Qualité');
  p.verifier((await liste.count()) === 0 && (await champ.inputValue()) === 'Qualité', 'Un service nouveau devait s’écrire librement.');
  await onglet.getByRole('textbox', { name: d.beneficiaire, exact: true }).focus();
  await champ.focus();
  await liste.waitFor();
  await onglet.keyboard.press('Escape');
  p.verifier((await liste.count()) === 0 && (await champ.inputValue()) === 'Qualité', 'Échap devait fermer la liste sans toucher au champ.');
};

export const parcours = [
  {
    id: 'P88',
    titre: 'Service : ceux des autres processus se proposent sous le champ, à la souris et au clavier, sans déplacer la page',
    jouer: jouer({ nouveau: 'Nouveau', champ: 'Sous la responsabilité de', beneficiaire: 'Pour le bénéfice de', liste: 'Services déjà nommés' }),
  },
  {
    id: 'P88-etroit',
    titre: 'Service proposé : de même en anglais, la nuit, à 320 px',
    ecran: { width: 320, height: 800 },
    langue: 'en-GB',
    theme: 'dark',
    jouer: jouer({ nouveau: 'New', champ: 'Owned by', beneficiaire: 'For the benefit of', liste: 'Departments already named' }),
  },
];
