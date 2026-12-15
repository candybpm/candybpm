import { describe, expect, it } from 'vitest';
import { atelierExemple, compteur, processusAvec } from '../../../../tests/appui/recits';
import { creerActivite, creerAppel, parcourir, type Atelier } from '../recit/recit';
import { verifierBonneFormation } from '../recit/bonne-formation';
import { ajouterProcessus, atelierVide } from './atelier';
import { appelesManquants, comparerAuFichier, lireFichier, ouvrirFichier, versFichier, type FichierDeProcessus } from './fichier';

/** Un aller-retour par le texte, comme un fichier écrit puis relu. */
const parLeDisque = (f: FichierDeProcessus): unknown => JSON.parse(JSON.stringify(f));

const lu = (donnee: unknown): FichierDeProcessus => {
  const r = lireFichier(donnee);
  if (!r.ok) throw new Error(r.pourquoi);
  return r.fichier;
};

describe('le fichier d’un processus', () => {
  const { atelier, accueil, achat } = atelierExemple();

  it('se relit à l’identique, avec ce qu’on sait des processus appelés', () => {
    const fichier = versFichier(atelier, accueil.id)!;
    const relu = lu(parLeDisque(fichier));
    expect(relu.processus).toEqual(accueil);
    expect(relu.appeles).toEqual([{ id: achat.id, nom: achat.nom, service: 'Achats' }]);
    expect(comparerAuFichier(atelier, relu)).toBe('identique');
    expect(versFichier(atelier, 'absent')).toBeNull();
  });

  it('refuse tout ce qui n’en a pas exactement la forme, et dit si la version est inconnue', () => {
    const bon = parLeDisque(versFichier(atelier, accueil.id)!) as Record<string, unknown>;
    expect(lireFichier(null)).toEqual({ ok: false, pourquoi: 'pas-un-fichier-de-processus' });
    expect(lireFichier({ ...bon, format: 'autre' })).toEqual({ ok: false, pourquoi: 'pas-un-fichier-de-processus' });
    expect(lireFichier({ ...bon, version: 2 })).toEqual({ ok: false, pourquoi: 'version-inconnue' });
    expect(lireFichier({ ...bon, processus: { ...(bon.processus as object), etapes: [{ type: 'inconnu' }] } }).ok).toBe(false);
    expect(lireFichier({ ...bon, appeles: 'non' }).ok).toBe(false);
    expect(lireFichier({ ...bon, appeles: [{ id: 1 }] }).ok).toBe(false);
  });

  it('dans un autre atelier, s’ajoute et dit quels processus appelés manquent', () => {
    const fichier = lu(parLeDisque(versFichier(atelier, accueil.id)!));
    expect(comparerAuFichier(atelierVide(), fichier)).toBe('nouveau');
    expect(appelesManquants(atelierVide(), fichier)).toEqual([{ id: achat.id, nom: achat.nom, service: 'Achats' }]);
    const r = ouvrirFichier(atelierVide(), fichier, 'ajouter', compteur());
    expect(r.ok && r.valeur.processusId).toBe(accueil.id);
    expect(r.ok && Object.keys(r.valeur.atelier.processus)).toEqual([accueil.id]);
  });

  it('déjà présent et différent : on le remplace, ou on l’ouvre comme copie aux identifiants neufs', () => {
    const modifie = { ...accueil, nom: 'Accueillir (version du service)' };
    const fichier = lu(parLeDisque({ ...versFichier(atelier, accueil.id)!, processus: modifie }));
    expect(comparerAuFichier(atelier, fichier)).toBe('different');
    expect(ouvrirFichier(atelier, fichier, 'ajouter', compteur())).toEqual({ ok: false, refus: { motif: 'identifiant-deja-pris', id: accueil.id } });

    const remplace = ouvrirFichier(atelier, fichier, 'remplacer', compteur());
    expect(remplace.ok && remplace.valeur.atelier.processus[accueil.id]?.nom).toBe('Accueillir (version du service)');

    const gen = (p: string) => `neuf-${p}-${Math.abs(p.length)}`;
    let n = 0;
    const copie = ouvrirFichier(atelier, fichier, 'copie', (p) => `${gen(p)}-${++n}`);
    if (!copie.ok) throw new Error('copie refusée');
    const ajoute = copie.valeur.atelier.processus[copie.valeur.processusId]!;
    expect(Object.keys(copie.valeur.atelier.processus)).toHaveLength(4);
    expect(ajoute.id).not.toBe(accueil.id);
    const ids: string[] = [];
    parcourir(ajoute.etapes, (e) => ids.push(e.id));
    expect(ids.every((id) => id.startsWith('neuf-'))).toBe(true);
    expect(verifierBonneFormation(ajoute)).toEqual(verifierBonneFormation(accueil));
    expect(ouvrirFichier(atelierVide(), fichier, 'remplacer', compteur()).ok).toBe(false);
  });

  it('n’ouvre pas un fichier qui fermerait une boucle d’appels', () => {
    const gen = compteur();
    const b = processusAvec(gen, [creerActivite(gen, 'B', 'Faire')], { nom: 'B' });
    const a = processusAvec(gen, [creerAppel(gen, 'A', b.id)], { nom: 'A' });
    // L'atelier a « A », qui appelle « B », absent ; le fichier de « B » rappelle « A ».
    const r0 = ajouterProcessus(atelierVide(), a);
    const atelierAvecA: Atelier = r0.ok ? r0.valeur : atelierVide();
    const fichierDeB = lu(parLeDisque({ ...versFichier({ processus: { [b.id]: b } }, b.id)!, processus: { ...b, etapes: [creerAppel(gen, 'B', a.id)] } }));
    expect(ouvrirFichier(atelierAvecA, fichierDeB, 'ajouter', gen)).toEqual({
      ok: false,
      refus: { motif: 'appel-circulaire', processusId: b.id, cibleId: a.id },
    });
    expect(appelesManquants(atelierAvecA, fichierDeB)).toEqual([]);
    expect(appelesManquants(atelierVide(), { ...fichierDeB, appeles: [] })).toEqual([{ id: a.id, nom: '', service: '' }]);
  });
});
