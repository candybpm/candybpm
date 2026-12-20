/**
 * Projection : atelier → procédure rédigée (ADR « export BPMN de diffusion », D1).
 *
 * Le second public du fichier BPMN : la personne qui n'ouvre pas d'outil de modélisation.
 * La procédure suit le récit dans l'ordre où il a été raconté, en Markdown, lisible tel quel
 * dans un éditeur de texte comme une fois mis en forme. Les processus appelés suivent le
 * processus exporté, comme dans le fichier BPMN.
 */

import { autresReponses, estUnRenvoi, toutesLesEtapes, trouverEtape, acteurs, escaladeArrete, estUneBase, interrompt, rejeuAJour, type Atelier, type CheminDeDecision, type Etape, type Fin, type Id, type ModeDeRepetition, type NatureDAttente, type NatureDuDeclencheur, type Processus } from '@atelier/domaine';
import { processusDiffuses } from './diffusion-bpmn';
import type { Langue } from './lecture';

interface Mots {
  readonly sansNom: string;
  /** Ce que lit un lecteur d'écran à la place de l'image du schéma. */
  readonly schemaDe: (nom: string) => string;
  readonly aPreciser: string;
  readonly service: string;
  readonly declencheur: string;
  readonly resultat: string;
  readonly beneficiaire: string;
  readonly acteurs: string;
  readonly etapes: string;
  readonly aucuneEtape: string;
  readonly aToutMoment: string;
  /** Ce qui peut arriver à tout moment, et ce que cela change. `deQui` vide : on ne sait pas qui envoie le message. */
  readonly siATOutMoment: (nature: NatureDAttente, quoi: string, deQui: string, aCote: boolean, acteur: string) => string;
  readonly apresLeMoment: (aCote: boolean) => string;
  readonly fait: (acteur: string, quoi: string) => string;
  /** Une personne la fait dans un logiciel, ou sans aucun logiciel. */
  readonly faitALEcran: (acteur: string, quoi: string) => string;
  readonly faitALaMain: (acteur: string, quoi: string) => string;
  /** Une règle écrite donne le résultat. */
  readonly faitSelonLaRegle: (acteur: string, quoi: string) => string;
  readonly faitUnEnvoi: (acteur: string, quoi: string) => string;
  readonly faitUneReception: (acteur: string, quoi: string) => string;
  /** Une activité qu'un logiciel fait seul. */
  readonly faitSeul: (logiciel: string, quoi: string) => string;
  readonly attendEcheance: (acteur: string, quoi: string) => string;
  readonly attendMessage: (acteur: string, quoi: string) => string;
  readonly attendCondition: (acteur: string, quoi: string) => string;
  /** Un message qui part, sans attendre de réponse. */
  readonly envoie: (acteur: string, quoi: string) => string;
  /** Dans un sous-processus : on fait remonter un problème, et l'on continue. */
  readonly faitRemonter: (acteur: string, quoi: string) => string;
  /** Le même problème, dans un sous-processus qu'il arrête. */
  readonly faitRemonterEtArrete: (acteur: string, quoi: string) => string;
  /** Une étape clé est franchie : rien ne se fait. */
  readonly franchit: (quoi: string) => string;
  /** Sous un sous-processus qui rattrape les escalades : ce qu'on fait quand un problème remonte. */
  readonly siRemonte: (quoi: string) => string;
  readonly siRemonteEtArrete: (quoi: string) => string;
  readonly remonteeTraitee: string;
  /** Le processus s'achève en envoyant un message. */
  readonly finParMessage: string;
  /** Avec qui l'on échange un message, hors du processus : ajouté à ce qui part, ou à ce qui arrive. */
  readonly aPartenaire: (qui: string) => string;
  readonly dePartenaire: (qui: string) => string;
  readonly finParMessageA: (qui: string) => string;
  readonly seDemande: (acteur: string, question: string) => string;
  readonly siReponse: (reponse: string) => string;
  /** Une course : on attend plusieurs événements, le premier arrivé l'emporte. */
  readonly attendPremier: (acteur: string) => string;
  readonly siArriveEnPremier: (evenement: string) => string;
  readonly siVraiEnPremier: (condition: string) => string;
  /** Le chemin par défaut, avec sa réponse si elle est écrite. */
  readonly autresCas: (reponse: string) => string;
  readonly onReprend: string;
  readonly casRejoues: string;
  readonly conforme: string;
  readonly ecart: string;
  readonly ancien: string;
  readonly aRefaire: string;
  /** Un sous-processus : qui le mène, et son nom ; ses étapes suivent en retrait. */
  readonly mene: (acteur: string, nom: string, replie: boolean) => string;
  readonly finDuSousProcessus: string;
  readonly verifie: (acteur: string, question: string) => string;
  readonly poursuit: (reponse: string) => string;
  readonly recommence: (reponse: string) => string;
  readonly refaire: string;
  readonly seTermine: (fin: string) => string;
  /** Une fin qui arrête tout : le processus se termine, et tout ce qui est encore en cours s'arrête avec lui. */
  readonly seTermineEtArreteTout: (fin: string) => string;
  /** Dans un sous-processus : ce chemin le fait échouer, et tout ce qui y est en cours s'arrête. */
  readonly echoue: (fin: string) => string;
  /** Sous un sous-processus qui rattrape son échec : ce qu'on fait alors. */
  readonly siLeSousProcessusEchoue: (quoi: string) => string;
  /** Sous un sous-processus qui a un délai, ou qu'on relance : le temps compte pour toutes ses étapes ensemble. */
  readonly siLeCadreEstTropLong: (quoi: string) => string;
  readonly siLeCadreTraine: (quoi: string, repete: boolean) => string;
  readonly relanceDuCadreFaite: (repete: boolean) => string;
  /** Le résultat atteint arrête tout ce qui est encore en cours. */
  readonly finQuiArreteTout: string;
  /** Les imprévus d'une activité : trop de temps, ou un échec. */
  readonly siTropLong: (quoi: string) => string;
  readonly siEchec: (quoi: string) => string;
  readonly siLAppeleEchoue: (quoi: string) => string;
  /** Sous un appel : le processus lancé prend trop de temps, on l'arrête, ou l'on relance en le laissant continuer. */
  readonly siLAppeleEstTropLong: (quoi: string) => string;
  readonly siLAppeleTraine: (quoi: string, repete: boolean) => string;
  readonly relanceDeLAppelFaite: (repete: boolean) => string;
  /** Sous un appel : un message arrive pendant que le processus lancé se déroule ; il l'arrête, ou se traite à côté. */
  readonly siMessageDeLAppel: (quoi: string, deQui: string, aCote: boolean) => string;
  readonly messageDeLAppelTraite: string;
  /** Une relance n'abandonne rien : son chemin se lit à côté du travail, et s'achève sans reprendre la suite. */
  readonly siRelance: (quoi: string) => string;
  readonly relanceFaite: string;
  /** Un message qui arrive pendant le travail : il l'arrête, ou se traite à côté. */
  readonly siMessage: (quoi: string, deQui: string) => string;
  readonly siMessageACote: (quoi: string, deQui: string) => string;
  readonly messageTraite: string;
  /** Sous un sous-processus : un message arrive pendant une de ses étapes ; il les arrête toutes, ou se traite à côté. */
  readonly siMessageDuCadre: (quoi: string, deQui: string) => string;
  readonly siMessageACoteDuCadre: (quoi: string, deQui: string) => string;
  readonly messageDuCadreTraite: string;
  readonly siConditionAuBord: (quoi: string) => string;
  readonly siConditionACote: (quoi: string) => string;
  readonly conditionTraitee: string;
  readonly siConditionDuCadre: (quoi: string) => string;
  readonly siConditionACoteDuCadre: (quoi: string) => string;
  readonly conditionDuCadreTraitee: string;
  /** Une relance qui se répète repart à chaque délai : la procédure le dit avant, et à la fin de chaque relance. */
  readonly siRelanceRepetee: (quoi: string) => string;
  readonly relanceRepeteeFaite: string;
  /** Une activité refaite pour chaque élément d'une liste. */
  readonly pourChaque: (quoi: string, mode: ModeDeRepetition) => string;
  /** Un sous-processus dont toutes les étapes sont refaites pour chaque élément d'une liste. */
  readonly pourChaqueDuCadre: (quoi: string, mode: ModeDeRepetition) => string;
  readonly enMemeTemps: string;
  /** Les documents d'une activité, sous elle : ce qu'on lit, ce qu'on produit. */
  readonly lit: (nom: string) => string;
  readonly produit: (nom: string) => string;
  /** Ses bases, de même : celle qu'on consulte, celle qu'on met à jour. */
  readonly consulte: (nom: string) => string;
  readonly metAJour: (nom: string) => string;
  /** Une note écrite sur l'étape, juste sous elle. */
  readonly note: (texte: string) => string;
  readonly chemin: (rang: number) => string;
  readonly rejoignent: string;
  /** Une passerelle inclusive : la question, puis chaque chemin sous sa condition ; on suit tous ceux qui s'appliquent. */
  readonly selonLeCas: (acteur: string, question: string) => string;
  readonly siCondition: (condition: string) => string;
  readonly rejoignentPris: string;
  readonly lance: (acteur: string, processus: string) => string;
  readonly lanceAChoisir: (acteur: string) => string;
  /** Le chemin continue par une étape écrite ailleurs : son intitulé. */
  readonly rejoint: (etape: string) => string;
  readonly fin: (resultat: string) => string;
  readonly decritPlusBas: string;
  readonly appelePar: string;
  /** Les deux-points d'une étiquette : espace insécable avant en français, aucune en anglais. */
  readonly dp: string;
  /** Ce qui déclenche, quand le récit le précise : le temps, ou un message reçu. */
  readonly declenchePar: Readonly<Record<NatureDuDeclencheur, string>>;
}

const MOTS: Record<Langue, Mots> = {
  fr: {
    sansNom: 'Processus sans nom',
    schemaDe: (nom) => `Schéma : ${nom}`,
    aPreciser: 'à préciser',
    service: 'Service responsable',
    declencheur: 'Tout commence quand',
    declenchePar: { echeance: ' (une date, un rythme : personne n’a à le lancer)', message: ' (à la réception de ce message)', condition: ' (une condition : il faut la surveiller)' },
    resultat: 'C’est réussi quand',
    beneficiaire: 'Pour le bénéfice de',
    acteurs: 'Acteurs',
    etapes: 'Étapes',
    aucuneEtape: 'Aucune étape n’est encore racontée.',
    aToutMoment: 'À tout moment',
    siATOutMoment: (nature, q, de, aCote, a) =>
      `${{ message: 'Si ce message arrive', echeance: 'Si ce moment est atteint', condition: 'Si cette condition devient vraie' }[nature]} (${q})${de && `, envoyé par ${de} hors du processus`}, où qu’on en soit, ${aCote ? 'on le traite à côté, sans rien arrêter' : 'tout s’arrête'} ; **${a}** s’en charge :`,
    apresLeMoment: (aCote) => (aCote ? 'c’est traité ; le processus, lui, a continué.' : 'le processus finit là.'),
    fait: (a, q) => `**${a}** : ${q}.`,
    faitALEcran: (a, q) => `**${a}** (à l’écran) : ${q}.`,
    faitALaMain: (a, q) => `**${a}** (à la main, sans logiciel) : ${q}.`,
    faitSelonLaRegle: (a, q) => `**${a}** (en appliquant la règle) : ${q}.`,
    faitUnEnvoi: (a, q) => `**${a}** (travail d’envoi) : ${q}.`,
    faitUneReception: (a, q) => `**${a}** (travail de réception) : ${q}.`,
    faitSeul: (a, q) => `**${a}** (logiciel, sans intervention) : ${q}.`,
    attendEcheance: (a, q) => `**${a}** attend une date ou un délai : ${q}.`,
    attendMessage: (a, q) => `**${a}** attend une réponse : ${q}.`,
    attendCondition: (a, q) => `**${a}** attend que cette condition soit vraie : ${q}.`,
    envoie: (a, q) => `**${a}** envoie un message, sans attendre de réponse : ${q}.`,
    franchit: (q) => `Étape clé franchie : **${q}**.`,
    faitRemonter: (a, q) => `**${a}** fait remonter un problème, et l’on continue sans attendre : ${q}.`,
    faitRemonterEtArrete: (a, q) => `**${a}** fait remonter un problème, et le sous-processus s’arrête là : ${q}.`,
    siRemonteEtArrete: (q) => `Quand une étape fait remonter un problème${q ? ` (${q})` : ''}, on arrête là le sous-processus :`,
    siRemonte: (q) => `Quand une étape fait remonter un problème${q ? ` (${q})` : ''}, on le traite à côté, sans arrêter le sous-processus :`,
    remonteeTraitee: 'le problème est traité ; le sous-processus, lui, a continué.',
    finParMessage: ' (et l’on envoie un message en s’arrêtant)',
    aPartenaire: (q) => ` (à : ${q}, hors du processus)`,
    dePartenaire: (q) => ` (de la part de : ${q}, hors du processus)`,
    finParMessageA: (q) => ` (et l’on envoie un message en s’arrêtant, à : ${q}, hors du processus)`,
    seDemande: (a, q) => `**${a}** se demande : ${q}`,
    autresCas: (r) => `Dans tous les autres cas${r ? ` (« ${r} »)` : ''} :`,
    siReponse: (r) => `Si la réponse est « ${r} » :`,
    attendPremier: (a) => `**${a}** attend le premier de ces événements :`,
    siArriveEnPremier: (e) => `Si « ${e} » arrive en premier :`,
    siVraiEnPremier: (e) => `Si « ${e} » devient vrai en premier :`,
    onReprend: 'on reprend la suite.',
    casRejoues: '## Cas réels rejoués',
    conforme: 'le récit l’a suivi jusqu’au bout',
    ecart: 'écart constaté',
    ancien: '(sur une version antérieure du récit)',
    aRefaire: 'À refaire tant que le contrôle n’est pas bon :',
    mene: (a, n, replie) => `**${a}** mène le sous-processus « ${n} » : ${replie ? '(replié dans le schéma) ' : ''}`.trimEnd(),
    finDuSousProcessus: '→ fin du sous-processus ; on reprend la suite.',
    verifie: (a, q) => `**${a}** vérifie : ${q}`,
    poursuit: (r) => `Si la réponse est « ${r} », on poursuit.`,
    recommence: (r) => `Si la réponse est « ${r} » :`,
    refaire: '↺ On refait depuis le début de ce bloc.',
    seTermine: (f) => `le processus se termine : ${f}.`,
    seTermineEtArreteTout: (f) => `le processus se termine : ${f}, et tout ce qui est encore en cours s’arrête aussi.`,
    echoue: (f) => `le sous-processus échoue : ${f}, et tout ce qui y est encore en cours s’arrête.`,
    siLeSousProcessusEchoue: (q) => `S’il échoue${q ? ` (${q})` : ''}, on ne le poursuit pas :`,
    siLeCadreEstTropLong: (q) => `Si le sous-processus n’est pas fini à temps${q ? ` (${q})` : ''}, on l’arrête, quelle que soit l’étape atteinte :`,
    siLeCadreTraine: (q, repete) =>
      `${repete ? 'Tant que le sous-processus n’est pas fini, on relance à chaque délai' : 'Si le sous-processus n’est pas fini au bout du délai, on relance'}${q ? ` (${q})` : ''}, sans l’arrêter :`,
    relanceDuCadreFaite: (repete) =>
      repete ? 'cette relance s’arrête là ; une autre repartira au prochain délai si le sous-processus n’est toujours pas fini.' : 'la relance s’arrête là ; le sous-processus, lui, continue.',
    finQuiArreteTout: ' (et tout ce qui est encore en cours s’arrête avec lui)',
    siTropLong: (q) => `Si cela prend trop de temps (${q}), on l’abandonne :`,
    siLAppeleEchoue: (q) => `Si ce processus échoue (${q}), on ne le poursuit pas :`,
    siLAppeleEstTropLong: (q) => `Si ce processus prend trop de temps (${q}), on l’arrête, où qu’il en soit :`,
    siLAppeleTraine: (q, repete) =>
      `${repete ? 'Tant que ce processus n’est pas fini, on relance à chaque délai' : 'Si ce processus n’est pas fini au bout du délai, on relance'} (${q}), sans l’arrêter :`,
    relanceDeLAppelFaite: (repete) =>
      repete ? 'cette relance s’arrête là ; une autre repartira au prochain délai si ce processus n’est toujours pas fini.' : 'la relance s’arrête là ; le processus lancé, lui, continue.',
    siEchec: (q) => `Si cela échoue (${q}), on ne le poursuit pas :`,
    siRelance: (q) => `Si ce n’est pas fini au bout du délai (${q}), on relance, sans l’abandonner :`,
    relanceFaite: 'la relance s’arrête là ; le travail, lui, continue.',
    siMessage: (q, de) => `Si ce message arrive pendant le travail (${q})${de && `, envoyé par ${de} hors du processus`}, on l’arrête :`,
    siMessageACote: (q, de) => `Si ce message arrive pendant le travail (${q})${de && `, envoyé par ${de} hors du processus`}, on le traite sans arrêter le travail :`,
    messageTraite: 'le message est traité ; le travail, lui, continue.',
    siMessageDuCadre: (q, de) => `Si ce message arrive pendant le sous-processus (${q})${de && `, envoyé par ${de} hors du processus`}, on l’arrête, quelle que soit l’étape atteinte :`,
    siMessageACoteDuCadre: (q, de) => `Si ce message arrive pendant le sous-processus (${q})${de && `, envoyé par ${de} hors du processus`}, on le traite sans arrêter le sous-processus :`,
    siMessageDeLAppel: (q, de, aCote) =>
      `Si ce message arrive pendant que ce processus se déroule (${q})${de && `, envoyé par ${de} hors du processus`}, ${aCote ? 'on le traite sans arrêter ce processus' : 'on arrête ce processus, où qu’il en soit'} :`,
    messageDeLAppelTraite: 'le message est traité ; le processus lancé, lui, continue.',
    messageDuCadreTraite: 'le message est traité ; le sous-processus, lui, continue.',
    siConditionAuBord: (q) => `Si cette condition devient vraie pendant le travail (${q}), on l’arrête :`,
    siConditionACote: (q) => `Si cette condition devient vraie pendant le travail (${q}), on s’en occupe sans arrêter le travail :`,
    conditionTraitee: 'on s’en est occupé ; le travail, lui, continue.',
    siConditionDuCadre: (q) => `Si cette condition devient vraie pendant le sous-processus (${q}), on l’arrête, quelle que soit l’étape atteinte :`,
    siConditionACoteDuCadre: (q) => `Si cette condition devient vraie pendant le sous-processus (${q}), on s’en occupe sans arrêter le sous-processus :`,
    conditionDuCadreTraitee: 'on s’en est occupé ; le sous-processus, lui, continue.',

    siRelanceRepetee: (q) => `Tant que ce n’est pas fini, on relance à chaque délai (${q}), sans l’abandonner :`,
    relanceRepeteeFaite: 'cette relance s’arrête là ; une autre repartira au prochain délai si le travail n’est toujours pas fini.',
    pourChaqueDuCadre: (q, mode) => mode === 'tant-que' ? `Les étapes ci-dessous sont faites une première fois, puis refaites tant que : ${q}. On poursuit dès que ce n’est plus vrai.` : `Les étapes ci-dessous sont refaites pour chaque ${q}, ${mode === 'en-meme-temps' ? 'tous en même temps' : 'l’un après l’autre'} ; on poursuit quand tous sont faits.`,
    pourChaque: (q, mode) => mode === 'tant-que' ? `À refaire tant que : ${q}. On poursuit dès que ce n’est plus vrai.` : `Pour chaque ${q}, ${mode === 'en-meme-temps' ? 'tous en même temps' : 'l’un après l’autre'} ; on poursuit quand tous sont faits.`,
    enMemeTemps: 'En même temps :',
    lit: (n) => `S’appuie sur le document : ${n}.`,
    produit: (n) => `Produit le document : ${n}.`,
    consulte: (n) => `Consulte la base : ${n}.`,
    metAJour: (n) => `Met à jour la base : ${n}.`,
    note: (t) => `_Note :_ ${t}.`,
    chemin: (r) => `Chemin ${r} :`,
    rejoignent: 'Une fois tous ces chemins terminés, on reprend la suite.',
    selonLeCas: (a, q) => `**${a}** se demande : ${q} On suit chaque chemin qui s’applique : un seul, plusieurs ou tous, en même temps.`,
    siCondition: (c) => `Si « ${c} » :`,
    rejoignentPris: 'Une fois terminés les chemins suivis, on reprend la suite.',
    lance: (a, p) => `**${a}** lance le processus « ${p} »`,
    lanceAChoisir: (a) => `**${a}** lance un autre processus, encore à choisir.`,
    rejoint: (e) => `on rejoint l’étape « ${e} ».`,
    fin: (r) => `Fin : ${r}.`,
    decritPlusBas: 'décrit plus bas',
    appelePar: 'Processus appelé',
    dp: ' : ',
  },
  en: {
    sansNom: 'Untitled process',
    schemaDe: (nom) => `Diagram: ${nom}`,
    aPreciser: 'to be specified',
    service: 'Responsible department',
    declencheur: 'It all starts when',
    declenchePar: { echeance: ' (a date, a schedule: nobody has to start it)', message: ' (when this message arrives)', condition: ' (a condition: someone has to watch for it)' },
    resultat: 'It succeeds when',
    beneficiaire: 'For the benefit of',
    acteurs: 'Actors',
    etapes: 'Steps',
    aucuneEtape: 'No step has been told yet.',
    aToutMoment: 'At any time',
    siATOutMoment: (nature, q, de, aCote, a) =>
      `${{ message: 'If this message arrives', echeance: 'If this time is reached', condition: 'If this condition becomes true' }[nature]} (${q})${de && `, sent by ${de} outside the process`}, wherever things stand, ${aCote ? 'handle it alongside, without stopping anything' : 'everything stops'}; **${a}** takes care of it:`,
    apresLeMoment: (aCote) => (aCote ? 'this is handled; the process itself went on.' : 'the process ends there.'),
    fait: (a, q) => `**${a}**: ${q}.`,
    faitALEcran: (a, q) => `**${a}** (on screen): ${q}.`,
    faitALaMain: (a, q) => `**${a}** (by hand, no software): ${q}.`,
    faitSelonLaRegle: (a, q) => `**${a}** (applying the rule): ${q}.`,
    faitUnEnvoi: (a, q) => `**${a}** (sending work): ${q}.`,
    faitUneReception: (a, q) => `**${a}** (receiving work): ${q}.`,
    faitSeul: (a, q) => `**${a}** (software, no one steps in): ${q}.`,
    attendEcheance: (a, q) => `**${a}** waits for a date or a delay: ${q}.`,
    attendMessage: (a, q) => `**${a}** waits for an answer: ${q}.`,
    attendCondition: (a, q) => `**${a}** waits for this condition to be true: ${q}.`,
    envoie: (a, q) => `**${a}** sends a message, with no answer awaited: ${q}.`,
    franchit: (q) => `Milestone reached: **${q}**.`,
    faitRemonter: (a, q) => `**${a}** escalates an issue, and work goes on without waiting: ${q}.`,
    faitRemonterEtArrete: (a, q) => `**${a}** escalates an issue, and the sub-process stops there: ${q}.`,
    siRemonteEtArrete: (q) => `When a step escalates an issue${q ? ` (${q})` : ''}, the sub-process stops there:`,
    siRemonte: (q) => `When a step escalates an issue${q ? ` (${q})` : ''}, it is handled alongside, without stopping the sub-process:`,
    remonteeTraitee: 'the issue is handled; the sub-process itself went on.',
    finParMessage: ' (and a message is sent on stopping)',
    aPartenaire: (q) => ` (to: ${q}, outside the process)`,
    dePartenaire: (q) => ` (from: ${q}, outside the process)`,
    finParMessageA: (q) => ` (and a message is sent on stopping, to: ${q}, outside the process)`,
    seDemande: (a, q) => `**${a}** asks: ${q}`,
    autresCas: (r) => `In all other cases${r ? ` (“${r}”)` : ''}:`,
    siReponse: (r) => `If the answer is “${r}”:`,
    attendPremier: (a) => `**${a}** waits for the first of these events:`,
    siArriveEnPremier: (e) => `If “${e}” comes first:`,
    siVraiEnPremier: (e) => `If “${e}” becomes true first:`,
    onReprend: 'carry on with what follows.',
    casRejoues: '## Real cases replayed',
    conforme: 'the story followed it to the end',
    ecart: 'departure found',
    ancien: '(on an earlier version of the story)',
    aRefaire: 'To redo until the check passes:',
    mene: (a, n, replie) => `**${a}** runs the sub-process “${n}”: ${replie ? '(collapsed in the diagram) ' : ''}`.trimEnd(),
    finDuSousProcessus: '→ end of the sub-process; carry on with what follows.',
    verifie: (a, q) => `**${a}** checks: ${q}`,
    poursuit: (r) => `If the answer is “${r}”, carry on.`,
    recommence: (r) => `If the answer is “${r}”:`,
    refaire: '↺ Redo from the start of this block.',
    seTermine: (f) => `the process ends: ${f}.`,
    seTermineEtArreteTout: (f) => `the process ends: ${f}, and everything still under way stops too.`,
    echoue: (f) => `the sub-process fails: ${f}, and everything still under way in it stops.`,
    siLeSousProcessusEchoue: (q) => `If it fails${q ? ` (${q})` : ''}, do not carry on:`,
    siLeCadreEstTropLong: (q) => `If the sub-process is not done in time${q ? ` (${q})` : ''}, stop it, whatever step it has reached:`,
    siLeCadreTraine: (q, repete) =>
      `${repete ? 'As long as the sub-process is not done, follow up at every delay' : 'If the sub-process is not done when the delay is up, follow up'}${q ? ` (${q})` : ''}, without stopping it:`,
    relanceDuCadreFaite: (repete) =>
      repete ? 'this follow-up stops there; another will fire at the next delay if the sub-process is still not done.' : 'the follow-up stops there; the sub-process itself goes on.',
    finQuiArreteTout: ' (and everything still under way stops with it)',
    siTropLong: (q) => `If it takes too long (${q}), drop it:`,
    siLAppeleEchoue: (q) => `If that process fails (${q}), do not carry on:`,
    siLAppeleEstTropLong: (q) => `If that process takes too long (${q}), stop it, wherever it has got to:`,
    siLAppeleTraine: (q, repete) =>
      `${repete ? 'As long as that process is not done, follow up at every delay' : 'If that process is not done when the delay is up, follow up'} (${q}), without stopping it:`,
    relanceDeLAppelFaite: (repete) =>
      repete ? 'this follow-up stops there; another will fire at the next delay if that process is still not done.' : 'the follow-up stops there; the process that was started goes on.',
    siEchec: (q) => `If it fails (${q}), do not carry on:`,
    siRelance: (q) => `If it is not done when the delay is up (${q}), follow up without dropping it:`,
    relanceFaite: 'the follow-up stops there; the work itself goes on.',
    siMessage: (q, de) => `If this message arrives during the work (${q})${de && `, sent by ${de} outside the process`}, stop it:`,
    siMessageACote: (q, de) => `If this message arrives during the work (${q})${de && `, sent by ${de} outside the process`}, handle it without stopping the work:`,
    messageTraite: 'the message is handled; the work itself goes on.',
    siMessageDuCadre: (q, de) => `If this message arrives during the sub-process (${q})${de && `, sent by ${de} outside the process`}, stop it, whatever step it has reached:`,
    siMessageACoteDuCadre: (q, de) => `If this message arrives during the sub-process (${q})${de && `, sent by ${de} outside the process`}, handle it without stopping the sub-process:`,
    siMessageDeLAppel: (q, de, aCote) =>
      `If this message arrives while that process is running (${q})${de && `, sent by ${de} outside the process`}, ${aCote ? 'handle it without stopping that process' : 'stop that process, wherever it has got to'}:`,
    messageDeLAppelTraite: 'the message is handled; the process that was started goes on.',
    messageDuCadreTraite: 'the message is handled; the sub-process itself goes on.',
    siConditionAuBord: (q) => `If this condition becomes true during the work (${q}), stop it:`,
    siConditionACote: (q) => `If this condition becomes true during the work (${q}), deal with it without stopping the work:`,
    conditionTraitee: 'it has been dealt with; the work itself goes on.',
    siConditionDuCadre: (q) => `If this condition becomes true during the sub-process (${q}), stop it, whatever step it has reached:`,
    siConditionACoteDuCadre: (q) => `If this condition becomes true during the sub-process (${q}), deal with it without stopping the sub-process:`,
    conditionDuCadreTraitee: 'it has been dealt with; the sub-process itself goes on.',
    siRelanceRepetee: (q) => `As long as it is not done, follow up at every delay (${q}), without dropping it:`,
    relanceRepeteeFaite: 'this follow-up stops there; another will fire at the next delay if the work is still not done.',
    pourChaqueDuCadre: (q, mode) => mode === 'tant-que' ? `The steps below are done once, then again as long as: ${q}. Go on as soon as this is no longer true.` : `The steps below are done again for each ${q}, ${mode === 'en-meme-temps' ? 'all at the same time' : 'one after the other'}; go on when all are done.`,
    pourChaque: (q, mode) => mode === 'tant-que' ? `Do it again as long as: ${q}. Go on as soon as this is no longer true.` : `For each ${q}, ${mode === 'en-meme-temps' ? 'all at the same time' : 'one after the other'}; go on when all are done.`,
    enMemeTemps: 'At the same time:',
    lit: (n) => `Relies on the document: ${n}.`,
    produit: (n) => `Produces the document: ${n}.`,
    consulte: (n) => `Looks up the database: ${n}.`,
    metAJour: (n) => `Updates the database: ${n}.`,
    note: (t) => `_Note:_ ${t}.`,
    chemin: (r) => `Path ${r}:`,
    rejoignent: 'Once all these paths are done, carry on with what follows.',
    selonLeCas: (a, q) => `**${a}** asks: ${q} Follow every path that applies: one, several or all, at the same time.`,
    siCondition: (c) => `If “${c}”:`,
    rejoignentPris: 'Once the paths followed are done, carry on with what follows.',
    lance: (a, p) => `**${a}** starts the process “${p}”`,
    lanceAChoisir: (a) => `**${a}** starts another process, still to be chosen.`,
    rejoint: (e) => `the flow joins the step “${e}”.`,
    fin: (r) => `End: ${r}.`,
    decritPlusBas: 'described below',
    appelePar: 'Called process',
    dp: ': ',
  },
};

/** Le texte du narrateur ne doit pas devenir de la mise en forme. */
export const echapperMarkdown = (texte: string): string => texte.replace(/([\\`*_[\]<>#|])/g, '\\$1');

/** Un texte du récit, nettoyé ; à défaut, la mention « à préciser ». */
const dit = (texte: string, m: Mots): string => {
  const propre = texte.trim().replace(/\s+/g, ' ').replace(/[.。]+$/, '');
  return propre ? echapperMarkdown(propre) : `_${m.aPreciser}_`;
};

/** L'issue d'un chemin qui arrête le processus ; une fin qui arrête tout le dit aussi. */
const seTermine = (fin: Fin, m: Mots): string => (fin.arreteTout ? m.seTermineEtArreteTout : fin.echec ? m.echoue : m.seTermine)(dit(fin.libelle, m));

const titre = (processus: Processus, m: Mots): string => (processus.nom.trim() ? echapperMarkdown(processus.nom.trim()) : m.sansNom);

/** Les mots, et l'intitulé des étapes de ce processus, pour citer celle que rejoint un chemin. */
interface MotsDuRecit extends Mots {
  readonly nomDeLEtape: (id: Id) => string;
}

const motsDuRecit = (processus: Processus, m: Mots, nomDe: (id: Id) => string | null): MotsDuRecit => ({
  ...m,
  nomDeLEtape: (id) => {
    const etape = trouverEtape(toutesLesEtapes(processus), id);
    if (etape?.type === 'appel') return (etape.processusId && nomDe(etape.processusId)) || dit('', m);
    return dit(etape && 'libelle' in etape ? etape.libelle : '', m);
  },
});

/** Les lignes d'une suite d'étapes, numérotées, avec le retrait de leur profondeur. */
const rediger = (
  etapes: readonly Etape[],
  acteurHerite: string,
  retrait: string,
  m: MotsDuRecit,
  nomDe: (id: Id) => string | null,
  /** Dans un sous-processus : son acteur, qui fait tout ce qu'il contient. */
  impose?: string,
  /** Dans un sous-processus qu'un problème qui remonte arrête : l'étape qui le fait remonter le dit. */
  escaladeFinit = false,
): { lignes: string[]; acteur: string } => {
  const lignes: string[] = [];
  let acteur = acteurHerite;
  /** Une réponse à une question, ou au contrôle d'une boucle : ses étapes, puis ce qui attend au bout. */
  const laReponse = (chemin: CheminDeDecision, sous: string): string[] => {
    const suite = rediger(chemin.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
    const issue = chemin.fin === null ? m.onReprend : estUnRenvoi(chemin.fin) ? m.rejoint(m.nomDeLEtape(chemin.fin.rejoint)) : seTermine(chemin.fin, m);
    return [
      `${sous}- ${chemin.parDefaut ? m.autresCas(chemin.reponse.trim() && dit(chemin.reponse, m)) : m.siReponse(dit(chemin.reponse, m))}`,
      ...suite.lignes,
      `${sous}  ${suite.lignes.length ? `→ ${issue}` : issue.charAt(0).toUpperCase() + issue.slice(1)}`,
    ];
  };
  etapes.forEach((etape, i) => {
    const puce = `${retrait}${i + 1}. `;
    const sous = `${retrait}${' '.repeat(String(i + 1).length + 2)}`;
    // Les notes de l'étape se lisent juste sous sa première ligne, avant ses chemins.
    const tete = lignes.length;
    const noter = (): void => void lignes.splice(tete + 1, 0, ...(etape.notes ?? []).map((n) => `${sous}- ${m.note(dit(n.texte, m))}`));
    if (etape.type === 'parallele') {
      lignes.push(`${puce}${m.enMemeTemps}`);
      etape.chemins.forEach((chemin, k) => {
        lignes.push(`${sous}- ${m.chemin(k + 1)}`);
        const suite = rediger(chemin.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
        lignes.push(...(suite.lignes.length ? suite.lignes : [`${sous}  ${m.onReprend}`]));
      });
      lignes.push(`${sous}${m.rejoignent}`);
      noter();
      return;
    }
    acteur = impose ?? (etape.acteur.trim() || acteur);
    const qui = dit(acteur, m);
    switch (etape.type) {
      case 'activite':
        lignes.push(puce + { personne: m.fait, ecran: m.faitALEcran, main: m.faitALaMain, logiciel: m.faitSeul, regle: m.faitSelonLaRegle, envoi: m.faitUnEnvoi, reception: m.faitUneReception }[etape.executant](qui, dit(etape.libelle, m) + (etape.partenaire?.trim() ? (etape.executant === 'envoi' ? m.aPartenaire : m.dePartenaire)(dit(etape.partenaire, m)) : '')));
        if (etape.repetition) lignes.push(`${sous}- ${m.pourChaque(dit(etape.repetition.quoi, m), etape.repetition.mode)}`);
        for (const doc of etape.documents ?? []) lignes.push(`${sous}- ${(estUneBase(doc) ? (doc.sens === 'lu' ? m.consulte : m.metAJour) : doc.sens === 'lu' ? m.lit : m.produit)(dit(doc.nom, m))}`);
        // Chaque imprévu se lit sous l'activité qu'il interrompt, comme une réponse sous sa question.
        for (const imprevu of etape.imprevus ?? []) {
          const deQui = imprevu.partenaire?.trim() ? dit(imprevu.partenaire, m) : '';
          const si =
            imprevu.nature === 'message'
              ? (q: string) => (imprevu.sansInterrompre ? m.siMessageACote : m.siMessage)(q, deQui)
              : imprevu.nature === 'condition'
                ? (imprevu.sansInterrompre ? m.siConditionACote : m.siConditionAuBord)
              : imprevu.repete
                ? m.siRelanceRepetee
                : { delai: m.siTropLong, echec: m.siEchec, relance: m.siRelance, escalade: m.siRemonte }[imprevu.nature];
          lignes.push(`${sous}- ${si(dit(imprevu.libelle, m))}`);
          const suite = rediger(imprevu.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
          lignes.push(...suite.lignes);
          const issue =
            imprevu.nature === 'relance'
              ? imprevu.repete
                ? m.relanceRepeteeFaite
                : m.relanceFaite
              : imprevu.nature === 'message' && imprevu.sansInterrompre
                ? m.messageTraite
              : imprevu.nature === 'condition' && imprevu.sansInterrompre
                ? m.conditionTraitee
                : imprevu.fin === null ? m.onReprend : seTermine(imprevu.fin, m);
          lignes.push(`${sous}  ${suite.lignes.length ? `→ ${issue}` : issue.charAt(0).toUpperCase() + issue.slice(1)}`);
        }
        break;
      case 'attente':
        lignes.push(
          puce +
            (etape.nature === 'echeance'
              ? m.attendEcheance(qui, dit(etape.libelle, m))
              : etape.nature === 'condition'
              ? m.attendCondition(qui, dit(etape.libelle, m))
              : m.attendMessage(qui, dit(etape.libelle, m) + (etape.partenaire?.trim() ? m.dePartenaire(dit(etape.partenaire, m)) : ''))),
        );
        break;
      case 'envoi':
        lignes.push(puce + m.envoie(qui, dit(etape.libelle, m) + (etape.partenaire?.trim() ? m.aPartenaire(dit(etape.partenaire, m)) : '')));
        break;
      case 'jalon':
        lignes.push(puce + m.franchit(dit(etape.libelle, m)));
        break;
      case 'escalade':
        lignes.push(puce + (escaladeFinit ? m.faitRemonterEtArrete : m.faitRemonter)(qui, dit(etape.libelle, m)));
        break;
      case 'appel': {
        const appele = etape.processusId ? nomDe(etape.processusId) : null;
        lignes.push(puce + (appele === null ? m.lanceAChoisir(qui) : `${m.lance(qui, appele)} (${m.decritPlusBas}).`));
        if (etape.repetition) lignes.push(`${sous}- ${m.pourChaque(dit(etape.repetition.quoi, m), etape.repetition.mode)}`);
        // Ce qu'on fait s'il échoue, s'il tarde ou si un message arrive se lit ici, chez celui qui appelle, et non dans la procédure du processus appelé.
        for (const imprevu of etape.imprevus ?? []) {
          const repete = imprevu.repete === true;
          const quoi = dit(imprevu.libelle, m);
          const aCote = imprevu.sansInterrompre === true;
          const si =
            imprevu.nature === 'delai' ? m.siLAppeleEstTropLong(quoi)
            : imprevu.nature === 'relance' ? m.siLAppeleTraine(quoi, repete)
            : imprevu.nature === 'message' ? m.siMessageDeLAppel(quoi, imprevu.partenaire?.trim() ? dit(imprevu.partenaire, m) : '', aCote)
            : m.siLAppeleEchoue(quoi);
          lignes.push(`${sous}- ${si}`);
          const suite = rediger(imprevu.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
          const issue = imprevu.nature === 'relance' ? m.relanceDeLAppelFaite(repete) : aCote ? m.messageDeLAppelTraite : imprevu.fin === null ? m.onReprend : seTermine(imprevu.fin, m);
          lignes.push(...suite.lignes, `${sous}  ${suite.lignes.length ? `→ ${issue}` : issue.charAt(0).toUpperCase() + issue.slice(1)}`);
        }
        break;
      }
      case 'sous-processus': {
        // Ses étapes se lisent en retrait, toutes chez son acteur : il en répond.
        lignes.push(puce + m.mene(qui, etape.libelle.trim() ? echapperMarkdown(etape.libelle.trim().replace(/\s+/g, ' ')) : m.aPreciser, etape.replie === true));
        if (etape.repetition) lignes.push(`${sous}- ${m.pourChaqueDuCadre(dit(etape.repetition.quoi, m), etape.repetition.mode)}`);
        const contenu = rediger(etape.chemins[0]?.etapes ?? [], acteur, sous, m, nomDe, acteur, escaladeArrete(etape));
        lignes.push(...contenu.lignes, `${sous}${m.finDuSousProcessus}`);
        // Ce qu'on fait quand un problème remonte, quand un message arrive, quand une condition devient vraie, quand il traîne, prend trop de temps ou échoue : hors du cadre, chacun avec son « Qui ? ».
        for (const imprevu of etape.imprevus ?? []) {
          const nomme = imprevu.libelle.trim() ? dit(imprevu.libelle, m) : '';
          const repete = imprevu.repete === true;
          const si =
            imprevu.nature === 'echec' ? m.siLeSousProcessusEchoue(nomme)
            : imprevu.nature === 'delai' ? m.siLeCadreEstTropLong(nomme)
            : imprevu.nature === 'relance' ? m.siLeCadreTraine(nomme, repete)
            : imprevu.nature === 'message'
              ? (imprevu.sansInterrompre ? m.siMessageACoteDuCadre : m.siMessageDuCadre)(dit(imprevu.libelle, m), imprevu.partenaire?.trim() ? dit(imprevu.partenaire, m) : '')
            : imprevu.nature === 'condition' ? (imprevu.sansInterrompre ? m.siConditionACoteDuCadre : m.siConditionDuCadre)(dit(imprevu.libelle, m))
            : (interrompt(imprevu) ? m.siRemonteEtArrete : m.siRemonte)(nomme);
          lignes.push(`${sous}- ${si}`);
          const suite = rediger(imprevu.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
          const issue =
            imprevu.nature === 'escalade' && !interrompt(imprevu) ? m.remonteeTraitee
            : imprevu.nature === 'relance' ? m.relanceDuCadreFaite(repete)
            : imprevu.nature === 'message' && imprevu.sansInterrompre ? m.messageDuCadreTraite
            : imprevu.nature === 'condition' && imprevu.sansInterrompre ? m.conditionDuCadreTraitee
            : imprevu.fin === null ? m.onReprend : seTermine(imprevu.fin, m);
          lignes.push(...suite.lignes, `${sous}  ${suite.lignes.length ? `→ ${issue}` : issue.charAt(0).toUpperCase() + issue.slice(1)}`);
        }
        break;
      }
      case 'reprise': {
        const [corps, correction] = etape.chemins;
        lignes.push(puce + m.aRefaire);
        const fait = rediger(corps?.etapes ?? [], acteur, sous, m, nomDe, impose, escaladeFinit);
        lignes.push(...fait.lignes);
        // Le contrôle est l'étape qui suit le corps ; ses deux réponses en dessous.
        const rang = `${(corps?.etapes.length ?? 0) + 1}. `;
        const sousControle = `${sous}${' '.repeat(rang.length)}`;
        const question = etape.libelle.trim() ? echapperMarkdown(etape.libelle.trim().replace(/\s+/g, ' ')) : `_${m.aPreciser}_`;
        lignes.push(`${sous}${rang}${m.verifie(qui, question)}`);
        lignes.push(`${sousControle}- ${m.poursuit(dit(etape.sortie, m))}`);
        const corrige = rediger(correction?.etapes ?? [], acteur, `${sousControle}  `, m, nomDe, impose, escaladeFinit);
        if (!corrige.lignes.length) lignes.push(`${sousControle}- ${m.recommence(dit(etape.retour, m))} ${m.refaire}`);
        else {
          lignes.push(`${sousControle}- ${m.recommence(dit(etape.retour, m))}`, ...corrige.lignes);
          lignes.push(`${sousControle}  ${(correction?.etapes.length ?? 0) + 1}. ${m.refaire}`);
        }
        for (const chemin of autresReponses(etape)) lignes.push(...laReponse(chemin, sousControle));
        break;
      }
      case 'course':
        lignes.push(puce + m.attendPremier(qui));
        for (const chemin of etape.chemins) {
          const deQui = chemin.nature === 'message' && chemin.partenaire?.trim() ? m.dePartenaire(dit(chemin.partenaire, m)) : '';
          lignes.push(`${sous}- ${chemin.nature === 'condition' ? m.siVraiEnPremier(dit(chemin.libelle, m)) : m.siArriveEnPremier(dit(chemin.libelle, m) + deQui)}`);
          const suite = rediger(chemin.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
          lignes.push(...suite.lignes);
          const issue = chemin.fin === null ? m.onReprend : estUnRenvoi(chemin.fin) ? m.rejoint(m.nomDeLEtape(chemin.fin.rejoint)) : seTermine(chemin.fin, m);
          lignes.push(`${sous}  ${suite.lignes.length ? `→ ${issue}` : issue.charAt(0).toUpperCase() + issue.slice(1)}`);
        }
        break;
      case 'inclusive': {
        const question = etape.libelle.trim() ? echapperMarkdown(etape.libelle.trim().replace(/\s+/g, ' ')) : `_${m.aPreciser}_`;
        lignes.push(puce + m.selonLeCas(qui, question));
        for (const chemin of etape.chemins) {
          lignes.push(`${sous}- ${chemin.parDefaut ? m.autresCas(chemin.condition.trim() && dit(chemin.condition, m)) : m.siCondition(dit(chemin.condition, m))}`);
          const suite = rediger(chemin.etapes, acteur, `${sous}  `, m, nomDe, impose, escaladeFinit);
          lignes.push(...(suite.lignes.length ? suite.lignes : [`${sous}  ${m.onReprend.charAt(0).toUpperCase()}${m.onReprend.slice(1)}`]));
        }
        lignes.push(`${sous}${m.rejoignentPris}`);
        break;
      }
      case 'decision': {
        const question = etape.libelle.trim() ? echapperMarkdown(etape.libelle.trim().replace(/\s+/g, ' ')) : `_${m.aPreciser}_`;
        lignes.push(puce + m.seDemande(qui, question));
        for (const chemin of etape.chemins) lignes.push(...laReponse(chemin, sous));
        break;
      }
    }
    noter();
  });
  return { lignes, acteur };
};

/** Ce qui peut arriver à tout moment, après la suite des étapes : chaque événement, qui s'en charge, et ce qu'il fait. */
const momentsDe = (processus: Processus, m: Mots, nomDe: (id: Id) => string | null): string[] =>
  processus.aToutMoment
    ? [
        '',
        `## ${m.aToutMoment}`,
        '',
        ...processus.aToutMoment.flatMap((moment) => {
          const { nature, sansInterrompre, partenaire } = moment.evenement;
          const aCote = sansInterrompre === true;
          const { lignes } = rediger(moment.chemins[0]?.etapes ?? [], moment.acteur, '  ', motsDuRecit(processus, m, nomDe), nomDe, moment.acteur);
          const issue = m.apresLeMoment(aCote);
          return [
            `- ${m.siATOutMoment(nature, dit(moment.libelle, m), nature === 'message' && partenaire?.trim() ? dit(partenaire, m) : '', aCote, dit(moment.acteur, m))}`,
            ...(moment.notes ?? []).map((n) => `  - ${m.note(dit(n.texte, m))}`),
            ...lignes,
            `  ${lignes.length ? `→ ${issue}` : issue.charAt(0).toUpperCase() + issue.slice(1)}`,
          ];
        }),
      ]
    : [];

const fiche = (processus: Processus, m: Mots, nomDe: (id: Id) => string | null, appele: boolean, image: string | null): string => {
  const lesActeurs = acteurs(processus).map((a) => echapperMarkdown(a));
  const { lignes } = rediger(processus.etapes, '', '', motsDuRecit(processus, m, nomDe), nomDe);
  return [
    `# ${appele ? `${m.appelePar}${m.dp}` : ''}${titre(processus, m)}`,
    '',
    ...(image ? [`![${m.schemaDe(titre(processus, m))}](${image})`, ''] : []),
    `- **${m.service}**${m.dp}${dit(processus.service, m)}`,
    `- **${m.declencheur}**${m.dp}${dit(processus.declencheur, m)}${processus.natureDuDeclencheur ? m.declenchePar[processus.natureDuDeclencheur] : ''}${
      processus.natureDuDeclencheur === 'message' && processus.partenaireDuDeclencheur?.trim() ? m.dePartenaire(dit(processus.partenaireDuDeclencheur, m)) : ''
    }`,
    `- **${m.resultat}**${m.dp}${dit(processus.resultat, m)}${
      processus.natureDuResultat === 'arret'
        ? m.finQuiArreteTout
        : processus.natureDuResultat !== 'message'
        ? ''
        : processus.partenaireDuResultat?.trim()
          ? m.finParMessageA(dit(processus.partenaireDuResultat, m))
          : m.finParMessage
    }`,
    `- **${m.beneficiaire}**${m.dp}${dit(processus.beneficiaire, m)}`,
    `- **${m.acteurs}**${m.dp}${lesActeurs.length ? lesActeurs.join(', ') : `_${m.aPreciser}_`}`,
    '',
    `## ${m.etapes}`,
    '',
    ...(lignes.length ? lignes : [m.aucuneEtape]),
    '',
    m.fin(dit(processus.resultat, m)),
    ...momentsDe(processus, m, nomDe),
    ...rejoues(processus, m),
  ].join('\n');
};

/** La preuve de justesse : les cas réels rejoués, avec leur verdict. */
const rejoues = (processus: Processus, m: Mots): string[] =>
  processus.rejeux.length
    ? [
        '',
        m.casRejoues,
        '',
        ...processus.rejeux.map((r) => {
          const quand = r.date ? `${r.date} — ` : '';
          const verdict = r.verdict === 'conforme' ? m.conforme : `${m.ecart}${m.dp}${dit(r.remarque, m)}`;
          return `- ${quand}${dit(r.cas, m)}${m.dp}${verdict}${rejeuAJour(processus, r) ? '' : ` ${m.ancien}`}.`;
        }),
      ]
    : [];

/**
 * La procédure rédigée d'un processus, processus appelés inclus ; `null` s'il n'existe pas.
 * `image` : le nom du fichier où son schéma est dessiné, posé à côté ; la procédure le montre sous son titre.
 */
export const exporterEnProcedure = (atelier: Atelier, processusId: Id, langue: Langue = 'fr', image: string | null = null): string | null => {
  const liste = processusDiffuses(atelier, processusId);
  if (!liste.length) return null;
  const m = MOTS[langue];
  const nomDe = (id: Id): string | null => {
    const p = atelier.processus[id];
    return p ? titre(p, m) : null;
  };
  return `${liste.map((p, i) => fiche(p, m, nomDe, i > 0, i > 0 ? null : image)).join('\n\n---\n\n')}\n`;
};
