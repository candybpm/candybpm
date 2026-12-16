/**
 * « Réponse du client », puis « 8 jours » : le récit dit « puis », la personne pensait souvent « ou ».
 * Le coach pose la question ; il ne change rien de lui-même.
 */
import { describe, expect, it } from 'vitest';
import { creerActivite, creerAttente, type Etape, type GenerateurId } from '@atelier/domaine';
import { coacher, projeterEnGrapheDeFlux, type Conseil } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const REGLE = 'attentes-qui-se-suivent';
const conseils = (gen: GenerateurId, etapes: Etape[], langue: 'fr' | 'en' = 'fr'): Conseil[] => {
  const p = processusAvec(gen, etapes);
  return coacher(p, projeterEnGrapheDeFlux(p), langue).filter((c) => c.regle === REGLE);
};
const deux = (message: string, echeance: string, langue: 'fr' | 'en' = 'fr'): number => {
  const gen = compteur();
  return conseils(gen, [creerAttente(gen, 'A', message, 'message'), creerAttente(gen, 'A', echeance, 'echeance')], langue).length;
};

describe('Une réponse et un délai attendus l’un après l’autre', () => {
  it('le coach demande « l’un puis l’autre, ou l’un ou l’autre ? », sur la seconde attente, dans les deux ordres', () => {
    const gen = compteur();
    const reponse = creerAttente(gen, 'Commercial', 'Réponse du client', 'message');
    const delai = creerAttente(gen, 'Commercial', '8 jours', 'echeance');
    for (const [a, b] of [[reponse, delai], [delai, reponse]] as const) {
      const [c, ...reste] = conseils(gen, [a, b]);
      expect(reste).toEqual([]);
      expect(c).toMatchObject({ niveau: 'repere', cible: { sorte: 'etape', etapeId: b.id }, objet: 'Réponse du client' });
      expect(c?.pourquoi).toContain('Réponse du client');
    }
  });

  it('reconnaît une durée, pas une date ni un rythme', () => {
    for (const d of ['8 jours', 'Sous 48 h', 'deux semaines', '8 jours sans réponse', '1 mois']) expect(deux('Accord', d), d).toBe(1);
    for (const d of ['', 'Le 15', 'Fin du mois', 'Lundi', 'Tous les 3 jours', 'Le 1er janvier']) expect(deux('Accord', d), d).toBe(0);
    for (const d of ['8 days', 'two weeks', '5 working days']) expect(deux('Reply', d, 'en'), d).toBe(1);
    for (const d of ['End of month', 'On the 15th', 'Every 3 days']) expect(deux('Reply', d, 'en'), d).toBe(0);
  });

  it('se tait si la réponse n’est pas nommée, si un travail les sépare, ou si l’on attend deux fois la même chose', () => {
    const gen = compteur();
    const r = creerAttente(gen, 'A', 'Réponse', 'message');
    const d = creerAttente(gen, 'A', '8 jours', 'echeance');
    expect(deux('', '8 jours')).toBe(0);
    expect(conseils(gen, [r, creerActivite(gen, 'A', 'Vérifier la réponse'), d])).toEqual([]);
    expect(conseils(gen, [d, creerAttente(gen, 'A', '3 jours', 'echeance')])).toEqual([]);
  });
});
