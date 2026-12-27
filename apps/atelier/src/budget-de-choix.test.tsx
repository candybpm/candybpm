// @vitest-environment jsdom
/**
 * Le budget de choix : ne pas noyer la personne qui raconte. « Et ensuite ? » propose six gestes, précisés ensuite d'un
 * mot ; sous une étape, trois questions au plus ; dans un geste ou une question, cinq mots au plus. Un symbole de plus
 * doit trouver sa place dans un geste ou une question qui existe, pas à côté. La barre du haut a le sien : neuf commandes.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { creerActivite, creerAppel, creerAttente, creerDecision, creerEnvoi, creerSousProcessus, type Etape } from '@atelier/domaine';
import { compteur, processusAvec } from '../../../tests/appui/recits';
import type { MoyensDeLAvis } from './adaptateurs/avis';
import { Atelier } from './Atelier';

const GESTES_AU_PLUS = 6;
const QUESTIONS_AU_PLUS = 3;
const MOTS_AU_PLUS = 5;
const COMMANDES_AU_PLUS = 9;

afterEach(cleanup);

const ouvrir = (faire: (gen: ReturnType<typeof compteur>) => Etape) => {
  const gen = compteur();
  const etape = faire(gen);
  const p = processusAvec(gen, [etape]);
  render(<Atelier depart={{ processus: { [p.id]: p } }} ouvert={p.id} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} aujourdhui={() => '2026-12-12'} />);
  return document.querySelector<HTMLElement>(`[data-etape="${etape.id}"]`)!;
};
const intitules = (dans: Element) => [...dans.querySelectorAll('button')].map((b) => b.textContent!.replace(/[\u00a0\u202f]/g, ' ').trim());

const ETAPES: readonly [string, (gen: ReturnType<typeof compteur>) => Etape, Record<string, readonly string[]>][] = [
  ['une activité', (g) => creerActivite(g, 'A', 'Préparer'), { 'Et si… ?': ['le temps passe', 'ça échoue', 'un message arrive', 'une condition devient vraie'], 'Plusieurs fois ?': ['pour chaque élément d’une liste', 'tant que ce n’est pas fini'], 'Avec quoi ?': ['un document qu’on lit', 'un document qu’on produit', 'une base, un registre', 'une précision'] }],
  ['un sous-processus', (g) => creerSousProcessus(g, 'A', 'Instruire', []), { 'Et si… ?': ['le temps passe', 'ça échoue', 'un message arrive', 'une condition devient vraie', 'un problème remonte'], 'Plusieurs fois ?': ['pour chaque élément d’une liste', 'tant que ce n’est pas fini'], 'Une précision ?': [] }],
  ['un appel', (g) => creerAppel(g, 'A'), { 'Et si… ?': ['le temps passe', 'ça échoue', 'un message arrive'], 'Plusieurs fois ?': ['pour chaque élément d’une liste', 'tant que ce n’est pas fini'], 'Une précision ?': [] }],
  ['une attente', (g) => creerAttente(g, 'A', 'Lundi'), { 'Une précision ?': [] }],
  ['un envoi', (g) => creerEnvoi(g, 'A', 'Accusé'), { 'Une précision ?': [] }],
  ['une question', (g) => creerDecision(g, 'A', 'Complet ?'), { 'Une précision ?': [] }],
];

describe('le budget de choix sous une étape', () => {
  it.each(ETAPES)('%s : trois questions au plus, cinq mots au plus, toujours dans le même ordre', async (_, faire, attendu) => {
    const u = userEvent.setup();
    const ligne = ouvrir(faire);
    await u.click(ligne.querySelector<HTMLElement>('input, textarea, select')!);
    const bloc = ligne.querySelector('[data-questions]')!;
    expect(intitules(bloc)).toEqual(Object.keys(attendu));
    expect(Object.keys(attendu).length).toBeLessThanOrEqual(QUESTIONS_AU_PLUS);
    for (const bouton of bloc.querySelectorAll<HTMLElement>('[aria-expanded]')) {
      await u.click(bouton);
      const mots = intitules(bloc.querySelector('[data-mots]')!);
      expect(mots).toEqual(attendu[bouton.textContent!.replace(/[\u00a0\u202f]/g, ' ')]);
      expect(mots.length).toBeLessThanOrEqual(MOTS_AU_PLUS);
    }
  });

  it('une question ouverte à la fois ; Échap la referme et rend le focus ; tout prévu, elle disparaît', async () => {
    const u = userEvent.setup();
    const ligne = ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    await u.click(ligne.querySelector<HTMLElement>('input, textarea')!);
    const question = (nom: RegExp) => screen.queryByRole('button', { name: nom });
    await u.click(question(/^Et si…/)!);
    await u.click(question(/^Avec quoi/)!);
    expect(document.querySelectorAll('[data-mots]')).toHaveLength(1);
    expect(question(/^Et si…/)!.getAttribute('aria-expanded')).toBe('false');
    await u.keyboard('{Escape}');
    expect(document.querySelector('[data-mots]')).toBeNull();
    expect(document.activeElement).toBe(question(/^Avec quoi/));

    // Le temps passe deux fois : un délai qui arrête, puis une relance à côté. Chacun garde alors son effet.
    for (const mot of ['le temps passe', 'le temps passe', 'ça échoue', 'un message arrive', 'une condition devient vraie']) {
      await u.click(question(/^Et si…/)!);
      await u.click(screen.getByRole('button', { name: mot }));
    }
    expect(question(/^Et si…/)).toBeNull();
    expect([...document.querySelectorAll<HTMLElement>('[data-imprevu]')].map((e) => e.dataset.imprevu)).toEqual(['delai', 'relance', 'echec', 'message', 'condition']);
    expect(screen.queryByRole('radio', { name: 'continue, et l’on relance' })).toBeNull();
  });

  it('le temps passe : le travail s’arrête, ou continue pendant qu’on relance, et l’horloge change de trait', async () => {
    const u = userEvent.setup();
    const ligne = ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    await u.click(ligne.querySelector<HTMLElement>('input, textarea')!);
    await u.click(screen.getByRole('button', { name: /^Et si…/ }));
    await u.click(screen.getByRole('button', { name: 'le temps passe' }));
    await u.keyboard('3 jours');
    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    expect(schema.getByRole('button', { name: /^Minuterie de bordure\./ })).toBeTruthy();
    await u.click(screen.getByRole('radio', { name: 'continue, et l’on relance' }));
    expect(schema.getByRole('button', { name: /^Minuterie de bordure non interruptive\..*3 jours/ })).toBeTruthy();
    await u.click(screen.getByRole('radio', { name: 's’arrête' }));
    expect(schema.getByRole('button', { name: /^Minuterie de bordure\..*3 jours/ })).toBeTruthy();
  });
});

describe('ce qui peut arriver à tout moment', () => {
  const net = (texte: string | null) => texte!.replace(/[\u00a0\u202f]/g, ' ').trim();
  const lire = (dans: Element, quoi: string) => [...dans.querySelectorAll(quoi)].map((x) => net(x.textContent));

  it('un seul bouton, sous le récit ; le bloc choisi ne pose que deux questions, et le schéma suit', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    await u.click(screen.getByRole('button', { name: 'À tout moment, si… ?' }));
    await u.keyboard('le client annule');
    const bloc = document.querySelector<HTMLElement>('[data-a-tout-moment]')!;
    expect(lire(bloc, 'legend')).toEqual(['Ce qui arrive :', 'Le processus :']);
    expect(lire(bloc, 'fieldset label')).toEqual(['un message arrive', 'une date, un délai', 'une condition devient vraie', 's’arrête', 'continue']);
    const schema = within(screen.getByRole('group', { name: /^Schéma du processus/ }));
    expect(schema.getByRole('button', { name: /^Sous-processus d’événement interruptif, par un message\..*le client annule/ })).toBeTruthy();
    await u.click(within(bloc).getByRole('radio', { name: 'une condition devient vraie' }));
    await u.click(within(bloc).getByRole('radio', { name: 'continue' }));
    expect(schema.getByRole('button', { name: /^Sous-processus d’événement non interruptif, par une condition\./ })).toBeTruthy();
    expect(net(bloc.querySelector('[data-moment-fini]')!.textContent)).toBe('Puis c’est traité ; le processus, lui, continue.');
    await u.click(within(bloc).getByRole('button', { name: 'Retirer ce qui peut arriver à tout moment' }));
    expect(document.querySelector('[data-a-tout-moment]')).toBeNull();
  });

  it('dedans, ni escalade ni échec : aucun bord ne les rattraperait', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    await u.click(screen.getByRole('button', { name: 'À tout moment, si… ?' }));
    const bloc = document.querySelector<HTMLElement>('[data-a-tout-moment]')!;
    const menu = () => within(screen.getByRole('list', { name: /^Que se passe-t-il ensuite/ }));
    await u.click(within(bloc).getByRole('button', { name: /Que fait-on alors/ }));
    await u.click(menu().getByRole('button', { name: /^On prévient/ }));
    expect(lire(bloc, '[data-mot] label')).toEqual(['quelqu’un au-dehors', 'personne : une étape clé est franchie']);
    await u.click(within(bloc).getByRole('button', { name: '+ Et ensuite ?' }));
    await u.click(menu().getByRole('button', { name: /^Les chemins se séparent/ }));
    expect(bloc.querySelectorAll('[data-chemin]').length).toBeGreaterThan(1);
    expect(bloc.querySelector('[data-echoue]')).toBeNull();
  });
});

describe('la recherche avec ses mots', () => {
  const net = (texte: string | null) => texte!.replace(/[\u00a0\u202f]/g, ' ').trim();
  const chercher = async (u: ReturnType<typeof userEvent.setup>, texte: string) => {
    await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
    const champ = screen.getByRole('textbox', { name: 'Ou dites-le avec vos mots' });
    await u.type(champ, texte);
    return screen.getByRole('list', { name: 'Propositions' });
  };

  it('propose trois choix au plus, et ne pose rien avant qu’on choisisse', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    const liste = await chercher(u, 'on attend la réponse, 8 jours, on corrige, on recommence, on prévient en même temps, pour chaque document');
    expect(within(liste).getAllByRole('listitem')).toHaveLength(3);
    expect(document.querySelectorAll('[data-etape]')).toHaveLength(1);
  });

  it('un imprévu se pose sous l’étape d’avant, nommée, et jamais deux fois', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    const bouton = within(await chercher(u, 'on relance')).getByRole('button');
    expect(net(bouton.textContent)).toBe('Et si… ? le temps passe, et l’on relancesous « Préparer »');
    await u.click(bouton);
    expect([...document.querySelectorAll<HTMLElement>('[data-imprevu]')].map((e) => e.dataset.imprevu)).toEqual(['relance']);
    expect(document.querySelectorAll('[data-recherche]')).toHaveLength(0);
    // Déjà prévue : la proposition dit seulement où cela se raconte.
    expect(within(await chercher(u, 'on relance')).queryByRole('button')).toBeNull();
  });

  it('hors d’un sous-processus, faire remonter un problème explique quoi faire d’abord', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    const liste = await chercher(u, 'faire remonter le problème');
    expect(net(liste.textContent)).toContain('regroupez d’abord les étapes concernées');
  });
});

describe('le budget de choix de « Et ensuite ? »', () => {
  const menu = () => screen.getByRole('list', { name: /^Que se passe-t-il ensuite/ });
  const net = (texte: string | null) => texte!.replace(/[\u00a0\u202f]/g, ' ').trim();
  const mots = () => [...document.querySelectorAll('[data-mot] label')].map((l) => net(l.textContent));

  it('six gestes ; chacun pose aussitôt une étape, précisée de cinq mots au plus', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerActivite(g, 'A', 'Préparer'));
    const lus: Record<string, string[]> = {};
    for (let i = 0; i < GESTES_AU_PLUS; i++) {
      await u.click(screen.getAllByRole('button', { name: '+ Et ensuite ?' }).at(-1)!);
      const gestes = within(menu()).getAllByRole('button');
      expect(gestes).toHaveLength(GESTES_AU_PLUS);
      // « Si ça traîne » n'est pas un geste : le menu renvoie à la question posée sous l'étape.
      expect(net(document.querySelector('[data-ailleurs]')!.textContent)).toContain('« Et si… ? »');
      const titre = net(gestes[i]!.querySelector('span > span')!.textContent);
      await u.click(gestes[i]!);
      lus[titre] = mots();
      expect(lus[titre]!.length).toBeLessThanOrEqual(MOTS_AU_PLUS);
      await u.click(screen.getByRole('button', { name: /Annuler/ }));
    }
    expect(lus).toEqual({
      'On fait quelque chose': ['une personne', 'une personne, à l’écran', 'une personne, à la main', 'un logiciel, seul', 'une règle, qu’on applique'],
      'On attend': ['une date, un délai', 'une réponse', 'qu’une condition soit vraie', 'l’un ou l’autre, au premier arrivé'],
      'On prévient, étape clé franchie': ['quelqu’un au-dehors', 'personne : une étape clé est franchie'],
      'Les chemins se séparent': ['un seul', 'tous, en même temps', 'un ou plusieurs'],
      'On vérifie, et l’on recommence': [],
      'On regroupe, on réutilise': ['des étapes, sous un nom', 'un processus décrit ailleurs'],
    });
  });

  it('un message seulement : un instant, ou un travail ; deux choix, et pas de liste plus longue', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerAttente(g, 'A', 'Lundi'));
    const precisions = () => [...document.querySelectorAll('[data-precision] label')].map((l) => net(l.textContent));
    const dire = async (nom: string) => u.click(screen.getByRole('radio', { name: nom }));
    await u.click(document.querySelector<HTMLElement>('[data-etape] textarea')!);
    expect(precisions()).toEqual([]);
    await dire('une réponse');
    expect(precisions()).toEqual(['la réponse arrive', 'un travail de réception, qui peut tarder']);
    await dire('un travail de réception, qui peut tarder');
    // Le mot de la liste reste « une réponse » : c'est elle qu'on reçoit, et l'étape porte les questions d'un travail.
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'une réponse' }).checked).toBe(true);
    expect(mots()).toHaveLength(4);
    expect(screen.getByRole('button', { name: /^Et si/ })).toBeTruthy();
    await dire('la réponse arrive');
    expect(screen.queryByRole('button', { name: /^Et si/ })).toBeNull();
  });

  it('dans un sous-processus : on prévient aussi le responsable, et l’on réutilise sans regrouper', async () => {
    const u = userEvent.setup();
    ouvrir((g) => creerSousProcessus(g, 'A', 'Instruire', []));
    const ajouter = async () => u.click(screen.getByRole('button', { name: /première étape du sous-processus/ }));
    await ajouter();
    expect(within(menu()).getAllByRole('button')).toHaveLength(GESTES_AU_PLUS);
    await u.click(within(menu()).getByRole('button', { name: /^On prévient/ }));
    expect(mots()).toEqual(['quelqu’un au-dehors', 'le responsable, d’un problème', 'personne : une étape clé est franchie']);
    await u.click(screen.getByRole('button', { name: /Annuler/ }));
    await ajouter();
    await u.click(within(menu()).getByRole('button', { name: /^On réutilise un autre processus/ }));
    expect(screen.getByRole('combobox', { name: 'Processus appelé' })).toBeTruthy();
    expect(mots()).toEqual([]);
  });

  it('un mot qui effacerait ce qui est raconté est grisé, et l’on dit pourquoi', async () => {
    const u = userEvent.setup();
    const ligne = ouvrir((g) => creerDecision(g, 'A', ''));
    await u.click(ligne.querySelector<HTMLElement>('input, textarea')!);
    const tous = () => screen.getByRole<HTMLInputElement>('radio', { name: 'tous, en même temps' });
    expect(tous().disabled).toBe(false);
    expect(screen.queryByText(/Un mot grisé effacerait/)).toBeNull();
    await u.type(screen.getByLabelText('Quelle question ?'), 'Complet ?');
    expect(tous().disabled).toBe(true);
    expect(screen.getByText(/Un mot grisé effacerait/)).toBeTruthy();
    await u.click(screen.getByRole('radio', { name: 'un ou plusieurs' }));
    expect(screen.getByLabelText('Que regarde-t-on pour savoir quels chemins suivre ?')).toHaveProperty('value', 'Complet ?');
  });
});

describe('le budget de la barre du haut', () => {
  it('ne montre que ce qui sert à chaque instant, menus refermés', () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerActivite(gen, 'A', 'Préparer')]);
    const moyens = { photographier: async () => null, copierLImage: async () => false, copierLeTexte: async () => false, ouvrirLaMessagerie: () => undefined } as unknown as MoyensDeLAvis;
    render(
      <Atelier depart={{ processus: { [p.id]: p } }} ouvert={p.id} gen={gen} apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }} telecharger={() => undefined} moyensDeLAvis={moyens} guide={{ relire: () => ({ statut: 'passe', etape: 0, processusId: null }), garder: () => undefined }} />,
    );
    const commandes = [...screen.getByRole('banner').querySelectorAll('button, summary, label')].filter((e) => !e.closest('details > div'));
    expect(commandes.length).toBeGreaterThan(5);
    expect(commandes.length, commandes.map((c) => c.textContent).join(', ')).toBeLessThanOrEqual(COMMANDES_AU_PLUS);
  });
});
