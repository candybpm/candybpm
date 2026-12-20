/** Les refus et les constats du domaine, dits en phrases pour l'utilisateur. */

import { estATOutMoment, toutesLesEtapes, trouverEtape, type Atelier, type CibleDeConseil, type Constat, type Etape, type Processus, type Refus } from '@atelier/domaine';
import type { Remarque } from '@atelier/projections';
import type { Textes } from './fr';

const nomDe = (t: Textes, atelier: Atelier, id: string): string => t.cite(atelier.processus[id]?.nom.trim() || t.sansNom);

export const direRefus = (t: Textes, refus: Refus, atelier: Atelier): string => {
  switch (refus.motif) {
    case 'encore-appele':
      return t.refus.encoreAppele(nomDe(t, atelier, refus.processusId), refus.appelants.map((id) => nomDe(t, atelier, id)).join(', '));
    case 'appel-circulaire':
      return t.refus.circulaire(nomDe(t, atelier, refus.cibleId), nomDe(t, atelier, refus.processusId));
    case 'il-faut-deux-chemins':
      return t.refus.deuxChemins;
    case 'deplacement-impossible':
      return t.refus.auBout;
    default:
      return t.refus.autre;
  }
};

const libelleDe = (t: Textes, processus: Processus, etapeId: string): string => {
  const etape = trouverEtape(toutesLesEtapes(processus), etapeId);
  return etape ? nommerLEtape(t, etape, t.cite) : t.constats.uneEtape;
};

/** Une étape, par son intitulé, ou par ce qu'elle est si elle n'en porte pas. */
export const nommerLEtape = (t: Textes, etape: Etape, citer = (nom: string): string => nom): string => {
  if (etape.type === 'parallele') return t.constats.blocParallele;
  if (etape.type === 'appel') return t.constats.unAppel;
  if (etape.type === 'course') return t.constats.uneCourse;
  return etape.libelle.trim() ? citer(etape.libelle.trim()) : t.constats.sansIntitule;
};

export interface ConstatDit {
  readonly cible: string;
  readonly titre: string;
  readonly quoiFaire: string;
}

export const direConstat = (t: Textes, constat: Constat, processus: Processus): ConstatDit => {
  switch (constat.code) {
    case 'etape-inatteignable':
      return { cible: constat.etapeId, titre: t.constats.inatteignable(libelleDe(t, processus, constat.etapeId)), quoiFaire: constat.apresEscalade ? t.constats.inatteignableApresEscalade : t.constats.inatteignableQuoiFaire };
    case 'fin-dans-parallele':
      return { cible: constat.paralleleId, titre: t.constats.finDansParallele, quoiFaire: t.constats.finDansParalleleQuoiFaire };
    case 'fin-dans-inclusive':
      return { cible: constat.inclusiveId, titre: t.constats.finDansInclusive, quoiFaire: t.constats.finDansInclusiveQuoiFaire };
    case 'arret-certain-en-meme-temps':
      return { cible: constat.blocId, titre: t.constats.arretCertain, quoiFaire: t.constats.arretCertainQuoiFaire };
    case 'fin-dans-sous-processus': {
      const cadre = trouverEtape(toutesLesEtapes(processus), constat.sousProcessusId);
      if (cadre && estATOutMoment(cadre)) return { cible: constat.sousProcessusId, titre: t.constats.finDansLeMoment, quoiFaire: t.constats.finDansLeMomentQuoiFaire };
      return { cible: constat.sousProcessusId, titre: t.constats.finDansSousProcessus, quoiFaire: t.constats.finDansSousProcessusQuoiFaire };
    }
    case 'controle-inatteignable':
      return { cible: constat.etapeId, titre: t.constats.controleInatteignable(libelleDe(t, processus, constat.etapeId)), quoiFaire: t.constats.controleInatteignableQuoiFaire };
    case 'identifiant-en-double':
      return { cible: constat.id, titre: t.constats.double, quoiFaire: t.constats.doubleQuoiFaire };
    case 'escalade-hors-sous-processus':
      return { cible: constat.etapeId, titre: t.constats.escaladeHorsSousProcessus(libelleDe(t, processus, constat.etapeId)), quoiFaire: t.constats.escaladeHorsSousProcessusQuoiFaire };
    case 'escalade-jamais-lancee':
      return { cible: constat.etapeId, titre: t.constats.escaladeJamaisLancee(libelleDe(t, processus, constat.etapeId)), quoiFaire: t.constats.escaladeJamaisLanceeQuoiFaire };
    case 'echec-hors-sous-processus':
      return { cible: `${constat.cheminId}:fin`, titre: t.constats.echecHorsSousProcessus, quoiFaire: t.constats.echecHorsSousProcessusQuoiFaire };
    case 'echec-non-rattrape':
      return { cible: constat.sousProcessusId, titre: t.constats.echecNonRattrape(libelleDe(t, processus, constat.sousProcessusId)), quoiFaire: t.constats.echecNonRattrapeQuoiFaire };
    case 'renvoi-impossible':
      return {
        cible: `${constat.cheminId}:fin`,
        titre: t.constats.renvoiImpossible(constat.cause === 'sans-cible' ? null : libelleDe(t, processus, constat.cibleId)),
        quoiFaire: t.constats.renvoiImpossibleQuoiFaire[constat.cause],
      };
    case 'echec-jamais-lance':
      return { cible: constat.etapeId, titre: t.constats.echecJamaisLance(libelleDe(t, processus, constat.etapeId)), quoiFaire: t.constats.echecJamaisLanceQuoiFaire };
  }
};

/** Un élément BPMN cité dans le rapport d'import : son nom courant, puis le technique entre parenthèses. */
const direElement = (t: Textes, element: string): string => {
  const noms = t.importBpmn.elements as Readonly<Record<string, string>>;
  const parties = element.split(' · ');
  const courant = parties.map((p) => (Object.hasOwn(noms, p) ? noms[p] : p)).join(', ');
  const technique = parties.filter((p) => p !== 'sorties-multiples').join(' · ');
  const phrase = courant === technique ? courant : `${courant} (${technique})`;
  return phrase.charAt(0).toLocaleUpperCase(t.langue) + phrase.slice(1);
};

/** Une ligne du rapport d'import ; le processus n'est nommé que si le fichier en avait plusieurs. */
export const direRemarque = (t: Textes, remarque: Remarque, plusieurs: boolean): string => {
  if (remarque.code === 'reglages') {
    const noms = [...new Set(remarque.elements.filter(Boolean))].slice(0, 3);
    return t.importBpmn.reglages(remarque.outil, noms.map(t.cite), remarque.elements.length - noms.length);
  }
  const processus = t.cite(remarque.processus.trim() || t.sansNom);
  switch (remarque.code) {
    case 'approche':
    case 'ignore': {
      const quoi = `${direElement(t, remarque.element)}${remarque.nom.trim() ? ` ${t.cite(remarque.nom.trim())}` : ''}`;
      return t.importBpmn.ligne(`${plusieurs ? `${processus} — ` : ''}${quoi}`, remarque.code === 'approche' ? t.importBpmn.approche : t.importBpmn.ignore);
    }
    case 'refuse':
      return t.importBpmn.refuse(processus, t.importBpmn.raisons[remarque.raison]);
    case 'appel-a-choisir':
      return t.importBpmn.appelAChoisir(processus, t.cite(remarque.nom));
    case 'appel-circulaire':
      return t.importBpmn.appelCirculaire(processus, t.cite(remarque.nom));
  }
};

/** Où portait un conseil écarté : « sur « Payer la facture » », « sur « Tout commence quand » », « sur tout le processus ». */
export const direCible = (t: Textes, processus: Processus, cible: CibleDeConseil): string => {
  if (cible.sorte === 'processus') return t.coach.surLeProcessus;
  if (cible.sorte === 'etape') return t.coach.surLEtape(libelleDe(t, processus, cible.etapeId));
  return t.coach.surLeCadre(cible.champ === 'nom' ? t.cadre.nom : (t.cadre[cible.champ][0] ?? ''));
};
