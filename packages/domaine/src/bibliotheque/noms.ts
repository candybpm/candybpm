/**
 * Renommer partout un acteur, un service, un partenaire ou un bénéficiaire (stresseurs S4 et S19 : un service
 * change de nom ou fusionne, chacun nomme à sa façon).
 *
 * L'atelier montre, la personne tranche. Deux noms identiques peuvent désigner deux personnes (le « Manager » des
 * achats n'est pas celui des RH), deux noms différents la même : rien ici ne le décide. `renommer` ne change que
 * les endroits qu'on lui désigne, et les noms qui se ressemblent ne sont que signalés.
 */

import { refuser, reussite, type Resultat } from '../partage/resultat';
import { acteurs, avecCheminsChanges, cheminsDe, estATOutMoment, finNommee, parcourir, toutesLesEtapes, type Atelier, type Chemin, type Etape, type Id, type Processus } from '../recit/recit';
import { rejeuAJour } from '../recit/rejeu';

/** Ce qu'un nom désigne dans un processus. Un même nom peut y tenir plusieurs rôles : chacun se renomme à part. */
export type RoleDuNom = 'acteur' | 'service' | 'partenaire' | 'beneficiaire';

/** Un endroit où un nom sert : un processus, et le rôle qu'il y tient. */
export interface EndroitDuNom {
  readonly processusId: Id;
  readonly role: RoleDuNom;
}

export interface EmploiDuNom extends EndroitDuNom {
  /** Combien de fois le nom y est écrit : les étapes d'un acteur, les messages d'un partenaire. */
  readonly fois: number;
}

const avecPartenaire = (element: Chemin | Etape): string | undefined =>
  'partenaire' in element ? element.partenaire : 'type' in element && estATOutMoment(element) ? element.evenement.partenaire : undefined;

/** Chaque nom écrit dans un processus avec son rôle, répétitions comprises, dans l'ordre du récit. */
const nomsEcrits = (processus: Processus): { role: RoleDuNom; nom: string }[] => {
  const ecrits: { role: RoleDuNom; nom: string }[] = [];
  const noter = (role: RoleDuNom, nom: string | undefined) => nom?.trim() && ecrits.push({ role, nom: nom.trim() });
  noter('service', processus.service);
  noter('beneficiaire', processus.beneficiaire);
  noter('partenaire', processus.partenaireDuDeclencheur);
  // Le contenu d'un sous-processus est chez l'acteur du sous-processus (voir `acteurs`) : on n'y compte pas d'acteur.
  const visiter = (etapes: readonly Etape[], chezUnAutre: boolean): void => {
    for (const etape of etapes) {
      if (etape.type !== 'parallele' && !chezUnAutre) noter('acteur', etape.acteur);
      noter('partenaire', avecPartenaire(etape));
      for (const chemin of cheminsDe(etape)) {
        noter('partenaire', avecPartenaire(chemin));
        visiter(chemin.etapes, chezUnAutre || (etape.type === 'sous-processus' && etape.chemins.some((c) => c.id === chemin.id)));
      }
    }
  };
  visiter(toutesLesEtapes(processus), false);
  noter('partenaire', processus.partenaireDuResultat);
  return ecrits;
};

/** Tous les noms employés dans l'atelier, une fois chacun, à la lettre près. */
export const nomsEmployes = (atelier: Atelier): string[] => [
  ...new Set(Object.values(atelier.processus).flatMap((p) => nomsEcrits(p).map((e) => e.nom))),
];

/** Les services que nomment les autres processus, les plus employés d'abord : de quoi choisir plutôt que de retaper. */
export const servicesDesAutres = (atelier: Atelier, processusId: Id): string[] => {
  const fois = new Map<string, number>();
  for (const p of Object.values(atelier.processus)) {
    const nom = p.service.trim();
    if (nom && p.id !== processusId) fois.set(nom, (fois.get(nom) ?? 0) + 1);
  }
  return [...fois].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).map(([nom]) => nom);
};

/** Où ce nom sert, processus par processus et rôle par rôle. */
export const emploisDuNom = (atelier: Atelier, nom: string): EmploiDuNom[] =>
  Object.values(atelier.processus).flatMap((p) => {
    const fois = new Map<RoleDuNom, number>();
    for (const e of nomsEcrits(p)) if (e.nom === nom.trim()) fois.set(e.role, (fois.get(e.role) ?? 0) + 1);
    return [...fois].map(([role, n]) => ({ processusId: p.id, role, fois: n }));
  });

/** Les phrases d'un processus (étapes, réponses, notes, cadre) où le nom figure. Renommer ne les réécrit pas : on les montre. */
export const phrasesQuiCitent = (processus: Processus, nom: string): string[] => {
  const cherche = nom.trim().toLocaleLowerCase();
  if (!cherche) return [];
  const phrases: string[] = [processus.nom, processus.declencheur, processus.resultat];
  parcourir(toutesLesEtapes(processus), (etape) => {
    if ('libelle' in etape) phrases.push(etape.libelle);
    for (const n of etape.notes ?? []) phrases.push(n.texte);
    if (etape.type === 'activite' || etape.type === 'sous-processus' || etape.type === 'appel') phrases.push(etape.repetition?.quoi ?? '');
    if (etape.type === 'activite') phrases.push(...(etape.documents ?? []).map((d) => d.nom));
    for (const c of cheminsDe(etape)) {
      if ('libelle' in c) phrases.push(c.libelle);
      if ('reponse' in c) phrases.push(c.reponse);
      if ('condition' in c) phrases.push(c.condition);
      if ('fin' in c) phrases.push(finNommee(c.fin)?.libelle ?? '');
    }
  });
  // Le nom entier seulement : « RH » ne se trouve pas dans « marché ».
  const lettre = /[\p{L}\p{N}]/u;
  const cite = (phrase: string) => {
    const texte = phrase.toLocaleLowerCase();
    for (let i = texte.indexOf(cherche); i >= 0; i = texte.indexOf(cherche, i + 1))
      if (!lettre.test(texte[i - 1] ?? '') && !lettre.test(texte[i + cherche.length] ?? '')) return true;
    return false;
  };
  return [...new Set(phrases.filter(cite))];
};

/**
 * Le nouveau nom tient-il déjà ce rôle dans ce processus ? Alors renommer réunit deux noms : deux couloirs n'en font
 * plus qu'un, et plus rien ne les distingue ensuite. À dire avant, pas après.
 */
export const reunitDeuxNoms = (atelier: Atelier, { processusId, role }: EndroitDuNom, nouveau: string): boolean => {
  const processus = atelier.processus[processusId];
  if (!processus || (role !== 'acteur' && role !== 'partenaire')) return false;
  return role === 'acteur' ? acteurs(processus).includes(nouveau.trim()) : nomsEcrits(processus).some((e) => e.role === role && e.nom === nouveau.trim());
};

/** Les cas réels rejoués qui valaient pour l'ancien récit et ne valent plus pour le nouveau : ils seront à rejouer. */
export const rejeuxPerimes = (avant: Processus, apres: Processus): number =>
  avant.rejeux.filter((r) => rejeuAJour(avant, r) && !rejeuAJour(apres, r)).length;

/**
 * Remplace un nom par un autre aux endroits désignés, et nulle part ailleurs. Tout passe, ou rien : un endroit où
 * l'ancien nom ne sert pas fait refuser l'ensemble.
 */
export const renommer = (atelier: Atelier, ancien: string, nouveau: string, endroits: readonly EndroitDuNom[]): Resultat<Atelier> => {
  const de = ancien.trim();
  const vers = nouveau.trim();
  if (!vers) return refuser({ motif: 'nom-vide' });
  if (de === vers) return refuser({ motif: 'nom-inchange' });
  if (!endroits.length) return refuser({ motif: 'selection-vide' });
  const emplois = emploisDuNom(atelier, de);
  if (endroits.some((e) => !emplois.some((x) => x.processusId === e.processusId && x.role === e.role))) return refuser({ motif: 'nom-introuvable', nom: de });

  const processus: Record<Id, Processus> = { ...atelier.processus };
  for (const id of new Set(endroits.map((e) => e.processusId))) {
    const roles = new Set(endroits.filter((e) => e.processusId === id).map((e) => e.role));
    processus[id] = renommerDans(processus[id] as Processus, de, vers, roles);
  }
  return reussite({ processus });
};

const renommerDans = (processus: Processus, de: string, vers: string, roles: ReadonlySet<RoleDuNom>): Processus => {
  const vise = (role: RoleDuNom, nom: string | undefined) => roles.has(role) && nom?.trim() === de;
  const surPartenaire = <T extends Etape | Chemin>(element: T): T =>
    !vise('partenaire', avecPartenaire(element)) ? element : 'type' in element && estATOutMoment(element) ? { ...element, evenement: { ...element.evenement, partenaire: vers } } : { ...element, partenaire: vers };
  const surEtapes = (etapes: readonly Etape[]): readonly Etape[] =>
    etapes.map((etape) => {
      const avecActeur = etape.type !== 'parallele' && vise('acteur', etape.acteur) ? { ...etape, acteur: vers } : etape;
      return avecCheminsChanges(surPartenaire(avecActeur), (c) => ({ ...surPartenaire(c), etapes: surEtapes(c.etapes) }));
    });
  return {
    ...processus,
    ...(vise('service', processus.service) ? { service: vers } : {}),
    ...(vise('beneficiaire', processus.beneficiaire) ? { beneficiaire: vers } : {}),
    ...(vise('partenaire', processus.partenaireDuDeclencheur) ? { partenaireDuDeclencheur: vers } : {}),
    ...(vise('partenaire', processus.partenaireDuResultat) ? { partenaireDuResultat: vers } : {}),
    etapes: surEtapes(processus.etapes),
    ...(processus.aToutMoment ? { aToutMoment: surEtapes(processus.aToutMoment).filter(estATOutMoment) } : {}),
  };
};

const ARTICLES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'the', 'a', 'an']);

/** Un nom réduit à ses mots : sans casse, accents, ponctuation ni article de tête. */
const motsDe = (nom: string): string[] => {
  const mots = nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return mots.length > 1 && ARTICLES.has(mots[0] as string) ? mots.slice(1) : mots;
};

/** Un mot sans ses marques de genre et de nombre : « directrices » et « directeur », « chargée » et « chargé ». */
const radical = (mot: string): string =>
  mot.length < 4 ? mot : mot.replace(/s$/, '').replace(/trice$/, 'teur').replace(/euse$/, 'eur').replace(/([^e])e$/, '$1').replace(/ee$/, 'e');

/** Une lettre de trop, de moins ou à la place d'une autre : une faute de frappe. */
const uneFauteDeFrappe = (a: string, b: string): boolean => {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let debut = 0;
  while (debut < Math.min(a.length, b.length) && a[debut] === b[debut]) debut++;
  let fin = 0;
  while (fin < Math.min(a.length, b.length) - debut && a[a.length - 1 - fin] === b[b.length - 1 - fin]) fin++;
  return Math.max(a.length, b.length) - debut - fin <= 1;
};

/**
 * Les paires de noms qui se ressemblent : même nom à la casse, aux accents, à l'article, au genre ou au nombre près,
 * ou à une faute de frappe. Une question à poser à la personne, jamais une réponse : « Service 1 » et « Service 2 »
 * n'en sont pas une, « Acheteur » et « Acheteuse » peuvent être deux personnes.
 */
export const nomsProches = (atelier: Atelier): (readonly [string, string])[] => {
  const noms = nomsEmployes(atelier).map((nom) => ({ nom, mots: motsDe(nom).map(radical) }));
  return noms.flatMap((a, i) =>
    noms
      .slice(i + 1)
      .filter((b) => a.mots.length > 0 && a.mots.length === b.mots.length && a.mots.every((m, k) => m === b.mots[k] || uneFauteDeFrappe(m, b.mots[k] as string)))
      .map((b) => [a.nom, b.nom] as const),
  );
};
