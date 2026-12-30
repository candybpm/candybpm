/**
 * Couper un libellé en lignes : un nombre ne se casse pas entre ses tranches de mille, ni loin de son unité.
 * Trouvé par le parcours P34c : la note « au-delà de 10 000 € » se lisait « 10 » en fin de ligne, « 000 € » au début de
 * la suivante.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { couper, couperSansDeborder } from '@atelier/projections';

const plat = (lignes: string[]) => lignes.map((l) => l.replace(/ /g, ' '));

describe('couper les lignes', () => {
  it('garde « 10 000 € » sur une seule ligne, quelle que soit la place', () => {
    for (let parLigne = 8; parLigne <= 30; parLigne++) {
      const lignes = plat(couper('Chaque compte de bilan au-delà de 10 000 € est justifié par une pièce', parLigne, 9));
      expect(lignes.some((l) => l.includes('10 000 €')), `${parLigne} : ${JSON.stringify(lignes)}`).toBe(true);
    }
  });

  it('garde les grands nombres, les pourcentages, et ce qui était déjà insécable', () => {
    expect(plat(couper('un budget de 1 250 000 $ au total', 12, 5))).toContain('1 250 000 $');
    expect(plat(couper('une remise de 5 % accordée', 8, 5))).toEqual(['une', 'remise', 'de 5 %', 'accordée']);
    expect(couper('rendez-vous à 9 h', 10, 5)).toContain('à 9 h');
  });

  it('coupe toujours entre deux nombres qui ne sont pas des tranches de mille', () => {
    expect(couper('entre 2 et 30 jours', 10, 5)).toEqual(['entre 2 et', '30 jours']);
    expect(plat(couper('lot 12 1234', 6, 5))).toEqual(['lot 12', '1234']);
  });

  it('sans déborder, coupe un mot trop long mais pas un nombre', () => {
    expect(plat(couperSansDeborder('plafond 10 000 €', 10, 3))).toEqual(['plafond', '10 000 €']);
    expect(couperSansDeborder('ABCDEFGHIJKLMNOP', 8, 3)).toEqual(['ABCDEFGH', 'IJKLMNOP']);
  });

  it('coupe un mot trop long entre deux syllabes, avec un trait d’union', () => {
    expect(couperSansDeborder("Lire l'incompatibilité signalée", 16, 3)).toEqual(['Lire', "l'incompatibili-", 'té signalée']);
    expect(couperSansDeborder('Anticonstitutionnellement', 19, 3)).toEqual(['Anticonstitution-', 'nellement']);
    // Une syllabe muette ne part pas seule à la ligne.
    expect(couperSansDeborder('administrative', 13, 3)).toEqual(['administra-', 'tive']);
  });

  it('ne met pas de trait d’union dans une adresse ou une référence', () => {
    expect(couperSansDeborder('https://exemple.fr/formulaire', 16, 3)).toEqual(['https://exemple.', 'fr/formulaire']);
    expect(couperSansDeborder('REF2026000123456789', 16, 3)).toEqual(['REF2026000123456', '789']);
  });

  it('sur une seule ligne, finit par « … », sans trait d’union', () => {
    expect(couperSansDeborder('incompatibilité', 8, 1)).toEqual(['incompa…']);
  });

  it('garde un guillemet avec son mot, et « ? » avec le mot qu’il suit', () => {
    expect(plat(couper('basculée en « sans suite »', 14, 3))).toEqual(['basculée en', '« sans suite »']);
    expect(plat(couper('École ou collège ?', 16, 3))).toEqual(['École ou', 'collège ?']);
  });

  it('propriété : une césure ne perd ni n’ajoute aucune lettre, et rien ne dépasse', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-zéèàç]{1,40}$/), fc.integer({ min: 4, max: 20 }), (mot, n) => {
        const lignes = couperSansDeborder(mot, n, Infinity);
        expect(lignes.every((l) => l.length <= n)).toBe(true);
        expect(lignes.join('').replaceAll('-', '')).toBe(mot);
      }),
    );
  });
});
