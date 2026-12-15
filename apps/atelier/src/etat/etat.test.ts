import { describe, expect, it } from 'vitest';
import { definirCadre, supprimerProcessus, reussite } from '@atelier/domaine';
import { atelierExemple } from '../../../../tests/appui/recits';
import { etatInitial, reduire, surLAtelier, surLeProcessusOuvert, type Etat } from './etat';

const nommer = (nom: string, cle?: string) =>
  ({ type: 'geste', geste: surLeProcessusOuvert((p) => definirCadre(p, { nom })), ...(cle ? { cle } : {}) }) as const;
const nom = (etat: Etat): string | undefined => etat.atelier.processus[etat.ouvert ?? '']?.nom;

describe('état de l’écran', () => {
  it('ouvre le premier processus de l’atelier', () => {
    const { atelier, accueil } = atelierExemple();

    expect(etatInitial(atelier).ouvert).toBe(accueil.id);
    expect(etatInitial({ processus: {} }).ouvert).toBeNull();
  });

  it('applique un geste, puis l’annule et le rétablit', () => {
    const depart = etatInitial(atelierExemple().atelier);

    const apres = reduire(depart, nommer('Intégrer une recrue'));
    const annule = reduire(apres, { type: 'annuler' });
    const retabli = reduire(annule, { type: 'retablir' });

    expect([nom(apres), nom(annule), nom(retabli)]).toEqual(['Intégrer une recrue', nom(depart), 'Intégrer une recrue']);
    expect(reduire(depart, { type: 'annuler' })).toBe(depart);
    expect(reduire(depart, { type: 'retablir' })).toBe(depart);
  });

  it('fond une frappe continue en un seul pas d’historique', () => {
    const depart = etatInitial(atelierExemple().atelier);

    const tape = ['I', 'In', 'Int'].reduce((e, n) => reduire(e, nommer(n, 'nom')), depart);

    expect(tape.passe).toHaveLength(1);
    expect(nom(reduire(tape, { type: 'annuler' }))).toBe(nom(depart));
  });

  it('garde le refus du domaine sans rien changer, puis l’oublie', () => {
    const { atelier, achat } = atelierExemple();
    const depart = etatInitial(atelier);

    const refuse = reduire(depart, {
      type: 'geste',
      geste: surLAtelier((a, ouvert) => {
        const r = supprimerProcessus(a, achat.id);
        return r.ok ? reussite({ atelier: r.valeur, ouvert }) : r;
      }),
    });

    expect(refuse.refus).toMatchObject({ motif: 'encore-appele' });
    expect(refuse.atelier).toBe(depart.atelier);
    expect(reduire(refuse, { type: 'oublier-le-refus' }).refus).toBeNull();
  });

  it('refuse un geste quand aucun processus n’est ouvert', () => {
    const vide = etatInitial({ processus: {} });

    expect(reduire(vide, nommer('x')).refus).toMatchObject({ motif: 'processus-introuvable' });
  });
});
