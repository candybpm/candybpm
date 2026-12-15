import { describe, expect, it } from 'vitest';
import { compteur, processusAvec } from '../../../../tests/appui/recits';
import { lireFichier, versFichier } from './fichier';
import { texteDuFichier } from './dossier';
import { definirAvancement, signer } from './suivi';

const processus = processusAvec(compteur(), [], { id: 'proc-1', nom: 'Accueillir' });

describe('le suivi d’un processus', () => {
  it('signe une modification, et garde la signature quand rien n’a changé', () => {
    const premier = signer(processus, null, ' Camille ', '2026-12-13T09:00');
    expect(premier.modification).toEqual({ par: 'Camille', le: '2026-12-13T09:00' });
    expect(signer(premier, premier, 'Dominique', '2026-12-14T09:00').modification).toEqual(premier.modification);
    const change = signer(definirAvancement(premier, 'a-relire'), premier, 'Dominique', '2026-12-14T09:00');
    expect(change.modification).toEqual({ par: 'Dominique', le: '2026-12-14T09:00' });
  });

  it('ne laisse aucune trace de « en cours »', () => {
    expect(definirAvancement(definirAvancement(processus, 'valide'), 'en-cours')).toEqual(processus);
  });

  it('relit le suivi d’un fichier, et refuse un suivi mal formé', () => {
    const suivi = signer(definirAvancement(processus, 'valide'), null, 'Camille', '2026-12-13T09:00');
    const texte = texteDuFichier(versFichier({ processus: { [suivi.id]: suivi } }, suivi.id)!);
    const lu = lireFichier(JSON.parse(texte));
    expect(lu.ok && lu.fichier.processus).toEqual(suivi);
    for (const faux of [{ avancement: 'fini' }, { modification: { par: 'Camille' } }]) {
      const donnee = JSON.parse(texte);
      Object.assign(donnee.processus, faux);
      expect(lireFichier(donnee).ok).toBe(false);
    }
  });
});
