/** PR #4, #14 (point 7), #22 : la fin de chemin, le défilement du schéma, le thème, la langue, le côté du récit. */
import { champ, contient, dansLaVue, finirPar, rectangle } from './01-premier-ecran.mjs';

/** La zone qui fait défiler le schéma. */
const defileur = (p) => p.schema().locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " overflow-auto ")][1]');

/**
 * Une bande de l'écran est-elle d'une seule couleur ? On photographie la bande, puis la page relit les pixels
 * dans un canevas : une ligne, un symbole ou un nom qui passerait dessous romprait l'uniformité.
 */
const bandeUnie = async (p, bande) => {
  const png = await p.onglet.screenshot({ clip: bande });
  return p.onglet.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const toile = document.createElement('canvas');
    toile.width = image.width;
    toile.height = image.height;
    const ctx = toile.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height);
    let ecart = 0;
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) ecart = Math.max(ecart, Math.abs(data[i + c] - data[c]));
    return ecart;
  }, png.toString('base64'));
};

const etat = (p) =>
  p.onglet.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    langue: document.documentElement.lang,
    fond: getComputedStyle(document.body).backgroundColor,
  }));

export const parcours = [
  {
    id: 'P02a',
    titre: 'Fin de chemin, défilement du schéma, panneaux qui se suivent, thème, langue, côté du récit, gardés au rechargement',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.getByRole('region', { name: 'Le récit', exact: true });

      // La fin de chemin, sous la réponse « Non » : deux choix alignés, et le nom de l'issue.
      const finDeChemin = onglet.getByRole('group', { name: 'Après « Non » :' });
      await contient(p, finDeChemin, 'Après « Non » : on reprend la suite le processus se termine sur', 'La fin de chemin');
      const reprend = finDeChemin.getByRole('radio', { name: 'on reprend la suite' });
      const termine = finDeChemin.getByRole('radio', { name: 'le processus se termine sur' });
      p.verifier(await termine.isChecked(), 'Après « Non », le processus devait se terminer.');
      p.verifier((await finDeChemin.getByRole('textbox', { name: 'Nom de cette issue' }).inputValue()) === 'Contrat rompu', 'L’issue devait s’appeler « Contrat rompu ».');
      const [r1, r2] = [await rectangle(reprend), await rectangle(termine)];
      p.verifier(Math.abs(r1.top - r2.top) <= 2, `Les deux choix de fin de chemin devaient être alignés sur une ligne ; hauts : ${r1.top} et ${r2.top}.`);
      await p.capture('fin-de-chemin', finDeChemin);

      // Le schéma défile vers la droite : la colonne des acteurs reste, et rien du schéma ne passe à sa gauche.
      const zone = defileur(p);
      const acteurs = onglet.locator('svg[aria-hidden="true"]:has([data-bande])').first();
      const largeurs = await zone.evaluate((e) => ({ totale: e.scrollWidth, visible: e.clientWidth }));
      p.verifier(largeurs.totale > largeurs.visible + 400, `Le schéma d’accueil devait être plus large que l’écran ; ${largeurs.totale} pour ${largeurs.visible}.`);
      const avant = await rectangle(acteurs);
      await zone.evaluate((e) => e.scrollTo({ left: 900, behavior: 'instant' }));
      await p.attendre(150);
      const apres = await rectangle(acteurs);
      p.verifier(Math.abs(apres.left - avant.left) <= 1, `La colonne des acteurs devait rester en place au défilement ; elle passe de ${avant.left} à ${apres.left} px.`);
      const z = await rectangle(zone);
      const fente = { x: z.left, y: apres.top, width: apres.left - z.left, height: Math.min(apres.bottom, z.bottom - 16) - apres.top };
      p.verifier(fente.width >= 8, `On attendait une marge à gauche des acteurs ; elle fait ${fente.width} px.`);
      const ecart = await bandeUnie(p, fente);
      p.verifier(ecart <= 6, `Aucun bout de schéma ne devait apparaître à gauche des acteurs (PR #22) ; la bande de ${fente.width} px varie de ${ecart} niveaux de couleur.`);
      await p.capture('defilement', zone);
      await zone.evaluate((e) => e.scrollTo({ left: 0, behavior: 'instant' }));

      // Choisir une étape du récit fait défiler le schéma jusqu'à son symbole…
      const bilan = p.symbole(/« Faire le bilan d’intégration »/);
      p.verifier(!(await dansLaVue(bilan, zone)), 'Au départ, le symbole « Faire le bilan d’intégration » devait être hors de l’écran.');
      await (await champ(p, 'Fait quoi ?', 'Faire le bilan d’intégration')).click();
      await finirPar(p, () => dansLaVue(bilan, zone), 'Choisie dans le récit, l’étape « Faire le bilan d’intégration » devait amener son symbole à l’écran.');
      // … et choisir un symbole fait défiler le récit jusqu'à son étape.
      await recit.evaluate((e) => e.scrollTo({ top: e.scrollHeight, behavior: 'instant' }));
      const borne = recit.locator('[data-borne="declencheur"]');
      p.verifier(!(await dansLaVue(borne, recit)), 'Le récit défilé jusqu’en bas, « Tout commence quand » devait être hors de l’écran.');
      await p.lireLeSymbole(/^Événement de début\. Tout commence quand : « Contrat signé »/);
      await finirPar(p, () => dansLaVue(borne, recit), 'Choisi dans le schéma, le cercle « Contrat signé » devait ramener « Tout commence quand » à l’écran.');

      // Au premier lancement, la page suit le système : français, jour.
      const depart = await etat(p);
      p.verifier(depart.theme === 'jour' && depart.langue === 'fr', `Navigateur français en clair : on attendait jour et fr ; on a ${depart.theme} et ${depart.langue}.`);

      // ☾ : le thème bascule. // Les bascules d'ambiance s'animent (parcours P41) : on lit la page une fois l'effet joué.
      await onglet.getByRole('button', { name: 'Passer en mode nuit' }).click();
      await p.attendre(700);
      const nuit = await etat(p);
      p.verifier(nuit.theme === 'nuit' && nuit.fond !== depart.fond, `Le thème devait passer en nuit, fond compris ; thème ${nuit.theme}, fond ${depart.fond} → ${nuit.fond}.`);
      p.verifier(await onglet.getByRole('button', { name: 'Passer en mode jour' }).isVisible(), 'Le bouton devait maintenant s’intituler « Passer en mode jour ».');

      // EN : toute l'interface bascule. Les exemples naissent au premier lancement dans la langue du système (P02b) ;
      // tant que personne n'y a touché, ils suivent la langue de l'écran. Retouchés, ce sont des données de la
      // personne : la bascule ne réécrit plus leur texte (P43).
      await onglet.getByRole('button', { name: 'EN — Switch to English' }).click();
      await p.attendre(700);
      p.verifier((await onglet.getByRole('heading', { level: 1 }).getByText('candyBPM').or(onglet.getByRole('heading', { level: 1 }).getByRole('img', { name: 'candyBPM' })).count()) > 0, 'Le titre de la page devait rester « candyBPM » en anglais.');
      p.verifier((await etat(p)).langue === 'en', 'La page devait se déclarer en anglais (lang="en").');
      await p.voir('The story, step by step');
      await p.voir('It all starts when');
      await p.voir('Who takes part');
      await p.nePasVoir('Le récit, étape par étape');
      await p.nePasVoir('Tout commence quand');
      const nom = await onglet.getByRole('textbox', { name: 'Process name' }).inputValue();
      p.verifier(nom === 'Welcome a new employee', `L’exemple intact devait passer en anglais avec l’écran ; il dit « ${nom} ».`);

      // ⇄ : le récit passe à droite.
      await onglet.getByRole('button', { name: 'Move the story to the right' }).click();
      // Les deux zones, par leur nom dans l'une ou l'autre langue.
      const aDroite = async () =>
        (await rectangle(onglet.getByRole('region', { name: /^(Le récit|The story)$/ }))).left > (await rectangle(onglet.getByRole('region', { name: /^(Le schéma|The diagram)$/ }))).left;
      await finirPar(p, aDroite, '⇄ devait mettre le récit à droite du schéma.');
      await p.capture('nuit-anglais-recit-a-droite');

      // Au rechargement, chaque bouton garde son dernier état.
      await onglet.reload();
      await p.attendre(400);
      const garde = await etat(p);
      p.verifier(garde.theme === 'nuit' && garde.langue === 'en', `Rechargée, la page devait rester en nuit et en anglais ; on a ${garde.theme} et ${garde.langue}.`);
      p.verifier(await aDroite(), 'Rechargée, la page devait garder le récit à droite.');
      p.verifier(await onglet.getByRole('button', { name: 'Move the story to the left' }).isVisible(), 'Le bouton devait maintenant s’intituler « Move the story to the left ».');

      // Et l'on revient en arrière par les mêmes boutons.
      await onglet.getByRole('button', { name: 'FR — Passer en français' }).click();
      await p.attendre(700);
      await onglet.getByRole('button', { name: 'Passer en mode jour' }).click();
      await p.attendre(700);
      await onglet.getByRole('button', { name: 'Mettre le récit à gauche' }).click();
      const retour = await etat(p);
      p.verifier(retour.theme === 'jour' && retour.langue === 'fr' && !(await aDroite()), 'Les trois boutons devaient ramener jour, français et récit à gauche.');
    },
  },
  {
    id: 'P02b',
    titre: 'Premier lancement sur un système anglais et sombre : la page suit le système',
    langue: 'en-GB',
    theme: 'dark',
    jouer: async (p) => {
      const e = await etat(p);
      p.verifier(e.theme === 'nuit' && e.langue === 'en', `Sur un système anglais et sombre, la page devait s’ouvrir en nuit et en anglais ; elle s’ouvre en ${e.theme} et ${e.langue}.`);
      p.verifier((await p.onglet.getByRole('heading', { level: 1 }).getByRole('img', { name: 'candyBPM' }).or(p.onglet.getByRole('heading', { level: 1 }).getByText('candyBPM')).count()) > 0, 'Le titre de la page devait rester « candyBPM » en anglais.');
      const nom = await p.onglet.getByRole('textbox', { name: 'Process name' }).inputValue();
      p.verifier(nom === 'Welcome a new employee', `Les exemples devaient être en anglais ; le processus ouvert s’appelle « ${nom} ».`);
      p.verifier(await p.onglet.getByRole('button', { name: 'FR — Passer en français' }).isVisible(), 'Le bouton devait maintenant s’intituler « FR — Passer en français ».');
    },
  },
];
