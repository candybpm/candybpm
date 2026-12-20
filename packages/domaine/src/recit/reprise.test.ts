import { describe, expect, it } from 'vitest';
import {
  ajouterChemin,
  creerActivite,
  creerCheminDeDecision,
  creerDecision,
  creerReprise,
  insererEtape,
  lireFichier,
  ouvrirFichier,
  reconnaitreProcessus,
  reformulerEtape,
  retirerChemin,
  trouverEtape,
  verifierBonneFormation,
  versFichier,
  type Etape,
  type Reprise,
} from '../index';
import { compteur, processusAvec } from '../../../../tests/appui/recits';

const reussi = <T>(r: { ok: true; valeur: T } | { ok: false }): T => {
  if (!r.ok) throw new Error('refus inattendu');
  return r.valeur;
};

describe('le bloc de reprise', () => {
  it('naît avec un corps, une correction vide et les réponses Oui / Non', () => {
    const gen = compteur();
    const corps = [creerActivite(gen, 'Gestionnaire', 'Vérifier les pièces')];

    const r = creerReprise(gen, 'Gestionnaire', 'Le dossier est-il complet ?', corps);

    expect(r).toMatchObject({ type: 'reprise', acteur: 'Gestionnaire', sortie: 'Oui', retour: 'Non' });
    expect(r.chemins.map((c) => c.etapes.length)).toEqual([1, 0]);
  });

  it('se reformule : question, acteur et les deux réponses', () => {
    const gen = compteur();
    const r = creerReprise(gen);
    const p = processusAvec(gen, [r]);

    const apres = reussi(reformulerEtape(p, r.id, { libelle: 'Est-ce conforme ?', acteur: 'Qualité', sortie: 'Conforme', retour: 'À reprendre' }));

    expect(trouverEtape(apres.etapes, r.id)).toMatchObject({ libelle: 'Est-ce conforme ?', acteur: 'Qualité', sortie: 'Conforme', retour: 'À reprendre' });
    const inchange = reussi(reformulerEtape(apres, r.id, {}));
    expect(trouverEtape(inchange.etapes, r.id)).toMatchObject({ sortie: 'Conforme', retour: 'À reprendre' });
  });

  it('reçoit des étapes dans son corps comme dans ses corrections', () => {
    const gen = compteur();
    const r = creerReprise(gen);
    const [corps, correction] = r.chemins;
    let p = processusAvec(gen, [r]);

    p = reussi(insererEtape(p, corps!.id, 0, creerActivite(gen, 'A', 'Rédiger')));
    p = reussi(insererEtape(p, correction!.id, 0, creerActivite(gen, 'A', 'Corriger')));

    const apres = trouverEtape(p.etapes, r.id) as Reprise;
    expect(apres.chemins.map((c) => c.etapes.map((e) => (e.type === 'activite' ? e.libelle : '')))).toEqual([['Rédiger'], ['Corriger']]);
  });

  it('garde son travail et ses corrections ; ce qu’on ajoute est une autre réponse du contrôle', () => {
    const gen = compteur();
    const r = creerReprise(gen);
    const p = processusAvec(gen, [r]);

    const avec = trouverEtape(reussi(ajouterChemin(p, r.id, gen)).etapes, r.id) as Reprise;
    expect(avec.chemins.slice(0, 2)).toEqual(r.chemins);
    expect(avec.chemins[2]).toMatchObject({ reponse: '', etapes: [], fin: null });
    expect(retirerChemin(p, r.chemins[1]!.id)).toMatchObject({ ok: false, refus: { motif: 'chemins-fixes', etapeId: r.id } });
  });

  it('bonne formation : un corps qui s’arrête toujours rend le contrôle inatteignable, et ce qui suit aussi', () => {
    const gen = compteur();
    const arret: Etape = {
      ...creerDecision(gen, 'A', 'Abandon ?'),
      chemins: [creerCheminDeDecision(gen, 'Oui', [], { libelle: 'Abandonné' }), creerCheminDeDecision(gen, 'Non', [], { libelle: 'Classé' })],
    };
    const r = creerReprise(gen, 'A', 'Bon ?', [arret]);
    const correction = creerActivite(gen, 'A', 'Corriger');
    const avecCorrection: Reprise = { ...r, chemins: [r.chemins[0]!, { ...r.chemins[1]!, etapes: [correction] }] };
    const apres = creerActivite(gen, 'A', 'Suite');

    const constats = verifierBonneFormation(processusAvec(gen, [avecCorrection, apres]));

    expect(constats).toEqual([
      { code: 'controle-inatteignable', etapeId: r.id },
      { code: 'etape-inatteignable', etapeId: apres.id },
    ]);
  });

  it('bonne formation : une reprise ordinaire, même imbriquée, ne porte aucun constat', () => {
    const gen = compteur();
    const dedans = creerReprise(gen, 'A', 'Relu ?', [creerActivite(gen, 'A', 'Relire')]);
    const dehors = creerReprise(gen, 'A', 'Validé ?', [creerActivite(gen, 'A', 'Rédiger'), dedans]);

    expect(verifierBonneFormation(processusAvec(gen, [dehors]))).toEqual([]);
  });

  it('se relit depuis un fichier, et une copie renumérote ses chemins', () => {
    const gen = compteur();
    const r = creerReprise(gen, 'A', 'Bon ?', [creerActivite(gen, 'A', 'Faire')]);
    const p = processusAvec(gen, [r]);

    expect(reconnaitreProcessus(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(reconnaitreProcessus({ ...p, etapes: [{ ...r, chemins: [r.chemins[0]] }] })).toBeNull();
    expect(reconnaitreProcessus({ ...p, etapes: [{ ...r, sortie: 3 }] })).toBeNull();

    const lu = lireFichier(JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id))));
    if (!lu.ok) throw new Error('fichier illisible');
    const ouvert = reussi(ouvrirFichier({ processus: { [p.id]: p } }, lu.fichier, 'copie', gen));
    const copie = ouvert.atelier.processus[ouvert.processusId]!.etapes[0] as Reprise;
    expect(copie.type).toBe('reprise');
    expect(copie.id).not.toBe(r.id);
    expect(copie.chemins.map((c) => c.id)).not.toContain(r.chemins[0]!.id);
  });
});
