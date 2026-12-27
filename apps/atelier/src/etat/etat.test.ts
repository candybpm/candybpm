import { describe, expect, it } from 'vitest';
import { definirAvancement, definirCadre, supprimerProcessus, reussite, type Processus } from '@atelier/domaine';
import { atelierExemple } from '../../../../tests/appui/recits';
import { etatInitial, reduire, retoucher, surLAtelier, surLeProcessusOuvert, type Etat } from './etat';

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

  it('retouche ce qu’un geste a changé, et rien d’autre, dans le même pas d’historique', () => {
    const { atelier, accueil, achat } = atelierExemple();
    const valides = { processus: { ...atelier.processus, [accueil.id]: definirAvancement(accueil, 'valide'), [achat.id]: definirAvancement(achat, 'valide') } };
    const depart = etatInitial(valides);
    const vus: string[] = [];
    const devalider = (_avant: Processus, apres: Processus) => (vus.push(apres.id), definirAvancement(apres, 'en-cours'));

    const apres = reduire(depart, { type: 'geste', geste: retoucher(nommer('Intégrer').geste, devalider) });

    expect(vus).toEqual([accueil.id]);
    expect([nom(apres), apres.atelier.processus[accueil.id]?.avancement, apres.atelier.processus[achat.id]?.avancement]).toEqual(['Intégrer', undefined, 'valide']);
    // Annuler rend d'un coup l'ancien nom et l'avancement : jamais « validé » sur un autre texte.
    expect(reduire(apres, { type: 'annuler' }).atelier).toBe(valides);
    const refus = retoucher(surLAtelier((a) => { const r = supprimerProcessus(a, achat.id); return r.ok ? reussite({ atelier: r.valeur, ouvert: null }) : r; }), devalider);
    expect(reduire(depart, { type: 'geste', geste: refus }).refus?.motif).toBe('encore-appele');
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
