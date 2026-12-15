import { describe, expect, it } from 'vitest';
import {
  ajouterDesProcessus,
  ajouterProcessus,
  appelants,
  appels,
  atelierVide,
  atteint,
  choisirProcessusAppele,
  creerAppel,
  extraire,
  supprimerProcessus,
  type Atelier,
  type Processus,
} from '@atelier/domaine';
import { atelierExemple, compteur, processusAvec } from '../../../../tests/appui/recits';

/** Ajoute à « Commander » un appel vers « Payer », pour une chaîne Accueillir → Commander → Payer. */
const avecChaine = () => {
  const gen = compteur();
  const { atelier, accueil, achat, paie } = atelierExemple(gen);
  const appel = creerAppel(gen, 'Acheteur', paie.id);
  const achatLie: Processus = { ...achat, etapes: [...achat.etapes, appel] };
  const lie: Atelier = { processus: { ...atelier.processus, [achat.id]: achatLie } };
  return { gen, atelier: lie, accueil, achat: achatLie, paie, appel };
};

describe('atelier : liens entre processus', () => {
  it('refuse d’ajouter un processus dont l’identifiant est déjà pris', () => {
    const { atelier, paie } = atelierExemple();

    expect(ajouterProcessus(atelier, paie)).toEqual({ ok: false, refus: { motif: 'identifiant-deja-pris', id: paie.id } });
    expect(ajouterProcessus(atelierVide(), paie).ok).toBe(true);
  });

  it('distingue les appelants directs des appelants par transitivité', () => {
    const { atelier, accueil, achat, paie } = avecChaine();

    expect(appelants(atelier, paie.id)).toEqual({ directs: [achat.id], tous: [accueil.id, achat.id] });
    expect(atteint(atelier, accueil.id, paie.id)).toBe(true);
    expect(atteint(atelier, paie.id, accueil.id)).toBe(false);
  });

  it('refuse de supprimer un processus encore appelé, et nomme qui l’appelle', () => {
    const { atelier, accueil, achat } = atelierExemple();

    expect(supprimerProcessus(atelier, achat.id)).toEqual({
      ok: false,
      refus: { motif: 'encore-appele', processusId: achat.id, appelants: [accueil.id] },
    });
  });

  it('supprime un processus que personne n’appelle, sans toucher à l’atelier reçu', () => {
    const { atelier, paie } = atelierExemple();

    const resultat = supprimerProcessus(atelier, paie.id);

    expect(resultat.ok && Object.keys(resultat.valeur.processus)).not.toContain(paie.id);
    expect(Object.keys(atelier.processus)).toContain(paie.id);
  });

  it('refuse l’appel qui fermerait une boucle, même indirecte', () => {
    const { gen, atelier, accueil, paie } = avecChaine();
    const appel = creerAppel(gen, 'Trésorier');
    const depart: Atelier = { processus: { ...atelier.processus, [paie.id]: { ...paie, etapes: [...paie.etapes, appel] } } };

    expect(choisirProcessusAppele(depart, paie.id, appel.id, accueil.id)).toEqual({
      ok: false,
      refus: { motif: 'appel-circulaire', processusId: paie.id, cibleId: accueil.id },
    });
    expect(choisirProcessusAppele(depart, paie.id, appel.id, paie.id).ok).toBe(false);
  });

  it('ajoute plusieurs processus d’un coup, tous ou aucun, sans boucle d’appels', () => {
    const gen = compteur();
    const b = processusAvec(gen, []);
    const a = processusAvec(gen, [creerAppel(gen, 'X', b.id)]);
    const r = ajouterDesProcessus(atelierVide(), [a, b]);
    expect(r.ok && Object.keys(r.valeur.processus)).toEqual([a.id, b.id]);

    const bEnRond: Processus = { ...b, etapes: [creerAppel(gen, 'X', a.id)] };
    expect(ajouterDesProcessus(atelierVide(), [a, bEnRond])).toEqual({ ok: false, refus: { motif: 'appel-circulaire', processusId: a.id, cibleId: b.id } });
    expect(ajouterDesProcessus(atelierVide(), [a, a]).ok).toBe(false);
  });

  it('pose un appel permis, y compris sur une étape enfouie dans un chemin', () => {
    const { atelier, accueil, paie } = atelierExemple();
    const appelEnfoui = accueil.etapes.flatMap((e) => (e.type === 'parallele' ? e.chemins.flatMap((c) => c.etapes) : [])).find((e) => e.type === 'appel');

    const resultat = choisirProcessusAppele(atelier, accueil.id, appelEnfoui?.id ?? '', paie.id);

    expect(resultat.ok && appels(resultat.valeur.processus[accueil.id] as Processus)).toEqual([paie.id]);
  });

  it('refuse de poser un appel sur ce qui n’en est pas un, ou vers un processus absent', () => {
    const { atelier, appel, achat } = avecChaine();
    const activiteId = achat.etapes[0]?.id ?? '';

    expect(choisirProcessusAppele(atelier, achat.id, activiteId, null)).toMatchObject({ refus: { motif: 'etape-pas-un-appel' } });
    expect(choisirProcessusAppele(atelier, achat.id, 'inconnue', null)).toMatchObject({ refus: { motif: 'etape-introuvable' } });
    expect(choisirProcessusAppele(atelier, achat.id, appel.id, 'absent')).toMatchObject({ refus: { motif: 'processus-introuvable' } });
    expect(choisirProcessusAppele(atelier, 'absent', appel.id, null)).toMatchObject({ refus: { motif: 'processus-introuvable' } });
  });
});

describe('atelier : extraire une partie en processus réutilisable', () => {
  it('remplace des étapes qui se suivent par un appel et crée le processus extrait', () => {
    const gen = compteur();
    const { atelier, paie } = atelierExemple(gen);
    const [rapprocher, attendre, virer] = paie.etapes;

    const resultat = extraire(atelier, paie.id, 'racine', [attendre?.id ?? '', rapprocher?.id ?? ''], { nom: 'Contrôler une facture' }, gen);

    if (!resultat.ok) throw new Error('extraction refusée');
    const { atelier: suivant, nouveauProcessusId, appelId } = resultat.valeur;
    expect(suivant.processus[nouveauProcessusId]).toMatchObject({ nom: 'Contrôler une facture', service: 'Comptabilité', etapes: [rapprocher, attendre] });
    expect(suivant.processus[paie.id]?.etapes).toEqual([{ id: appelId, type: 'appel', processusId: nouveauProcessusId, acteur: 'Comptable' }, virer]);
    expect(atelier.processus[paie.id]?.etapes).toHaveLength(3);
  });

  it('extrait aussi depuis un chemin', () => {
    const gen = compteur();
    const { atelier, achat } = atelierExemple(gen);
    const chemin = achat.etapes[1]?.type === 'decision' ? achat.etapes[1].chemins[0] : undefined;

    const resultat = extraire(atelier, achat.id, chemin?.id ?? '', [chemin?.etapes[0]?.id ?? ''], {}, gen);

    expect(resultat.ok && appels(resultat.valeur.atelier.processus[achat.id] as Processus)).toEqual([
      resultat.ok && resultat.valeur.nouveauProcessusId,
    ]);
  });

  it('refuse une sélection vide, à trous, introuvable ou hors de la liste désignée', () => {
    const gen = compteur();
    const { atelier, paie } = atelierExemple(gen);
    const [premiere, , troisieme] = paie.etapes.map((e) => e.id);

    expect(extraire(atelier, paie.id, 'racine', [], {}, gen)).toMatchObject({ refus: { motif: 'selection-vide' } });
    expect(extraire(atelier, paie.id, 'racine', [premiere ?? '', troisieme ?? ''], {}, gen)).toMatchObject({ refus: { motif: 'selection-non-contigue' } });
    expect(extraire(atelier, paie.id, 'racine', ['inconnue'], {}, gen)).toMatchObject({ refus: { motif: 'etape-introuvable' } });
    expect(extraire(atelier, paie.id, 'chemin-absent', [premiere ?? ''], {}, gen)).toMatchObject({ refus: { motif: 'etape-introuvable' } });
    expect(extraire(atelier, 'absent', 'racine', [premiere ?? ''], {}, gen)).toMatchObject({ refus: { motif: 'processus-introuvable' } });
  });

  it('refuse si le générateur rend un identifiant déjà pris', () => {
    const { atelier, paie } = atelierExemple();

    const resultat = extraire(atelier, paie.id, 'racine', [paie.etapes[0]?.id ?? ''], {}, () => paie.id);

    expect(resultat).toMatchObject({ refus: { motif: 'identifiant-deja-pris' } });
  });

  it('garde le processus extrait bien rangé : le récit d’origine ne contient plus les étapes sorties', () => {
    const gen = compteur();
    const processus = processusAvec(gen, []);

    expect(extraire({ processus: { [processus.id]: processus } }, processus.id, 'racine', ['x'], {}, gen)).toMatchObject({
      refus: { motif: 'etape-introuvable' },
    });
  });
});
