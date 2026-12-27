import { describe, expect, it } from 'vitest';
import {
  acteurs, creerActivite, creerCheminDeCourse, creerCourse, creerEnvoi, creerImprevu, creerProcessus, creerSousProcessus, emploisDuNom, garderRejeu, nomsEmployes, nomsProches,
  phrasesQuiCitent, rejeuxPerimes, renommer, reunitDeuxNoms, servicesDesAutres, type Atelier, type Etape, type Processus, type Resultat,
} from '@atelier/domaine';
import { compteur } from '../../../../tests/appui/recits';

const valeur = <T>(r: Resultat<T>): T => {
  if (!r.ok) throw new Error(`refus inattendu : ${JSON.stringify(r.refus)}`);
  return r.valeur;
};
const gen = compteur();
const processus = (nom: string, service: string, etapes: readonly Etape[], reste: Partial<Processus> = {}): Processus => ({ ...creerProcessus(gen, service), nom, etapes, ...reste });
const atelierDe = (...liste: Processus[]): Atelier => ({ processus: Object.fromEntries(liste.map((p) => [p.id, p])) });

const rh = processus('Accueillir', 'RH', [creerActivite(gen, 'Chargée RH', 'Créer le dossier'), creerActivite(gen, 'Manager', 'Prévenir la chargée RH'), creerActivite(gen, ' Chargée RH ', 'Classer')]);
const achats = processus('Commander', 'Achats', [creerActivite(gen, 'Manager', 'Valider'), creerActivite(gen, 'Chargé RH', 'Noter')]);
const atelier = atelierDe(rh, achats);

describe('les services déjà nommés', () => {
  it('viennent des autres processus, une fois chacun, les plus employés d’abord', () => {
    const ici = processus('Payer', 'Compta', []);
    const a = atelierDe(ici, processus('a', 'RH', []), processus('b', ' Achats ', []), processus('c', 'Achats', []), processus('d', '  ', []), processus('e', 'Direction', []));
    expect(servicesDesAutres(a, ici.id)).toEqual(['Achats', 'Direction', 'RH']);
    expect(servicesDesAutres(atelierDe(ici), ici.id)).toEqual([]);
  });
});

describe('renommer partout', () => {
  it('ne change que les endroits désignés : deux « Manager » peuvent être deux personnes', () => {
    expect(emploisDuNom(atelier, 'Manager')).toEqual([
      { processusId: rh.id, role: 'acteur', fois: 1 },
      { processusId: achats.id, role: 'acteur', fois: 1 },
    ]);
    const apres = valeur(renommer(atelier, 'Manager', 'Responsable RH', [{ processusId: rh.id, role: 'acteur' }]));

    expect(acteurs(apres.processus[rh.id]!)).toEqual(['Chargée RH', 'Responsable RH']);
    expect(apres.processus[achats.id]).toBe(achats);
  });

  it('distingue les rôles d’un même nom dans un même processus', () => {
    const p = processus('Équiper', 'Informatique', [creerActivite(gen, 'Informatique', 'Livrer')], { beneficiaire: 'Informatique' });
    const a = atelierDe(p);

    expect(emploisDuNom(a, 'Informatique').map((e) => e.role)).toEqual(['service', 'beneficiaire', 'acteur']);
    const apres = valeur(renommer(a, 'Informatique', 'DSI', [{ processusId: p.id, role: 'service' }])).processus[p.id]!;
    expect([apres.service, apres.beneficiaire, acteurs(apres)]).toEqual(['DSI', 'Informatique', ['Informatique']]);
  });

  it('suit un partenaire partout où un message part ou arrive, imprévus et bornes compris', () => {
    const p = processus(
      'Payer',
      'Comptabilité',
      [
        { ...creerActivite(gen, 'Comptable', 'Payer'), imprevus: [{ ...creerImprevu(gen, 'message', 'Question'), partenaire: 'Le client' }] },
        { ...creerEnvoi(gen, 'Comptable', 'Avis'), partenaire: 'Le client' },
        { ...creerCourse(gen, 'Comptable'), chemins: [{ ...creerCheminDeCourse(gen, 'message', 'Réponse'), partenaire: 'Le client' }, creerCheminDeCourse(gen, 'echeance', '5 jours')] },
      ],
      { natureDuDeclencheur: 'message', partenaireDuDeclencheur: 'Le client', natureDuResultat: 'message', partenaireDuResultat: 'Le client' },
    );
    const a = atelierDe(p);

    expect(emploisDuNom(a, 'Le client')).toEqual([{ processusId: p.id, role: 'partenaire', fois: 5 }]);
    const apres = valeur(renommer(a, 'Le client', 'L’acheteur', [{ processusId: p.id, role: 'partenaire' }]));
    expect(nomsEmployes(apres)).toEqual(['Comptabilité', 'L’acheteur', 'Comptable']);
    // Aller et retour : rien d'autre n'a bougé.
    expect(valeur(renommer(apres, 'L’acheteur', 'Le client', [{ processusId: p.id, role: 'partenaire' }]))).toEqual(a);
  });

  it('ne compte pas d’acteur dans un sous-processus, mais n’y laisse pas traîner l’ancien nom', () => {
    const p = processus('Équiper', '', [creerSousProcessus(gen, 'Manager', 'Préparer', [creerActivite(gen, 'Manager', 'Choisir')])]);

    expect(emploisDuNom(atelierDe(p), 'Manager')).toEqual([{ processusId: p.id, role: 'acteur', fois: 1 }]);
    const apres = valeur(renommer(atelierDe(p), 'Manager', 'Chef', [{ processusId: p.id, role: 'acteur' }]));
    expect(JSON.stringify(apres)).not.toContain('Manager');
  });

  it('annonce ce qu’il réunit, les phrases laissées telles quelles et les cas à rejouer', () => {
    const avecLesDeux = processus('Former', 'RH', [creerActivite(gen, 'Chargée RH', 'Inscrire'), creerActivite(gen, 'Chargé RH', 'Convoquer')]);
    const rejoue = valeur(garderRejeu(avecLesDeux, { id: 'r', cas: 'Dupont', date: '', parcours: [], verdict: 'conforme', remarque: '' }));
    const a = atelierDe(rejoue, rh);

    expect(reunitDeuxNoms(a, { processusId: rejoue.id, role: 'acteur' }, 'Chargé RH')).toBe(true);
    expect(reunitDeuxNoms(a, { processusId: rh.id, role: 'acteur' }, 'Chargé RH')).toBe(false);
    expect(reunitDeuxNoms(a, { processusId: rh.id, role: 'service' }, 'RH')).toBe(false);
    expect(phrasesQuiCitent(rh, 'Chargée RH')).toEqual(['Prévenir la chargée RH']);
    expect(phrasesQuiCitent(processus('Étude de marché', '', []), 'RH')).toEqual([]);
    const apres = valeur(renommer(a, 'Chargée RH', 'Chargé RH', [{ processusId: rejoue.id, role: 'acteur' }]));
    expect(acteurs(apres.processus[rejoue.id]!)).toEqual(['Chargé RH']);
    expect(rejeuxPerimes(rejoue, apres.processus[rejoue.id]!)).toBe(1);
  });

  it('refuse sans rien changer : nom vide, inchangé, aucun endroit, endroit où le nom ne sert pas', () => {
    const ici = [{ processusId: rh.id, role: 'acteur' }] as const;

    expect(renommer(atelier, 'Manager', '  ', ici)).toMatchObject({ refus: { motif: 'nom-vide' } });
    expect(renommer(atelier, 'Manager', ' Manager ', ici)).toMatchObject({ refus: { motif: 'nom-inchange' } });
    expect(renommer(atelier, 'Manager', 'Chef', [])).toMatchObject({ refus: { motif: 'selection-vide' } });
    expect(renommer(atelier, 'Manager', 'Chef', [...ici, { processusId: rh.id, role: 'service' }])).toMatchObject({ refus: { motif: 'nom-introuvable' } });
  });
});

describe('les noms qui se ressemblent', () => {
  const proches = (...noms: string[]) => nomsProches(atelierDe(...noms.map((n) => processus('', n, []))));

  it('signale casse, accents, article, genre, nombre et faute de frappe', () => {
    for (const [a, b] of [
      ['Chargé RH', 'Chargée RH'],
      ['Comptabilité', 'comptabilite'],
      ['Le client', 'Client'],
      ['Acheteur', 'Acheteuses'],
      ['Directeur financier', 'Directrice financière'],
      ['Gestionnaire', 'Gestionaire'],
    ] as const)
      expect(proches(a, b), `${a} / ${b}`).toEqual([[a, b]]);
  });

  it('se tait sur ce qui distingue vraiment', () => {
    expect(proches('Service 1', 'Service 2', 'Comptable', 'Comptabilité', 'Responsable achats', 'Responsable ventes', 'RH', 'RP', '…', '!')).toEqual([]);
  });
});
