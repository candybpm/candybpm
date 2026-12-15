import { describe, expect, it } from 'vitest';
import {
  ajouterChemin,
  creerActivite,
  creerAppel,
  definirCadre,
  deplacerEtape,
  insererEtape,
  reformulerChemin,
  reformulerEtape,
  remplacerProcessus,
  retirerChemin,
  retirerEtape,
  trouverChemin,
  trouverEtape,
  type Processus,
} from '@atelier/domaine';
import { atelierExemple, compteur } from '../../../../tests/appui/recits';

const valeur = <T>(r: { ok: true; valeur: T } | { ok: false; refus: unknown }): T => {
  if (!r.ok) throw new Error(`refus inattendu : ${JSON.stringify(r.refus)}`);
  return r.valeur;
};
const libelles = (p: Processus): string[] => p.etapes.map((e) => ('libelle' in e ? e.libelle : e.type));

describe('écrire le récit', () => {
  it('change le cadre sans toucher aux étapes', () => {
    const { paie } = atelierExemple();

    const suivant = definirCadre(paie, { resultat: 'Facture soldée' });

    expect(suivant).toMatchObject({ resultat: 'Facture soldée', nom: paie.nom, etapes: paie.etapes });
  });

  it('insère une étape au rang voulu, et borne le rang aux extrémités', () => {
    const gen = compteur();
    const { paie } = atelierExemple(gen);
    const controle = creerActivite(gen, 'Comptable', 'Contrôler le montant');
    const archive = creerActivite(gen, 'Comptable', 'Archiver la facture');

    const suivant = valeur(insererEtape(valeur(insererEtape(paie, 'racine', 1, controle)), 'racine', 99, archive));

    expect(libelles(suivant)).toEqual([
      'Rapprocher la facture et la commande', 'Contrôler le montant', 'Prochaine échéance de paiement', 'Émettre le virement', 'Archiver la facture',
    ]);
    expect(paie.etapes).toHaveLength(3);
  });

  it('insère dans un chemin, et refuse un chemin absent ou un identifiant déjà pris', () => {
    const gen = compteur();
    const { achat } = atelierExemple(gen);
    const non = achat.etapes[1]?.type === 'decision' ? achat.etapes[1].chemins[1] : undefined;
    const etape = creerActivite(gen, 'Acheteur', 'Demander un devis');

    const suivant = valeur(insererEtape(achat, non?.id ?? '', 0, etape));

    expect(trouverChemin(suivant.etapes, non?.id ?? '')?.etapes).toEqual([etape]);
    expect(insererEtape(achat, 'absent', 0, etape)).toMatchObject({ refus: { motif: 'chemin-introuvable' } });
    expect(insererEtape(suivant, 'racine', 0, etape)).toMatchObject({ refus: { motif: 'identifiant-deja-pris' } });
  });

  it('retire une étape où qu’elle soit, avec ce qu’elle contient', () => {
    const { accueil } = atelierExemple();
    const parallele = accueil.etapes[1];

    const suivant = valeur(retirerEtape(accueil, parallele?.id ?? ''));

    expect(suivant.etapes).toHaveLength(accueil.etapes.length - 1);
    expect(retirerEtape(accueil, 'absente')).toMatchObject({ refus: { motif: 'etape-introuvable' } });
  });

  it('déplace une étape d’un rang et refuse de la sortir de sa liste', () => {
    const { paie } = atelierExemple();
    const [premiere, , derniere] = paie.etapes.map((e) => e.id);

    const suivant = valeur(deplacerEtape(paie, premiere ?? '', 1));

    expect(suivant.etapes.map((e) => e.id)[1]).toBe(premiere);
    expect(deplacerEtape(paie, premiere ?? '', -1)).toMatchObject({ refus: { motif: 'deplacement-impossible' } });
    expect(deplacerEtape(paie, derniere ?? '', 1)).toMatchObject({ refus: { motif: 'deplacement-impossible' } });
    expect(deplacerEtape(paie, 'absente', 1)).toMatchObject({ refus: { motif: 'etape-introuvable' } });
  });

  it('reformule une étape selon son type', () => {
    const gen = compteur();
    const { paie, accueil } = atelierExemple(gen);
    const [activite, attente] = paie.etapes.map((e) => e.id);
    const parallele = accueil.etapes[1]?.id ?? '';
    const appel = creerAppel(gen, 'Manager');
    const avecAppel = valeur(insererEtape(paie, 'racine', 0, appel));

    expect(trouverEtape(valeur(reformulerEtape(paie, activite ?? '', { libelle: 'Vérifier la facture', acteur: 'Contrôleur' })).etapes, activite ?? ''))
      .toMatchObject({ libelle: 'Vérifier la facture', acteur: 'Contrôleur' });
    expect(trouverEtape(valeur(reformulerEtape(paie, attente ?? '', { nature: 'message' })).etapes, attente ?? '')).toMatchObject({ nature: 'message' });
    expect(trouverEtape(valeur(reformulerEtape(avecAppel, appel.id, { acteur: 'Acheteur', libelle: 'ignoré' })).etapes, appel.id)).toEqual({ ...appel, acteur: 'Acheteur' });
    expect(valeur(reformulerEtape(accueil, parallele, { libelle: 'ignoré' }))).toEqual(accueil);
    expect(reformulerEtape(paie, 'absente', {})).toMatchObject({ refus: { motif: 'etape-introuvable' } });
  });

  it('ajoute un chemin à une décision ou à un parallèle, pas à une activité', () => {
    const gen = compteur();
    const { accueil } = atelierExemple(gen);
    const [activite, parallele, , , decision] = accueil.etapes.map((e) => e.id);

    const plus = valeur(ajouterChemin(valeur(ajouterChemin(accueil, parallele ?? '', gen)), decision ?? '', gen));

    expect(plus.etapes[1]).toMatchObject({ chemins: { length: 4 } });
    expect(plus.etapes[4]).toMatchObject({ chemins: { length: 3 } });
    expect(ajouterChemin(accueil, activite ?? '', gen)).toMatchObject({ refus: { motif: 'etape-sans-chemins' } });
    expect(ajouterChemin(accueil, 'absente', gen)).toMatchObject({ refus: { motif: 'etape-introuvable' } });
  });

  it('retire un chemin tant qu’il en reste deux', () => {
    const { accueil, achat } = atelierExemple();
    const parallele = accueil.etapes[1]?.type === 'parallele' ? accueil.etapes[1] : undefined;
    const decision = achat.etapes[1]?.type === 'decision' ? achat.etapes[1] : undefined;

    const suivant = valeur(retirerChemin(accueil, parallele?.chemins[0]?.id ?? ''));

    expect(suivant.etapes[1]).toMatchObject({ chemins: { length: 2 } });
    expect(retirerChemin(achat, decision?.chemins[0]?.id ?? '')).toMatchObject({ refus: { motif: 'il-faut-deux-chemins', etapeId: decision?.id } });
    expect(retirerChemin(achat, 'absent')).toMatchObject({ refus: { motif: 'chemin-introuvable' } });
  });

  it('reformule la réponse d’un chemin, pose ou lève sa fin, et refuse sur un chemin parallèle', () => {
    const { accueil, achat } = atelierExemple();
    const non = achat.etapes[1]?.type === 'decision' ? achat.etapes[1].chemins[1] : undefined;
    const parallele = accueil.etapes[1]?.type === 'parallele' ? accueil.etapes[1] : undefined;

    const termine = valeur(reformulerChemin(achat, non?.id ?? '', { reponse: 'Moins de 5 000 €', fin: { libelle: 'Achat direct' } }));
    const rouvert = valeur(reformulerChemin(termine, non?.id ?? '', { fin: null }));

    expect(trouverChemin(termine.etapes, non?.id ?? '')).toMatchObject({ reponse: 'Moins de 5 000 €', fin: { libelle: 'Achat direct' } });
    expect(trouverChemin(rouvert.etapes, non?.id ?? '')).toMatchObject({ reponse: 'Moins de 5 000 €', fin: null });
    expect(reformulerChemin(accueil, parallele?.chemins[0]?.id ?? '', { reponse: 'x' })).toMatchObject({ refus: { motif: 'pas-un-chemin-de-decision' } });
    expect(reformulerChemin(achat, 'absent', {})).toMatchObject({ refus: { motif: 'chemin-introuvable' } });
  });
});

describe('ranger la nouvelle version d’un processus dans l’atelier', () => {
  it('l’accepte quand elle ne crée pas de boucle', () => {
    const { atelier, paie } = atelierExemple();

    const suivant = valeur(remplacerProcessus(atelier, definirCadre(paie, { nom: 'Régler un fournisseur' })));

    expect(suivant.processus[paie.id]?.nom).toBe('Régler un fournisseur');
  });

  it('la refuse si elle appelle, même indirectement, le processus lui-même, ou s’il est absent', () => {
    const gen = compteur();
    const { atelier, accueil, achat } = atelierExemple(gen);
    const boucle = valeur(insererEtape(achat, 'racine', 0, creerAppel(gen, 'Acheteur', accueil.id)));

    expect(remplacerProcessus(atelier, boucle)).toEqual({ ok: false, refus: { motif: 'appel-circulaire', processusId: achat.id, cibleId: accueil.id } });
    expect(remplacerProcessus(atelier, { ...achat, id: 'absent' })).toMatchObject({ refus: { motif: 'processus-introuvable' } });
  });
});
