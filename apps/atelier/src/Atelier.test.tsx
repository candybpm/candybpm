// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exporterEnBpmn } from '@atelier/projections';
import { Atelier } from './Atelier';
import { atelierDExemple } from './exemple';
import { nomDeFichier } from './composants/Exporter';
import { compteur } from '../../../tests/appui/recits';

afterEach(cleanup);

/** Ouvre la liste des processus, vers le bas, et choisit celui qu'on nomme. */
const choisirProcessus = async (u: ReturnType<typeof userEvent.setup>, nom: RegExp | string, etiquette = 'Processus') => {
  await u.click(screen.getByRole('combobox', { name: etiquette }));
  await u.click(within(screen.getByRole('listbox', { name: etiquette })).getByRole('option', { name: nom }));
};
const compterProcessus = async (u: ReturnType<typeof userEvent.setup>, etiquette = 'Processus') => {
  await u.click(screen.getByRole('combobox', { name: etiquette }));
  const n = within(screen.getByRole('listbox', { name: etiquette })).getAllByRole('option').length;
  await u.keyboard('{Escape}');
  return n;
};

const ouvrir = () => {
  const gen = compteur();
  const { atelier, ouvert } = atelierDExemple(gen);
  render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} aujourdhui={() => '2026-12-12'} />);
};

describe('l’écran de l’atelier', () => {
  it('montre le récit et le schéma calculé du processus ouvert', () => {
    ouvrir();

    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Accueillir un nouveau collaborateur');
    expect(screen.getByRole('button', { name: /Activité\. Manager fait ce travail : « Accueillir le collaborateur »/ })).toBeTruthy();
  });

  it('dessine l’étape racontée, et sait l’annuler', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Archiver le dossier');

    expect(screen.getByRole('button', { name: /fait ce travail : « Archiver le dossier »/ })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    expect(screen.queryByRole('button', { name: /Archiver le dossier/ })).toBeNull();
  });

  it('ne déplie rien tant que la souris est enfoncée dans un champ : la page ne glisse pas sous le clic', async () => {
    const u = userEvent.setup();
    ouvrir();
    const champ = [...document.querySelectorAll<HTMLElement>('[data-etape] [data-phrase] textarea')].at(-1)!;
    const etape = champ.closest('[data-etape]')!;

    await u.pointer({ keys: '[MouseLeft>]', target: champ });
    expect(document.activeElement).toBe(champ);
    expect(etape.hasAttribute('data-choisi')).toBe(false);

    await u.pointer({ keys: '[/MouseLeft]', target: champ });
    expect(etape.hasAttribute('data-choisi')).toBe(true);
  });

  it('raconte une reprise : on fait, on vérifie, et la boucle se dessine', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On vérifie, et l’on recommence/ }));
    await u.keyboard('Le bilan est-il validé ?');
    await u.click(screen.getByRole('button', { name: /\+ Quel travail peut avoir à être refait/ }));
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Rédiger le bilan');
    await u.clear(screen.getByLabelText('Réponse qui fait recommencer'));
    await u.type(screen.getByLabelText('Réponse qui fait recommencer'), 'À revoir');

    expect(screen.getByRole('button', { name: /Passerelle exclusive, entrée de boucle\./ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /contrôle\s:\s«\sLe bilan est-il validé \?\s»\. Sur\s«\sOui\s», on poursuit\s; sur\s«\sÀ revoir\s»/ })).toBeTruthy();
    expect(screen.getByText('puis on refait le travail ci-dessus.')).toBeTruthy();

    // Une troisième réponse sort de la boucle : on l'écrit, on dit où elle mène, et la croix la retire.
    const boucle = within(screen.getByText('puis on refait le travail ci-dessus.').closest('li')!);
    expect(boucle.queryByRole('button', { name: 'Retirer ce chemin' })).toBeNull();
    await u.click(boucle.getByRole('button', { name: '+ Une autre réponse possible' }));
    await u.type(boucle.getByLabelText('Réponse'), 'Abandon');
    expect(boucle.queryByRole('button', { name: 'Sinon' })).toBeNull();
    await u.click(within(boucle.getByRole('group', { name: 'Après « Abandon » :' })).getByRole('radio', { name: /le processus se termine sur/ }));
    expect(screen.getByRole('button', { name: /contrôle.*Le bilan est-il validé.*sur\s«\sAbandon\s», on sort de la boucle par un autre chemin/ })).toBeTruthy();
    await u.click(boucle.getByRole('button', { name: 'Retirer ce chemin' }));
    expect(screen.queryByRole('button', { name: /on sort de la boucle par un autre chemin/ })).toBeNull();
  });

  it('fait remonter un problème d’un sous-processus, que son bord rattrape pour le traiter à côté', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    // Hors d'un sous-processus, on ne fait pas remonter de problème : rien ne le rattraperait.
    await u.click(screen.getByRole('button', { name: /^On prévient/ }));
    expect(screen.queryByRole('radio', { name: 'le responsable, d’un problème' })).toBeNull();
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On regroupe, on réutilise/ }));
    await u.keyboard('Archiver le dossier');
    await u.click(screen.getByRole('button', { name: /\+ Quelle est la première étape du sous-processus/ }));
    await u.click(screen.getByRole('button', { name: /^On prévient/ }));
    await u.click(screen.getByRole('radio', { name: 'le responsable, d’un problème' }));
    await u.click(screen.getByLabelText('Quel problème fait-on remonter ?'));
    await u.keyboard('Pièce introuvable');

    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    expect(schema.getByRole('button', { name: /^Événement intermédiaire d’escalade émis\..*Pièce introuvable.*ne prévoit rien pour la rattraper/ })).toBeTruthy();
    // Le sous-processus choisi propose de dire ce qu'on fait quand un problème remonte.
    await u.click(screen.getByLabelText('Quel sous-processus ?'));
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'un problème remonte' }));
    expect(schema.getByRole('button', { name: /^Escalade de bordure non interruptive\./ })).toBeTruthy();
    expect(schema.getByRole('button', { name: /^Événement intermédiaire d’escalade émis\..*la rattrape/ })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    expect(screen.queryByRole('button', { name: 'un problème remonte' })).toBeNull();
    await u.keyboard('{Escape}');
    // Son chemin est hors du cadre : on y raconte ce qu'on fait, chacun avec son « Qui ? ».
    await u.click(screen.getByRole('button', { name: /Qui le traite, et que fait-on \?/ }));
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Chercher la pièce');
    expect(schema.getByRole('button', { name: /« Chercher la pièce »/ })).toBeTruthy();
    expect(screen.getByText('Puis ce chemin s’arrête là ; le sous-processus, lui, a continué.')).toBeTruthy();
  });

  it('fait échouer un sous-processus sur un chemin, et son bord rattrape l’échec pour faire autre chose', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On regroupe, on réutilise/ }));
    await u.keyboard('Instruire le dossier');
    await u.click(screen.getByRole('button', { name: /\+ Quelle est la première étape du sous-processus/ }));
    await u.click(screen.getByRole('button', { name: /Les chemins se séparent/ }));
    await u.keyboard('Les pièces sont-elles complètes ?');
    // Dans le cadre, un chemin ne termine pas le processus : il peut faire échouer le sous-processus.
    const non = screen.getAllByRole('group', { name: /Après « Non »/ }).at(-1)!;
    expect(within(non).queryByRole('radio', { name: /le processus se termine sur/ })).toBeNull();
    await u.click(within(non).getByRole('radio', { name: /le sous-processus échoue sur/ }));
    await u.type(within(non).getByLabelText('Sur quoi le sous-processus échoue-t-il ?'), 'Pièces manquantes');
    expect(within(non).queryByRole('group', { name: /Ce qui est encore en cours ailleurs/ })).toBeNull();

    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    expect(schema.getByRole('button', { name: /^Événement de fin erreur\..*Pièces manquantes.*personne ne le traite/ })).toBeTruthy();
    // Le sous-processus choisi propose de dire ce qu'on fait quand il échoue, à côté de l'escalade.
    await u.click(screen.getByLabelText('Quel sous-processus ?'));
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    expect(screen.getByRole('button', { name: 'un problème remonte' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'ça échoue' }));
    expect(screen.queryByRole('button', { name: 'ça échoue' })).toBeNull();
    expect(screen.getByText('Si le sous-processus échoue :')).toBeTruthy();
    expect(schema.getByRole('button', { name: /^Erreur de bordure\..*« Instruire le dossier » échoue/ })).toBeTruthy();
    expect(schema.getByRole('button', { name: /^Événement de fin erreur\..*rattrape cet échec/ })).toBeTruthy();
    // Le chemin du bord, hors du cadre, peut terminer le processus.
    await u.click(screen.getAllByRole('radio', { name: /le processus se termine sur/ }).at(-1)!);
    expect(screen.getAllByLabelText('Nom de cette issue').length).toBeGreaterThan(0);
    await u.click(screen.getByRole('button', { name: 'Retirer ce que l’on fait quand le sous-processus échoue' }));
    expect(schema.queryByRole('button', { name: /^Erreur de bordure/ })).toBeNull();
  });

  it('raconte « selon le cas » : des chemins à condition, un losange à rond, qu’on déroule en choisissant lesquels suivre', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /Les chemins se séparent/ }));
    await u.click(screen.getByRole('radio', { name: 'un ou plusieurs' }));
    await u.click(screen.getAllByLabelText('Que regarde-t-on pour savoir quels chemins suivre ?').at(-1)!);
    await u.keyboard('Que faut-il prévoir ?');
    const conditions = screen.getAllByLabelText('Condition de ce chemin');
    await u.type(conditions.at(-2)!, 'Un badge');
    await u.type(conditions.at(-1)!, 'Un véhicule');
    expect(screen.getAllByText(/Chaque chemin dont la condition est vraie est suivi/).length).toBeGreaterThan(0);

    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    expect(schema.getByRole('button', { name: /^Passerelle inclusive\..*« Que faut-il prévoir \? ».*« Un badge », « Un véhicule »/ })).toBeTruthy();
    await u.click(screen.getAllByRole('button', { name: '+ Un autre cas possible' }).at(-1)!);
    expect(screen.getAllByLabelText('Condition de ce chemin')).toHaveLength(conditions.length + 1);
  });

  it('marque « Sinon » sur un chemin : la flèche se barre, le losange le lit, et « Annuler » le défait d’un coup', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /Les chemins se séparent/ }));
    await u.keyboard('Le dossier est-il urgent ?');
    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    const losange = () => schema.getByRole('button', { name: /« Le dossier est-il urgent \? »/ }).getAttribute('aria-label') ?? '';
    const barrees = () => document.querySelectorAll('[data-par-defaut]').length;
    const avant = barrees();
    const deux = () => {
      const etape = screen.getByDisplayValue('Le dossier est-il urgent ?').closest<HTMLElement>('li[data-etape]')!;
      return within(etape).getAllByRole('button', { name: 'Sinon' });
    };
    expect(deux().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);

    await u.click(deux()[1]!);
    expect(deux().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(screen.getAllByText('Dans tous les autres cas').length).toBeGreaterThan(0);
    expect(barrees()).toBe(avant + 1);
    expect(losange()).toContain('on suit le chemin par défaut, « Non »');

    // Un seul à la fois : le désigner sur l'autre le lève ici.
    await u.click(deux()[0]!);
    expect(deux().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(barrees()).toBe(avant + 1);

    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    expect(barrees()).toBe(avant);
    expect(losange()).not.toContain('par défaut');
  });

  it('écarte un conseil du coach avec un motif obligatoire, le garde consultable, et le rétablit', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Gérer le dossier');
    const nom = /^Écarter… «\u00a0gérer\u00a0» est trop vague/;
    await u.click(screen.getByRole('button', { name: nom }));
    const motif = screen.getByLabelText('Pourquoi ne vaut-il pas ici ?');
    expect(document.activeElement).toBe(motif);
    expect(screen.getByRole('button', { name: 'Écarter ce conseil' })).toHaveProperty('disabled', true);

    // Échap renonce : rien n'a changé.
    await u.keyboard('{Escape}');
    expect(screen.queryByLabelText('Pourquoi ne vaut-il pas ici ?')).toBeNull();
    await u.click(screen.getByRole('button', { name: nom }));
    await u.keyboard('C’est notre mot{Enter}');
    expect(screen.queryByRole('button', { name: nom })).toBeNull();
    expect(screen.getByText(/^Conseil écarté\./)).toBeTruthy();
    // Le focus revient sur l'étape, pas en haut de la page.
    expect(document.activeElement).not.toBe(document.body);

    expect(screen.getByText('Motif : C’est notre mot · 2026-12-12')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'sur « Gérer le dossier »' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /^Rétablir : .*est trop vague/ }));
    expect(screen.queryByText('Conseils écartés')).toBeNull();
    expect(screen.getByRole('button', { name: nom })).toBeTruthy();
  });

  it('raconte un document qu’une activité produit ou lit : une feuille au-dessus d’elle, que le schéma explique', async () => {
    const u = userEvent.setup();
    ouvrir();
    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));

    await u.click(screen.getByDisplayValue('Accueillir le collaborateur'));
    await u.click(screen.getByRole('button', { name: /^Avec quoi/ }));
    await u.click(screen.getByRole('button', { name: 'un document qu’on produit' }));
    // Sans nom, le coach demande lequel ; le champ du nom a le focus.
    expect(screen.getAllByText('Quel document ?').length).toBeGreaterThan(0);
    await u.keyboard('Livret d’accueil');
    expect(screen.getByLabelText('Quel document ?')).toHaveProperty('value', 'Livret d’accueil');
    expect(schema.getByRole('button', { name: /« Accueillir le collaborateur ».*Elle produit le document « Livret d’accueil »/ })).toBeTruthy();

    // Lu plutôt que produit : la phrase change, et le livret vient d'ailleurs.
    await u.selectOptions(screen.getByLabelText('Ce document est-il lu ou produit ?'), 'lu');
    expect(schema.getByRole('button', { name: /Elle s’appuie sur le document « Livret d’accueil », venu d’ailleurs/ })).toBeTruthy();

    await u.click(screen.getByRole('button', { name: 'Retirer ce document' }));
    expect(screen.queryByLabelText('Quel document ?')).toBeNull();
    expect(schema.queryByRole('button', { name: /Livret d’accueil/ })).toBeNull();
  });

  it('ajoute une précision à une étape : un crochet relié par des pointillés, que le schéma lit avec elle', async () => {
    const u = userEvent.setup();
    ouvrir();
    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));

    await u.click(screen.getByDisplayValue('Accueillir le collaborateur'));
    await u.click(screen.getByRole('button', { name: /^Avec quoi/ }));
    await u.click(screen.getByRole('button', { name: 'une précision' }));
    // Vide, la note dessine un crochet qui ne dit rien : le coach demande ce qu'elle dit.
    expect(screen.getAllByText('Que dit cette note ?').length).toBeGreaterThan(0);
    await u.type(screen.getByLabelText('Quelle précision ?'), 'Le badge est prêt la veille');
    expect(schema.getByRole('button', { name: /«\sAccueillir le collaborateur\s».*Une note précise\s:\s«\sLe badge est prêt la veille\s»/ })).toBeTruthy();

    await u.click(screen.getByRole('button', { name: 'Retirer cette note' }));
    expect(screen.queryByLabelText('Quelle précision ?')).toBeNull();
    expect(schema.queryByRole('button', { name: /Une note précise/ })).toBeNull();
  });

  it('raconte un sous-processus : ses étapes chez son acteur, dans un cadre, que l’on replie en un « + »', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On regroupe, on réutilise/ }));
    await u.keyboard('Archiver le dossier');
    expect(screen.getByRole('button', { name: /^Sous-processus déplié\./ })).toBeTruthy();

    await u.click(screen.getByRole('button', { name: /\+ Quelle est la première étape du sous-processus/ }));
    // Dedans, on n'ouvre pas un second sous-processus.
    expect(screen.queryByRole('button', { name: /On regroupe/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Classer les pièces');

    // L'acteur de l'étape est celui du sous-processus : montré, pas demandé.
    expect(screen.getAllByTitle(/un sous-processus tient dans un seul couloir/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /« Classer les pièces ».*fait partie du sous-processus/ })).toBeTruthy();
    // Au clavier, le sous-processus vient à sa place dans le fil : juste après l'étape qui le précède, son cadre puis
    // son cercle de début, avant ses étapes.
    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    const arrets = schema.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? '');
    const rang = arrets.findIndex((a) => a.startsWith('Sous-processus déplié.'));
    expect(arrets[rang - 1]).toMatch(/Faire le bilan d’intégration/);
    expect(arrets[rang + 1]).toMatch(/^Début du sous-processus\. Le contenu de «\s?Archiver le dossier\s?»/);
    expect(arrets[rang + 2]).toMatch(/Classer les pièces/);
    // Un clic sur le cadre le choisit : son arrêt et son cercle de début le disent tous deux.
    await u.click(document.querySelector('[data-cadre] rect')!);
    expect(schema.getByRole('button', { name: /^Sous-processus déplié\./ }).getAttribute('aria-pressed')).toBe('true');
    expect(schema.getByRole('button', { name: /^Début du sous-processus\./ }).getAttribute('aria-pressed')).toBe('true');

    await u.click(screen.getByRole('radio', { name: 'replié' }));
    expect(screen.getByRole('button', { name: /^Sous-processus replié\./ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /« Classer les pièces »/ })).toBeNull();
    expect(document.querySelector('[data-cadre]')).toBeNull();
    // Le repli s'annule seul, sans emporter ce qu'on a écrit avant.
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    expect(screen.getByRole('button', { name: /« Classer les pièces »/ })).toBeTruthy();
  });

  it('raconte ce qu’un logiciel fait seul : un engrenage, un couloir au nom du logiciel', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /^On fait quelque chose/ }));
    await u.click(screen.getByRole('radio', { name: 'un logiciel, seul' }));
    await u.click(screen.getAllByLabelText('Fait quoi ?').at(-1)!);
    await u.keyboard('Créer le compte informatique');
    const qui = screen.getAllByLabelText('Quel logiciel ?');
    expect(qui).toHaveLength(1);
    await u.type(qui[0]!, 'Annuaire');

    expect(screen.getByRole('button', { name: /^Tâche de service\. Annuaire fait ce travail seul, sans que personne n’intervienne\s:\s«\sCréer le compte informatique\s»/ })).toBeTruthy();
    // On s'est trompé : c'est quelqu'un qui le fait. Le mot change, le texte reste.
    await u.click(screen.getByRole('radio', { name: 'une personne' }));
    expect(screen.getByRole('button', { name: /^Activité\. Annuaire fait ce travail\s:\s«\sCréer le compte informatique\s»/ })).toBeTruthy();
    expect(screen.queryByLabelText('Quel logiciel ?')).toBeNull();
    await u.click(screen.getByRole('radio', { name: 'une personne, à l’écran' }));
    expect(screen.getByRole('button', { name: /^Tâche utilisateur\. Annuaire fait ce travail à l’écran/ })).toBeTruthy();
    await u.click(screen.getByRole('radio', { name: 'une personne, à la main' }));
    expect(screen.getByRole('button', { name: /^Tâche manuelle\. Annuaire fait ce travail à la main/ })).toBeTruthy();
  });

  it('prévoit ce qu’on fait si un travail prend trop de temps ou échoue : un événement sur le bord du rectangle', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Envoyer le contrat');
    // « Et si… ? » ouvre ses mots ; un mot posé referme la question.
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'le temps passe' }));
    expect(screen.queryByRole('button', { name: 'le temps passe' })).toBeNull();
    await u.keyboard('8 jours sans signature');
    expect(screen.getByRole('button', { name: /^Minuterie de bordure\. Si le travail\s«\sEnvoyer le contrat\s»\sdépasse le délai\s«\s8 jours sans signature\s»/ })).toBeTruthy();
    // Le secours se raconte comme un chemin, et se termine ou reprend la suite.
    await u.click(screen.getByRole('button', { name: /Que fait-on à la place/ }));
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Relancer le candidat');
    expect(screen.getByRole('button', { name: /^Activité\. .*«\sRelancer le candidat\s»/ })).toBeTruthy();

    await u.click(screen.getByRole('button', { name: /^Activité\. .*«\sEnvoyer le contrat\s»/ }));
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'ça échoue' }));
    await u.keyboard('Adresse inconnue');
    expect(screen.getByRole('button', { name: /^Erreur de bordure\. Si le travail\s«\sEnvoyer le contrat\s»\séchoue/ })).toBeTruthy();
    await u.click(screen.getAllByRole('radio', { name: /le processus se termine sur/ }).at(-1)!);
    expect(screen.getAllByLabelText('Nom de cette issue').length).toBeGreaterThan(0);

    // Retirer l'imprévu retire son événement du schéma.
    await u.click(screen.getAllByRole('button', { name: 'Retirer cet imprévu' }).at(-1)!);
    expect(screen.queryByRole('button', { name: /^Erreur de bordure/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Minuterie de bordure\. / })).toBeTruthy();
  });

  it('envoie un message en cours de route, et peut finir en en envoyant un : l’enveloppe pleine', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /^On prévient/ }));
    expect(screen.getAllByText(/Quel message envoie-t-on/).length).toBeGreaterThan(0);
    await u.keyboard('Bilan envoyé au collaborateur');
    expect(screen.getByRole('button', { name: /^Événement intermédiaire de message émis\. .*«\sBilan envoyé au collaborateur\s»/ })).toBeTruthy();

    const borne = document.querySelector<HTMLElement>('[data-borne="resultat"]')!;
    const choix = within(within(borne).getByRole('group', { name: /S’achève/ }));
    expect(choix.getByRole('radio', { name: /simplement/ })).toHaveProperty('checked', true);
    await u.click(choix.getByRole('radio', { name: /en envoyant un message/ }));
    expect(screen.getByRole('button', { name: /^Événement de fin message\. / })).toBeTruthy();
    await u.click(choix.getByRole('radio', { name: /simplement/ }));
    expect(screen.queryByRole('button', { name: /^Événement de fin message\. / })).toBeNull();
  });

  it('nomme celui avec qui l’on échange un message : sa piscine apparaît, reliée par un flux de message', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /^On prévient/ }));
    await u.keyboard('Contrat signé');
    // Sans partenaire, le coach le repère ; aucune piscine encore.
    expect(screen.getAllByText(/Avec qui échange-t-on ce message/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('img', { name: /Piscine de\s«\sLa banque\s»/ })).toBeNull();
    const aQui = screen.getAllByRole('combobox', { name: 'À qui part ce message, hors du processus ?' }).at(-1)!;
    await u.type(aQui, 'La banque');
    expect(screen.getByRole('img', { name: /^Piscine de\s«\sLa banque\s», hors du processus/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Événement intermédiaire de message émis\. .*Le message part vers\s«\sLa banque\s»/ })).toBeTruthy();
    expect(screen.queryAllByText(/Avec qui échange-t-on ce message/)).toHaveLength(0);
    // La légende les explique, une fois l'enveloppe relâchée.
    await u.click(document.querySelector<SVGElement>('svg[role="group"]')!);
    await u.click(screen.getByRole('button', { name: /Les symboles de ce schéma/ }));
    expect(screen.getByRole('button', { name: /Piscine \(participant\)/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Flux de message/ })).toBeTruthy();
    // Effacé, le partenaire disparaît avec sa piscine.
    await u.clear(aQui);
    expect(screen.queryByRole('img', { name: /Piscine de\s«\sLa banque\s»/ })).toBeNull();

    // La fin qui envoie un message dit aussi à qui.
    const borne = document.querySelector<HTMLElement>('[data-borne="resultat"]')!;
    await u.click(within(within(borne).getByRole('group', { name: /S’achève/ })).getByRole('radio', { name: /en envoyant un message/ }));
    await u.type(within(borne).getByRole('combobox', { name: 'À qui part ce message, hors du processus ?' }), 'Le collaborateur');
    expect(screen.getByRole('img', { name: /^Piscine de\s«\sLe collaborateur\s»/ })).toBeTruthy();
  });

  it('dit ce qui déclenche le processus : le cercle de début prend une horloge ou une enveloppe', async () => {
    const u = userEvent.setup();
    ouvrir();
    const borne = document.querySelector<HTMLElement>('[data-borne="declencheur"]')!;
    const choix = within(within(borne).getByRole('group', { name: /Déclenché par/ }));
    expect(choix.getByRole('radio', { name: /un événement/ })).toHaveProperty('checked', true);
    expect(screen.getByRole('button', { name: /^Événement de début\. / })).toBeTruthy();

    // Un déclencheur qui parle de calendrier : le coach suggère l'horloge.
    const champ = within(borne).getByLabelText('Tout commence quand');
    await u.clear(champ);
    await u.type(champ, 'Chaque lundi matin');
    expect(within(borne).getAllByText(/Est-ce le calendrier qui le lance/).length).toBeGreaterThan(0);

    await u.click(choix.getByRole('radio', { name: /le calendrier/ }));
    expect(screen.getByRole('button', { name: /^Événement de début minuterie\. Tout commence à une date/ })).toBeTruthy();
    expect(within(borne).queryByText(/Est-ce le calendrier qui le lance/)).toBeNull();

    await u.click(choix.getByRole('radio', { name: /un message/ }));
    expect(screen.getByRole('button', { name: /^Événement de début message\. / })).toBeTruthy();
    await u.click(choix.getByRole('radio', { name: /un événement/ }));
    expect(screen.getByRole('button', { name: /^Événement de début\. / })).toBeTruthy();
  });

  it('relance sans interrompre : une minuterie en pointillés, un chemin qui s’achève de lui-même', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Valider le budget');
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'le temps passe' }));
    await u.click(screen.getAllByRole('radio', { name: 'continue, et l’on relance' }).at(-1)!);
    await u.click(screen.getAllByLabelText('Au bout de combien de temps relance-t-on ?').at(-1)!);
    // Le coach demande quand relancer tant que le délai n'est pas dit.
    expect(screen.getAllByText(/Au bout de combien de temps relance-t-on/).length).toBeGreaterThan(0);
    await u.keyboard('3 jours sans réponse');
    expect(screen.getByRole('button', { name: /^Minuterie de bordure non interruptive\. Si le travail\s«\sValider le budget\s»\sn’est pas fini/ })).toBeTruthy();

    // Ni « on reprend la suite » ni « le processus se termine » : la relance s'achève d'elle-même.
    // La dernière : celle de l'exemple, sur « Ouvrir les accès », vient avant.
    const relance = [...document.querySelectorAll<HTMLElement>('[data-imprevu="relance"]')].at(-1)!;
    expect(within(relance).queryAllByRole('radio', { name: /reprend la suite|se termine/ })).toHaveLength(0);
    expect((within(relance).getByRole('radio', { name: 'une fois' }) as HTMLInputElement).checked).toBe(true);
    expect(within(relance).getByText(/Puis la relance s’arrête là/)).toBeTruthy();
    await u.click(within(relance).getByRole('button', { name: /Que fait-on pour relancer/ }));
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Relancer le directeur');
    expect(screen.getByRole('button', { name: /^Activité\. .*«\sRelancer le directeur\s»/ })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Événement de fin\. La relance s’achève ici/ }).length).toBeGreaterThan(0);

    await u.click(within(relance).getByRole('button', { name: 'Retirer cette relance' }));
    expect(screen.queryByRole('button', { name: /^Minuterie de bordure non interruptive\. Si le travail\s«\sValider le budget/ })).toBeNull();
  });

  it('raconte un message qui arrive pendant le travail : il l’arrête, ou se traite à côté, et vient de quelqu’un', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Préparer la commande');
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'un message arrive' }));
    expect(screen.queryByRole('button', { name: 'un message arrive' })).toBeNull();
    // Le coach demande quel message tant qu'il n'est pas dit ; le champ a le focus.
    expect(screen.getAllByText(/Quel message peut arriver/).length).toBeGreaterThan(0);
    await u.keyboard('Annulation du client');
    expect(screen.getByRole('button', { name: /^Message de bordure\. Si ce message arrive pendant le travail\s«\sPréparer la commande\s»/ })).toBeTruthy();

    const message = [...document.querySelectorAll<HTMLElement>('[data-imprevu="message"]')].at(-1)!;
    // Par défaut il arrête le travail : on choisit l'issue, comme pour un délai.
    expect((within(message).getByRole('radio', { name: 's’arrête' }) as HTMLInputElement).checked).toBe(true);
    await u.type(within(message).getByLabelText('Qui envoie ce message, hors du processus ?'), 'Le client');
    expect(screen.getByRole('button', { name: /^Message de bordure\..*Le message vient de\s«\sLe client\s»/ })).toBeTruthy();
    // Un nom court s'écrit en entier : pas d'infobulle. Un nom coupé la reçoit, avec le nom complet.
    expect(document.querySelector('[data-bande="Le client"] > title')).toBeNull();
    await u.type(within(message).getByLabelText('Qui envoie ce message, hors du processus ?'), ' professionnel de Lyon');
    expect(document.querySelector('[data-bande="Le client professionnel de Lyon"] > title')?.textContent).toBe('Le client professionnel de Lyon');

    // Traité à côté : les pointillés, et plus d'issue à choisir.
    await u.click(within(message).getByRole('radio', { name: 'continue' }));
    expect(screen.getByRole('button', { name: /^Message de bordure non interruptif\..*sans arrêter le travail/ })).toBeTruthy();
    expect(within(message).queryAllByRole('radio', { name: /reprend la suite|se termine/ })).toHaveLength(0);
    expect(within(message).getByText(/Puis le message est traité/)).toBeTruthy();

    await u.click(within(message).getByRole('button', { name: 'Retirer ce message' }));
    expect(screen.queryByRole('button', { name: /^Message de bordure/ })).toBeNull();
  });

  it('relance qui se répète : à chaque délai, le libellé dit le rythme et le coach le rappelle', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Valider le budget');
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'le temps passe' }));
    await u.click(screen.getAllByRole('radio', { name: 'continue, et l’on relance' }).at(-1)!);
    await u.click(screen.getAllByLabelText('Au bout de combien de temps relance-t-on ?').at(-1)!);
    await u.keyboard('Tous les 3 jours sans réponse');
    const relance = [...document.querySelectorAll<HTMLElement>('[data-imprevu="relance"]')].at(-1)!;
    // Le délai dit un rythme, mais la relance ne part qu'une fois : le coach le repère.
    expect(screen.getAllByText(/Relance-t-on à chaque délai/).length).toBeGreaterThan(0);

    await u.click(within(relance).getByRole('radio', { name: 'à chaque délai' }));
    expect((within(relance).getByRole('radio', { name: 'à chaque délai' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryAllByText(/Relance-t-on à chaque délai/)).toHaveLength(0);
    expect(within(relance).getByText(/une autre repartira au prochain délai/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Minuterie de bordure non interruptive\. Si le travail\s«\sValider le budget\s».*minuterie à cycle/ })).toBeTruthy();

    // Sans rythme dans le libellé, le coach demande lequel : le symbole ne le montre pas.
    const delai = within(relance).getByRole('textbox', { name: /délai|relance/i });
    await u.clear(delai);
    await u.type(delai, '3 jours sans réponse');
    expect(screen.getAllByText(/À quel rythme relance-t-on/).length).toBeGreaterThan(0);

    await u.click(within(relance).getByRole('radio', { name: 'une fois' }));
    expect(screen.queryAllByText(/À quel rythme relance-t-on/)).toHaveLength(0);
    expect(within(relance).getByText(/Puis la relance s’arrête là/)).toBeTruthy();
  });

  it('attend le premier de plusieurs événements : un losange à pentagone, puis une attente par chemin', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /^On attend/ }));
    await u.click(screen.getByRole('radio', { name: 'l’un ou l’autre, au premier arrivé' }));
    expect(screen.getAllByRole('button', { name: /^Passerelle basée sur les événements\. .*attend 2 événements à la fois/ }).length).toBeGreaterThan(0);
    const champs = screen.getAllByRole('textbox', { name: 'Qu’attend-on ?' });
    await u.type(champs.at(-2)!, 'Réponse du candidat');
    expect(screen.getByRole('button', { name: /^Attente d’un message\. Si ce message arrive en premier,\s«\sRéponse du candidat\s»/ })).toBeTruthy();
    // Le symbole d'un événement est une liste : enveloppe, horloge ou feuille lignée. Le second chemin les essaie toutes.
    const natures = screen.getAllByRole('combobox', { name: 'Une réponse, une date ou une condition' });
    await u.selectOptions(natures.at(-1)!, 'condition');
    expect(screen.getByRole('button', { name: /^Attente d’une condition\. Si cette condition devient vraie en premier/ })).toBeTruthy();
    await u.selectOptions(natures.at(-1)!, 'message');
    expect(screen.getAllByRole('button', { name: /^Attente d’un message\. Si ce message arrive en premier/ })).toHaveLength(2);
    await u.selectOptions(natures.at(-1)!, 'echeance');
    await u.type(screen.getAllByRole('textbox', { name: 'Qu’attend-on ?' }).at(-1)!, '10 jours sans réponse');
    expect(screen.getByRole('button', { name: /^Attente d’une échéance\. Si cette échéance arrive en premier,\s«\s10 jours sans réponse\s»/ })).toBeTruthy();
    await u.click(screen.getAllByRole('button', { name: '+ Un autre événement possible' }).at(-1)!);
    expect(screen.getAllByRole('button', { name: /attend 3 événements à la fois/ }).length).toBeGreaterThan(0);
  });

  it('fait refaire un travail pour chaque élément d’une liste : trois barres en bas du rectangle', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /On fait quelque chose/ }));
    await u.keyboard('Vérifier le stock');
    await u.click(screen.getByRole('button', { name: /^Plusieurs fois/ }));
    await u.click(screen.getByRole('button', { name: 'pour chaque élément d’une liste' }));
    expect(screen.queryByRole('button', { name: /^Plusieurs fois/ })).toBeNull();
    // Le champ « Pour chaque quoi ? » a le focus : on écrit tout de suite.
    await u.keyboard('ligne de la commande');
    expect(screen.getByRole('button', { name: /^Activité multi-instance, en parallèle\. .*«\sVérifier le stock\s»\. Il est refait pour chaque\s«\sligne de la commande\s», tous en même temps/ })).toBeTruthy();
    await u.selectOptions(screen.getAllByRole('combobox', { name: 'Dans quel ordre ?' }).at(-1)!, 'a-la-suite');
    expect(screen.getByRole('button', { name: /^Activité multi-instance, séquentielle\. .*Vérifier le stock/ })).toBeTruthy();

    // Ne le faire qu'une fois : les barres disparaissent, la question revient.
    await u.click(screen.getAllByRole('button', { name: 'Ne le faire qu’une fois' }).at(-1)!);
    expect(screen.queryByRole('button', { name: /^Activité multi-instance.*Vérifier le stock/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Plusieurs fois/ })).toBeTruthy();
  });

  it('Entrée passe au champ suivant, comme Tab ; un clic dans le schéma amène l’étape en haut du récit', async () => {
    const u = userEvent.setup();
    const defiler = vi.fn();
    Element.prototype.scrollIntoView = defiler;
    ouvrir();

    const nom = screen.getByLabelText('Nom du processus');
    await u.click(nom);
    await u.keyboard('{Enter}');
    expect(document.activeElement).not.toBe(nom);
    // « Pour le bénéfice de » : une zone de texte d'une ligne, qui passe à la ligne plutôt que d'être rognée.
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
    // Le champ suivant dans la page, celui que Tab aurait choisi.
    const champs = [...document.querySelectorAll('input, select, textarea')];
    expect(champs.indexOf(document.activeElement!)).toBe(champs.indexOf(nom) + 1);

    defiler.mockClear();
    await u.click(screen.getByRole('button', { name: /^Activité\. Manager fait ce travail\s:\s«\sAccueillir le collaborateur\s»/ }));
    const bloc = document.querySelector('[data-choisi]')!;
    expect(bloc.querySelector('input')).toHaveProperty('value', 'Manager');
    expect(defiler.mock.contexts).toContain(bloc);
    expect(defiler).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    // jsdom ne défile pas : on retire la doublure pour les autres essais.
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('ajoute les exemples du jour à côté des processus existants, sans rien remplacer', async () => {
    const u = userEvent.setup();
    ouvrir();
    expect(await compterProcessus(u)).toBe(4);

    await u.click(screen.getByRole('combobox', { name: 'Processus' }));
    await u.click(screen.getByRole('button', { name: /Ajouter les exemples/ }));

    expect(await compterProcessus(u)).toBe(8);
    expect(screen.getByRole('status').textContent).toMatch(/4 processus d’exemple ajoutés\. 4 portaient le nom d’un de vos processus : ils sont marqués « exemple à jour »\./);
    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Accueillir un nouveau collaborateur (exemple à jour)');
    // Les appels entre exemples restent justes : l'accueil lance la commande ajoutée avec lui, pas l'ancienne.
    expect(screen.getAllByRole('button', { name: /Commander auprès d’un fournisseur \(exemple à jour\)/ }).length).toBeGreaterThan(0);
    // Un seul geste : on l'annule d'un coup.
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    expect(await compterProcessus(u)).toBe(4);
  });

  it('apprend à lire le symbole choisi', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getByRole('button', { name: /Passerelle exclusive\. La question/ }));

    expect(screen.getByRole('complementary', { name: 'Lire le schéma' }).textContent).toContain('un seul des chemins qui en sortent est suivi');
  });

  it('bascule en anglais, en mode nuit, et met le récit à droite, d’un clic chacun', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getByRole('button', { name: 'Switch to English' }));
    await u.click(screen.getByRole('button', { name: 'Switch to night mode' }));
    await u.click(screen.getByRole('button', { name: 'Move the story to the right' }));

    expect(screen.getByRole('button', { name: 'New' })).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe('nuit');
    const zones = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(zones.indexOf('The diagram')).toBeLessThan(zones.indexOf('The story'));
    expect(screen.getByRole('button', { name: /Exclusive gateway\. The question/ })).toBeTruthy();
  });

  it('passe l’exemple intact dans la langue choisie, et le laisse tel quel dès qu’on y a touché', async () => {
    const u = userEvent.setup();
    ouvrir();

    await u.click(screen.getByRole('button', { name: 'Switch to English' }));
    expect(screen.getByLabelText('Process name')).toHaveProperty('value', 'Welcome a new employee');
    // Ce n'est pas un geste de la personne : rien à annuler.
    expect(screen.getByRole('button', { name: /Undo/ })).toHaveProperty('disabled', true);

    await u.clear(screen.getByLabelText('Process name'));
    await u.type(screen.getByLabelText('Process name'), 'Welcome an intern');
    await u.click(screen.getByRole('button', { name: 'Passer en français' }));
    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Welcome an intern');
  });

  it('renomme partout sans rien décider seul : rien de coché d’avance, et seuls les endroits cochés changent', async () => {
    const u = userEvent.setup();
    ouvrir();
    await u.click(screen.getByRole('combobox', { name: 'Processus' }));
    await u.click(screen.getByRole('button', { name: 'Renommer partout…' }));
    const fenetre = within(screen.getByRole('dialog', { name: 'Renommer partout' }));
    const ancien = fenetre.getByRole('combobox', { name: 'Nom à remplacer' });
    const nouveau = fenetre.getByRole('combobox', { name: 'Nouveau nom' });

    // « Le fournisseur » est partenaire dans deux processus, et bénéficiaire de l'un d'eux : trois endroits.
    await u.selectOptions(ancien, 'Le fournisseur');
    expect(fenetre.getAllByRole('checkbox')).toHaveLength(3);
    expect(fenetre.getAllByRole('checkbox').every((c) => !(c as HTMLInputElement).checked)).toBe(true);
    await u.type(nouveau, 'Le prestataire{Enter}');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(fenetre.getByRole('button', { name: 'Renommer' })).toHaveProperty('disabled', true);

    await u.click(fenetre.getByRole('checkbox', { name: /^Commander auprès/ }));
    expect(fenetre.getByRole('status').textContent).toBe('« Le fournisseur » devient « Le prestataire » à un endroit sur 3. Les 2 autres ne changent pas.');
    await u.click(fenetre.getByRole('button', { name: 'Renommer à un endroit' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Processus' }));
    await choisirProcessus(u, /^Commander auprès/);
    expect(screen.getAllByDisplayValue('Le prestataire').length).toBeGreaterThan(0);
    expect(screen.queryAllByDisplayValue('Le fournisseur')).toHaveLength(0);
    await choisirProcessus(u, /^Payer un fournisseur/);
    expect(screen.getAllByDisplayValue('Le fournisseur').length).toBeGreaterThan(0);
  });

  it('changer de nom à remplacer décoche tout, et Échap ne change rien', async () => {
    const u = userEvent.setup();
    ouvrir();
    await u.click(within(screen.getByRole('list', { name: /intervien/i })).getByRole('button', { name: /^Manager/ }));
    await u.click(screen.getByRole('button', { name: 'Renommer « Manager » partout…' }));
    const fenetre = within(screen.getByRole('dialog'));
    expect(fenetre.getByRole('combobox', { name: 'Nom à remplacer' })).toHaveProperty('value', 'Manager');
    await u.type(fenetre.getByRole('combobox', { name: 'Nouveau nom' }), 'Chargé RH');
    expect(fenetre.getByText('« Chargé RH » y intervient déjà : les deux couloirs n’en feront plus qu’un.')).toBeTruthy();
    await u.click(fenetre.getByRole('checkbox'));
    await u.selectOptions(fenetre.getByRole('combobox', { name: 'Nom à remplacer' }), 'Acheteur');
    expect(fenetre.getByRole('checkbox')).toHaveProperty('checked', false);

    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveProperty('disabled', true);
  });

  it('dit, au bout d’un chemin, si l’on reprend la suite ou si le processus se termine', async () => {
    const u = userEvent.setup();
    ouvrir();

    const groupes = screen.getAllByRole('group', { name: /Après « Oui »/ });
    await u.click(within(groupes[0]!).getByLabelText('le processus se termine sur'));

    expect(screen.getAllByLabelText('Nom de cette issue').length).toBeGreaterThan(1);
  });

  it('un chemin peut en rejoindre un autre : la seule étape possible est prise d’un clic, et tout se défait', async () => {
    const u = userEvent.setup();
    ouvrir();
    const apresOui = () => screen.getAllByRole('group', { name: /Après « Oui »/ })[0]!;
    const annuler = () => screen.getByRole('button', { name: 'Annuler' });

    await u.click(within(apresOui()).getByRole('radio', { name: 'on rejoint' }));
    const choix = within(apresOui()).getByRole('combobox', { name: 'Étape que l’on rejoint' }) as HTMLSelectElement;
    // Une seule étape convient dans cet exemple : elle est prise d'office.
    const possibles = [...choix.options].filter((o) => o.value);
    expect(possibles).toHaveLength(1);
    expect(choix.value).toBe(possibles[0]!.value);
    expect(within(apresOui()).getByRole('radio', { name: 'on rejoint' })).toHaveProperty('checked', true);
    expect(annuler()).toHaveProperty('disabled', false);

    await u.click(within(apresOui()).getByRole('radio', { name: 'on reprend la suite' }));
    expect(within(apresOui()).queryByRole('combobox', { name: 'Étape que l’on rejoint' })).toBeNull();
  });

  it('une fin peut arrêter tout ce qui est encore en cours : d’office dans une branche menée en même temps', async () => {
    const u = userEvent.setup();
    ouvrir();
    const terminal = () => screen.queryAllByRole('button', { name: /^Événement de fin terminal\. / });

    // Au bout d'un chemin de décision : le choix se fait, le cercle prend un disque plein.
    const apresOui = screen.getAllByRole('group', { name: /Après « Oui »/ })[0]!;
    await u.click(within(apresOui).getByLabelText('le processus se termine sur'));
    const reste = within(within(apresOui).getByRole('group', { name: /Ce qui est encore en cours ailleurs/ }));
    expect(reste.getByRole('radio', { name: /va à son terme/ })).toHaveProperty('checked', true);
    expect(terminal()).toHaveLength(0);
    await u.click(reste.getByRole('radio', { name: /s’arrête aussi/ }));
    expect(terminal()).toHaveLength(1);
    await u.click(reste.getByRole('radio', { name: /va à son terme/ }));
    expect(terminal()).toHaveLength(0);

    // Dans une branche « en même temps », une fin arrête tout d'office : il n'y a rien à choisir.
    const parallele = [...document.querySelectorAll<HTMLElement>('li[data-chemin]')].find((li) => /^D’un côté/.test(li.textContent ?? ''))!;
    await u.click(within(parallele).getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    await u.click(screen.getByRole('button', { name: /Les chemins se séparent/ }));
    await u.keyboard('Le poste est-il supprimé ?');
    const apres = within(parallele).getAllByRole('group', { name: /Après « Oui »/ })[0]!;
    await u.click(within(apres).getByLabelText('le processus se termine sur'));
    expect(within(apres).queryByRole('group', { name: /Ce qui est encore en cours ailleurs/ })).toBeNull();
    expect(within(apres).getByText(/Les autres branches menées en même temps s’arrêtent aussi/)).toBeTruthy();
    expect(terminal()).toHaveLength(1);

    // Le résultat aussi peut arrêter tout.
    const borne = document.querySelector<HTMLElement>('[data-borne="resultat"]')!;
    await u.click(within(within(borne).getByRole('group', { name: /S’achève/ })).getByRole('radio', { name: /en arrêtant tout/ }));
    expect(terminal()).toHaveLength(2);
  });

  it('conseille sans bloquer : le titre sur la ligne, le pourquoi quand on choisit l’étape', async () => {
    const u = userEvent.setup();
    ouvrir();

    expect(screen.getByText(/faire.{1,4}est trop vague/)).toBeTruthy();
    expect(screen.queryByText(/Un verbe générique cache plusieurs activités/)).toBeNull();
    await u.click(screen.getByText(/faire.{1,4}est trop vague/));
    expect(screen.getByText(/Un verbe générique cache plusieurs activités/)).toBeTruthy();
    expect(screen.getByText(/\d+ passages de relais entre acteurs/)).toBeTruthy();
  });

  it('dit le refus du domaine quand on supprime un processus encore appelé', async () => {
    const u = userEvent.setup();
    ouvrir();

    await choisirProcessus(u, 'Commander auprès d’un fournisseur');
    await u.click(screen.getByRole('button', { name: 'Supprimer' }));
    await u.type(screen.getByRole('textbox', { name: /tapez SUPPRIMER/ }), 'SUPPRIMER');
    await u.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(screen.getByRole('alert').textContent).toContain('il est encore appelé par « Accueillir un nouveau collaborateur »');
  });

  it('ne supprime qu’après avoir tapé le mot demandé, SUPPRIMER en français, DELETE en anglais', async () => {
    const u = userEvent.setup();
    ouvrir();
    const avant = await compterProcessus(u);

    await u.click(screen.getByRole('button', { name: 'Supprimer' }));
    const fenetre = within(screen.getByRole('dialog', { name: /Supprimer\s«\sAccueillir un nouveau collaborateur\s»/ }));
    const confirmer = fenetre.getByRole('button', { name: 'Supprimer définitivement' });
    expect(confirmer).toHaveProperty('disabled', true);
    await u.keyboard('supprimer');
    expect(confirmer).toHaveProperty('disabled', true);
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await compterProcessus(u)).toBe(avant);

    await u.click(screen.getByRole('button', { name: 'Switch to English' }));
    await u.click(screen.getByRole('button', { name: 'Delete' }));
    await u.keyboard('SUPPRIMER');
    expect(screen.getByRole('button', { name: 'Delete for good' })).toHaveProperty('disabled', true);
    await u.clear(screen.getByRole('textbox', { name: /type DELETE/ }));
    await u.keyboard('DELETE{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await compterProcessus(u, 'Process')).toBe(avant - 1);
  });

  it('ouvre la liste des processus vers le bas et la parcourt au clavier', async () => {
    const u = userEvent.setup();
    ouvrir();
    const choix = screen.getByRole('combobox', { name: 'Processus' });

    choix.focus();
    await u.keyboard('{ArrowDown}');
    expect(choix.getAttribute('aria-expanded')).toBe('true');
    const liste = within(screen.getByRole('listbox', { name: 'Processus' }));
    expect(liste.getByRole('option', { selected: true }).textContent).toBe('Accueillir un nouveau collaborateur');
    expect(liste.getByRole('group', { name: 'Achats' })).toBeTruthy();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();

    // Au-dessus de l'accueil : les deux processus de la comptabilité, puis la commande.
    await u.keyboard('{ArrowDown}{ArrowUp}{ArrowUp}{ArrowUp}{Enter}');
    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Commander auprès d’un fournisseur');
    await u.click(choix);
    await u.click(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('replie le récit pour laisser toute la place au schéma, et met le schéma en plein écran', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    let prevenir: (actif: boolean) => void = () => {};
    const pleinEcran = { basculer: vi.fn(() => prevenir(true)), suivre: (f: (actif: boolean) => void) => ((prevenir = f), () => {}) };
    render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} pleinEcran={pleinEcran} />);

    await u.click(screen.getByRole('button', { name: /Replier le récit/ }));
    expect(screen.queryByRole('region', { name: 'Le récit' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Déplier le récit' }));
    expect(screen.getByRole('region', { name: 'Le récit' })).toBeTruthy();

    await u.click(screen.getByRole('button', { name: 'Schéma en plein écran' }));
    expect(pleinEcran.basculer).toHaveBeenCalledWith(screen.getByRole('region', { name: 'Le schéma' }));
    expect(screen.getByRole('button', { name: /Quitter le plein écran/ })).toBeTruthy();
  });

  it('exporte le schéma en BPMN et la procédure rédigée, sans rien relire', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const telecharger = vi.fn();
    render(
      <Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} telecharger={telecharger} />,
    );

    await u.click(screen.getByText('Ce processus'));
    expect(screen.getByText(/L’export part sans revenir/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /Le schéma en BPMN 2\.0/ }));
    await u.click(screen.getByText('Ce processus'));
    await u.click(screen.getByRole('button', { name: /La procédure rédigée/ }));

    const [[bpmn, xml, typeBpmn], [md, texte]] = telecharger.mock.calls as [[string, string, string], [string, string, string]];
    expect([bpmn, typeBpmn]).toEqual(['accueillir-un-nouveau-collaborateur.bpmn', 'application/xml']);
    expect(xml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<bpmn:definitions /);
    expect(md).toBe('accueillir-un-nouveau-collaborateur.md');
    expect(texte).toMatch(/^# Accueillir un nouveau collaborateur\n/);

    // La procédure montre l'image du schéma, et l'image sort avec elle.
    expect(texte).toContain('\n![Schéma : Accueillir un nouveau collaborateur](accueillir-un-nouveau-collaborateur.svg)\n');
    expect(telecharger).toHaveBeenCalledTimes(3);
    await u.click(screen.getByText('Ce processus'));
    await u.click(screen.getByRole('button', { name: /Le schéma en image/ }));
    const [svg, image, typeSvg] = telecharger.mock.calls[3] as [string, string, string];
    expect([svg, typeSvg]).toEqual(['accueillir-un-nouveau-collaborateur.svg', 'image/svg+xml']);
    expect(telecharger.mock.calls[2]).toEqual([svg, image, typeSvg]);
    const dessin = new DOMParser().parseFromString(image, 'image/svg+xml').documentElement;
    expect(dessin.querySelector('title')?.textContent).toBe('Accueillir un nouveau collaborateur');
    expect(dessin.textContent).toContain('Manager');
    expect(image).not.toMatch(/var\(|color-mix|class=|tabindex|aria-|data-|halo/);

    const menu = screen.getByText('Ce processus').closest('details')!;
    await u.click(screen.getByText('Ce processus'));
    expect(menu.open).toBe(true);
    await u.keyboard('{Escape}');
    expect(menu.open).toBe(false);
    await u.click(screen.getByText('Ce processus'));
    await u.click(screen.getByLabelText('Nom du processus'));
    expect(menu.open).toBe(false);
  });

  it('laisse une page bâtie sur l’atelier dire ce que deviennent les réglages d’un fichier, et remplacer une sortie', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const xml = exporterEnBpmn(atelier, ouvert)!.replace('<bpmn:definitions ', '<bpmn:definitions xmlns:camunda="http://camunda.org/schema/1.0/bpmn" ').replace('<bpmn:task ', '<bpmn:task camunda:class="x" ');
    const props = { depart: atelier, ouvert, gen, apparence: { langue: 'fr', theme: 'jour', recitADroite: false }, telecharger: vi.fn() } as const;
    const importer = () => u.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, new File([xml], 'regle.bpmn'));

    const { unmount } = render(<Atelier {...props} aLImport={() => null} />);
    await importer();
    expect(await screen.findByText(/l’atelier ne les garde pas/)).toBeTruthy();
    unmount();

    const aLImport = vi.fn(() => ['Réglages bien rangés.']);
    const agir = vi.fn();
    render(<Atelier {...props} aLImport={aLImport} sortiesEnPlus={() => [{ cle: 'bpmn', titre: 'Le schéma réglé', aide: '', agir }]} />);
    await importer();
    expect(await screen.findByText('Réglages bien rangés.')).toBeTruthy();
    expect(screen.queryByText(/l’atelier ne les garde pas/)).toBeNull();
    expect(aLImport).toHaveBeenCalledWith(expect.objectContaining({ texte: xml, fichier: 'regle.bpmn', langue: 'fr' }));
    await u.click(screen.getByText('Ce processus'));
    expect(screen.queryByRole('button', { name: /Le schéma en BPMN 2\.0/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: /Le schéma réglé/ }));
    expect(agir).toHaveBeenCalled();
  });

  it('laisse une page bâtie sur l’atelier ajouter ses sorties au menu, et n’en ajoute aucune seul', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const agir = vi.fn();
    const props = { depart: atelier, ouvert, gen, apparence: { langue: 'fr', theme: 'jour', recitADroite: false }, telecharger: vi.fn() } as const;
    const choix = () => within(screen.getByText('Ce processus').closest('details')!).getAllByRole('button').length;

    const { unmount } = render(<Atelier {...props} />);
    await u.click(screen.getByText('Ce processus'));
    const seul = choix();
    unmount();

    render(<Atelier {...props} sortiesEnPlus={(quoi) => [{ cle: 'x', titre: `Autre sortie de ${quoi.nom}`, aide: 'Pour voir', agir: () => agir(quoi.processusId) }]} />);
    await u.click(screen.getByText('Ce processus'));
    expect(choix()).toBe(seul + 1);
    await u.click(screen.getByRole('button', { name: /Autre sortie de Accueillir un nouveau collaborateur/ }));
    expect(agir).toHaveBeenCalledWith(ouvert);
    expect(screen.getByText('Ce processus').closest('details')!.open).toBe(false);
  });

  it('laisse une page bâtie sur l’atelier ajouter une vue, qui ouvre et renomme comme lui', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const autre = Object.values(atelier.processus).find((p) => p.id !== ouvert)!;
    render(
      <Atelier
        depart={atelier}
        ouvert={ouvert}
        gen={gen}
        apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
        aCoteDuChoix={(dans) => (
          <>
            <button onClick={() => dans.ouvrir(autre.id)}>Aller ailleurs</button>
            <button onClick={() => dans.renommer(autre.service, 'Service neuf', [{ processusId: autre.id, role: 'service' }])}>Changer le service</button>
            <output aria-label="Vu">{`${dans.langue} ${dans.atelier.processus[autre.id]!.service}`}</output>
            <output aria-label="À l’écran">{dans.ouvert}</output>
          </>
        )}
      />,
    );
    const choix = screen.getByRole('combobox', { name: 'Processus' });
    expect(choix.textContent).not.toContain(autre.nom);
    expect(screen.getByLabelText('À l’écran').textContent).toBe(ouvert);
    await u.click(screen.getByText('Aller ailleurs'));
    expect(choix.textContent).toContain(autre.nom);
    expect(screen.getByLabelText('À l’écran').textContent).toBe(autre.id);
    await u.click(screen.getByText('Changer le service'));
    expect(screen.getByLabelText('Vu').textContent).toBe('fr Service neuf');
    await u.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByLabelText('Vu').textContent).toBe(`fr ${autre.service}`);
  });

  it('laisse une page bâtie sur l’atelier parler d’une étape, sous elle et au coin de son symbole', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const dit = vi.fn();
    const props = { depart: atelier, ouvert, gen, apparence: { langue: 'fr', theme: 'jour', recitADroite: false } } as const;
    const { container, unmount } = render(<Atelier {...props} />);
    expect(container.querySelector('[data-en-plus], [data-coin]')).toBeNull();
    unmount();

    const { container: page } = render(<Atelier {...props} avantLesEtapes={(dans) => <p>{`Avant les étapes de ${dans.ouvert}`}</p>} sousLEtape={(dans, etape) => <button onClick={() => dit(dans.ouvert, etape)}>{`Parler de ${etape}`}</button>} auCoinDuSymbole={(_, etape) => <title>{`Coin de ${etape}`}</title>} />);
    const dans = (quoi: string, cle: string) => [...page.querySelectorAll<HTMLElement>(`[${quoi}]`)].map((e) => e.dataset[cle]!);
    const etapes = dans('data-etape', 'etape');
    expect(etapes.length).toBeGreaterThan(3);
    expect(screen.getByText(`Avant les étapes de ${ouvert}`).compareDocumentPosition(page.querySelector('[data-etape]')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // Chaque étape du récit a sa place, une seule fois, et aucun symbole ne parle d'une étape qui n'y est pas.
    expect(page.querySelectorAll('[data-en-plus]')).toHaveLength(etapes.length);
    const coins = dans('data-coin', 'coin');
    expect(new Set(coins).size).toBe(coins.length);
    expect([...coins].sort()).toEqual([...etapes].sort());
    await u.click(screen.getByText(`Parler de ${etapes[0]}`));
    expect(dit).toHaveBeenCalledWith(ouvert, etapes[0]);
    // Y cliquer n'ouvre pas l'étape.
    expect(page.querySelector('[data-choisi]')).toBeNull();
  });

  it('donne un nom de fichier sûr, même sans nom de processus', () => {
    expect(nomDeFichier('Gérer l’été : congés & RTT !', 'bpmn')).toBe('gerer-l-ete-conges-rtt.bpmn');
    expect(nomDeFichier('  ', 'md')).toBe('processus.md');
  });

  it('dit où le processus est réutilisé, et mène au processus voisin', async () => {
    const u = userEvent.setup();
    ouvrir();
    const voisins = () => within(screen.getByLabelText('Où ce processus est réutilisé'));

    expect(voisins().getByText('Lance à son tour')).toBeTruthy();
    expect(voisins().queryByText(/Ce que vous changez ici/)).toBeNull();
    await u.click(voisins().getByRole('button', { name: /Commander auprès d’un fournisseur/ }));

    expect(screen.getByLabelText('Nom du processus')).toHaveProperty('value', 'Commander auprès d’un fournisseur');
    expect(voisins().getByRole('button', { name: /Accueillir un nouveau collaborateur · Ressources humaines/ })).toBeTruthy();
    expect(voisins().getByText(/Ce que vous changez ici change aussi pour eux/)).toBeTruthy();
    expect(voisins().getByText(/Un autre service en dépend/)).toBeTruthy();
  });

  it('donne la légende des symboles du schéma, et désigne ceux qu’on choisit', async () => {
    const u = userEvent.setup();
    ouvrir();
    expect(screen.queryByRole('list', { name: 'Les symboles de ce schéma' })).toBeNull();
    await u.click(screen.getByRole('button', { name: /Les symboles de ce schéma/, expanded: false }));
    const legende = within(screen.getByRole('list', { name: 'Les symboles de ce schéma' }));
    const panneau = screen.getByRole('complementary', { name: 'Lire le schéma' });
    expect(panneau.className).toContain('max-h-[45%]');
    const symboles = legende.getAllByRole('button').map((b) => b.textContent);
    expect(symboles[0]).toBe('Événement de début');
    expect(symboles).toContain('Passerelle parallèle');
    expect(symboles).toContain('Minuterie de bordure non interruptive');
    // Le résultat, le contrat rompu, et la fin du chemin de relance.
    expect(symboles.at(-1)).toBe('Événement de fin×3');

    await u.click(legende.getByRole('button', { name: /^Passerelle parallèle$/ }));
    expect(legende.getByRole('button', { name: /^Passerelle parallèle$/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Un losange à « \+ » lance tous les chemins/)).toBeTruthy();
    expect(screen.getByText('Il est entouré dans le schéma.')).toBeTruthy();
    // Un symbole choisi : le panneau s'agrandit pour que sa règle se lise en entier.
    expect(panneau.className).toContain('max-h-[75%]');
    const designes = document.querySelectorAll('.designe');
    expect(designes).toHaveLength(1);
    expect(designes[0]?.closest('[data-noeud]')?.getAttribute('aria-label')).toMatch(/^Passerelle parallèle\./);

    await u.click(screen.getByRole('button', { name: /Activité\. Manager fait ce travail : « Accueillir le collaborateur »/ }));
    expect(screen.queryByRole('list', { name: 'Les symboles de ce schéma' })).toBeNull();
    expect(document.querySelectorAll('.designe')).toHaveLength(0);
  });

  it('replie la légende quand on revient au schéma, sauf si on l’épingle', async () => {
    const u = userEvent.setup();
    ouvrir();
    const accueil = /Activité\. Manager fait ce travail : « Accueillir le collaborateur »/;
    const fond = () => document.querySelector('svg[role="group"]')!;
    const liste = () => screen.queryByRole('list', { name: 'Les symboles de ce schéma' });

    await u.click(screen.getByRole('button', { name: /Les symboles de ce schéma/ }));
    expect(liste()).toBeTruthy();
    await u.click(screen.getByRole('button', { name: accueil }));
    await u.click(fond());
    expect(liste()).toBeNull();

    await u.click(screen.getByRole('button', { name: /Les symboles de ce schéma/ }));
    await u.click(screen.getByRole('button', { name: 'Garder la légende ouverte' }));
    await u.click(screen.getByRole('button', { name: accueil }));
    await u.click(fond());
    expect(liste()).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Laisser la légende se replier' }));
    expect(liste()).toBeNull();
  });

  it('rejoue un cas réel : on le nomme, on le suit, on le garde, et le coach le sait', async () => {
    const u = userEvent.setup();
    ouvrir();
    await choisirProcessus(u, /Payer un fournisseur/);
    expect(screen.getByText('Rejouez un cas réel')).toBeTruthy();
    await u.click(screen.getByRole('button', { name: /Vérifier pas à pas/ }));
    const panneau = () => within(screen.getByRole('complementary', { name: 'Vérifier le processus pas à pas' }));

    await u.type(panneau().getByRole('textbox', { name: /Cas réel suivi/ }), 'Facture Dupont');
    for (let i = 0; i < 12 && !panneau().queryByRole('button', { name: /C’est bien ce qui s’est passé/ }); i++) {
      const suivants = panneau().getAllByRole('button', { name: /▶|Répondre|Entrer|Arriver|Rapprocher|attente|virement|paiement/ });
      await u.click(suivants.find((b) => !/Non/.test(b.textContent ?? '')) ?? suivants[0]!);
    }
    await u.click(panneau().getByRole('button', { name: /C’est bien ce qui s’est passé/ }));

    // Le récit n'a pas changé : le déroulement reste ouvert et confirme que le rejeu est gardé, une seule fois.
    expect(panneau().getByRole('status').textContent).toMatch(/Le rejeu de\s«\sFacture Dupont\s» est gardé/);
    expect(panneau().queryByRole('button', { name: /C’est bien ce qui s’est passé/ })).toBeNull();
    const rejeux = within(screen.getByRole('region', { name: 'Cas réels rejoués' }));
    expect(rejeux.getByText('Facture Dupont')).toBeTruthy();
    expect(rejeux.getByText(/2026-12-12 · suivi jusqu’au bout · 7 pas/)).toBeTruthy();
    expect(screen.queryByText('Rejouez un cas réel')).toBeNull();

    // Un autre nom, c'est un autre cas : il se suit depuis le début, sans hériter des pas du précédent.
    await u.type(panneau().getByRole('textbox', { name: /Cas réel suivi/ }), ' bis');
    expect(panneau().getByText(/· pas 1$/)).toBeTruthy();
    expect(panneau().queryByRole('status')).toBeNull();
    expect(panneau().getByRole('textbox', { name: /Cas réel suivi/ })).toHaveProperty('value', 'Facture Dupont bis');
  });

  it('garde un écart constaté en cours de route, avec ce qui s’est passé à la place', async () => {
    const u = userEvent.setup();
    ouvrir();
    await u.click(screen.getByRole('button', { name: /Vérifier pas à pas/ }));
    const panneau = () => within(screen.getByRole('complementary', { name: 'Vérifier le processus pas à pas' }));
    expect(panneau().queryByRole('button', { name: /Ça ne s’est pas passé ainsi/ })).toBeNull();

    await u.type(panneau().getByRole('textbox', { name: /Cas réel suivi/ }), 'Arrivée de Mme Leroy');
    await u.click(panneau().getByRole('button', { name: /Ça ne s’est pas passé ainsi/ }));
    expect(panneau().getByRole('button', { name: 'Garder cet écart' })).toHaveProperty('disabled', true);
    await u.keyboard('Le badge a été fait avant le dossier');
    await u.click(panneau().getByRole('button', { name: 'Garder cet écart' }));
    expect(panneau().getByRole('status').textContent).toMatch(/L’écart constaté sur\s«\sArrivée de Mme Leroy\s» est gardé/);
    expect(panneau().queryByRole('button', { name: 'Garder cet écart' })).toBeNull();
    // Un autre cas rouvre les boutons, sans reprendre la remarque d'avant.
    await u.type(panneau().getByRole('textbox', { name: /Cas réel suivi/ }), ' (bis)');
    await u.click(panneau().getByRole('button', { name: /Ça ne s’est pas passé ainsi/ }));
    expect(panneau().getByRole('textbox', { name: /Qu’est-ce qui s’est passé à la place/ })).toHaveProperty('value', '');

    expect(within(screen.getByRole('region', { name: 'Cas réels rejoués' })).getByText(/écart\s: Le badge a été fait avant le dossier · 0 pas/)).toBeTruthy();
    expect(screen.getByText('Un cas réel ne suit pas le récit')).toBeTruthy();
  });

  it('déroule le processus pas à pas, jeton après jeton, jusqu’au bout', async () => {
    const u = userEvent.setup();
    ouvrir();
    await u.click(screen.getByRole('button', { name: /Vérifier pas à pas/ }));
    const panneau = () => within(screen.getByRole('complementary', { name: 'Vérifier le processus pas à pas' }));
    expect(panneau().getByText(/^Tout commence\s: «\sContrat signé\s»/)).toBeTruthy();
    expect(document.querySelectorAll('[data-jeton]')).toHaveLength(1);
    expect(panneau().getByText('Pour avancer, cliquez :')).toBeTruthy();

    // Le bouton d'action a le focus : Entrée fait avancer, sans viser.
    expect(document.activeElement?.textContent).toMatch(/Chargé RH\s: «\sCréer le dossier du collaborateur\s»/);
    await u.keyboard('{Enter}');
    expect(panneau().getByText(/Chargé RH a fait ce travail/)).toBeTruthy();
    await u.click(panneau().getByRole('button', { name: /Recommencer/ }));

    // Cliquer le symbole entouré le franchit, comme le bouton.
    await u.click(screen.getByRole('button', { name: /Activité\. Chargé RH fait ce travail : « Créer le dossier/ }));
    expect(panneau().getByText(/Chargé RH a fait ce travail/)).toBeTruthy();
    await u.click(panneau().getByRole('button', { name: 'Lancer les chemins en même temps' }));
    expect(document.querySelectorAll('[data-jeton]')).toHaveLength(3);

    // On avance jusqu'à la question, puis on répond « Non » : le processus s'arrête sur la rupture.
    for (let i = 0; i < 12 && !panneau().queryByRole('button', { name: /^Répondre «\sNon\s»$/ }); i++)
      await u.click(within(panneau().getByRole('list')).getAllByRole('button')[0]!);
    await u.click(panneau().getByRole('button', { name: /^Répondre «\sNon\s»$/ }));
    expect(panneau().getByText(/la réponse est «\sNon\s»/)).toBeTruthy();
    for (let i = 0; i < 6 && panneau().queryByRole('list'); i++) await u.click(within(panneau().getByRole('list')).getAllByRole('button')[0]!);
    expect(panneau().getByText(/Le processus est allé au bout/)).toBeTruthy();
    expect(document.querySelectorAll('[data-jeton]')).toHaveLength(0);

    await u.click(panneau().getByRole('button', { name: /Arrêter/ }));
    expect(screen.queryByRole('complementary', { name: 'Vérifier le processus pas à pas' })).toBeNull();
  });

  it('enregistre le processus dans un fichier, et le rouvre sans jamais écraser sans choix', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    const telecharger = vi.fn();
    render(
      <Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} telecharger={telecharger} />,
    );
    const nom = () => screen.getByLabelText('Nom du processus') as HTMLInputElement;
    const choisirLeFichier = (contenu: string) =>
      u.upload(screen.getByLabelText(/^Ouvrir le fichier d’un processus/), new File([contenu], 'p.processus.json', { type: 'application/json' }));

    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const [nomDuFichier, contenu] = telecharger.mock.calls[0] as [string, string];
    expect(nomDuFichier).toBe('accueillir-un-nouveau-collaborateur.processus.json');
    expect(JSON.parse(contenu)).toMatchObject({ format: 'atelier-de-processus/processus', version: 1 });
    expect(screen.getByText('Enregistré')).toBeTruthy();

    await u.type(nom(), ' bis');
    expect(screen.getByText('● Modifié depuis l’enregistrement')).toBeTruthy();

    // Rouvrir le fichier : l'atelier a une autre version, il demande quoi faire.
    await choisirLeFichier(contenu);
    expect(screen.getByRole('alert').textContent).toMatch(/L’atelier a déjà « Accueillir un nouveau collaborateur », dans une version différente/);
    await u.click(screen.getByRole('button', { name: 'Ouvrir comme copie' }));
    await u.click(screen.getByRole('combobox', { name: 'Processus' }));
    const liste = within(screen.getByRole('listbox', { name: 'Processus' }));
    expect(liste.getAllByRole('option', { name: 'Accueillir un nouveau collaborateur' })).toHaveLength(1);
    expect(liste.getAllByRole('option', { name: /Accueillir un nouveau collaborateur/ })).toHaveLength(2);
    await u.click(liste.getByRole('option', { name: 'Accueillir un nouveau collaborateur bis' }));
    await choisirLeFichier(contenu);
    await u.click(screen.getByRole('button', { name: 'Remplacer par le fichier' }));
    expect(nom().value).toBe('Accueillir un nouveau collaborateur');
    expect(screen.getByText('Enregistré')).toBeTruthy();

    await choisirLeFichier('{ "pas": "un processus" }');
    expect(screen.getByRole('status').textContent).toMatch(/n’est pas le fichier d’un processus/);
    await choisirLeFichier(contenu.replace('"version": 1', '"version": 9'));
    expect(screen.getByRole('status').textContent).toMatch(/version de l’atelier que celle-ci ne sait pas lire/);
  });

  it('dit tout de suite quand le navigateur ne garde plus le travail', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    let place = true;
    const garder = vi.fn(() => place);
    render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} garder={garder} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} />);
    expect(screen.queryByText(/ne garde plus votre travail/)).toBeNull();
    place = false;
    await u.type(screen.getByLabelText('Nom du processus'), ' bis');
    expect(screen.getByRole('alert').textContent).toMatch(/ne garde plus votre travail/);
    place = true;
    await u.type(screen.getByLabelText('Nom du processus'), '!');
    expect(screen.queryByText(/ne garde plus votre travail/)).toBeNull();
  });

  it('importe un schéma BPMN d’un autre outil, et dit ce qui a été laissé de côté', async () => {
    const u = userEvent.setup();
    const gen = compteur();
    const { atelier, ouvert } = atelierDExemple(gen);
    render(<Atelier depart={atelier} ouvert={ouvert} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} telecharger={vi.fn()} />);
    const choisir = (contenu: string, nom: string) => u.upload(screen.getByLabelText(/^Ouvrir le fichier d’un processus/), new File([contenu], nom, { type: '' }));

    await choisir(readFileSync(join(__dirname, '../../../tests/appui/bpmn/autre-outil.bpmn'), 'utf8'), 'reclamation.bpmn');
    expect((screen.getByLabelText('Nom du processus') as HTMLInputElement).value).toBe('Traiter une réclamation');
    const rapport = screen.getByRole('status');
    expect(rapport.textContent).toMatch(/Un processus importé de «\sreclamation\.bpmn\s»\. Le schéma est recalculé/);
    // Le détail est replié : rien n'a été refusé.
    await u.click(within(rapport).getByText('Voir les 3 points à revoir'));
    expect(within(rapport).getByText('Entrepôt de données (dataStoreReference) « Base clients » : laissé de côté, le récit n’a rien pour le dire.')).toBeTruthy();
    expect(within(rapport).getByText(/^Événement émis, signal \(intermediateThrowEvent · signal\) « Litige instruit »/)).toBeTruthy();
    await u.click(within(rapport).getByRole('button', { name: 'Compris' }));
    expect(screen.queryByRole('status')).toBeNull();

    // Un schéma emmêlé n'entre pas : le rapport, ouvert, dit pourquoi.
    const emmele = `<definitions><process id="X" name="Emmêlé"><startEvent id="d"/><sequenceFlow id="f0" sourceRef="d" targetRef="t"/>
      <task id="t" name="Faire"/><sequenceFlow id="f1" sourceRef="t" targetRef="p"/><parallelGateway id="p"/>
      <sequenceFlow id="f2" sourceRef="p" targetRef="t"/><sequenceFlow id="f3" sourceRef="p" targetRef="e"/><endEvent id="e"/></process></definitions>`;
    await choisir(emmele, 'emmele.xml');
    expect(screen.getByRole('status').textContent).toMatch(/Rien n’a été importé de «\semmele\.xml\s»/);
    expect(screen.getByText(/«\sEmmêlé\s» n’a pas été importé : une flèche revient en arrière/)).toBeTruthy();
    await choisir('<pas du="xml"', 'faux.bpmn');
    expect(screen.getByRole('status').textContent).toMatch(/ni un schéma BPMN lisible/);
    // Un fichier démesuré n'est pas lu.
    await choisir(' '.repeat(10 * 1024 * 1024 + 1), 'enorme.bpmn');
    expect(screen.getByRole('status').textContent).toMatch(/dépasse 10 Mo/);
  });

  it('passe d’une étape à l’autre au clavier, avec Alt + flèches', async () => {
    const u = userEvent.setup();
    ouvrir();
    const etapes = [...document.querySelectorAll<HTMLElement>('[data-recit] [data-etape]')];
    const ici = () => document.activeElement?.closest<HTMLElement>('[data-etape]');
    etapes[0]!.querySelector<HTMLElement>('input')!.focus();
    expect(ici()).toBe(etapes[0]);

    await u.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(ici()).toBe(etapes[1]);
    await u.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(ici()).toBe(etapes[2]);
    // L'étape atteinte est choisie : le schéma montre son symbole.
    expect(document.querySelector(`[data-noeud="${etapes[2]!.dataset.etape}"]`)?.getAttribute('aria-pressed')).toBe('true');
    await u.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(ici()).toBe(etapes[1]);
    expect(screen.getByText(/pour passer d’une étape à l’autre/)).toBeTruthy();
  });

  it('raconte d’un cercle à l’autre : le déclencheur ouvre le fil, le résultat le ferme, et l’on peut les reformuler', async () => {
    const u = userEvent.setup();
    ouvrir();
    const recit = document.querySelector('[data-recit] ol.fil')!;
    const bornes = [...recit.children].filter((li) => li.hasAttribute('data-borne'));
    expect(bornes.map((li) => li.getAttribute('data-borne'))).toEqual(['declencheur', 'resultat']);
    expect(recit.firstElementChild?.getAttribute('data-borne')).toBe('declencheur');
    expect(recit.lastElementChild?.getAttribute('data-borne')).toBe('resultat');
    // Le cadre ne garde que l'identité du processus : son nom, pour qui, sous la responsabilité de qui.
    const cadre = within(screen.getByRole('region', { name: 'Le cadre du processus' }));
    expect(cadre.queryByLabelText('Tout commence quand')).toBeNull();

    const declencheur = screen.getByLabelText('Tout commence quand');
    expect(declencheur.tagName).toBe('TEXTAREA');
    await u.clear(declencheur);
    await u.type(declencheur, 'Promesse d’embauche signée');
    expect(screen.getByRole('button', { name: /Promesse d’embauche signée/ })).toBeTruthy();
    // Un libellé reste sur une ligne logique : Entrée passe au champ suivant, sans retour à la ligne.
    await u.keyboard('{Enter}');
    expect(document.activeElement).not.toBe(declencheur);
    expect((declencheur as HTMLTextAreaElement).value).toBe('Promesse d’embauche signée');
  });

  it('dit qui intervient, dans la couleur de son couloir, et fait ressortir ses étapes au survol', async () => {
    const u = userEvent.setup();
    ouvrir();
    const intervenants = within(screen.getByRole('list', { name: 'Qui intervient' }));
    expect(intervenants.getAllByRole('button').map((b) => b.textContent)).toEqual(['Chargé RH', 'Manager', 'Service informatique', 'Services généraux']);

    await u.hover(intervenants.getByRole('button', { name: 'Manager' }));
    const recit = document.querySelector('[data-recit]')!;
    expect(recit.getAttribute('data-acteur-montre')).toBe('Manager');
    const montrees = [...recit.querySelectorAll('[data-etape]')]
      .filter((li) => li.querySelector(':scope > [data-tete]')?.hasAttribute('data-montre'))
      .map((li) => li.querySelector<HTMLInputElement>('input')?.value ?? '');
    expect(montrees.length).toBeGreaterThan(0);
    expect(montrees.every((qui) => qui === 'Manager' || qui === '')).toBe(true);

    await u.unhover(intervenants.getByRole('button', { name: 'Manager' }));
    expect(recit.hasAttribute('data-acteur-montre')).toBe(false);
  });

  it('épingle un intervenant au clic, pour qui n’a ni souris ni survol, et le relâche au second clic', async () => {
    const u = userEvent.setup();
    ouvrir();
    const intervenants = within(screen.getByRole('list', { name: 'Qui intervient' }));
    const manager = intervenants.getByRole('button', { name: 'Manager' });
    const recit = document.querySelector('[data-recit]')!;
    expect(manager.getAttribute('aria-pressed')).toBe('false');

    await u.click(manager);
    expect(manager.getAttribute('aria-pressed')).toBe('true');
    // Le voile porte la couleur de l'acteur, posée sur ses seules étapes.
    const voilees = [...recit.querySelectorAll<HTMLElement>('[data-tete][data-montre]')];
    expect(voilees.length).toBeGreaterThan(0);
    expect(voilees.every((tete) => tete.style.getPropertyValue('--teinte').startsWith('var(--acteur-'))).toBe(true);

    // Quitter le bouton ne fait plus rien perdre : l'acteur épinglé reste en vue.
    await u.unhover(manager);
    act(() => manager.blur());
    expect(recit.getAttribute('data-acteur-montre')).toBe('Manager');

    await u.click(manager);
    expect(manager.getAttribute('aria-pressed')).toBe('false');
    await u.unhover(manager);
    act(() => manager.blur());
    expect(recit.hasAttribute('data-acteur-montre')).toBe(false);
  });

  it('relie les cercles du schéma aux bornes du récit : cliquer l’un éclaire et amène l’autre', async () => {
    const u = userEvent.setup();
    const defiler = vi.fn();
    Element.prototype.scrollIntoView = defiler;
    ouvrir();
    const borne = (champ: string) => document.querySelector<HTMLElement>(`[data-borne="${champ}"]`)!;

    // Le cercle de début, choisi dans le schéma : sa borne s'éclaire et vient en haut du récit, titre compris.
    await u.click(screen.getByRole('button', { name: /^Événement de début\./ }));
    expect(borne('declencheur').hasAttribute('data-choisi')).toBe(true);
    expect(defiler.mock.contexts).toContain(borne('declencheur'));
    expect(defiler).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });

    // Écrire dans la borne du résultat choisit le cercle de fin, que le panneau de lecture explique.
    await u.click(screen.getByLabelText('C’est réussi quand'));
    expect(borne('resultat').hasAttribute('data-choisi')).toBe(true);
    expect(borne('declencheur').hasAttribute('data-choisi')).toBe(false);
    expect(document.querySelector('[data-noeud="fin"]')?.getAttribute('aria-pressed')).toBe('true');
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
});
