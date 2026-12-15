/**
 * Règle 8 — deux langues, une seule source de mots : aucun mot écrit en dur dans l'écran.
 * Le compilateur TypeScript lit chaque composant ; un texte JSX qui contient des lettres, ou
 * un attribut lu par une personne écrit en dur, doit venir des dictionnaires fr.ts / en.ts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const racine = join(import.meta.dirname, '..');
const LUS = new Set(['aria-label', 'title', 'placeholder', 'alt']);
const LETTRES = /\p{L}{2,}/u;

const composants = (dossier: string): string[] =>
  readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) return composants(chemin);
    return e.name.endsWith('.tsx') && !e.name.endsWith('.test.tsx') ? [chemin] : [];
  });

/** Les mots écrits en dur dans un source TSX, avec leur ligne. */
export const motsEnDur = (source: string, nom = 'composant.tsx'): string[] => {
  const fichier = ts.createSourceFile(nom, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const trouves: string[] = [];
  const ligne = (n: ts.Node) => fichier.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const visiter = (n: ts.Node): void => {
    if (ts.isJsxText(n) && LETTRES.test(n.text)) trouves.push(`${ligne(n)}: ${n.text.trim()}`);
    if (ts.isJsxAttribute(n) && LUS.has(n.name.getText()) && n.initializer && ts.isStringLiteral(n.initializer) && LETTRES.test(n.initializer.text))
      trouves.push(`${ligne(n)}: ${n.name.getText()}="${n.initializer.text}"`);
    ts.forEachChild(n, visiter);
  };
  visiter(fichier);
  return trouves;
};

describe('règle 8 : aucun mot écrit en dur dans l’écran', () => {
  it('les composants tirent tous leurs mots des dictionnaires', () => {
    const ecarts = composants(join(racine, 'apps/atelier/src')).flatMap((f) =>
      motsEnDur(readFileSync(f, 'utf8'), f).map((m) => `${relative(racine, f)}:${m}`),
    );
    expect(ecarts).toEqual([]);
  });

  it('la garde voit un texte et un attribut écrits en dur, et laisse passer symboles et mots du dictionnaire', () => {
    const source = `const A = () => <p title="Aide">Bonjour {t.nom} ▶ ×2 <b aria-label={t.x}>·</b></p>;`;
    expect(motsEnDur(source)).toEqual(['1: title="Aide"', '1: Bonjour']);
  });
});
