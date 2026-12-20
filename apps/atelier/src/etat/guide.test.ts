import { creerActivite, creerDecision, creerProcessus } from '@atelier/domaine';
import { describe, expect, it } from 'vitest';
import { compteur } from '../../../../tests/appui/recits';
import { GUIDE_NEUF, acquise, lireLEtatDuGuide, relever, type Releve } from './guide';

const VIDE: Releve = { nomme: false, activitesDites: 0, questionsPosees: 0, symbolesLus: 0, pas: 0 };

describe('le guide avance quand le processus a changé', () => {
  it('relève un nom, une activité dite en entier et une question écrite, pas les cases encore vides', () => {
    const gen = compteur();
    const vide = creerProcessus(gen, '');
    expect(relever(vide, 0, 0)).toEqual(VIDE);
    expect(relever(undefined, 0, 0)).toEqual(VIDE);
    const etapes = [creerActivite(gen, 'Le salarié', ''), creerDecision(gen, 'Le manager', '')];
    expect(relever({ ...vide, etapes }, 0, 0)).toEqual(VIDE);
    const dites = [creerActivite(gen, 'Le salarié', 'Déposer'), creerDecision(gen, 'Le manager', 'Justifié ?')];
    expect(relever({ ...vide, nom: 'Rembourser', etapes: dites }, 2, 1)).toEqual({ nomme: true, activitesDites: 1, questionsPosees: 1, symbolesLus: 2, pas: 1 });
  });

  it('lire un symbole et avancer d’un pas se comptent depuis le début de l’étape', () => {
    const depart = { ...VIDE, symbolesLus: 3, pas: 2 };
    expect(acquise('schema', depart, depart)).toBe(false);
    expect(acquise('schema', depart, { ...depart, symbolesLus: 4 })).toBe(true);
    expect(acquise('derouler', depart, depart)).toBe(false);
    expect(acquise('derouler', depart, { ...depart, pas: 3 })).toBe(true);
    expect(acquise('nom', VIDE, { ...VIDE, nomme: true })).toBe(true);
    expect(acquise('etape', VIDE, { ...VIDE, activitesDites: 1 })).toBe(true);
    expect(acquise('question', VIDE, { ...VIDE, questionsPosees: 1 })).toBe(true);
    expect(acquise('garder', VIDE, { ...VIDE, nomme: true })).toBe(false);
  });
});

describe('ce que le guide retient', () => {
  it('reprend un guide en cours, et tient pour neuf ce qui est illisible', () => {
    const enCours = { statut: 'en-cours', etape: 3, processusId: 'p1' };
    expect(lireLEtatDuGuide(JSON.stringify(enCours))).toEqual(enCours);
    for (const brut of [null, '', '{', 'null', '{"statut":"?"}']) expect(lireLEtatDuGuide(brut)).toEqual(GUIDE_NEUF);
  });

  it('une étape hors du guide repart du début ; sans processus d’essai, il est écarté', () => {
    expect(lireLEtatDuGuide('{"statut":"en-cours","etape":99,"processusId":"p1"}').etape).toBe(0);
    expect(lireLEtatDuGuide('{"statut":"en-cours","etape":2}').statut).toBe('passe');
  });
});
