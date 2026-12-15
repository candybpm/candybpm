import { describe, expect, it } from 'vitest';
import { langueDeLAdresse } from './adresse';

describe('la langue demandée par l’adresse', () => {
  it('reconnaît ?lang=en et ?lang=fr, sans égard à la casse', () => {
    expect(langueDeLAdresse('?lang=en')).toBe('en');
    expect(langueDeLAdresse('?lang=fr')).toBe('fr');
    expect(langueDeLAdresse('?lang=EN')).toBe('en');
    expect(langueDeLAdresse('?v=1.0.1&lang=en')).toBe('en');
  });

  it('ne demande rien quand l’adresse ne dit rien ou dit une langue inconnue', () => {
    expect(langueDeLAdresse('')).toBeNull();
    expect(langueDeLAdresse('?v=1.0.1')).toBeNull();
    expect(langueDeLAdresse('?lang=de')).toBeNull();
    expect(langueDeLAdresse('?lang=')).toBeNull();
  });
});
