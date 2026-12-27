// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { creerActivite, lireFichier, texteDuFichier, versFichier, type Atelier as AtelierDuDomaine, type FichierDeProcessus, type Processus } from '@atelier/domaine';
import { Atelier } from './Atelier';
import { RefusDuDossier, type AccesAuxDossiers, type DossierPartage } from './adaptateurs/dossier-partage';
import { nomDeFichier } from './composants/Exporter';
import { atelierDExemple } from './exemple';
import { compteur, processusAvec } from '../../../tests/appui/recits';

afterEach(cleanup);

/** Un dossier partagé tenu en mémoire : ce qu'un collègue y change se fait en touchant `fichiers`. */
const fauxDossier = (nom = 'Processus partagés') => {
  const fichiers = new Map<string, string>();
  const ecrits: string[] = [];
  const panne = { lister: false };
  const memoire: { connus: Readonly<Record<string, string>> } = { connus: {} };
  const dossier: DossierPartage = {
    nom,
    lister: async () => {
      if (panne.lister) throw new Error('dossier débranché');
      return [...fichiers].map(([n, texte]) => ({ nom: n, texte }));
    },
    lire: async (n) => fichiers.get(n) ?? null,
    ecrire: async (n, texte) => {
      ecrits.push(n);
      fichiers.set(n, texte);
    },
    memoriser: async (connus) => {
      memoire.connus = connus;
    },
  };
  return { dossier, fichiers, ecrits, panne, memoire };
};

const acces = (dossier: DossierPartage | null, retenu: Awaited<ReturnType<AccesAuxDossiers['retenu']>> = null): AccesAuxDossiers => ({
  choisir: async () => dossier,
  retenu: async () => retenu,
});

const fichierDe = (texte: string): FichierDeProcessus => {
  const lu = lireFichier(JSON.parse(texte));
  if (!lu.ok) throw new Error(lu.pourquoi);
  return lu.fichier;
};

/** Le texte du fichier d'un processus seul, comme un collègue l'aurait enregistré. */
const texteDe = (processus: Processus, atelier: AtelierDuDomaine = { processus: {} }): string =>
  texteDuFichier(versFichier({ processus: { ...atelier.processus, [processus.id]: processus } }, processus.id)!);

const monter = (dossiers: AccesAuxDossiers) => {
  const gen = compteur();
  const { atelier, ouvert } = atelierDExemple(gen);
  render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} dossiers={dossiers} />);
  return { atelier, ouvert: atelier.processus[ouvert]!, gen };
};

const compterProcessus = async (u: ReturnType<typeof userEvent.setup>) => {
  await u.click(screen.getByRole('combobox', { name: 'Processus' }));
  const n = within(screen.getByRole('listbox', { name: 'Processus' })).getAllByRole('option').length;
  await u.keyboard('{Escape}');
  return n;
};

const NOM_ACCUEIL = nomDeFichier('Accueillir un nouveau collaborateur', 'processus.json');
const noteDeFrais = (): Processus =>
  processusAvec(compteur(), [creerActivite(() => 'act-frais', 'Comptable', 'Contrôler la note de frais')], { id: 'proc-frais', nom: 'Rembourser une note de frais', service: 'Finance' });

/** « Menu », puis « Dossier partagé… ». */
const choisirLeDossier = async (u: ReturnType<typeof userEvent.setup>, entree = /^Dossier partagé…/) => {
  await u.click(screen.getByText('Menu', { selector: 'summary' }));
  await u.click(screen.getByRole('button', { name: entree }));
};

describe('le dossier partagé', () => {
  it('n’est pas proposé quand le navigateur ne sait pas écrire dans un dossier', () => {
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} />);
    expect(screen.queryByRole('button', { name: /^Dossier partagé…/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
  });

  it('sans accès aux dossiers, dit une fois que l’enregistrement est un téléchargement, et où écrire dans un dossier', async () => {
    const u = userEvent.setup();
    const telecharges: string[] = [];
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} telecharger={(nom) => telecharges.push(nom)} />);
    const bouton = screen.getByRole('button', { name: 'Enregistrer' });
    expect(bouton.getAttribute('title')).toMatch(/ne permet pas d’écrire dans un dossier partagé \(Chrome et Edge le permettent\)/);

    await u.click(bouton);
    expect(telecharges).toEqual([NOM_ACCUEIL]);
    expect(screen.getByRole('status').textContent).toMatch(/Enregistré par un téléchargement.*ouvrez l’atelier dans Chrome ou Edge/);
    await u.click(screen.getByRole('button', { name: 'Compris' }));

    // Une fois suffit : le second enregistrement ne le redit pas.
    await u.click(bouton);
    expect(telecharges).toHaveLength(2);
    expect(screen.queryByText(/Enregistré par un téléchargement/)).toBeNull();
  });

  it('avec accès aux dossiers, ne dit rien de tel : le dossier partagé est à un clic', async () => {
    const u = userEvent.setup();
    const telecharges: string[] = [];
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    render(
      <Atelier
        depart={atelier}
        ouvert={ouvert}
        gen={gen}
        apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
        telecharger={(nom) => telecharges.push(nom)}
        dossiers={acces(null)}
      />,
    );
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(telecharges).toEqual([NOM_ACCUEIL]);
    expect(screen.queryByText(/Enregistré par un téléchargement/)).toBeNull();
  });

  it('fait entrer les processus des collègues, et dit ce qu’il n’a pas pu ouvrir', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers } = fauxDossier();
    fichiers.set('note-de-frais.processus.json', texteDe(noteDeFrais()));
    fichiers.set('abime.processus.json', 'ceci n’est pas du JSON');
    monter(acces(dossier));
    const avant = await compterProcessus(u);

    await choisirLeDossier(u);
    const avis = await screen.findByRole('status');
    expect(avis.textContent).toMatch(/Dossier « Processus partagés » : 1 processus lu, 1 nouveau, 0 mis à jour\. Un fichier n’a pas pu être ouvert\./);
    expect(await compterProcessus(u)).toBe(avant + 1);
    // Le bouton porte désormais le nom du dossier : il le relit.
    expect(screen.getByRole('button', { name: 'Processus partagés' })).toBeTruthy();
  });

  it('enregistre le processus dans son fichier, une seule fois s’il n’a pas changé, et garde ce fichier s’il est renommé', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers, ecrits } = fauxDossier();
    const { atelier, ouvert } = monter(acces(dossier));
    await choisirLeDossier(u);
    await screen.findByRole('status');

    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Enregistré')).toBeTruthy();
    expect(fichiers.get(NOM_ACCUEIL)).toBe(texteDuFichier(versFichier(atelier, ouvert.id)!));
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(ecrits).toEqual([NOM_ACCUEIL]);

    await u.type(screen.getByLabelText('Nom du processus'), ' en CDI');
    expect(screen.getByText(/Modifié depuis l’enregistrement/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Enregistré')).toBeTruthy();
    expect(ecrits).toEqual([NOM_ACCUEIL, NOM_ACCUEIL]);
    expect(fichierDe(fichiers.get(NOM_ACCUEIL)!).processus.nom).toBe('Accueillir un nouveau collaborateur en CDI');
  });

  it('refuse d’écraser ce qu’un collègue a enregistré, et garde les deux versions', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers, ecrits } = fauxDossier();
    const { atelier, ouvert } = monter(acces(dossier));
    await choisirLeDossier(u);
    await screen.findByRole('status');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText('Enregistré');
    const avant = await compterProcessus(u);

    // Le collègue enregistre sa version ; de notre côté, on modifie la nôtre.
    const duCollegue = texteDe({ ...ouvert, resultat: 'Collaborateur accueilli et équipé' }, atelier);
    fichiers.set(NOM_ACCUEIL, duCollegue);
    await u.type(screen.getByLabelText('Nom du processus'), ' en CDI');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));

    const alerte = await screen.findByRole('alert');
    expect(alerte.textContent).toMatch(/a changé dans le dossier depuis que vous l’avez ouvert/);
    expect(fichiers.get(NOM_ACCUEIL)).toBe(duCollegue);
    expect(ecrits).toHaveLength(1);

    // « Plus tard » ne tranche rien : l'enregistrement reste refusé.
    await u.click(within(alerte).getByRole('button', { name: 'Plus tard' }));
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await u.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Garder les deux' }));

    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Accueillir un nouveau collaborateur en CDI (ma version)');
    expect(screen.getByRole('status').textContent).toMatch(/Votre version est gardée à côté/);
    expect(await compterProcessus(u)).toBe(avant + 1);
    // La copie est un autre processus : elle s'enregistre dans son propre fichier, sans toucher à celui du collègue.
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText('Enregistré');
    expect(ecrits).toHaveLength(2);
    expect(ecrits[1]).not.toBe(NOM_ACCUEIL);
    expect(fichiers.get(NOM_ACCUEIL)).toBe(duCollegue);
  });

  it('relit le dossier : met à jour ce qu’on n’a pas touché, garde la saisie en cours, et demande pour le reste', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers, ecrits } = fauxDossier();
    const { atelier, ouvert } = monter(acces(dossier));
    await choisirLeDossier(u);
    await screen.findByRole('status');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText('Enregistré');
    const relire = () => u.click(screen.getByRole('button', { name: 'Processus partagés' }));

    // Le collègue change le résultat ; nous n'avions rien modifié : sa version entre.
    fichiers.set(NOM_ACCUEIL, texteDe({ ...ouvert, resultat: 'Collaborateur accueilli et équipé' }, atelier));
    await relire();
    expect((await screen.findByRole('status')).textContent).toMatch(/1 processus lu, 0 nouveau, 1 mis à jour/);
    expect(screen.getByLabelText(/C’est réussi quand/)).toHaveProperty('value', 'Collaborateur accueilli et équipé');

    // Notre saisie en cours n'est pas un conflit tant que le fichier n'a pas bougé.
    await u.type(screen.getByLabelText('Nom du processus'), ' en CDI');
    await relire();
    expect((await screen.findByRole('status')).textContent).toMatch(/0 nouveau, 0 mis à jour/);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Accueillir un nouveau collaborateur en CDI');

    // Les deux ont changé : on demande, et prendre la version du dossier remet tout d'accord.
    const duCollegue = texteDe({ ...ouvert, resultat: 'Collaborateur opérationnel' }, atelier);
    fichiers.set(NOM_ACCUEIL, duCollegue);
    await relire();
    await u.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Prendre la version du dossier' }));
    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Accueillir un nouveau collaborateur');
    expect(screen.getByLabelText(/C’est réussi quand/)).toHaveProperty('value', 'Collaborateur opérationnel');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(ecrits).toHaveLength(1);
    expect(fichiers.get(NOM_ACCUEIL)).toBe(duCollegue);
  });

  it('prend un autre nom de fichier quand un collègue a pris le sien pour un autre processus', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers, ecrits } = fauxDossier();
    monter(acces(dossier));
    await choisirLeDossier(u);
    await screen.findByRole('status');
    const autre = texteDe(noteDeFrais());
    fichiers.set(NOM_ACCUEIL, autre);

    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText('Enregistré');
    expect(fichiers.get(NOM_ACCUEIL)).toBe(autre);
    expect(ecrits).toEqual([NOM_ACCUEIL.replace('.processus.json', '-2.processus.json')]);
  });

  it('rouvre d’un clic le dossier de la dernière visite, et dit quand la permission est refusée', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers } = fauxDossier('Processus RH');
    fichiers.set('note-de-frais.processus.json', texteDe(noteDeFrais()));
    let permission = false;
    monter(acces(dossier, { nom: 'Processus RH', connus: {}, rouvrir: async () => (permission ? dossier : null) }));

    const bouton = await screen.findByRole('button', { name: 'Rouvrir « Processus RH »' });
    await u.click(bouton);
    expect((await screen.findByRole('status')).textContent).toMatch(/n’a pas reçu la permission/);
    permission = true;
    await u.click(bouton);
    expect((await screen.findByText(/Dossier « Processus RH » : 1 processus lu, 1 nouveau/)).textContent).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Rouvrir/ })).toBeNull();
  });

  it('dit que rien n’a été écrit quand le dossier ne répond plus, et prévient avant de supprimer', async () => {
    const u = userEvent.setup();
    const { dossier, panne } = fauxDossier();
    monter(acces(dossier, { nom: 'Ancien', connus: {}, rouvrir: async () => null }));
    // On peut choisir un autre dossier que celui de la dernière visite.
    await screen.findByRole('button', { name: /^Rouvrir/ });
    await choisirLeDossier(u, /^Choisir un autre dossier partagé/);
    await screen.findByRole('status');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText('Enregistré');

    await u.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(screen.getByRole('dialog').textContent).toMatch(/Son fichier reste dans le dossier partagé/);
    await u.keyboard('{Escape}');

    panne.lister = true;
    await u.click(screen.getByRole('button', { name: 'Processus partagés' }));
    expect((await screen.findByText(/Le dossier partagé n’a pas répondu : rien n’a été écrit\..*Détail pour l’essai : Error : dossier débranché/)).textContent).toBeTruthy();
  });

  it('supprime aussi du dossier quand le dossier le permet, après l’avoir dit ; s’il refuse, rien ne bouge', async () => {
    const u = userEvent.setup();
    const { dossier } = fauxDossier();
    const retires: string[] = [];
    let refuse = true;
    const { ouvert } = monter({
      ...acces(dossier),
      retrait: {
        explication: (id) => (id === ouvert.id ? 'Il part à la corbeille du dossier.' : null),
        retirer: async (id) => {
          if (refuse) throw new RefusDuDossier('Un collègue vient de l’enregistrer.');
          retires.push(id);
        },
      },
    });
    const avant = await compterProcessus(u);
    const supprimer = async () => {
      await u.click(screen.getByRole('button', { name: 'Supprimer' }));
      const dialogue = screen.getByRole('dialog');
      expect(dialogue.textContent).toContain('Il part à la corbeille du dossier.');
      expect(dialogue.textContent).not.toMatch(/définitivement|reste dans le dossier partagé/);
      await u.type(within(dialogue).getByRole('textbox'), 'SUPPRIMER');
      await u.click(within(dialogue).getByRole('button', { name: 'Supprimer' }));
    };
    await supprimer();
    // Un refus se lit tel quel : ce n'est pas une panne.
    expect((await screen.findByRole('status')).textContent).toMatch(/^Un collègue vient de l’enregistrer\./);
    expect(await compterProcessus(u)).toBe(avant);

    refuse = false;
    await supprimer();
    await vi.waitFor(() => expect(retires).toEqual([ouvert.id]));
    expect(await compterProcessus(u)).toBe(avant - 1);
  });

  it('retient d’une visite à l’autre ce qu’il savait du dossier : pas de faux conflit au retour', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers, memoire } = fauxDossier('Processus RH');
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const accueil = atelier.processus[ouvert]!;
    // Visite précédente : le fichier a été écrit tel quel, puis on a continué la saisie sans enregistrer.
    const ecrit = texteDe(accueil, atelier);
    fichiers.set(NOM_ACCUEIL, ecrit);
    const modifie = { ...atelier, processus: { ...atelier.processus, [ouvert]: { ...accueil, nom: 'Accueillir un nouveau collaborateur en CDI' } } };
    render(
      <Atelier
        depart={modifie}
        ouvert={ouvert}
        gen={gen}
        apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
        dossiers={acces(dossier, { nom: 'Processus RH', connus: { [NOM_ACCUEIL]: ecrit }, rouvrir: async () => dossier })}
      />,
    );
    await u.click(await screen.findByRole('button', { name: 'Rouvrir « Processus RH »' }));
    expect((await screen.findByText(/1 processus lu, 0 nouveau, 0 mis à jour/)).textContent).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Accueillir un nouveau collaborateur en CDI');
    // Ce qu'on sait du dossier est retenu pour la prochaine visite.
    expect(memoire.connus).toEqual({ [NOM_ACCUEIL]: ecrit });
  });

  it('au retour, prend la version d’un collègue si l’on n’avait pas touché au processus', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers } = fauxDossier('Processus RH');
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const accueil = atelier.processus[ouvert]!;
    fichiers.set(NOM_ACCUEIL, texteDe({ ...accueil, resultat: 'Collaborateur équipé par le collègue' }, atelier));
    render(
      <Atelier
        depart={atelier}
        ouvert={ouvert}
        gen={gen}
        apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
        dossiers={acces(dossier, { nom: 'Processus RH', connus: { [NOM_ACCUEIL]: texteDe(accueil, atelier) }, rouvrir: async () => dossier })}
      />,
    );
    await u.click(await screen.findByRole('button', { name: 'Rouvrir « Processus RH »' }));
    expect((await screen.findByText(/1 processus lu, 0 nouveau, 1 mis à jour/)).textContent).toBeTruthy();
    expect(screen.getByLabelText(/C’est réussi quand/)).toHaveProperty('value', 'Collaborateur équipé par le collègue');
  });

  it('signe l’enregistrement, ne resigne pas sans changement, et montre l’avancement', async () => {
    const u = userEvent.setup();
    const { dossier, fichiers, ecrits } = fauxDossier();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    let heure = 9;
    render(
      <Atelier
        depart={atelier}
        ouvert={ouvert}
        gen={gen}
        apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
        dossiers={acces(dossier)}
        maintenant={() => `2026-12-13T${String(heure++).padStart(2, '0')}:00`}
      />,
    );
    await choisirLeDossier(u);
    await screen.findByRole('status');

    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Enregistré sans nom/);
    expect(screen.getByText('Modifié le 13/12/2026 à 09:00')).toBeTruthy();

    await u.type(screen.getByLabelText('Vous signez'), 'Camille');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    // Le nom vient d'être dit : l'enregistrement sans nom se signe, et l'invite ne revient pas.
    expect(ecrits).toHaveLength(2);
    expect(fichierDe(fichiers.get(NOM_ACCUEIL)!).processus.modification?.par).toBe('Camille');
    expect(screen.queryByText(/Enregistré sans nom/)).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(ecrits).toHaveLength(2);

    await u.selectOptions(screen.getByLabelText('Avancement'), 'a-relire');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/^Modifié par Camille le 13\/12\/2026/)).toBeTruthy();
    expect(screen.getByText('Enregistré')).toBeTruthy();
    const ecrit = fichierDe(fichiers.get(NOM_ACCUEIL)!).processus;
    expect(ecrit.avancement).toBe('a-relire');
    expect(ecrit.modification?.par).toBe('Camille');

    await u.click(screen.getByRole('combobox', { name: 'Processus' }));
    expect(within(screen.getByRole('listbox', { name: 'Processus' })).getByRole('option', { name: /À relire/ })).toBeTruthy();
  });

  // Le défaut constaté au travail : au retour, le dossier n'était que retenu, et « Enregistrer » téléchargeait le
  // fichier ; le navigateur demandait alors d'écraser le fichier déjà là, à chaque fois.
  describe('au retour, quand le dossier n’est que retenu', () => {
    const monterAuRetour = (rouvrir: () => Promise<DossierPartage | null>, connus: Readonly<Record<string, string>> = {}) => {
      const telecharges: string[] = [];
      const gen = compteur();
      const { atelier, ouvert } = atelierDExemple(gen);
      render(
        <Atelier
          depart={atelier}
          ouvert={ouvert}
          gen={gen}
          apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
          telecharger={(nom) => telecharges.push(nom)}
          dossiers={acces(null, { nom: 'Processus RH', connus, rouvrir })}
        />,
      );
      return { atelier, ouvert: atelier.processus[ouvert]!, telecharges };
    };

    it('« Enregistrer » rouvre le dossier et y écrit, sans rien télécharger', async () => {
      const u = userEvent.setup();
      const { dossier, fichiers, ecrits } = fauxDossier('Processus RH');
      const { telecharges } = monterAuRetour(async () => dossier);
      await screen.findByRole('button', { name: 'Rouvrir « Processus RH »' });

      await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
      await screen.findByText('Enregistré');
      expect(ecrits).toEqual([NOM_ACCUEIL]);
      expect(telecharges).toEqual([]);
      // Le dossier est maintenant ouvert : le second enregistrement va au même fichier, sans rien redemander.
      expect(screen.getByRole('button', { name: 'Processus RH' })).toBeTruthy();
      await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect(ecrits).toEqual([NOM_ACCUEIL]);
      expect(fichierDe(fichiers.get(NOM_ACCUEIL)!).processus.nom).toBe('Accueillir un nouveau collaborateur');
    });

    it('n’écrase pas ce qu’un collègue a enregistré entre-temps : le dossier est relu avant d’écrire', async () => {
      const u = userEvent.setup();
      const { dossier, fichiers, ecrits } = fauxDossier('Processus RH');
      const gen = compteur();
      const { atelier, ouvert } = atelierDExemple(gen);
      const lu = texteDe(atelier.processus[ouvert]!, atelier);
      const duCollegue = texteDe({ ...atelier.processus[ouvert]!, nom: 'Accueillir un collaborateur, version RH' }, atelier);
      fichiers.set(NOM_ACCUEIL, duCollegue);
      const { telecharges } = monterAuRetour(async () => dossier, { [NOM_ACCUEIL]: lu });
      await screen.findByRole('button', { name: 'Rouvrir « Processus RH »' });

      // On modifie le processus, puis on enregistre : les deux versions se sont croisées.
      await u.type(screen.getByLabelText('Nom du processus'), ' !');
      await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect((await screen.findByText(/a changé dans le dossier depuis que vous l’avez ouvert/)).textContent).toMatch(/Rien n’a été écrasé/);
      expect(fichiers.get(NOM_ACCUEIL)).toBe(duCollegue);
      expect(ecrits).toEqual([]);
      expect(telecharges).toEqual([]);
    });

    it('dit que la permission est refusée, et ne télécharge rien à la place', async () => {
      const u = userEvent.setup();
      const { telecharges } = monterAuRetour(async () => null);
      await screen.findByRole('button', { name: 'Rouvrir « Processus RH »' });

      await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect((await screen.findByRole('status')).textContent).toMatch(/n’a pas reçu la permission/);
      expect(telecharges).toEqual([]);
      expect(screen.queryByText('Enregistré')).toBeNull();
    });
  });
});
