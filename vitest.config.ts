import { defineConfig } from 'vitest/config';

// Environnement Node, sans substitut de navigateur : c'est la garde de la règle 4
// (le domaine ne touche ni au DOM ni à un global du navigateur).
export default defineConfig({
  test: {
    environment: 'node',
    // Les tests d'interface simulent la frappe touche par touche dans jsdom : sur une machine de CI chargée,
    // les plus longs prennent dix fois plus qu'en local, jusqu'à 15 s. 60 s reste une borne contre les blocages.
    testTimeout: 60_000,
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/index.ts'],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
