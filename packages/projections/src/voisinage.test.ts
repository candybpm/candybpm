import { describe, expect, it } from 'vitest';
import { ajouterProcessus, atelierVide, creerActivite, creerAppel, type Atelier, type Processus } from '@atelier/domaine';
import { compteur, processusAvec } from '../../../tests/appui/recits';
import { voisinage } from './voisinage';

const atelierDe = (...liste: Processus[]): Atelier =>
  liste.reduce((a, p) => {
    const r = ajouterProcessus(a, p);
    return r.ok ? r.valeur : a;
  }, atelierVide());

describe('voisinage d’appels', () => {
  const gen = compteur();
  const verifier = processusAvec(gen, [creerActivite(gen, 'Juriste', 'Vérifier la pièce')], { nom: 'Vérifier', service: 'Juridique' });
  const instruire = processusAvec(gen, [creerAppel(gen, 'Agent', verifier.id), creerAppel(gen, 'Agent', verifier.id)], {
    nom: 'Instruire',
    service: 'Juridique',
  });
  const accueillir = processusAvec(gen, [creerAppel(gen, 'Guichet', instruire.id)], { nom: 'Accueillir', service: 'Accueil' });
  const atelier = atelierDe(verifier, instruire, accueillir);

  it('dit qui lance le processus, directement ou par ricochet, et marque les autres services', () => {
    const v = voisinage(atelier, verifier.id);
    expect(v.lancePar).toEqual([{ id: instruire.id, nom: 'Instruire', service: 'Juridique', autreService: false }]);
    expect(v.lanceParRicochet).toEqual([{ id: accueillir.id, nom: 'Accueillir', service: 'Accueil', autreService: true }]);
    expect(v.lance).toEqual([]);
  });

  it('dit ce que le processus lance, une seule fois par processus', () => {
    const v = voisinage(atelier, instruire.id);
    expect(v.lance.map((x) => x.nom)).toEqual(['Vérifier']);
    expect(v.lancePar.map((x) => [x.nom, x.autreService])).toEqual([['Accueillir', true]]);
  });

  it('un processus inconnu, ou un appel vers un processus disparu, ne donne aucun voisin', () => {
    expect(voisinage(atelier, 'absent')).toEqual({ lancePar: [], lanceParRicochet: [], lance: [] });
    const seul = processusAvec(gen, [creerAppel(gen, 'A', 'disparu')]);
    expect(voisinage(atelierDe(seul), seul.id).lance).toEqual([]);
  });
});
