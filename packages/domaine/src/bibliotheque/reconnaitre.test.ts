import { describe, expect, it } from 'vitest';
import { FORMAT_DU_FICHIER, lireFichier, reconnaitreAtelier, VERSION_DU_FICHIER } from '@atelier/domaine';
import { atelierExemple } from '../../../../tests/appui/recits';

const copie = (): any => JSON.parse(JSON.stringify(atelierExemple().atelier));
const premier = (a: any): any => Object.values(a.processus)[0];

describe('reconnaître un atelier venu d’ailleurs', () => {
  it('reconnaît un atelier écrit puis relu, à l’identique', () => {
    const { atelier } = atelierExemple();

    expect(reconnaitreAtelier(JSON.parse(JSON.stringify(atelier)))).toEqual(atelier);
  });

  it('reconnaît une attente de message et un appel sans cible', () => {
    const a = copie();
    premier(a).etapes = [
      { id: 'm', type: 'attente', nature: 'message', libelle: 'Réponse', acteur: 'A' },
      { id: 'c', type: 'appel', processusId: null, acteur: 'A' },
    ];

    expect(reconnaitreAtelier(a)).not.toBeNull();
  });

  it.each([
    ['rien', () => null],
    ['un texte', () => 'atelier'],
    ['une liste', () => []],
    ['un atelier sans processus', () => ({})],
    ['un processus rangé sous une autre clé', () => { const a = copie(); const p = premier(a); a.processus.autre = p; delete a.processus[p.id]; return a; }],
    ['un champ du cadre manquant', () => { const a = copie(); delete premier(a).resultat; return a; }],
    ['des étapes qui ne sont pas une liste', () => { const a = copie(); premier(a).etapes = {}; return a; }],
    ['un type d’étape inconnu', () => { const a = copie(); premier(a).etapes[0].type = 'saut'; return a; }],
    ['une étape sans identifiant', () => { const a = copie(); delete premier(a).etapes[0].id; return a; }],
    ['une activité sans libellé', () => { const a = copie(); premier(a).etapes[0].libelle = 3; return a; }],
    ['une attente de nature inconnue', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'attente', nature: 'lune', libelle: '', acteur: '' }]; return a; }],
    ['un appel à la cible mal formée', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'appel', processusId: 4, acteur: '' }]; return a; }],
    ['une décision sans chemins', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'decision', libelle: '', acteur: '' }]; return a; }],
    ['un chemin de décision sans réponse', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'decision', libelle: '', acteur: '', chemins: [{ id: 'c', etapes: [], fin: null }] }]; return a; }],
    ['une fin mal formée', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'decision', libelle: '', acteur: '', chemins: [{ id: 'c', reponse: '', etapes: [], fin: true }] }]; return a; }],
    ['un chemin parallèle sans étapes', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'parallele', chemins: [{ id: 'c' }] }]; return a; }],
    ['un parallèle sans chemins', () => { const a = copie(); premier(a).etapes = [{ id: 'x', type: 'parallele' }]; return a; }],
  ])('rejette %s', (_nom, fabrique) => {
    expect(reconnaitreAtelier(fabrique())).toBeNull();
  });

  it('rejette une donnée imbriquée à l’excès, sans épuiser la pile', () => {
    const a = copie();
    let profond: unknown = [];
    for (let i = 0; i < 100_000; i++) profond = [profond];
    premier(a).etapes = profond;
    expect(reconnaitreAtelier(a)).toBeNull();
    expect(lireFichier({ format: FORMAT_DU_FICHIER, version: VERSION_DU_FICHIER, processus: { ...premier(copie()), etapes: profond }, appeles: [] })).toEqual({ ok: false, pourquoi: 'pas-un-fichier-de-processus' });
  });

  it('rejette un processus rangé sous la clé __proto__', () => {
    const a = copie();
    const p = premier(a);
    const texte = JSON.stringify({ ...a, processus: { CLE: { ...p, id: '__proto__' } } }).replace('"CLE"', '"__proto__"');
    const lu = JSON.parse(texte);
    expect(Object.hasOwn(lu.processus, '__proto__')).toBe(true);
    expect(reconnaitreAtelier(lu)).toBeNull();
  });
});
