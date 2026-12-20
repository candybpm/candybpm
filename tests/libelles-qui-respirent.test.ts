/**
 * Les noms se lisent aussi dans les outils qui ouvrent l'export. Camunda Modeler écrit le nom d'un cadre au milieu de son
 * haut, coupe tout autre nom à 90 de large, et colle au cercle celui dont le fichier ne dit pas la place.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ajouterProcessus, atelierVide, creerActivite, creerATOutMoment, creerCheminDeDecision, creerDecision, creerJalon, creerSousProcessus, verifierBonneFormation, type Etape, type Processus } from '@atelier/domaine';
import { exporterEnBpmn } from '@atelier/projections';
import { recitsAToutMoment, recitsQuUneEscaladeArrete } from './appui/hasard';
import { compteur, processusAvec } from './appui/recits';

interface Cadre { readonly x: number; readonly y: number; readonly l: number; readonly h: number }
interface Forme extends Cadre { readonly id: string; readonly deplie: boolean; readonly etiquette?: Cadre }
const TITRE = 22;

const bornes = (xml: string): Cadre[] =>
  [...xml.matchAll(/<dc:Bounds x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)].map((m) => ({ x: +m[1]!, y: +m[2]!, l: +m[3]!, h: +m[4]! }));
/** Les formes de chaque plan : celui du processus, puis celui de chaque sous-processus replié. */
const plans = (p: Processus): Forme[][] => {
  const r = ajouterProcessus(atelierVide(), p);
  if (!r.ok) throw new Error('refus inattendu');
  return exporterEnBpmn(r.valeur, p.id)!.split('<bpmndi:BPMNDiagram ').slice(1).map((plan) =>
    [...plan.matchAll(/<bpmndi:BPMNShape id="([^"]+)_di"([^>]*)>([\s\S]*?)<\/bpmndi:BPMNShape>/g)].map((m) => {
      const [forme, etiquette] = bornes(m[3]!);
      return { id: m[1]!, deplie: m[2]!.includes('isExpanded="true"'), ...forme!, ...(etiquette ? { etiquette } : {}) };
    }),
  );
};
const seTouchent = (a: Cadre, b: Cadre): boolean => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
const estUnContenant = (f: Forme): boolean => /^(Participant|Couloir|Partenaire)/.test(f.id);

/** Ce qui se pose sur la bande où s'écrit le nom d'un cadre, sur toute sa largeur. */
const surUnTitre = (formes: readonly Forme[]): string[] =>
  formes.filter((f) => f.deplie).flatMap((cadre) => {
    const bande = { ...cadre, h: TITRE };
    return formes
      .filter((f) => f !== cadre && !estUnContenant(f))
      // Un cadre qui entoure celui-ci contient sa bande : ce n'est pas une gêne.
      .filter((f) => !(f.deplie && f.y <= cadre.y && f.y + f.h >= cadre.y + cadre.h))
      .flatMap((f) => [...(seTouchent(f, bande) ? [`${f.id} sur ${cadre.id}`] : []), ...(f.etiquette && seTouchent(f.etiquette, bande) ? [`nom de ${f.id} sur ${cadre.id}`] : [])]);
  });
/**
 * Un nom colle à son symbole à moins de trois points. Les imprévus posés au bord n'y sont pas : serrés à trois ou plus
 * sur une même boîte, celui du milieu écrit son nom le long de son chemin, parfois contre son cercle.
 */
const collees = (formes: readonly Forme[]): string[] =>
  formes.flatMap((f) => (f.h > 30 && f.etiquette && f.etiquette.y < f.y + f.h + 3 && f.etiquette.y + f.etiquette.h > f.y - 3 ? [f.id] : []));

const question = (gen: ReturnType<typeof compteur>, libelle: string): Etape => ({ ...creerDecision(gen, '', libelle), chemins: [creerCheminDeDecision(gen, 'Oui', [creerActivite(gen, '', 'Alerter')]), creerCheminDeDecision(gen, 'Non')] });

describe('les noms respirent dans l’export', () => {
  it.each(['Remise ?', 'Remise au-delà de 10 % ?', 'La remise demandée par le client dépasse-t-elle ma délégation ?'])('le nom d’un cadre ne touche pas la question « %s »', (libelle) => {
    const gen = compteur();
    const dedans = creerSousProcessus(gen, 'Vendeur', 'Vérifier', [question(gen, libelle)]);
    const p = processusAvec(gen, [creerSousProcessus(gen, 'Vendeur', 'Chiffrer le meuble', [question(gen, libelle), dedans])]);
    for (const formes of plans(p)) {
      expect(surUnTitre(formes)).toEqual([]);
      expect(collees(formes)).toEqual([]);
    }
  });

  it('chaque événement nommé dit où s’écrit son nom, détaché de son cercle, et son cadre descend jusque-là', () => {
    const gen = compteur();
    const long = 'Le bois commandé vient à manquer chez le fournisseur';
    const p: Processus = {
      ...processusAvec(gen, [creerJalon(gen, 'Vendeur', long), creerActivite(gen, 'Vendeur', 'Facturer')]),
      aToutMoment: [creerATOutMoment(gen, 'Vendeur', long, { nature: 'condition' }, [creerActivite(gen, 'Vendeur', 'Commander du bois')])],
    };
    const formes = plans(p)[0]!;
    expect(formes.filter((f) => f.etiquette)).toHaveLength(4);
    expect(collees(formes)).toEqual([]);
    const couloir = formes.find((f) => f.id.startsWith('Couloir'))!;
    const cadre = formes.find((f) => f.deplie)!;
    const debut = formes.find((f) => f.id === `${cadre.id}_debut`)!;
    expect(debut.etiquette!.y + debut.etiquette!.h).toBeLessThan(cadre.y + cadre.h);
    for (const f of formes) if (f.etiquette) expect(f.etiquette.y + f.etiquette.h).toBeLessThanOrEqual(couloir.y + couloir.h);
  });

  it('sur des récits au hasard, rien ne se pose sur le nom d’un cadre, et aucun nom ne touche son symbole', () => {
    let cadres = 0;
    fc.assert(
      fc.property(fc.oneof(recitsAToutMoment, recitsQuUneEscaladeArrete), (p) => {
        fc.pre(verifierBonneFormation(p).length === 0);
        for (const formes of plans(p)) {
          cadres += formes.filter((f) => f.deplie).length;
          expect(surUnTitre(formes)).toEqual([]);
          expect(collees(formes)).toEqual([]);
        }
      }),
      { numRuns: 300 },
    );
    expect(cadres).toBeGreaterThan(100);
  }, 120_000);
});
