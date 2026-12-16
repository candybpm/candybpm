/**
 * « Une base, un registre » : l'entrepôt de données de BPMN, le cylindre. On le consulte ou on le met à jour, et il
 * demeure une fois le processus fini, à la différence d'un document, qui vit avec le dossier.
 * Récit, fichier, schéma, lecture, pas à pas, coach, procédure, BPMN à l'aller et au retour, recherche.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterDocument,
  changerDeGeste,
  creerActivite,
  creerAttente,
  creerBase,
  creerDocument,
  lireFichier,
  nomsDeBases,
  nomsDeDocuments,
  reformulerDocument,
  versFichier,
  type Activite,
  type DocumentDEtape,
} from '@atelier/domaine';
import {
  chercherUnGeste,
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  importerBpmn,
  legende,
  lire,
  planche,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null | undefined): string => (texte ?? '').replace(/[  ]/g, ' ');

/** On cherche le client dans le fichier, puis on y inscrit sa commande, d'après un bon. */
const exemple = () => {
  const gen = compteur();
  const avec = (a: Activite, ...documents: DocumentDEtape[]): Activite => ({ ...a, documents });
  const chercher = avec(creerActivite(gen, 'Vendeur', 'Chercher le client'), creerBase(gen, 'lu', 'Fichier clients'));
  const noter = avec(creerActivite(gen, 'Vendeur', 'Noter la commande'), creerDocument(gen, 'lu', 'Bon'), creerBase(gen, 'produit', 'fichier  CLIENTS'));
  const p = processusAvec(gen, [chercher, noter], { nom: 'Vendre' });
  return { gen, chercher, noter, p, g: projeterEnGrapheDeFlux(p), atelier: { processus: { [p.id]: p } } };
};

describe('« Une base, un registre »', () => {
  it('s’ajoute, se nomme et change de sens en restant une base', () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerActivite(gen, 'A', 'Servir')]);
    const base = creerBase(gen, 'lu');
    const avec = ajouterDocument(p, p.etapes[0]!.id, base);
    if (!avec.ok) throw new Error('refus');
    const dit = reformulerDocument(avec.valeur, base.id, { nom: 'Stock', sens: 'produit' });
    expect(dit.ok && (dit.valeur.etapes[0] as Activite).documents).toEqual([{ id: base.id, nom: 'Stock', sens: 'produit', nature: 'base' }]);
  });

  it('se relit depuis un fichier, qui refuse une nature inconnue', () => {
    const { p, atelier } = exemple();
    const brut = JSON.parse(JSON.stringify(versFichier(atelier, p.id)));
    const relu = lireFichier(brut);
    expect(relu.ok && relu.fichier.processus.etapes).toEqual(p.etapes);
    brut.processus.etapes[0].documents[0].nature = 'grimoire';
    expect(lireFichier(brut).ok).toBe(false);
  });

  it('ne se mêle pas aux documents : ni dans les noms proposés, ni dans ce qu’une étape perdrait', () => {
    const { p, gen, noter } = exemple();
    expect(nomsDeBases(p)).toEqual(['Fichier clients']);
    expect(nomsDeDocuments(p)).toEqual(['Bon']);
    const r = changerDeGeste(p, noter.id, creerAttente(gen, 'Vendeur', 'Attendre'));
    expect(r.ok && r.valeur.pertes).toEqual([{ quoi: 'documents', nombre: 1 }, { quoi: 'bases', nombre: 1 }]);
  });

  it('se lit : qui la consulte, qui la met à jour', () => {
    const { g, chercher, noter } = exemple();
    const ici = (id: string, langue: 'fr' | 'en' = 'fr') => plat(lire(g.noeuds.find((n) => n.id === id)!, g, null, langue).ici);
    expect(ici(chercher.id)).toContain('Elle consulte la base « Fichier clients », mise à jour par « Noter la commande ». Une base est le cylindre');
    expect(ici(chercher.id)).not.toContain('feuille');
    expect(ici(noter.id)).toContain('Elle met à jour la base « fichier  CLIENTS », consultée par « Chercher le client ».');
    expect(ici(noter.id)).toContain('Elle s’appuie sur le document « Bon »');
    expect(ici(chercher.id, 'en')).toContain('It looks up the database “Fichier clients”, updated by “Noter la commande”.');
  });

  it('a son entrée de légende et sa place sur la planche', () => {
    const { g, chercher, noter } = exemple();
    const parCle = new Map(legende(g).map((e) => [e.cle, e]));
    expect(parCle.get('base')).toMatchObject({ symbole: 'Entrepôt de données', noeuds: [chercher.id, noter.id] });
    expect(parCle.get('document')?.noeuds).toEqual([noter.id]);
    expect(planche('en').find((r) => r.rayon === 'avec-quoi')?.symboles.map((s) => s.symbole)).toEqual(['Data object', 'Data store', 'Text annotation']);
  });

  it('un document et une base de même nom restent deux choses', () => {
    const gen = compteur();
    const a = { ...creerActivite(gen, 'A', 'Écrire'), documents: [creerDocument(gen, 'produit', 'Registre')] };
    const b = { ...creerActivite(gen, 'A', 'Lire'), documents: [creerBase(gen, 'lu', 'Registre')] };
    const g = projeterEnGrapheDeFlux(processusAvec(gen, [a, b]));
    expect(plat(lire(g.noeuds.find((n) => n.id === b.id)!, g).ici)).toContain('Elle consulte la base « Registre ».');
  });

  it('se joue pas à pas et s’écrit dans la procédure', () => {
    const { p, g, atelier } = exemple();
    const m = commencer(g);
    const pas = situer(g, m).pas[0]!;
    const dit = plat(raconterLePas(g, pas, franchir(m, pas)));
    expect(dit).toContain('On a consulté « Fichier clients ». Le jeton n’entre pas dans une base');
    expect(dit).not.toContain('Un document');
    expect(raconterLePas(g, pas, franchir(m, pas), 'en')).toContain('“Fichier clients” was looked up.');
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('- Consulte la base : Fichier clients.');
    expect(procedure).toContain('- Met à jour la base : fichier CLIENTS.');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('- Looks up the database: Fichier clients.');
  });

  it('le coach demande son nom, et trouve normal qu’on la mette à jour plusieurs fois', () => {
    const gen = compteur();
    const etape = (nom: string): Activite => ({ ...creerActivite(gen, 'A', 'Noter la commande'), documents: [creerBase(gen, 'produit', nom)] });
    const regles = (...noms: string[]) => {
      const p = processusAvec(gen, noms.map(etape));
      return coacher(p, projeterEnGrapheDeFlux(p)).map((c) => c.regle);
    };
    expect(regles('')).toContain('base-sans-nom');
    expect(regles('')).not.toContain('document-sans-nom');
    expect(regles('Stock', 'Stock')).not.toContain('document-produit-deux-fois');
  });

  it('part en dataStoreReference, déclarée une seule fois pour tout le fichier, et en revient', () => {
    const { p, atelier } = exemple();
    const xml = exporterEnBpmn(atelier, p.id)!;
    const bases = [...xml.matchAll(/<bpmn:dataStore id="([^"]+)" name="Fichier clients" \/>/g)].map((m) => m[1]);
    expect(bases).toHaveLength(1);
    expect(xml.match(new RegExp(`<bpmn:dataStoreReference [^>]*dataStoreRef="${bases[0]}"`, 'g'))).toHaveLength(2);
    // Elle se déclare hors de tout processus : elle leur survit.
    expect(xml.indexOf('<bpmn:dataStore ')).toBeLessThan(xml.indexOf('<bpmn:process '));
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.remarques).toEqual([]);
    expect((r.processus[0]!.etapes as Activite[]).map((e) => e.documents?.map(({ nom, sens, nature }) => [nom, sens, nature]))).toEqual([
      [['Fichier clients', 'lu', 'base']],
      [['Bon', 'lu', undefined], ['fichier  CLIENTS', 'produit', 'base']],
    ]);
  });

  it('se relit d’un autre outil : nommée par son entrepôt, ou rangée dans la piscine voisine', () => {
    const tache = (id: string, ref: string) =>
      `<task id="${id}" name="Chercher"><dataInputAssociation><sourceRef>${ref}</sourceRef><targetRef>${id}</targetRef></dataInputAssociation></task>`;
    const processus = (n: number, ref: string, plus = '') =>
      `<process id="P${n}" name="P${n}"><startEvent id="d${n}"/><sequenceFlow id="f${n}" sourceRef="d${n}" targetRef="t${n}"/>${tache(`t${n}`, ref)}<sequenceFlow id="g${n}" sourceRef="t${n}" targetRef="e${n}"/><endEvent id="e${n}"/>${plus}</process>`;
    const xml = `<definitions><dataStore id="S" name="Stock"/>${processus(1, 'R2')}${processus(2, 'R1', '<dataStoreReference id="R1" dataStoreRef="S"/><dataStoreReference id="R2" name="Annuaire"/><dataStoreReference id="R3" name="Archives"/>')}</definitions>`;
    const r = importerBpmn(xml, compteur());
    if (!r.ok) throw new Error(r.pourquoi);
    expect(r.processus.map((p) => (p.etapes[0] as Activite).documents?.[0])).toMatchObject([
      { nom: 'Annuaire', nature: 'base' },
      { nom: 'Stock', nature: 'base' },
    ]);
    // Reliée à aucune tâche, une base n'a pas d'étape où se dire : le rapport la nomme.
    expect(r.remarques).toMatchObject([{ code: 'ignore', element: 'dataStoreReference', nom: 'Archives' }]);
  });

  it.each([
    ['chercher dans la base', 'base', 'fr'],
    ['consulter le registre', 'base', 'fr'],
    ['mettre à jour le stock', 'base-mise-a-jour', 'fr'],
    ['on met à jour le CRM', 'base-mise-a-jour', 'fr'],
    ['look up the customer file', 'base', 'en'],
    ['update the database', 'base-mise-a-jour', 'en'],
    ['consulter la facture', 'lu', 'fr'],
  ] as const)('« %s » → %s', (texte, quoi, langue) => {
    const sous = chercherUnGeste(texte, langue).find((x) => x.sorte === 'sous-l-etape');
    expect(sous).toMatchObject({ quoi });
  });
});
