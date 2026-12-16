/**
 * Confirmation de l'ADR « export BPMN de diffusion », D3 : un élément garde son identifiant d'un export à l'autre. Ce
 * qu'un autre outil accroche à une étape (`camunda:class`) se retrouve alors par son identifiant, même si le récit a
 * changé autour d'elle.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerAppel,
  creerCheminDeDecision,
  creerDecision,
  creerSousProcessus,
  insererEtape,
  parcourir,
  reformulerEtape,
  retirerEtape,
  type Etape,
  type Processus,
} from '@atelier/domaine';
import { enfantsNommes, exporterEnBpmn, lireXml, type ElementXml } from '@atelier/projections';
import { recitsAuHasard } from './appui/hasard';
import { compteur, processusAvec } from './appui/recits';

/** Ce que désigne chaque identifiant des processus du fichier : sa balise et son nom. Les couloirs n'en ont pas de durable. */
const designe = (...processus: Processus[]): Map<string, string> => {
  const xml = exporterEnBpmn({ processus: Object.fromEntries(processus.map((p) => [p.id, p])) }, (processus[0] as Processus).id) as string;
  const trouves = new Map<string, string>();
  const lire = (e: ElementXml): void => {
    if (e.nom === 'laneSet') return;
    if (e.attributs.id) trouves.set(e.attributs.id, `${e.nom} ${e.attributs.name ?? ''}`);
    e.enfants.forEach(lire);
  };
  enfantsNommes(lireXml(xml) as ElementXml, 'process').forEach(lire);
  return trouves;
};

const reussi = <T>(r: { ok: true; valeur: T } | { ok: false }): T => {
  if (!r.ok) throw new Error('refus inattendu');
  return r.valeur;
};

/** Toutes les listes d'étapes d'un récit : la racine, et chaque chemin. */
const listes = (p: Processus): string[] => {
  const trouvees = ['racine'];
  parcourir(p.etapes, (e) => {
    if ('chemins' in e) trouvees.push(...e.chemins.map((c) => c.id));
    if ('imprevus' in e) trouvees.push(...(e.imprevus ?? []).map((i) => i.id));
  });
  return trouvees;
};

describe('identifiants stables à l’export', () => {
  it('une étape ajoutée avant une autre ne lui prend pas son identifiant', () => {
    const gen = compteur();
    const repondre = creerActivite(gen, 'Acheteur', 'Répondre au fournisseur');
    const p = processusAvec(gen, [repondre]);
    const apres = reussi(insererEtape(p, 'racine', 0, creerActivite(gen, 'Acheteur', 'Lire l’offre')));
    expect(designe(p).get(`Element_${repondre.id}`)).toBe('task Répondre au fournisseur');
    expect(designe(apres).get(`Element_${repondre.id}`)).toBe('task Répondre au fournisseur');
  });

  it('propriété : où qu’on ajoute une étape, chaque identifiant déjà là désigne toujours la même chose', () => {
    fc.assert(
      fc.property(recitsAuHasard, fc.nat(), fc.nat({ max: 4 }), (p, quelle, rang) => {
        const ou = listes(p);
        const neuve = { ...creerActivite(compteur(), 'Acheteur', 'Étape ajoutée'), id: 'act-neuve' };
        const apres = designe(reussi(insererEtape(p, ou[quelle % ou.length] as string, rang, neuve)));
        // Les écarts d'abord, une seule comparaison ensuite : une par identifiant coûtait plus cher que l'export.
        expect([...designe(p)].filter(([id, quoi]) => apres.get(id) !== quoi)).toEqual([]);
      }),
      { seed: 20261216, numRuns: 100 },
    );
  }, 60_000);

  it('propriété : une étape retirée n’en fait prendre l’identifiant à aucune autre', () => {
    fc.assert(
      fc.property(recitsAuHasard, fc.nat(), (p, quelle) => {
        const ids: string[] = [];
        parcourir(p.etapes, (e: Etape) => ids.push(e.id));
        fc.pre(ids.length > 0);
        const avant = designe(p);
        const retiree = ids[quelle % ids.length] as string;
        const apres = designe(reussi(retirerEtape(p, retiree)));
        expect(apres.has(`Element_${retiree}`)).toBe(false);
        // Un document nommé plusieurs fois tient son identifiant de sa première mention : la retirer le change.
        expect([...apres].filter(([id, quoi]) => avant.has(id) && !/^(Donnee|Base)_/.test(id) && avant.get(id) !== quoi)).toEqual([]);
      }),
      { seed: 20261216, numRuns: 100 },
    );
  }, 60_000);

  it('reformuler une étape garde son identifiant ; la flèche d’une réponse garde le sien quand son chemin s’allonge', () => {
    const gen = compteur();
    const oui = creerCheminDeDecision(gen, 'Oui');
    const decision = { ...creerDecision(gen, 'Acheteur', 'L’offre convient-elle ?'), chemins: [oui, creerCheminDeDecision(gen, 'Non')] };
    const p = processusAvec(gen, [decision]);
    const dite = reussi(reformulerEtape(p, decision.id, { libelle: 'On retient l’offre ?' }));
    const longue = reussi(insererEtape(dite, oui.id, 0, creerActivite(gen, 'Acheteur', 'Signer')));
    expect(designe(longue).get(`Element_${decision.id}`)).toBe('exclusiveGateway On retient l’offre ?');
    expect(designe(p).get(`Flux_${oui.id}_chemin`)).toBe('sequenceFlow Oui');
    expect(designe(longue).get(`Flux_${oui.id}_chemin`)).toBe('sequenceFlow Oui');
  });

  it('replier un sous-processus ne renomme ni lui, ni ce qu’il contient', () => {
    const gen = compteur();
    const sp = creerSousProcessus(gen, 'Paie', 'Justifier les comptes', [creerActivite(gen, 'Paie', 'Pointer'), creerActivite(gen, 'Paie', 'Signer')]);
    const deplie = processusAvec(gen, [creerActivite(gen, 'Paie', 'Ouvrir'), sp, creerActivite(gen, 'Paie', 'Clore')]);
    const replie = { ...deplie, etapes: deplie.etapes.map((e): Etape => (e.type === 'sous-processus' ? { ...e, replie: true } : e)) };
    expect([...designe(replie).keys()].sort()).toEqual([...designe(deplie).keys()].sort());
  });

  it('un processus garde ses identifiants, exporté seul ou avec celui qui l’appelle', () => {
    const gen = compteur();
    const appele = processusAvec(gen, [creerActivite(gen, 'Acheteur', 'Commander')], { nom: 'Commander' });
    const appelant = processusAvec(gen, [creerActivite(gen, 'RH', 'Accueillir'), creerAppel(gen, 'RH', appele.id)], { nom: 'Accueillir' });
    const ensemble = designe(appelant, appele);
    for (const [id, quoi] of designe(appele)) expect(ensemble.get(id)).toBe(quoi);
  });

  it('des identifiants écrits à la main, répétés ou interdits par XML, donnent quand même un fichier valide', () => {
    const gen = compteur();
    const appele = processusAvec(gen, [{ ...creerActivite(gen, 'A', 'Un'), id: 'étape 1/"<' }], { id: 'a b', nom: 'Appelé' });
    const appelant = processusAvec(gen, [{ ...creerActivite(gen, 'A', 'Deux'), id: 'étape 1/"<' }, creerAppel(gen, 'A', appele.id)], { id: 'a_b', nom: 'Appelant' });
    const xml = exporterEnBpmn({ processus: { 'a b': appele, a_b: appelant } }, 'a_b') as string;
    const ids = [...xml.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1] as string);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z_][A-Za-z0-9_.-]*$/);
    expect(xml).toMatch(/name="Un"/);
    expect(xml).toMatch(/name="Deux"/);
  });
});
