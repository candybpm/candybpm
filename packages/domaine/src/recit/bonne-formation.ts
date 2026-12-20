/**
 * Bonne formation d'un récit : ce qui, s'il était projeté tel quel, donnerait un
 * diagramme faux. Constats structurels, sans passer par le graphe.
 *
 * - etape-inatteignable : une étape écrite après un point où tous les chemins
 *   se sont arrêtés, à n'importe quelle profondeur.
 * - fin-dans-parallele : une fin de processus placée, même indirectement, dans
 *   un chemin parallèle ; la jonction attendrait un chemin qui n'arrive jamais.
 *   Une fin qui arrête tout y est permise : elle arrête aussi les autres chemins,
 *   et la jonction n'attend plus personne.
 * - identifiant-en-double : deux éléments du récit portent le même identifiant.
 * - controle-inatteignable : le corps d'une reprise s'arrête toujours ; on n'arrive
 *   jamais à son contrôle, ni donc à ses corrections.
 * - fin-dans-sous-processus : une fin de processus placée, même indirectement, dans
 *   un sous-processus. En BPMN, elle n'arrêterait que le sous-processus, et le
 *   processus continuerait après lui : le récit dirait le contraire du schéma.
 * - fin-dans-inclusive : une fin de processus placée, même indirectement, dans un
 *   chemin d'une passerelle inclusive ; sa jonction attendrait un chemin pris qui
 *   n'arrive jamais. Une fin qui arrête tout y est permise, comme dans un parallèle.
 * - arret-certain-en-meme-temps : un chemin d'un parallèle ou d'une passerelle
 *   inclusive finit toujours sur une fin qui arrête tout. Il ne mène jamais à la
 *   jonction, qui ne l'attend donc pas : ce qui suit le bloc se ferait, ou non,
 *   selon qui va le plus vite ; et dans une boucle, un nouveau tour pourrait partir
 *   avant l'arrêt. Le récit ne dit pas ce qu'il veut.
 * - escalade-hors-sous-processus : on fait remonter un problème ailleurs que dans
 *   un sous-processus. En BPMN, rien ne la rattraperait : seul le bord d'un
 *   sous-processus le fait.
 * - escalade-jamais-lancee : un sous-processus rattrape les escalades, mais aucune
 *   de ses étapes n'en fait remonter. Le chemin de son bord ne serait jamais suivi. Une
 *   étape d'un sous-processus emboîté ne compte pas : elle remonte au bord de celui-ci.
 * - echec-hors-sous-processus : un chemin s'achève sur « le sous-processus échoue »
 *   ailleurs que dans un sous-processus. Il n'y a pas de sous-processus à faire échouer.
 * - echec-non-rattrape : un chemin fait échouer un sous-processus dont le bord ne
 *   prévoit rien. En BPMN, l'erreur remonterait sans que le récit dise qui la traite.
 * - echec-jamais-lance : un sous-processus rattrape son échec, mais aucun de ses
 *   chemins ne le fait échouer. Le chemin de son bord ne serait jamais suivi.
 *
 * Ce qui peut arriver à tout moment est un sous-processus sans bord : une fin de processus y est refusée de même, et
 * rien n'y rattraperait une escalade ou un échec, refusés comme hors de tout sous-processus.
 *
 * Le chemin d'une escalade ou d'un échec rattrapé part du bord du sous-processus : il
 * est dehors, dans le processus qui l'entoure, et n'est pas soumis aux règles de son
 * contenu.
 *
 * - renvoi-impossible : un chemin rejoint une étape qui n'existe plus, qui est sur un autre
 *   fil, ou qui ramène à lui. Voir `renvois.ts`.
 *
 * Un échec arrête tout ce qui est en cours dans son sous-processus, comme une fin qui
 * arrête tout le fait du processus : il se pose dans une branche « en même temps », et
 * les règles de ces blocs le traitent comme elle. Un problème qui remonte fait de même quand
 * le bord de son sous-processus dit qu'il l'arrête : rien ne suit l'étape qui le lance.
 */

import { autresReponses, cheminsDe, echecsDuCadre, escaladeArrete, escaladesDuCadre, estATOutMoment, finNommee, interrompt, parcourir, toutesLesEtapes, type Etape, type Id, type Issue, type Processus, type SousProcessus } from './recit';
import { etapesRejointes, examinerLesRenvois, type RenvoiImpossible } from './renvois';

export type Constat =
  | { readonly code: 'etape-inatteignable'; readonly etapeId: Id; /** Ce qui s'arrête avant elle est un problème qui remonte, et arrête le sous-processus. */ readonly apresEscalade?: true }
  | { readonly code: 'fin-dans-parallele'; readonly cheminId: Id; readonly paralleleId: Id }
  | { readonly code: 'fin-dans-inclusive'; readonly cheminId: Id; readonly inclusiveId: Id }
  | { readonly code: 'arret-certain-en-meme-temps'; readonly cheminId: Id; readonly blocId: Id }
  | { readonly code: 'identifiant-en-double'; readonly id: Id }
  | { readonly code: 'controle-inatteignable'; readonly etapeId: Id }
  | { readonly code: 'fin-dans-sous-processus'; readonly cheminId: Id; readonly sousProcessusId: Id }
  | { readonly code: 'escalade-hors-sous-processus'; readonly etapeId: Id }
  | { readonly code: 'escalade-jamais-lancee'; readonly etapeId: Id }
  | { readonly code: 'echec-hors-sous-processus'; readonly cheminId: Id }
  | { readonly code: 'echec-non-rattrape'; readonly cheminId: Id; readonly sousProcessusId: Id }
  | { readonly code: 'echec-jamais-lance'; readonly etapeId: Id }
  | ({ readonly code: 'renvoi-impossible' } & RenvoiImpossible);

/*
 * Dans ce qui suit, `escaladeFinit` dit si ces étapes sont dans un sous-processus qu'un problème qui remonte arrête : une
 * étape « on fait remonter un problème » y est alors la dernière de son chemin.
 */

/** Vrai si, une fois cette suite d'étapes entamée, on n'en ressort jamais par la suite normale. */
const suiteNeRendJamaisLaMain = (etapes: readonly Etape[], escaladeFinit: boolean, cibles: ReadonlySet<Id>): boolean => {
  let arretee = false;
  for (const etape of etapes) {
    // Ce qui suit un arrêt reprend vie si un chemin écrit ailleurs le rejoint, ou rejoint une étape qu'il contient.
    if (arretee && !contientUneCible(etape, cibles)) continue;
    arretee = neRendJamaisLaMain(etape, escaladeFinit, cibles);
  }
  return arretee;
};

/** Un chemin rejoint-il cette étape, ou une étape de ses chemins ? */
const contientUneCible = (etape: Etape, cibles: ReadonlySet<Id>): boolean => {
  let trouvee = false;
  if (cibles.size) parcourir([etape], (e) => void (trouvee ||= cibles.has(e.id)));
  return trouvee;
};

/** Vrai si cette suite d'étapes, une fois entamée, finit toujours sur une fin qui arrête tout. */
const suiteArreteToujoursTout = (etapes: readonly Etape[], escaladeFinit: boolean): boolean => etapes.some((e) => arreteToujoursTout(e, escaladeFinit));

const arreteToujoursTout = (etape: Etape, escaladeFinit: boolean): boolean => {
  if (etape.type === 'escalade') return escaladeFinit;
  if (etape.type === 'decision' || etape.type === 'course')
    return etape.chemins.length > 0 && etape.chemins.every((c) => arreteTout(c.fin) || suiteArreteToujoursTout(c.etapes, escaladeFinit));
  if (etape.type === 'parallele' || etape.type === 'inclusive') return etape.chemins.length > 0 && etape.chemins.every((c) => suiteArreteToujoursTout(c.etapes, escaladeFinit));
  if (etape.type === 'reprise') return suiteArreteToujoursTout(etape.chemins[0]?.etapes ?? [], escaladeFinit);
  return false;
};

const neRendJamaisLaMain = (etape: Etape, escaladeFinit: boolean, cibles: ReadonlySet<Id>): boolean => {
  if (etape.type === 'escalade') return escaladeFinit;
  // Une course, comme une décision, ne suit qu'un de ses chemins : elle s'arrête si tous s'arrêtent.
  if (etape.type === 'decision' || etape.type === 'course')
    return etape.chemins.length > 0 && etape.chemins.every((c) => c.fin !== null || suiteNeRendJamaisLaMain(c.etapes, escaladeFinit, cibles));
  // Un parallèle ne rend jamais la main seulement si aucun de ses chemins n'arrive à la jonction.
  // Un seul chemin perdu est un autre défaut, signalé à part : fin-dans-parallele.
  // Une passerelle inclusive suit au moins un chemin, peut-être tous : elle ne rend jamais la main si aucun n'arrive.
  // Un chemin qui arrête toujours tout ne mène pas à la jonction : elle ne l'attend pas, et les autres la franchissent.
  if (etape.type === 'parallele' || etape.type === 'inclusive')
    return etape.chemins.length > 0 && etape.chemins.every((c) => suiteNeRendJamaisLaMain(c.etapes, escaladeFinit, cibles));
  // Une reprise ne rend la main qu'en sortant du contrôle. Si son corps s'arrête toujours, il faut qu'un chemin écrit
  // ailleurs rejoigne une étape d'une autre réponse, et que celle-ci reprenne la suite.
  if (etape.type === 'reprise')
    return (
      suiteNeRendJamaisLaMain(etape.chemins[0]?.etapes ?? [], escaladeFinit, cibles) &&
      autresReponses(etape).every((c) => c.fin !== null || !c.etapes.some((e) => contientUneCible(e, cibles)) || suiteNeRendJamaisLaMain(c.etapes, escaladeFinit, cibles))
    );
  // Un sous-processus dont le contenu ne rend jamais la main peut encore la rendre par un chemin qui l'interrompt : son échec, son délai.
  if (etape.type === 'sous-processus') {
    const secours = (etape.imprevus ?? []).filter(interrompt);
    return suiteNeRendJamaisLaMain(etape.chemins[0]?.etapes ?? [], escaladeArrete(etape), cibles) && secours.every((i) => i.fin !== null || suiteNeRendJamaisLaMain(i.etapes, escaladeFinit, cibles));
  }
  return false;
};

/** Une fin qui arrête tout ce qui est en cours autour d'elle : celle du processus, ou l'échec de son sous-processus. */
const arreteTout = (issue: Issue | null): boolean => finNommee(issue)?.arreteTout === true || finNommee(issue)?.echec === true;

export const verifierBonneFormation = (processus: Processus): Constat[] => {
  const constats: Constat[] = [];
  const vus = new Set<Id>();
  const cibles = etapesRejointes(toutesLesEtapes(processus));
  const sousProcessusDe = new Map<Id, Extract<Etape, { type: 'sous-processus' }>>();
  parcourir(toutesLesEtapes(processus), (e) => {
    if (e.type === 'sous-processus' && !estATOutMoment(e)) sousProcessusDe.set(e.id, e);
  });
  const noter = (id: Id): void => {
    if (vus.has(id)) constats.push({ code: 'identifiant-en-double', id });
    vus.add(id);
  };

  /** `parallele` : le parallèle ou la passerelle inclusive le plus proche, dont la jonction attend ce chemin. */
  const visiter = (etapes: readonly Etape[], parallele: Etape | null, atteignable: boolean, sousProcessus: Id | null = null): void => {
    let vivant = atteignable;
    let apresEscalade: { apresEscalade?: true } = {};
    const entoure = sousProcessusDe.get(sousProcessus ?? '');
    const escaladeFinit = entoure !== undefined && escaladeArrete(entoure);
    for (const etape of etapes) {
      noter(etape.id);
      if (etape.type === 'activite') for (const d of etape.documents ?? []) noter(d.id);
      for (const n of etape.notes ?? []) noter(n.id);
      // Rejointe par un chemin écrit ailleurs, une étape se fait même si la suite s'est arrêtée avant elle.
      if (atteignable && cibles.has(etape.id)) vivant = true;
      if (atteignable && !vivant) constats.push({ code: 'etape-inatteignable', etapeId: etape.id, ...apresEscalade });
      if (etape.type === 'escalade' && !sousProcessusDe.has(sousProcessus ?? '')) constats.push({ code: 'escalade-hors-sous-processus', etapeId: etape.id });
      if (etape.type === 'sous-processus' && (etape.imprevus ?? []).some((i) => i.nature === 'escalade') && !escaladesDuCadre(etape).length)
        constats.push({ code: 'escalade-jamais-lancee', etapeId: etape.id });
      if (etape.type === 'sous-processus' && (etape.imprevus ?? []).some((i) => i.nature === 'echec') && !echecsDuCadre(etape).length)
        constats.push({ code: 'echec-jamais-lance', etapeId: etape.id });
      const dedans = etape.type === 'parallele' || etape.type === 'inclusive' ? etape : parallele;
      // Le contrôle d'une reprise suit son corps : si le corps s'arrête toujours, il n'est jamais atteint.
      const controleMort = etape.type === 'reprise' && suiteNeRendJamaisLaMain(etape.chemins[0]?.etapes ?? [], escaladeFinit, cibles);
      if (controleMort && atteignable && vivant) constats.push({ code: 'controle-inatteignable', etapeId: etape.id });
      for (const [rang, chemin] of cheminsDe(etape).entries()) {
        noter(chemin.id);
        // Seul le contenu d'un sous-processus est dedans ; le chemin d'un imprévu posé sur son bord est dehors.
        const enfoui = etape.type === 'sous-processus' && rang === 0 ? etape.id : sousProcessus;
        // Une fin qui arrête tout emporte les autres chemins : la jonction n'attend plus personne.
        const fin = 'fin' in chemin ? finNommee(chemin.fin) : null;
        if (fin !== null && !arreteTout(fin) && dedans !== null)
          constats.push(
            dedans.type === 'inclusive'
              ? { code: 'fin-dans-inclusive', cheminId: chemin.id, inclusiveId: dedans.id }
              : { code: 'fin-dans-parallele', cheminId: chemin.id, paralleleId: dedans.id },
          );
        if ((etape.type === 'parallele' || etape.type === 'inclusive') && suiteArreteToujoursTout(chemin.etapes, escaladeFinit))
          constats.push({ code: 'arret-certain-en-meme-temps', cheminId: chemin.id, blocId: etape.id });
        if (fin !== null && !fin.echec && enfoui !== null)
          constats.push({ code: 'fin-dans-sous-processus', cheminId: chemin.id, sousProcessusId: enfoui });
        if (fin?.echec) {
          const cadre = enfoui === null ? undefined : sousProcessusDe.get(enfoui);
          if (!cadre) constats.push({ code: 'echec-hors-sous-processus', cheminId: chemin.id });
          else if (!(cadre.imprevus ?? []).some((i) => i.nature === 'echec')) constats.push({ code: 'echec-non-rattrape', cheminId: chemin.id, sousProcessusId: cadre.id });
        }
        // Les étapes d'un chemin sous une étape déjà inatteignable ne sont pas
        // signalées une à une : le constat porte sur la première, la cause.
        visiter(chemin.etapes, dedans, vivant && !(controleMort && rang >= 1), enfoui);
      }
      const rejointeDedans = !vivant && contientUneCible(etape, cibles);
      if (neRendJamaisLaMain(etape, escaladeFinit, cibles)) {
        if (vivant && etape.type === 'escalade') apresEscalade = { apresEscalade: true };
        vivant = false;
      } else if (atteignable && rejointeDedans) vivant = true;
    }
  };

  visiter(processus.etapes, null, true);
  // Ce qui peut arriver à tout moment ne suit rien : on y entre toujours, et il n'a pas de bord qui rattrape.
  for (const moment of processus.aToutMoment ?? []) visiter([moment], null, true);
  for (const r of examinerLesRenvois(processus).impossibles) constats.push({ code: 'renvoi-impossible', ...r });
  return constats;
};

/** Le contenu de ce sous-processus, une fois entamé, peut-il finir normalement ? Faux si tous ses chemins s'arrêtent. */
export const rendLaMain = (sousProcessus: SousProcessus): boolean => !suiteNeRendJamaisLaMain(sousProcessus.chemins[0]?.etapes ?? [], escaladeArrete(sousProcessus), etapesRejointes(sousProcessus.chemins[0]?.etapes ?? []));

export const estBienForme = (processus: Processus): boolean => verifierBonneFormation(processus).length === 0;
