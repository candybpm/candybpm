import { describe, expect, it } from 'vitest';
import { atelierExemple, compteur } from '../../../../tests/appui/recits';
import { deciderEcriture, memeProcessus, nomDansLeDossier, separerLesVersions, texteDuFichier } from './dossier';
import { lireFichier, versFichier, type FichierDeProcessus } from './fichier';

const relu = (texte: string): FichierDeProcessus => {
  const r = lireFichier(JSON.parse(texte));
  if (!r.ok) throw new Error(r.pourquoi);
  return r.fichier;
};

describe('le texte d’un fichier du dossier', () => {
  const { atelier, accueil } = atelierExemple();
  const fichier = versFichier(atelier, accueil.id)!;

  it('ne dépend pas de l’ordre où le processus a été construit, et se relit à l’identique', () => {
    const inverse = JSON.parse(JSON.stringify(fichier), (_k, v: unknown) =>
      typeof v === 'object' && v !== null && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v,
    ) as FichierDeProcessus;
    expect(Object.keys(inverse)).not.toEqual(Object.keys(fichier));
    expect(texteDuFichier(inverse)).toBe(texteDuFichier(fichier));
    expect(relu(texteDuFichier(fichier))).toEqual(fichier);
    expect(texteDuFichier(fichier).endsWith('}\n')).toBe(true);
    expect(memeProcessus(inverse.processus, fichier.processus)).toBe(true);
    expect(memeProcessus({ ...fichier.processus, nom: 'Autre' }, fichier.processus)).toBe(false);
  });

  it('omet les champs absents, comme le fait le JSON', () => {
    const avecTrou = { ...fichier, processus: { ...fichier.processus, note: undefined } } as unknown as FichierDeProcessus;
    expect(texteDuFichier(avecTrou)).toBe(texteDuFichier(fichier));
  });
});

describe('enregistrer dans le dossier partagé', () => {
  it('écrit un fichier absent, ou encore égal à ce qu’on en connaissait', () => {
    expect(deciderEcriture(null, null, 'neuf')).toBe('ecrire');
    // Le fichier a été retiré du dossier depuis : on le remet.
    expect(deciderEcriture('ancien', null, 'neuf')).toBe('ecrire');
    expect(deciderEcriture('ancien', 'ancien', 'neuf')).toBe('ecrire');
  });

  it('laisse tel quel un fichier qui contient déjà ce qu’on veut écrire', () => {
    expect(deciderEcriture('ancien', 'neuf', 'neuf')).toBe('inchange');
    expect(deciderEcriture(null, 'neuf', 'neuf')).toBe('inchange');
  });

  it('refuse d’écraser un fichier qu’un collègue a changé, ou qu’on n’a jamais lu', () => {
    expect(deciderEcriture('ancien', 'du collègue', 'neuf')).toBe('change-ailleurs');
    expect(deciderEcriture(null, 'du collègue', 'neuf')).toBe('change-ailleurs');
  });

  it('garde le nom de fichier d’un processus, ou en trouve un libre', () => {
    const pris = new Set(['accueil.processus.json', 'accueil-2.processus.json', 'note']);
    expect(nomDansLeDossier('ancien-nom.processus.json', 'accueil.processus.json', pris)).toBe('ancien-nom.processus.json');
    expect(nomDansLeDossier(undefined, 'paie.processus.json', pris)).toBe('paie.processus.json');
    expect(nomDansLeDossier(undefined, 'accueil.processus.json', pris)).toBe('accueil-3.processus.json');
    expect(nomDansLeDossier(undefined, 'note', pris)).toBe('note-2');
  });
});

describe('deux versions qui se croisent', () => {
  it('rendent sa place à la version du dossier et gardent la nôtre comme une copie', () => {
    const gen = compteur();
    const { atelier, accueil } = atelierExemple(gen);
    const duCollegue: FichierDeProcessus = { ...versFichier(atelier, accueil.id)!, processus: { ...accueil, resultat: 'Collaborateur accueilli par le collègue' } };
    const r = separerLesVersions(atelier, accueil.id, duCollegue, (nom) => `${nom} (ma version)`, gen);
    if (!r.ok) throw new Error(r.refus.motif);
    const { atelier: apres, copieId } = r.valeur;
    expect(apres.processus[accueil.id]).toEqual(duCollegue.processus);
    const copie = apres.processus[copieId]!;
    expect(copie.nom).toBe(`${accueil.nom} (ma version)`);
    expect(copie.resultat).toBe(accueil.resultat);
    expect(copie.etapes.map((e) => e.id)).not.toEqual(accueil.etapes.map((e) => e.id));
    expect(Object.keys(apres.processus)).toHaveLength(Object.keys(atelier.processus).length + 1);
  });

  it('refusent un processus absent, ou un fichier qui n’est pas le sien', () => {
    const gen = compteur();
    const { atelier, accueil, achat } = atelierExemple(gen);
    const fichier = versFichier(atelier, accueil.id)!;
    expect(separerLesVersions(atelier, 'absent', fichier, (n) => n, gen).ok).toBe(false);
    expect(separerLesVersions(atelier, achat.id, fichier, (n) => n, gen)).toEqual({ ok: false, refus: { motif: 'processus-introuvable', processusId: achat.id } });
  });
});
