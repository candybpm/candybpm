/**
 * PR #17, #18 : le dossier partagé. Le sélecteur de dossier du système et l'invite de permission demandent une
 * personne : on les remplace, comme scripts/apercu.mjs, par un dossier propre au navigateur (OPFS), avec le vrai
 * accès aux fichiers. L'OPFS refuse les pages ouvertes comme un fichier : la page est donc servie par Playwright
 * sur une origine fictive, dans un second onglet du même navigateur neuf, sans serveur.
 *
 * apercu.mjs photographie le fil ordinaire et en vérifie l'essentiel en gros ; ici, chaque message est lu en entier,
 * le contenu du dossier est relu après chaque geste, et l'on éprouve ce qu'apercu ne fait pas : le nom du fichier,
 * le renommage sans second fichier, le fichier du collègue intact après un refus, « Prendre la version du dossier »,
 * « Lecture du dossier… », le dossier qui ne répond plus, la permission refusée au retour.
 */

const ORIGINE = 'https://atelier.essai/';
const DOSSIER = 'Processus-partages';
const PREMIER = 'accueillir-un-nouveau-collaborateur.processus.json';

/** « Menu », puis l'entrée du dossier partagé : la première fois, ou pour en changer. */
const choisirLeDossier = async (o) => {
  await o.locator('[data-menu="menu"] > summary').click();
  await o.getByRole('button', { name: /^(Dossier partagé…|Choisir un autre dossier partagé)/ }).click();
};

/**
 * Ouvre la page sur l'origine fictive, avec un sélecteur de dossier simulé. Les réglages du simulacre passent par
 * le localStorage, relu à chaque chargement : `lent` retarde la lecture du dossier, `panne` rend un dossier qui ne
 * répond plus, `refus` fait refuser la permission au retour.
 */
const ouvrirAvecUnDossier = async (p) => {
  const contexte = p.onglet.context();
  await contexte.route(`${ORIGINE}**`, (r) => r.fulfill({ path: new URL('../../dist/index.html', import.meta.url).pathname, contentType: 'text/html' }));
  await contexte.addInitScript((nom) => {
    if (location.protocol !== 'https:') return;
    const reglage = (cle) => localStorage.getItem(`simulacre-${cle}`) === 'oui';
    window.showDirectoryPicker = async () => {
      if (reglage('panne'))
        return {
          kind: 'directory',
          name: nom,
          values: () => {
            throw new DOMException('le partage réseau a disparu', 'NotReadableError');
          },
        };
      return (await navigator.storage.getDirectory()).getDirectoryHandle(nom, { create: true });
    };
    const lister = FileSystemDirectoryHandle.prototype.values;
    FileSystemDirectoryHandle.prototype.values = async function* () {
      if (reglage('lent')) await new Promise((r) => setTimeout(r, 800));
      yield* lister.call(this);
    };
    if (reglage('refus')) {
      FileSystemHandle.prototype.queryPermission = async () => 'prompt';
      FileSystemHandle.prototype.requestPermission = async () => 'denied';
    }
  }, DOSSIER);
  const o = await contexte.newPage();
  // Le lanceur surveille son propre onglet ; celui-ci se surveille de la même façon.
  const erreurs = [];
  o.on('pageerror', (e) => erreurs.push(String(e)));
  o.on('request', (r) => {
    if (!r.url().startsWith(ORIGINE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) erreurs.push(`requête réseau : ${r.url()}`);
  });
  await o.goto(ORIGINE);
  await o.locator('[data-menu="menu"] > summary').waitFor();

  const outils = {
    o,
    regler: (cle, actif = true) => o.evaluate(([c, a]) => (a ? localStorage.setItem(`simulacre-${c}`, 'oui') : localStorage.removeItem(`simulacre-${c}`)), [cle, actif]),
    /** Les fichiers du dossier, et leur contenu lu comme JSON. */
    fichiers: () =>
      o.evaluate(async (nom) => {
        const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(nom, { create: true });
        const r = {};
        for await (const e of d.values()) r[e.name] = JSON.parse(await (await e.getFile()).text());
        return r;
      }, DOSSIER),
    /** Un collègue change un champ d'un fichier, comme dans un éditeur de texte. */
    collegue: (fichier, champ, valeur) =>
      o.evaluate(
        async ([nom, fichier, champ, valeur]) => {
          const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(nom);
          const h = await d.getFileHandle(fichier);
          const j = JSON.parse(await (await h.getFile()).text());
          j.processus[champ] = valeur;
          const w = await h.createWritable();
          await w.write(JSON.stringify(j, null, 2));
          await w.close();
        },
        [DOSSIER, fichier, champ, valeur],
      ),
    /** Le dernier avis de la page (rôle status), tel qu'on le lit. */
    avis: async () => (await o.getByRole('status').allInnerTexts()).join(' ').replace(/\s*Compris\s*$/, '').trim(),
    alerte: async () => (await o.getByRole('alert').allInnerTexts()).join(' ').trim(),
    /** Attend qu'un avis contienne `texte` ; sinon, dit ce qu'on a lu. */
    attendreAvis: async (texte, message) => {
      try {
        await o.getByRole('status').filter({ hasText: texte }).first().waitFor({ timeout: 4000 });
      } catch {
        p.verifier(false, `${message} On a lu : « ${await outils.avis()} ».`);
      }
    },
    finir: async () => {
      p.verifier(!erreurs.length, `La page a signalé : ${erreurs.join(' ; ')}`);
      await o.close();
    },
  };
  return outils;
};

export const parcours = [
  {
    id: 'P14a',
    titre: 'Dossier partagé : choisir, enregistrer, renommer, relire, rouvrir sans faux conflit',
    jouer: async (p) => {
      const d = await ouvrirAvecUnDossier(p);
      const { o } = d;

      // Essai 1 : le dossier vide est lu, et un bouton prend son nom. La lecture, ralentie, s'annonce.
      await d.regler('lent');
      await choisirLeDossier(o);
      await p.voir(`Lecture du dossier « ${DOSSIER} »…`, o);
      await d.attendreAvis('0 processus lu', 'Le dossier vide devait être lu.');
      p.verifier((await d.avis()) === `Dossier « ${DOSSIER} » : 0 processus lu, 0 nouveau, 0 mis à jour.`, `On attendait « Dossier « ${DOSSIER} » : 0 processus lu, 0 nouveau, 0 mis à jour. » ; on a lu « ${await d.avis()} ».`);
      await p.nePasVoir(`Lecture du dossier « ${DOSSIER} »…`, o);
      p.verifier(await o.getByRole('button', { name: DOSSIER, exact: true }).isVisible(), `Un bouton devait porter le nom du dossier, « ${DOSSIER} ».`);
      await d.regler('lent', false);

      // Essai 2 : « Enregistrer » écrit le fichier, nommé d'après le processus.
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await p.voir('Enregistré', o.getByRole('banner'));
      let fichiers = await d.fichiers();
      p.verifier(Object.keys(fichiers).join() === PREMIER, `Le dossier devait contenir ${PREMIER}, seul ; il contient : ${Object.keys(fichiers).join(', ') || 'rien'}.`);

      // Essai 3 : renommé puis réenregistré, le même fichier est mis à jour, sans second fichier.
      await o.getByLabel('Nom du processus').fill('Accueillir un nouveau collaborateur en CDI');
      await p.voir('Modifié depuis l’enregistrement', o.getByRole('banner'));
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await p.voir('Enregistré', o.getByRole('banner'));
      fichiers = await d.fichiers();
      p.verifier(Object.keys(fichiers).join() === PREMIER, `Après le renommage, seul ${PREMIER} devait rester ; le dossier contient : ${Object.keys(fichiers).join(', ')}.`);
      p.verifier(fichiers[PREMIER].processus.nom === 'Accueillir un nouveau collaborateur en CDI', `Le fichier devait porter le nouveau nom ; il porte « ${fichiers[PREMIER].processus.nom} ».`);

      // Essai 5 : le collègue change le fichier seul ; relire le dossier (le bouton à son nom) met l'atelier à jour.
      await d.collegue(PREMIER, 'resultat', 'Collaborateur autonome sur son poste');
      await o.getByRole('button', { name: DOSSIER, exact: true }).click();
      await d.attendreAvis('mis à jour', 'Relire le dossier devait dire combien de processus sont mis à jour.');
      p.verifier((await d.avis()) === `Dossier « ${DOSSIER} » : 1 processus lu, 0 nouveau, 1 mis à jour.`, `On attendait « 1 processus lu, 0 nouveau, 1 mis à jour. » ; on a lu « ${await d.avis()} ».`);
      p.verifier((await o.getByLabel('C’est réussi quand').inputValue()) === 'Collaborateur autonome sur son poste', 'Le résultat écrit par le collègue devait entrer dans l’atelier.');
      p.verifier(!(await d.alerte()), `Aucune alerte n'était attendue ; on a lu « ${await d.alerte()} ».`);

      // Essai 6 : rechargée, la page propose de rouvrir le dossier ; on le rouvre sans faux conflit.
      await o.reload();
      const rouvrir = o.getByRole('button', { name: `Rouvrir « ${DOSSIER} »` });
      await rouvrir.waitFor({ timeout: 4000 }).catch(() => p.verifier(false, `Après rechargement, on devait voir « Rouvrir « ${DOSSIER} » ».`));
      await rouvrir.click();
      await d.attendreAvis('processus lu', 'Le dossier rouvert devait être relu.');
      p.verifier((await d.avis()) === `Dossier « ${DOSSIER} » : 1 processus lu, 0 nouveau, 0 mis à jour.`, `Au retour, on attendait « 1 processus lu, 0 nouveau, 0 mis à jour. » ; on a lu « ${await d.avis()} ».`);
      p.verifier(!(await d.alerte()), `Faux conflit au retour : « ${await d.alerte()} ».`);
      await d.finir();
    },
  },
  {
    id: 'P14b',
    titre: 'Dossier partagé : un collègue a enregistré entre-temps, rien n’est écrasé',
    jouer: async (p) => {
      const d = await ouvrirAvecUnDossier(p);
      const { o } = d;
      await choisirLeDossier(o);
      await d.attendreAvis('0 processus lu', 'Le dossier vide devait être lu.');
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await p.voir('Enregistré', o.getByRole('banner'));

      // Le collègue change le résultat dans le fichier ; ici, on change le bénéficiaire, puis on enregistre.
      const croise = `« Accueillir un nouveau collaborateur » a changé dans le dossier depuis que vous l’avez ouvert : un collègue l’a enregistré. Rien n’a été écrasé.`;
      await d.collegue(PREMIER, 'resultat', 'Changé par le collègue');
      await o.getByRole('textbox', { name: 'Pour le bénéfice de' }).fill('Le manager');
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await o.getByRole('alert').filter({ hasText: 'a changé dans le dossier' }).waitFor({ timeout: 4000 }).catch(() => undefined);
      p.verifier((await d.alerte()).includes(croise), `L'enregistrement devait être refusé par : ${croise} On a lu : « ${await d.alerte()} ».`);
      let fichiers = await d.fichiers();
      p.verifier(fichiers[PREMIER].processus.resultat === 'Changé par le collègue' && fichiers[PREMIER].processus.beneficiaire !== 'Le manager', 'Le fichier du collègue devait rester intact après le refus.');
      const alerte = o.getByRole('alert');
      for (const choix of ['Prendre la version du dossier', 'Garder les deux', 'Plus tard'])
        p.verifier(await alerte.getByRole('button', { name: choix }).isVisible(), `L'alerte devait offrir « ${choix} ».`);
      await p.capture('croisement', o);

      // « Garder les deux » : notre version devient une copie « … (ma version) », que l'on enregistre à part.
      await alerte.getByRole('button', { name: 'Garder les deux' }).click();
      await p.voir('Votre version est gardée à côté, sous le nom « Accueillir un nouveau collaborateur (ma version) ». Enregistrez-la pour la partager.', o);
      p.verifier((await o.getByLabel('Nom du processus').inputValue()) === 'Accueillir un nouveau collaborateur (ma version)', 'La copie « Accueillir un nouveau collaborateur (ma version) » devait être ouverte.');
      p.verifier((await o.getByRole('textbox', { name: 'Pour le bénéfice de' }).inputValue()) === 'Le manager', 'La copie devait garder notre saisie (« Le manager »).');
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await p.voir('Enregistré', o.getByRole('banner'));
      fichiers = await d.fichiers();
      const noms = Object.keys(fichiers).sort();
      p.verifier(noms.length === 2 && noms.includes(PREMIER), `Deux fichiers étaient attendus, dont ${PREMIER} ; le dossier contient : ${noms.join(', ')}.`);
      p.verifier(fichiers[PREMIER].processus.resultat === 'Changé par le collègue', 'Le fichier du collègue devait toujours porter son résultat.');
      const copie = noms.find((n) => n !== PREMIER);
      p.verifier(fichiers[copie].processus.nom === 'Accueillir un nouveau collaborateur (ma version)', `Le second fichier (${copie}) devait porter « … (ma version) ».`);
      // L'original, dans l'atelier, a pris la version du collègue.
      await o.getByRole('combobox', { name: 'Processus', exact: true }).click();
      await o.getByRole('listbox').getByRole('option', { name: /^Accueillir un nouveau collaborateur\b(?!.*ma version)/ }).first().click();
      await o.waitForTimeout(80);
      await o.waitForFunction(() => !document.documentElement.dataset.bascule);
      p.verifier((await o.getByLabel('C’est réussi quand').inputValue()) === 'Changé par le collègue', 'Après « Garder les deux », l’original devait porter la version du dossier.');

      // L'autre issue : « Prendre la version du dossier » remplace notre saisie par celle du collègue.
      await d.collegue(PREMIER, 'resultat', 'Changé encore par le collègue');
      await o.getByRole('textbox', { name: 'Pour le bénéfice de' }).fill('La direction');
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await alerte.getByRole('button', { name: 'Prendre la version du dossier' }).click();
      await p.nePasVoir('a changé dans le dossier', o);
      p.verifier((await o.getByLabel('C’est réussi quand').inputValue()) === 'Changé encore par le collègue', '« Prendre la version du dossier » devait faire entrer le résultat du collègue.');
      p.verifier((await o.getByRole('textbox', { name: 'Pour le bénéfice de' }).inputValue()) !== 'La direction', '« Prendre la version du dossier » devait abandonner notre saisie.');
      fichiers = await d.fichiers();
      p.verifier(Object.keys(fichiers).length === 2, `Rien ne devait être écrit : deux fichiers attendus, ${Object.keys(fichiers).length} trouvés.`);
      await d.finir();
    },
  },
  {
    id: 'P14c',
    titre: 'Dossier partagé : le dossier ne répond plus, la permission est refusée au retour',
    jouer: async (p) => {
      const d = await ouvrirAvecUnDossier(p);
      const { o } = d;

      // Un dossier qui ne répond plus : un message le dit, avec le détail pour l'essai, et rien n'est relié.
      await d.regler('panne');
      await choisirLeDossier(o);
      await d.attendreAvis('n’a pas répondu', 'Un dossier qui ne répond pas devait être signalé.');
      const avis = await d.avis();
      p.verifier(
        avis.startsWith('Le dossier partagé n’a pas répondu : rien n’a été écrit. Vérifiez qu’il est toujours accessible, puis rouvrez-le. (Détail pour l’essai : NotReadableError : le partage réseau a disparu)'),
        `On attendait « Le dossier partagé n’a pas répondu : rien n’a été écrit. … (Détail pour l’essai : NotReadableError : …) » ; on a lu « ${avis} ».`,
      );
      await p.nePasVoir(/^Lecture du dossier/, o);
      await d.regler('panne', false);

      // Un vrai dossier choisi, puis la page rechargée : le navigateur refuse la permission au retour.
      // (Après la panne, la page propose de rouvrir le même dossier, ou d'en choisir un autre.)
      await choisirLeDossier(o);
      await d.attendreAvis('0 processus lu', 'Le dossier devait être lu.');
      await d.regler('refus');
      await o.reload();
      await o.getByRole('button', { name: `Rouvrir « ${DOSSIER} »` }).click();
      await d.attendreAvis('permission', 'Une permission refusée devait être signalée.');
      p.verifier((await d.avis()) === 'Le navigateur n’a pas reçu la permission d’écrire dans ce dossier : il n’est pas rouvert.', `On attendait « Le navigateur n’a pas reçu la permission d’écrire dans ce dossier : il n’est pas rouvert. » ; on a lu « ${await d.avis()} ».`);
      p.verifier(!(await o.getByRole('button', { name: DOSSIER, exact: true }).count()), 'Refusé, le dossier ne devait pas être relié (pas de bouton à son nom).');
      await d.finir();
    },
  },
  {
    id: 'P14d',
    titre: 'Dossier partagé : branché ou à rouvrir, son bouton reste direct, et l’en-tête tient sur une ligne dès 1280 px',
    jouer: async (p) => {
      const d = await ouvrirAvecUnDossier(p);
      const { o } = d;
      const tientSurUneLigne = async (quand, bouton) => {
        for (const largeur of [1280, 1365, 1366, 1440, 1499, 1500, 1536, 1600, 1680, 1759, 1760, 1840, 1920, 1999, 2000, 2199, 2200, 2560]) {
          await o.setViewportSize({ width: largeur, height: 800 });
          const hauteur = await o.locator('header').evaluate((e) => e.getBoundingClientRect().height);
          p.verifier(hauteur < 64, `${quand}, à ${largeur} px, l’en-tête devait tenir sur une ligne : ${Math.round(hauteur)} px de haut.`);
          const marge = await o.locator('header').evaluate((e) => [...e.children].at(-1).getBoundingClientRect().left - [...e.children].at(-2).getBoundingClientRect().right);
          p.verifier(marge >= 16, `${quand}, à ${largeur} px, il devait rester de la place dans l’en-tête, pour une police un peu plus large : ${Math.round(marge)} px.`);
          p.verifier(await o.getByRole('button', { name: bouton, exact: true }).isVisible(), `${quand}, à ${largeur} px, « ${bouton} » devait rester à un clic.`);
          if (largeur === 1280 || largeur === 2200) await o.locator('header').screenshot({ path: (await p.capture(`${quand === 'Branché' ? 'branche' : 'a-rouvrir'}-${largeur}`, o.locator('header'))) });
        }
      };
      await choisirLeDossier(o);
      await d.attendreAvis('0 processus lu', 'Le dossier vide devait être lu.');
      const nom = o.getByLabel('Nom du processus');
      await nom.fill('Accueillir et accompagner un nouveau collaborateur pendant ses trois premiers mois');
      await o.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await p.voir('Enregistré', o.getByRole('banner'));
      await nom.fill('Accueillir et accompagner un nouveau collaborateur pendant ses six premiers mois');
      await p.voir('Modifié', o.getByRole('banner'));
      await tientSurUneLigne('Branché', DOSSIER);
      await o.reload();
      await o.getByRole('button', { name: `Rouvrir « ${DOSSIER} »` }).waitFor();
      await tientSurUneLigne('À rouvrir', `Rouvrir « ${DOSSIER} »`);
      await d.finir();
    },
  },
];
