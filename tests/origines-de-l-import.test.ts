/**
 * L'import dit de quel élément du fichier vient chaque élément du récit : ce qu'un autre outil accroche à un élément peut
 * ainsi être rapporté à l'étape qui en est née.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parcourir, verifierBonneFormation, type Processus } from '@atelier/domaine';
import { descendants, exporterEnBpmn, importerBpmn, lireXml, type ElementXml } from '@atelier/projections';
import { recitsAuHasard } from './appui/hasard';
import { compteur } from './appui/recits';

const relire = (xml: string) => {
  let n = 0;
  const r = importerBpmn(xml, (p) => `neuf-${p}-${++n}`);
  if (!r.ok) throw new Error(r.pourquoi);
  return r;
};

describe('l’origine de ce qu’on importe', () => {
  it('chaque étape, chaque chemin et chaque document vient d’un élément du fichier, qui porte le même nom', () => {
    fc.assert(
      fc.property(recitsAuHasard, (p: Processus) => {
        fc.pre(verifierBonneFormation(p).length === 0);
        const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id) as string;
        const noms = new Map<string, string>();
        const voir = (e: ElementXml): void => {
          if (e.attributs.id) noms.set(e.attributs.id, (e.attributs.name ?? '').trim());
          e.enfants.forEach(voir);
        };
        const racine = lireXml(xml) as ElementXml;
        racine.enfants.filter((e) => e.nom !== 'BPMNDiagram').forEach(voir);
        const { processus: [relu], origines } = relire(xml);
        const vient = (id: string): string => {
          const dOu = origines.get(id);
          expect(dOu !== undefined && noms.has(dOu), `${id} ← ${dOu}`).toBe(true);
          return noms.get(dOu as string) as string;
        };
        expect(origines.get(relu!.id)).toBe(`Processus_${p.id}`);
        parcourir(relu!.etapes, (e) => {
          const nom = vient(e.id);
          if ('libelle' in e) expect(nom).toBe(e.libelle.trim());
          if (e.type === 'decision') for (const c of e.chemins) expect(vient(c.id)).toBe(c.reponse.trim());
          if (e.type === 'inclusive') for (const c of e.chemins) expect(vient(c.id)).toBe(c.condition.trim());
          if (e.type === 'course') for (const c of e.chemins) expect(vient(c.id)).toBe(c.libelle.trim());
          if (e.type === 'reprise') expect(e.chemins.map((c) => vient(c.id))).toEqual([e.sortie.trim(), e.retour.trim()]);
          if ('imprevus' in e) for (const i of e.imprevus ?? []) vient(i.id);
          if ('documents' in e) for (const d of e.documents ?? []) expect(vient(d.id)).toBe(d.nom.trim());
        });
        expect(new Set(origines.values()).size, 'un élément ne donne pas deux étapes').toBe(origines.size);
      }),
      { numRuns: 60 },
    );
  });

  it('un processus refusé ne laisse aucune origine', () => {
    const xml = `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL">
      <process id="Bon"><startEvent id="s"/><sequenceFlow id="f" sourceRef="s" targetRef="t"/><task id="t" name="Faire"/></process>
      <process id="SansDebut"><task id="a"/><sequenceFlow id="x" sourceRef="a" targetRef="b"/><task id="b"/><sequenceFlow id="y" sourceRef="b" targetRef="a"/></process></definitions>`;
    const r = importerBpmn(xml, compteur());
    expect(r.ok && [...r.origines.values()].sort()).toEqual(['Bon', 't']);
    expect(descendants(lireXml(xml) as ElementXml, 'process')).toHaveLength(2);
  });
});
