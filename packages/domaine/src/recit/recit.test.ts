import { describe, expect, it } from 'vitest';
import { acteurs, appels, creerDecision, creerParallele, parcourir } from '@atelier/domaine';
import { atelierExemple, compteur } from '../../../../tests/appui/recits';

describe('récit', () => {
  it('tire ses identifiants du générateur fourni, jamais de l’horloge ni du hasard', () => {
    const premiere = creerDecision(compteur(), 'Manager', 'Est-ce conforme ?');
    const seconde = creerDecision(compteur(), 'Manager', 'Est-ce conforme ?');

    expect(premiere).toEqual(seconde);
    expect(premiere.chemins.map((c) => c.reponse)).toEqual(['Oui', 'Non']);
  });

  it('crée un parallèle à deux chemins sans fin propre', () => {
    const parallele = creerParallele(compteur());

    expect(parallele.chemins).toHaveLength(2);
    expect(parallele.chemins.every((c) => !('fin' in c))).toBe(true);
  });

  it('parcourt toutes les étapes, à toute profondeur, dans l’ordre du récit', () => {
    const { accueil } = atelierExemple();
    const vus: string[] = [];

    parcourir(accueil.etapes, (etape, profondeur) => vus.push(`${profondeur}:${etape.type}`));

    expect(vus).toEqual([
      '0:activite', '0:parallele', '1:activite', '1:appel', '1:activite',
      '0:attente', '0:activite', '0:decision', '1:activite', '0:activite',
    ]);
  });

  it('liste les acteurs dans l’ordre de première apparition, sans doublon', () => {
    const { accueil } = atelierExemple();

    expect(acteurs(accueil)).toEqual(['Chargé RH', 'Manager', 'Service informatique']);
  });

  it('liste les processus appelés, y compris depuis un chemin', () => {
    const { accueil, achat, paie } = atelierExemple();

    expect(appels(accueil)).toEqual([achat.id]);
    expect(appels(paie)).toEqual([]);
  });
});
