/**
 * Gardes de la directive d'architecture, règles 1, 4 et 6.
 * Elles lisent le code source : une règle enfreinte fait échouer la suite.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const racine = join(import.meta.dirname, '..');

const sources = (dossier: string): string[] =>
  readdirSync(join(racine, dossier), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
    .map((f) => join(racine, dossier, f));

const imports = (fichier: string): string[] =>
  [...readFileSync(fichier, 'utf8').matchAll(/(?:from|import)\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]/g)].map(
    (m) => (m[1] ?? m[2]) as string,
  );

const hors = (fichier: string, permis: (cible: string) => boolean): string[] =>
  imports(fichier).filter((cible) => !permis(cible)).map((cible) => `${relative(racine, fichier)} → ${cible}`);

const relatif = (cible: string): boolean => cible.startsWith('./') || cible.startsWith('../');

/** Carte des contextes du domaine : qui peut importer qui. Ouvrir une flèche se décide, pas se glisse. */
const CARTE: Record<string, readonly string[]> = {
  partage: [],
  recit: ['partage'],
  bibliotheque: ['recit', 'partage'],
};

describe('architecture', () => {
  it('règle 1 : le domaine n’importe rien d’autre que lui-même', () => {
    const ecarts = sources('packages/domaine/src').flatMap((f) => hors(f, relatif));

    expect(ecarts).toEqual([]);
  });

  it('règle 1 : dans le domaine, un contexte n’importe que ceux que la carte lui ouvre', () => {
    const base = join(racine, 'packages/domaine/src');
    const ecarts = sources('packages/domaine/src').flatMap((fichier) => {
      const contexte = relative(base, fichier).split('/')[0] as string;
      if (contexte === 'index.ts') return [];
      return hors(fichier, (cible) => {
        const vise = relative(base, join(fichier, '..', cible)).split('/')[0] as string;
        return vise === contexte || (CARTE[contexte] ?? []).includes(vise);
      });
    });

    expect(Object.keys(CARTE).sort()).toEqual(readdirSync(base).filter((f) => f !== 'index.ts').sort());
    expect(ecarts).toEqual([]);
  });

  it('règle 1 : les projections n’importent que le domaine', () => {
    const ecarts = sources('packages/projections/src').flatMap((f) => hors(f, (c) => relatif(c) || c === '@atelier/domaine'));

    expect(ecarts).toEqual([]);
  });

  it('règle 3 : le coach ne lit que le récit et le graphe de flux, ni la géométrie ni l’atelier', () => {
    const coach = join(racine, 'packages/projections/src/coach.ts');
    const source = readFileSync(coach, 'utf8');

    expect(imports(coach).filter((c) => !['@atelier/domaine', './graphe-de-flux', './lecture'].includes(c))).toEqual([]);
    expect(source).not.toMatch(/\b(Atelier|disposer|Disposition|appelants|atteint)\b/);
  });

  it('règle 4 : ni horloge, ni hasard, ni global du navigateur dans le domaine et les projections', () => {
    const interdits = /\b(Date\.now|new Date|Math\.random|crypto\.|window\.|document\.|localStorage|navigator\.|performance\.)/;
    const ecarts = [...sources('packages/domaine/src'), ...sources('packages/projections/src')].filter((f) =>
      interdits.test(readFileSync(f, 'utf8')),
    );

    expect(ecarts.map((f) => relative(racine, f))).toEqual([]);
  });

  it('règle 6 : le domaine et les projections ne déclarent aucune dépendance tierce', () => {
    const tierces = ['domaine', 'projections'].flatMap((paquet) => {
      const manifeste = JSON.parse(readFileSync(join(racine, 'packages', paquet, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };
      return Object.keys(manifeste.dependencies ?? {}).filter((nom) => !nom.startsWith('@atelier/'));
    });

    expect(tierces).toEqual([]);
  });

  it('règle 6 : l’interface embarque au plus trois dépendances tierces à l’exécution', () => {
    const manifeste = JSON.parse(readFileSync(join(racine, 'apps/atelier/package.json'), 'utf8')) as { dependencies: Record<string, string> };
    const tierces = Object.keys(manifeste.dependencies).filter((nom) => !nom.startsWith('@atelier/'));

    expect(tierces.length).toBeLessThanOrEqual(3);
  });

  it('règle 2 : l’interface ne contient aucune règle de suppression ni de boucle à elle', () => {
    const ecarts = sources('apps/atelier/src').filter((f) => /appelants\(|\.calls\(|usedBy/.test(readFileSync(f, 'utf8')));

    expect(ecarts.map((f) => relative(racine, f))).toEqual([]);
  });

  it('règle 1 : l’interface n’importe le cœur que par ses portes d’entrée', () => {
    const ecarts = sources('apps/atelier/src').flatMap((f) =>
      // react-dom : flushSync, pour qu'une bascule animée photographie l'état d'après (composants/bascules.ts).
      hors(f, (c) => relatif(c) || ['@atelier/domaine', '@atelier/projections', 'react', 'react-dom', 'react-dom/client'].includes(c)),
    );

    expect(ecarts.filter((e) => !e.includes('tests/appui'))).toEqual([]);
  });

  it('règle 6 : toute version est épinglée, sans intervalle', () => {
    const flottantes = ['package.json', 'apps/atelier/package.json'].flatMap((m) => {
      const manifeste = JSON.parse(readFileSync(join(racine, m), 'utf8')) as Record<string, Record<string, string> | undefined>;
      return Object.entries({ ...manifeste.dependencies, ...manifeste.devDependencies }).filter(([, v]) => !/^(\d+\.\d+\.\d+|workspace:\*)$/.test(v));
    });

    expect(flottantes).toEqual([]);
  });
});
