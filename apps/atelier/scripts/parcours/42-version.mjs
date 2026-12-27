/** La version de la page : visible à côté du nom, « À propos » au clic, la vérification des mises à jour à la demande, la licence en une phrase. */
import { dansLeMenu } from '../barre.mjs';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

/** La version du paquet : la pastille doit dire celle-là, et aucune autre. */
const duPaquet = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', '..', '..', '..', 'package.json'), 'utf8')).version;

const pastille = (onglet, nom) => onglet.locator('header summary', { hasText: nom });

/** L'adresse de la licence : celle de LICENSE.md, que l'en-tête de la page cite aussi. */
const licenceDuDepot = /<(https:\/\/polyformproject\.org\/licenses\/[^>]+)>/.exec(readFileSync(resolve(import.meta.dirname, '..', '..', '..', '..', 'LICENSE.md'), 'utf8'))[1];

/** Ce que la carte doit dire et proposer, dans une langue. */
const verifierLaCarte = async (p, { nom, version, construite, horsLigne, verifier, adresse, gratuit, lire }) => {
  const { onglet } = p;
  const bouton = onglet.getByText(nom).locator('xpath=ancestor::summary');
  p.verifier((await bouton.count()) === 1, `La pastille de version devait se nommer « ${nom} ».`);
  // La pastille est discrète : petite, dans la barre, juste après le nom.
  const boite = await bouton.boundingBox();
  p.verifier(boite && boite.height <= 24 && boite.width <= 80, `La pastille devait rester discrète (24 px de haut, 80 de large au plus) ; elle fait ${JSON.stringify(boite)}.`);
  await bouton.click();
  const carte = bouton.locator('xpath=following-sibling::div');
  await p.voir(version, carte);
  await p.voir(construite, carte);
  await p.voir(horsLigne, carte);
  // La vérification ouvre le site dans un nouvel onglet, avec le numéro de cette version : la page n'appelle rien elle-même.
  const lien = carte.getByRole('link', { name: new RegExp(verifier) });
  p.verifier((await lien.count()) === 1, `La carte devait proposer « ${verifier} ».`);
  const href = await lien.getAttribute('href');
  p.verifier(adresse.test(href ?? ''), `Le lien devait mener à ${adresse} ; il mène à ${href}.`);
  p.verifier((await lien.getAttribute('target')) === '_blank', 'La vérification devait s’ouvrir dans un nouvel onglet.');
  p.verifier(((await lien.getAttribute('rel')) ?? '').includes('noopener'), 'Le nouvel onglet ne devait pas garder la main sur l’atelier (rel="noopener").');
  // La licence se rappelle ici, et seulement ici : ce qu'elle permet d'abord, sa limite ensuite, et son texte à un clic.
  await p.voir(gratuit, carte);
  const licence = carte.getByRole('link', { name: new RegExp(lire) });
  p.verifier((await licence.getAttribute('href')) === licenceDuDepot, `« ${lire} » devait mener à ${licenceDuDepot}.`);
  p.verifier((await licence.getAttribute('target')) === '_blank', 'La licence devait s’ouvrir dans un nouvel onglet.');
  return { bouton, carte };
};

export const parcours = [
  {
    id: 'P42',
    titre: 'Version : la pastille à côté du nom, « À propos » au clic, la vérification à la demande',
    jouer: async (p) => {
      const { onglet } = p;
      const numero = await onglet.evaluate(() => document.querySelector('header summary [aria-hidden="true"]')?.textContent?.replace(/^v/, '') ?? '');
      p.verifier(/^\d+\.\d+\.\d+$/.test(numero), `La pastille devait montrer un numéro de version comme « v1.0.0 » ; elle montre « ${numero} ».`);
      // Une seule source : package.json. Une page qui s'annoncerait dans une autre version tromperait la vérification.
      p.verifier(numero === duPaquet, `La pastille devait montrer la version du paquet, ${duPaquet} ; elle montre ${numero}. Reconstruire la page (pnpm interface).`);
      const enTete = await onglet.locator('meta[name="candybpm-version"]').getAttribute('content');
      p.verifier(enTete === duPaquet, `L’en-tête de la page devait porter la version ${duPaquet} ; il porte ${enTete}.`);
      const { carte } = await verifierLaCarte(p, {
        nom: `Version ${numero}, à propos et mises à jour`,
        version: numero,
        construite: /^Construite le \d{1,2} \S+ \d{4}$/,
        horsLigne: 'Cette page fonctionne sans connexion et ne vérifie rien d’elle-même.',
        verifier: 'Vérifier les mises à jour',
        gratuit: 'Gratuit, y compris au travail.',
        lire: 'Lire la licence',
        adresse: new RegExp(`^https://candybpm\\.com/version/\\?v=${numero.replaceAll('.', '\\.')}$`),
      });
      await p.voir('Avant de remplacer ce fichier par une version plus récente, enregistrez vos processus.', carte);
      await p.attendre(400);
      await p.capture('a-propos', onglet.locator('header').locator('xpath=..'));
      // Échap referme la carte et rend la main à la pastille.
      await onglet.keyboard.press('Escape');
      await p.attendre(150);
      p.verifier(!(await carte.isVisible()), 'Échap devait refermer la carte « À propos ».');
      p.verifier(await onglet.evaluate(() => document.activeElement?.tagName === 'SUMMARY'), 'Après Échap, le focus devait revenir sur la pastille.');
      // Un clic ailleurs la referme aussi.
      await pastille(onglet, `v${numero}`).click();
      await p.voir(numero, carte);
      await onglet.mouse.click(800, 600);
      await p.attendre(150);
      p.verifier(!(await carte.isVisible()), 'Un clic ailleurs devait refermer la carte « À propos ».');
    },
  },
  {
    id: 'P42b',
    titre: 'Version : en anglais et la nuit, la carte parle anglais et mène à la page anglaise du site',
    theme: 'dark',
    jouer: async (p) => {
      const { onglet } = p;
      await dansLeMenu(onglet, /Switch to English/);
      await p.attendre(900);
      const numero = await onglet.evaluate(() => document.querySelector('header summary [aria-hidden="true"]')?.textContent?.replace(/^v/, '') ?? '');
      await verifierLaCarte(p, {
        nom: `Version ${numero}, about and updates`,
        version: numero,
        construite: /^Built on \d{1,2} \S+ \d{4}$/,
        horsLigne: 'This page works offline and never checks anything on its own.',
        verifier: 'Check for updates',
        gratuit: 'Free, at work too.',
        lire: 'Read the licence',
        adresse: new RegExp(`^https://candybpm\\.com/en/version/\\?v=${numero.replaceAll('.', '\\.')}$`),
      });
      await p.attendre(400);
      await p.capture('a-propos-nuit-anglais', onglet.locator('header').locator('xpath=..'));
    },
  },
  ...[320, 390].map((largeur) => ({
    id: `P42-${largeur}`,
    titre: `Version : sur un écran de ${largeur} px, la carte « À propos » se lit en entier`,
    ecran: { width: largeur, height: 780 },
    jouer: async (p) => {
      const { onglet } = p;
      await pastille(onglet, /^v\d/).click();
      const carte = pastille(onglet, /^v\d/).locator('xpath=following-sibling::div');
      await p.voir('Gratuit, y compris au travail.', carte);
      await p.attendre(400);
      const boite = await carte.boundingBox();
      p.verifier(boite.x >= 0 && boite.x + boite.width <= largeur, `La carte devait tenir dans ${largeur} px ; elle va de ${boite.x} à ${boite.x + boite.width}.`);
      const bouton = await pastille(onglet, /^v\d/).boundingBox();
      p.verifier(boite.y >= bouton.y + bouton.height && boite.y - bouton.y - bouton.height < 16, 'La carte devait s’ouvrir juste sous la pastille.');
      await p.capture(`a-propos-${largeur}`);
    },
  })),
  {
    id: 'P83',
    titre: 'La page pèse moins de 1,5 Mo, comme le site le promet',
    jouer: async (p) => {
      const octets = statSync(new URL('../../dist/index.html', import.meta.url)).size;
      p.verifier(octets < 1_500_000, `Le site annonce « moins de 1,5 Mo » (site-source/page.html) ; la page pèse ${octets.toLocaleString('fr-FR')} octets. L’alléger, ou corriger le site.`);
    },
  },
];
