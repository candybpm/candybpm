import { reconnaitreAtelier, type Atelier } from '@atelier/domaine';
import { describe, expect, it } from 'vitest';
import { atelierDExemple, traduireLExemple } from './exemple';
import { identifiantsDuNavigateur } from './adaptateurs/identifiants';

const noms = (atelier: Atelier) => Object.values(atelier.processus).map((p) => p.nom);

describe('l’exemple suit la langue de l’écran', () => {
  it('réécrit l’exemple intact dans l’autre langue, avec les mêmes identifiants', () => {
    const { atelier, ouvert } = atelierDExemple(identifiantsDuNavigateur, 'fr');
    const traduit = traduireLExemple(atelier, 'fr', 'en');

    expect(traduit).not.toBeNull();
    expect(noms(traduit!)).toEqual(['Welcome a new employee', 'Order from a supplier', 'Pay a supplier', 'Close the month']);
    expect(Object.keys(traduit!.processus)).toEqual(Object.keys(atelier.processus));
    expect(traduit!.processus[ouvert]?.nom).toBe('Welcome a new employee');
    // Aller et retour : on retrouve l'atelier de départ, au caractère près.
    expect(traduireLExemple(traduit!, 'en', 'fr')).toEqual(atelier);
  });

  it('reconnaît l’exemple relu de la mémoire du navigateur', () => {
    const { atelier } = atelierDExemple(identifiantsDuNavigateur, 'fr');
    const relu = reconnaitreAtelier(JSON.parse(JSON.stringify(atelier)))!;

    expect(noms(traduireLExemple(relu, 'fr', 'en')!)[0]).toBe('Welcome a new employee');
  });

  it('ne touche jamais à ce qu’une personne a écrit', () => {
    const { atelier, ouvert } = atelierDExemple(identifiantsDuNavigateur, 'fr');
    const retouche: Atelier = { processus: { ...atelier.processus, [ouvert]: { ...atelier.processus[ouvert]!, nom: 'Accueillir une stagiaire' } } };
    const { [ouvert]: _, ...sansLAccueil } = atelier.processus;

    expect(traduireLExemple(retouche, 'fr', 'en')).toBeNull();
    expect(traduireLExemple({ processus: sansLAccueil }, 'fr', 'en')).toBeNull();
    expect(traduireLExemple({ processus: {} }, 'fr', 'en')).toBeNull();
  });

  it('ne traduit pas un exemple qui n’est pas dans la langue quittée', () => {
    const { atelier } = atelierDExemple(identifiantsDuNavigateur, 'en');

    expect(traduireLExemple(atelier, 'fr', 'en')).toBeNull();
    expect(traduireLExemple(atelier, 'en', 'en')).toBeNull();
  });
});
