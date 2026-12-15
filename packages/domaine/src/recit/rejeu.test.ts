import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  empreinte,
  garderRejeu,
  lireFichier,
  ouvrirFichier,
  reconnaitreProcessus,
  rejeuAJour,
  retirerRejeu,
  versFichier,
  type Processus,
  type RejeuAGarder,
} from '../index';
import { compteur, processusAvec } from '../../../../tests/appui/recits';

const recit = (): Processus => {
  const gen = compteur();
  return processusAvec(gen, [creerActivite(gen, 'Comptable', 'Rapprocher la facture'), creerActivite(gen, 'Trésorier', 'Émettre le virement')]);
};

const cas = (change: Partial<RejeuAGarder> = {}): RejeuAGarder => ({
  id: 'rej-1',
  cas: '  Facture Dupont du 2 décembre ',
  date: '2026-12-12',
  parcours: ['Comptable : « Rapprocher la facture »', 'Trésorier : « Émettre le virement »'],
  verdict: 'conforme',
  remarque: '',
  ...change,
});

const garde = (p: Processus, r: RejeuAGarder = cas()): Processus => {
  const g = garderRejeu(p, r);
  if (!g.ok) throw new Error(g.refus.motif);
  return g.valeur;
};

describe('rejouer un cas réel', () => {
  it('garde le rejeu avec l’empreinte du récit rejoué, le nom du cas nettoyé', () => {
    const p = recit();

    const apres = garde(p);

    expect(apres.rejeux).toEqual([{ ...cas(), cas: 'Facture Dupont du 2 décembre', empreinte: empreinte(p) }]);
    expect(rejeuAJour(apres, apres.rejeux[0]!)).toBe(true);
  });

  it('refuse un cas sans nom, un écart sans remarque et un identifiant déjà pris', () => {
    const p = garde(recit());

    expect(garderRejeu(p, cas({ id: 'rej-2', cas: '  ' }))).toMatchObject({ ok: false, refus: { motif: 'cas-sans-nom' } });
    expect(garderRejeu(p, cas({ id: 'rej-2', verdict: 'ecart', remarque: ' ' }))).toMatchObject({ ok: false, refus: { motif: 'ecart-sans-remarque' } });
    expect(garderRejeu(p, cas())).toMatchObject({ ok: false, refus: { motif: 'identifiant-deja-pris', id: 'rej-1' } });
  });

  it('ne vaut plus dès que le récit change, mais survit au changement de nom et aux identifiants', () => {
    const p = garde(recit());
    const r = p.rejeux[0]!;

    expect(rejeuAJour({ ...p, nom: 'Autre nom', service: 'Autre service' }, r)).toBe(true);
    expect(rejeuAJour({ ...p, etapes: p.etapes.map((e) => ({ ...e, id: `${e.id}-copie` })) }, r)).toBe(true);
    expect(rejeuAJour({ ...p, resultat: 'Autre résultat' }, r)).toBe(false);
    expect(rejeuAJour({ ...p, etapes: p.etapes.slice(1) }, r)).toBe(false);
    expect(empreinte(p)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('se retire, ou refuse un rejeu inconnu', () => {
    const p = garde(recit());

    expect(retirerRejeu(p, 'rej-1')).toMatchObject({ ok: true, valeur: { rejeux: [] } });
    expect(retirerRejeu(p, 'rej-9')).toMatchObject({ ok: false, refus: { motif: 'rejeu-introuvable', rejeuId: 'rej-9' } });
  });

  it('voyage dans le fichier du processus ; un processus d’avant les rejeux se relit sans rejeu', () => {
    const p = garde(recit(), cas({ verdict: 'ecart', remarque: 'On relance le fournisseur' }));
    const atelier = { processus: { [p.id]: p } };

    const lu = lireFichier(JSON.parse(JSON.stringify(versFichier(atelier, p.id))));
    expect(lu.ok && lu.fichier.processus).toEqual(p);

    const { rejeux: _, ...ancien } = p;
    expect(reconnaitreProcessus(ancien)?.rejeux).toEqual([]);
    expect(reconnaitreProcessus({ ...p, rejeux: [{ ...p.rejeux[0], verdict: 'peut-etre' }] })).toBeNull();
    expect(reconnaitreProcessus({ ...p, rejeux: [{ ...p.rejeux[0], parcours: [3] }] })).toBeNull();
    expect(reconnaitreProcessus({ ...p, rejeux: 'aucun' })).toBeNull();

    if (!lu.ok) throw new Error('fichier illisible');
    const ouvert = ouvrirFichier(atelier, lu.fichier, 'copie', compteur());
    expect(ouvert.ok && rejeuAJour(ouvert.valeur.atelier.processus[ouvert.valeur.processusId]!, p.rejeux[0]!)).toBe(true);
  });
});
