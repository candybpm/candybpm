/** PR #10 : enregistrer un processus dans un fichier .processus.json, et le rouvrir, quel que soit le fichier. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ACCUEILLIR = 'Accueillir un nouveau collaborateur';

/** La barre du haut, où vivent « Enregistrer » et son repère. */
const barre = (p) => p.onglet.locator('header');
/** Enregistre le processus ouvert, et rend le fichier téléchargé. */
const enregistrer = (p) => p.telecharger(() => p.onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
/** Ouvre un fichier par « Ouvrir… », comme si on l'avait choisi dans la fenêtre du système. */
const ouvrir = async (p, chemin) => {
  await p.onglet.locator('input[type="file"]').setInputFiles(chemin);
  await p.attendre(300);
};
/** Une petite retouche du récit : un mot ajouté au premier « Fait quoi ? ». */
const retoucher = async (p, mot) => {
  const champ = p.onglet.getByRole('textbox', { name: 'Fait quoi ?' }).first();
  await champ.fill(`${await champ.inputValue()}${mot}`);
  await p.attendre(150);
};
const premierFaitQuoi = (p) => p.onglet.getByRole('textbox', { name: 'Fait quoi ?' }).first().inputValue();
/** Les processus de la liste « Processus » qui portent ce nom. */
const combienDans = async (p, nom) => {
  await p.onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
  const n = await p.onglet.getByRole('listbox').getByRole('option', { name: nom }).count();
  await p.onglet.keyboard.press('Escape');
  return n;
};
const dossier = () => mkdtempSync(join(tmpdir(), 'parcours-p08-'));

export const parcours = [
  {
    id: 'P08a',
    titre: 'Enregistrer, puis rouvrir le même fichier : identique, version différente (ne rien ouvrir, remplacer, copie), annuler',
    jouer: async (p) => {
      const { onglet } = p;
      const fichier = await enregistrer(p);
      p.verifier(fichier.nom === 'accueillir-un-nouveau-collaborateur.processus.json', `« Enregistrer » devait télécharger accueillir-un-nouveau-collaborateur.processus.json ; le fichier s'appelle ${fichier.nom}.`);
      const lu = JSON.parse(fichier.contenu);
      p.verifier(lu.format === 'atelier-de-processus/processus' && lu.processus?.nom === ACCUEILLIR, 'Le fichier enregistré devait porter le format de l’atelier et le processus « Accueillir un nouveau collaborateur ».');
      p.verifier(lu.appeles?.some((a) => a.nom === 'Commander auprès d’un fournisseur'), 'Le fichier devait nommer le processus appelé « Commander auprès d’un fournisseur ».');
      await p.voir('Enregistré', barre(p));
      await p.nePasVoir('Modifié depuis l’enregistrement', barre(p));

      // Une retouche : le repère le dit.
      const avant = await premierFaitQuoi(p);
      await retoucher(p, ' sans tarder');
      await p.voir('● Modifié depuis l’enregistrement', barre(p));

      // Annuler la fenêtre « Ouvrir… » ne change rien.
      await onglet.locator('summary', { hasText: /^Fichier/ }).click();
      await p.attendre(300);
      await p.capture('menu-fichier');
      // Rien de la page ne passe par-dessus le menu : on le sonde tous les 12 px.
      const perces = await onglet.evaluate(() => {
        const menu = document.querySelector('header details[open] > div');
        const r = menu.getBoundingClientRect();
        let n = 0;
        for (let x = r.left + 8; x < r.right - 8; x += 12) for (let y = r.top + 8; y < r.bottom - 8; y += 12) if (!menu.contains(document.elementFromPoint(x, y))) n++;
        return n;
      });
      p.verifier(perces === 0, `Rien ne devait recouvrir le menu « Fichier » : ${perces} points recouverts.`);
      const [fenetre] = await Promise.all([onglet.waitForEvent('filechooser'), onglet.locator('label', { hasText: 'Ouvrir…' }).click()]);
      await fenetre.setFiles([]);
      await p.attendre(200);
      p.verifier((await premierFaitQuoi(p)) === `${avant} sans tarder`, `Annuler l’ouverture ne devait rien changer au récit : attendu « ${avant} sans tarder », lu « ${await premierFaitQuoi(p)} ».`);
      await p.voir('● Modifié depuis l’enregistrement', barre(p));
      p.verifier(!(await onglet.getByRole('alert').count()), 'Annuler l’ouverture ne devait rien afficher.');

      // Rouvrir le fichier sur un processus retouché : trois choix.
      await ouvrir(p, fichier.chemin);
      const choix = onglet.getByRole('alert').filter({ hasText: 'dans une version différente de celle du fichier' });
      await p.voir(`L’atelier a déjà « ${ACCUEILLIR} », dans une version différente de celle du fichier.`, choix);
      for (const nom of ['Remplacer par le fichier', 'Ouvrir comme copie', 'Ne rien ouvrir'])
        p.verifier(await choix.getByRole('button', { name: nom }).isVisible(), `Pour une version différente, le choix « ${nom} » devait être proposé.`);
      await p.capture('version-differente');

      // « Ne rien ouvrir » : la retouche reste.
      await choix.getByRole('button', { name: 'Ne rien ouvrir' }).click();
      await p.attendre(150);
      p.verifier(!(await choix.count()), '« Ne rien ouvrir » devait refermer le bandeau.');
      p.verifier((await premierFaitQuoi(p)) === `${avant} sans tarder`, '« Ne rien ouvrir » ne devait pas toucher au récit retouché.');

      // « Remplacer par le fichier » : le récit revient à celui du fichier, et le repère dit « Enregistré ».
      await ouvrir(p, fichier.chemin);
      await choix.getByRole('button', { name: 'Remplacer par le fichier' }).click();
      await p.attendre(200);
      p.verifier((await premierFaitQuoi(p)) === avant, `« Remplacer par le fichier » devait rendre « ${avant} » ; le récit dit « ${await premierFaitQuoi(p)} ».`);
      await p.nePasVoir('Modifié depuis l’enregistrement', barre(p));
      await p.voir('Enregistré', barre(p));
      p.verifier((await combienDans(p, ACCUEILLIR)) === 1, 'Après « Remplacer », un seul « Accueillir un nouveau collaborateur » devait rester.');

      // Le même fichier, identique : il est simplement ouvert, sans question.
      await p.choisirProcessus(/Payer un fournisseur/);
      await ouvrir(p, fichier.chemin);
      p.verifier(!(await onglet.getByRole('alert').count()), 'Un fichier identique devait s’ouvrir sans question.');
      await p.voir(ACCUEILLIR, onglet.getByRole('combobox', { name: 'Processus', exact: true }));
      p.verifier((await combienDans(p, ACCUEILLIR)) === 1, 'Un fichier identique ne devait rien ajouter à la liste.');

      // « Ouvrir comme copie » : le processus du fichier entre à côté, la retouche reste.
      await retoucher(p, ' vite');
      await ouvrir(p, fichier.chemin);
      await choix.getByRole('button', { name: 'Ouvrir comme copie' }).click();
      await p.attendre(200);
      p.verifier((await combienDans(p, ACCUEILLIR)) === 2, '« Ouvrir comme copie » devait ajouter un second « Accueillir un nouveau collaborateur » à la liste.');
      p.verifier((await premierFaitQuoi(p)) === avant, 'La copie ouverte devait porter le récit du fichier.');
    },
  },
  {
    id: 'P08b',
    titre: 'Ouvrir un fichier inconnu, qui appelle un absent, invalide, d’une autre version, ou qui ferme une boucle',
    jouer: async (p) => {
      const { onglet } = p;
      const ici = dossier();
      const avis = onglet.getByRole('status').filter({ has: onglet.getByRole('button', { name: 'Compris' }) });
      const compris = async () => {
        await avis.getByRole('button', { name: 'Compris' }).click();
        await p.attendre(100);
      };
      const accueillir = JSON.parse((await enregistrer(p)).contenu);
      const ecrire = (nom, contenu) => {
        const chemin = join(ici, nom);
        writeFileSync(chemin, typeof contenu === 'string' ? contenu : JSON.stringify(contenu, null, 2));
        return chemin;
      };

      // Un processus que l'atelier n'a pas : il est ajouté, et ouvert.
      const inconnu = structuredClone(accueillir);
      inconnu.processus.id = 'proc-parcours-inconnu';
      inconnu.processus.nom = 'Accueillir un stagiaire';
      await ouvrir(p, ecrire('stagiaire.processus.json', inconnu));
      await p.voir('Accueillir un stagiaire', onglet.getByRole('combobox', { name: 'Processus', exact: true }));
      p.verifier((await combienDans(p, 'Accueillir un stagiaire')) === 1, 'Un processus inconnu devait être ajouté à la liste.');

      // Un processus qui en appelle un absent : l'avis le nomme.
      const orphelin = structuredClone(accueillir);
      orphelin.processus.id = 'proc-parcours-orphelin';
      orphelin.processus.nom = 'Accueillir un alternant';
      const appel = orphelin.processus.etapes[1].chemins[1].etapes[0];
      p.verifier(appel?.type === 'appel', 'Le deuxième chemin du parallèle d’« Accueillir » devait être un appel : le fichier d’essai ne peut pas se construire.');
      appel.processusId = 'proc-parcours-absent';
      orphelin.appeles = [{ id: 'proc-parcours-absent', nom: 'Archiver le dossier', service: 'Ressources humaines' }];
      await ouvrir(p, ecrire('alternant.processus.json', orphelin));
      await p.voir('Ce processus lance « Archiver le dossier », absent de cet atelier : ouvrez aussi son fichier.', avis);
      await p.voir('Accueillir un alternant', onglet.getByRole('combobox', { name: 'Processus', exact: true }));
      await compris();

      // Ce qui n'est pas un processus est refusé, avec une explication, sans rien changer.
      const refus = 'Ce fichier n’est pas le fichier d’un processus de l’atelier : rien n’a été ouvert.';
      await ouvrir(p, ecrire('notes.json', 'bonjour, ceci n’est pas du JSON'));
      await p.voir(refus, avis);
      await compris();
      await ouvrir(p, ecrire('autre.json', { format: 'un-autre-outil', donnees: [1, 2, 3] }));
      await p.voir(refus, avis);
      await compris();
      // D'une version que l'atelier ne sait pas lire.
      await ouvrir(p, ecrire('futur.processus.json', { ...accueillir, version: 99 }));
      await p.voir('Ce fichier vient d’une version de l’atelier que celle-ci ne sait pas lire : rien n’a été ouvert.', avis);
      await compris();
      await p.voir('Accueillir un alternant', onglet.getByRole('combobox', { name: 'Processus', exact: true }));

      // Une boucle d'appels créée par un fichier est refusée : « Commander » qui lancerait « Accueillir », qui le lance déjà.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const commander = JSON.parse((await enregistrer(p)).contenu);
      const accueil = accueillir.processus;
      commander.processus.etapes.push({ id: 'app-parcours-boucle', type: 'appel', processusId: accueil.id, acteur: 'Acheteur' });
      commander.appeles.push({ id: accueil.id, nom: accueil.nom, service: accueil.service });
      await ouvrir(p, ecrire('commander-boucle.processus.json', commander));
      await onglet.getByRole('alert').getByRole('button', { name: 'Remplacer par le fichier' }).click();
      await p.voir(
        '« Commander auprès d’un fournisseur » n’a pas été ouvert : il lance « Accueillir un nouveau collaborateur », qui le lance déjà. Une boucle d’appels ne finirait jamais.',
        avis,
      );
      // « Commander » n'appelle aucun processus : refusé, le fichier ne doit pas lui en avoir ajouté un.
      p.verifier(!(await onglet.getByRole('combobox', { name: 'Processus appelé' }).count()), 'Refusé, le fichier ne devait pas ajouter d’appel au récit de « Commander ».');
    },
  },
];
