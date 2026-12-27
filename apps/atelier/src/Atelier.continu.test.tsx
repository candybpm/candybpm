// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerActivite, lireFichier, texteDuFichier, versFichier, type Processus } from '@atelier/domaine';
import { Atelier, type CreationDuProcessus } from './Atelier';
import { RefusDuDossier, type AccesAuxDossiers, type DossierPartage } from './adaptateurs/dossier-partage';
import { compteur, processusAvec } from '../../../tests/appui/recits';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const recit = (id: string, nom: string): Processus => processusAvec(compteur(), [creerActivite(() => `act-${id}`, 'Comptable', 'Contrôler')], { id, nom, service: 'Finance' });
const texteDe = (p: Processus): string => texteDuFichier(versFichier({ processus: { [p.id]: p } }, p.id)!);
const lu = (texte: string | undefined): Processus => {
  const l = lireFichier(JSON.parse(texte!));
  if (!l.ok) throw new Error(l.pourquoi);
  return l.fichier.processus;
};

const monter = async ({ depart = [recit('a', 'Payer')], dedans = [recit('a', 'Payer')], creation }: { depart?: Processus[]; dedans?: Processus[]; creation?: (c: CreationDuProcessus) => React.ReactNode } = {}) => {
  const fichiers = new Map(dedans.map((p) => [`${p.id}.processus.json`, texteDe(p)]));
  const ecrits: string[] = [];
  const panne = { lister: false, ecrire: '' };
  const dossier: DossierPartage = {
    nom: 'Commun',
    lister: async () => {
      if (panne.lister) throw new RefusDuDossier('Pas de réponse.');
      return [...fichiers].map(([nom, texte]) => ({ nom, texte }));
    },
    lire: async (n) => fichiers.get(n) ?? null,
    ecrire: async (n, texte) => {
      if (panne.ecrire) throw new RefusDuDossier(panne.ecrire);
      ecrits.push(n);
      fichiers.set(n, texte);
    },
    memoriser: async () => undefined,
  };
  const dossiers: AccesAuxDossiers = { choisir: async () => dossier, retenu: async () => ({ nom: 'Commun', connus: {}, rouvrir: async () => dossier }), enContinu: { signataire: 'Chloé' } };
  const rendre = async () => {
    render(
      <Atelier
        depart={{ processus: Object.fromEntries(depart.map((p) => [p.id, p])) }}
        ouvert="a"
        gen={compteur()}
        apparence={{ langue: 'fr', theme: 'jour', recitADroite: false }}
        telecharger={() => undefined}
        maintenant={() => '2026-12-20T09:00'}
        dossiers={dossiers}
        {...(creation ? { aLaCreation: creation } : {})}
      />,
    );
    await passer(0);
  };
  return { fichiers, ecrits, panne, rendre };
};
const passer = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const nom = () => screen.getByLabelText('Nom du processus') as HTMLInputElement;
const ecrireLeNom = (v: string) => fireEvent.change(nom(), { target: { value: v } });

describe('un dossier tenu en continu', () => {
  it('s’ouvre seul, et enregistre après la frappe, signé, sans bouton ni nom à donner', async () => {
    const { fichiers, ecrits, rendre } = await monter();
    await rendre();
    expect(screen.getByText('Enregistré')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
    expect(screen.queryByLabelText('Vous signez')).toBeNull();
    expect(ecrits).toEqual([]);

    ecrireLeNom('Payer un');
    await passer(1000);
    ecrireLeNom('Payer un fournisseur');
    expect(screen.getByText('Enregistrement…')).toBeTruthy();
    await passer(1000);
    expect(ecrits).toEqual([]);
    await passer(600);
    expect(ecrits).toEqual(['a.processus.json']);
    expect(lu(fichiers.get('a.processus.json'))).toMatchObject({ nom: 'Payer un fournisseur', modification: { par: 'Chloé' } });
    expect(screen.getByText('Enregistré')).toBeTruthy();
    await passer(60_000);
    expect(ecrits).toHaveLength(1);
  });

  it('laisse dans le navigateur ce qui n’a pas été mis en commun, jusqu’à ce qu’on le demande', async () => {
    const { fichiers, ecrits, rendre } = await monter({ dedans: [] });
    await rendre();
    ecrireLeNom('À moi');
    await passer(10_000);
    expect(ecrits).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Mettre en commun' }));
    await passer(1600);
    expect([...fichiers.values()].map((t) => lu(t).nom)).toEqual(['À moi']);
    expect(screen.getByText('Enregistré')).toBeTruthy();
  });

  it('ne remet pas de lui-même un processus qu’un collègue a retiré', async () => {
    const { fichiers, panne, rendre } = await monter({ dedans: [] });
    await rendre();
    panne.ecrire = 'À la corbeille.';
    fireEvent.click(screen.getByRole('button', { name: 'Mettre en commun' }));
    await passer(1600);
    expect(screen.getByRole('alert').textContent).toMatch(/À la corbeille/);
    // Un collègue le remet, puis le retire : la demande d'avant a été servie.
    fichiers.set('a.processus.json', texteDe(recit('a', 'Payer')));
    fireEvent.focus(window);
    await passer(10);
    expect(screen.getByText('Enregistré')).toBeTruthy();
    fichiers.clear();
    panne.ecrire = '';
    fireEvent.focus(window);
    await passer(10_000);
    expect(fichiers.size).toBe(0);
    expect(screen.getByRole('button', { name: 'Mettre en commun' })).toBeTruthy();
  });

  it('dit ce qui n’est pas enregistré, réessaie, et se tait quand c’est fait', async () => {
    const { ecrits, panne, rendre } = await monter();
    await rendre();
    panne.ecrire = 'Pas de réponse.';
    ecrireLeNom('Payer vite');
    await passer(1600);
    expect(screen.getByRole('alert').textContent).toMatch(/^Pas encore enregistré\. Pas de réponse\./);
    expect(screen.getByText('Pas encore enregistré')).toBeTruthy();
    panne.ecrire = '';
    await passer(5100);
    expect(ecrits).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('rouvre seul un dossier qui ne répondait pas', async () => {
    const { panne, rendre } = await monter();
    panne.lister = true;
    await rendre();
    expect(screen.getByRole('alert').textContent).toMatch(/Pas de réponse/);
    panne.lister = false;
    await passer(5100);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Enregistré')).toBeTruthy();
  });

  it('reçoit au retour ce qu’un collègue a changé, sans qu’« Annuler » puisse le défaire', async () => {
    const { fichiers, ecrits, rendre } = await monter();
    await rendre();
    ecrireLeNom('Payer un fournisseur');
    await passer(1600);
    fichiers.set('a.processus.json', texteDe({ ...lu(fichiers.get('a.processus.json')), nom: 'Régler' }));
    fireEvent.focus(window);
    await passer(10);
    expect(nom().value).toBe('Régler');
    expect((screen.getByRole('button', { name: 'Annuler' }) as HTMLButtonElement).disabled).toBe(true);
    await passer(5000);
    expect(ecrits).toHaveLength(1);
  });

  it('un processus neuf d’un collègue entre sans effacer ce qu’on peut annuler', async () => {
    const { fichiers, rendre } = await monter();
    await rendre();
    ecrireLeNom('Payer un fournisseur');
    await passer(1600);
    fichiers.set('b.processus.json', texteDe(recit('b', 'Relancer')));
    fireEvent.focus(window);
    await passer(10);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(nom().value).toBe('Payer');
    fireEvent.click(screen.getByRole('combobox', { name: 'Processus' }));
    expect(within(screen.getByRole('listbox', { name: 'Processus' })).getByRole('option', { name: 'Relancer' })).toBeTruthy();
    await passer(1600);
    expect(lu(fichiers.get('a.processus.json')).nom).toBe('Payer');
  });

  it('n’écrase pas un collègue : demande, et garder les deux met aussi la copie en commun', async () => {
    const { fichiers, rendre } = await monter();
    await rendre();
    fichiers.set('a.processus.json', texteDe(recit('a', 'La sienne')));
    ecrireLeNom('La mienne');
    await passer(1600);
    const alerte = screen.getByRole('alert');
    expect(lu(fichiers.get('a.processus.json')).nom).toBe('La sienne');
    expect(within(alerte).queryByRole('button', { name: 'Plus tard' })).toBeNull();
    // Tant que rien n'est tranché, rien ne part.
    ecrireLeNom('La mienne encore');
    await passer(10_000);
    expect(lu(fichiers.get('a.processus.json')).nom).toBe('La sienne');
    fireEvent.click(within(alerte).getByRole('button', { name: 'Garder les deux' }));
    await passer(1600);
    expect([...fichiers.values()].map((t) => lu(t).nom).sort()).toEqual(['La mienne encore (ma version)', 'La sienne']);
  });

  it('enregistre sans attendre quand on quitte la page des yeux', async () => {
    const { ecrits, rendre } = await monter();
    await rendre();
    ecrireLeNom('Payer vite');
    await passer(0);
    const vue = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    await passer(10);
    expect(ecrits).toHaveLength(1);
    vue.mockRestore();
  });

  it('demande avant de créer, puis met le processus en commun', async () => {
    const { fichiers, rendre } = await monter({
      creation: (c) => (
        <button type="button" onClick={() => { c.creer({ nom: 'Embaucher', service: 'RH' }); c.fermer(); }}>
          Créer ici, depuis {c.service}
        </button>
      ),
    });
    await rendre();
    fireEvent.click(screen.getByRole('button', { name: 'Nouveau' }));
    expect(fichiers.size).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Créer ici, depuis Finance' }));
    expect(screen.queryByText(/Créer ici/)).toBeNull();
    expect(nom().value).toBe('Embaucher');
    await passer(1600);
    expect([...fichiers.values()].map(lu).map((p) => [p.nom, p.service])).toContainEqual(['Embaucher', 'RH']);
  });
});
