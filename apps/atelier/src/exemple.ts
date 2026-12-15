/** Atelier d'exemple : trois services, quatre processus, données fictives. Sert à découvrir l'outil. */

import {
  creerActivite,
  creerAppel,
  creerAttente,
  creerDocument,
  creerNote,
  creerCheminDeCourse,
  creerCheminDeDecision,
  creerCourse,
  creerEnvoi,
  creerEscalade,
  creerCheminParallele,
  creerCheminInclusif,
  creerDecision,
  creerInclusive,
  creerImprevu,
  creerParallele,
  creerProcessus,
  creerReprise,
  creerSousProcessus,
  type Atelier,
  type GenerateurId,
  type Processus,
  type Reprise,
  reconnaitreAtelier,
} from '@atelier/domaine';

const MOTS = {
  fr: {
    achats: 'Achats', compta: 'Comptabilité', rh: 'Ressources humaines',
    commander: 'Commander auprès d’un fournisseur', besoin: 'Besoin d’achat validé', emise: 'Commande émise', demandeur: 'Le service demandeur',
    acheteur: 'Acheteur', resp: 'Responsable achats', consulter: 'Consulter les fournisseurs référencés', montant: 'Le montant dépasse-t-il 5 000 € ?', oui: 'Oui', non: 'Non', appelOffres: 'Lancer un appel d’offres', bon: 'Émettre le bon de commande',
    payer: 'Payer un fournisseur', facture: 'Facture reçue', paye: 'Fournisseur payé', fournisseur: 'Le fournisseur', comptable: 'Comptable', tresorier: 'Trésorier', rapprocher: 'Rapprocher la facture et la commande', conforme: 'La facture est-elle conforme ?', avoir: 'Demander une facture rectifiée au fournisseur', echeance: 'Prochaine échéance de paiement', virement: 'Émettre le virement', logicielCompta: 'Logiciel comptable', enregistrerPaiement: 'Enregistrer le paiement en comptabilité',
    sansReponse: '15 jours sans réponse', relancer: 'Relancer le fournisseur', rejete: 'Virement rejeté par la banque', prevenir: 'Demander au fournisseur ses coordonnées bancaires', suspendu: 'Paiement suspendu',
    accueillir: 'Accueillir un nouveau collaborateur', contrat: 'Contrat signé', operationnel: 'Collaborateur opérationnel', nouveau: 'Le nouveau collaborateur', chargeRh: 'Chargé RH', manager: 'Manager', dsi: 'Service informatique',
    dossier: 'Créer le dossier du collaborateur', plan: 'Préparer le plan d’intégration', acces: 'Ouvrir les accès', sansAcces: 'Tous les 3 jours sans accès', relancerDsi: 'Relancer le service informatique', jour: 'Jour d’arrivée', accueil: 'Accueillir le collaborateur', essai: 'La période d’essai est-elle concluante ?', notifier: 'Notifier la fin de la période d’essai', rompu: 'Contrat rompu', bilan: 'Faire le bilan d’intégration',
    reference: 'fournisseur référencé', application: 'application du poste',
    poste: 'Que demande le poste ?', surSite: 'Travail sur site', deplacements: 'Déplacements fréquents', generaux: 'Services généraux', badge: 'Commander le badge d’accès', vehicule: 'Attribuer un véhicule de service',
    cloturer: 'Clôturer le mois', finDeMois: 'Chaque dernier jour ouvré du mois', cloture: 'Mois clôturé', direction: 'La direction financière', balance: 'Éditer la balance des comptes', releves: 'Rapprocher les relevés bancaires', regulariser: 'Passer les écritures de régularisation', justifier: 'Justifier les comptes',
    recus: 'Relevés tous reçus ?', releveManquant: 'Relevé bancaire manquant', relevesIncomplets: 'Relevés incomplets', reporter: 'Reporter la clôture et réclamer le relevé', reportee: 'Clôture reportée',
    ecart: 'Un écart de rapprochement dépasse ma délégation', ecartAArbitrer: 'Écart à arbitrer', daf: 'Directeur financier', arbitrer: 'Arbitrer l’écart de rapprochement',
    bonEnvoye: 'Bon de commande', avisDePaiement: 'Fournisseur payé et prévenu', pieceFacture: 'Facture',
    noteSeuil: 'Seuil fixé par la délégation de signature des achats', noteDelai: 'Paiement à 30 jours fin de mois, sauf accord écrit plus court', noteJustifier: 'Chaque compte de bilan au-delà de 10 000 € est justifié par une pièce',
    accuse: 'Accusé de réception', sansAccuse: '5 jours sans accusé de réception', relancerTel: 'Relancer le fournisseur par téléphone',
    question: 'Question d’un fournisseur', repondre: 'Répondre au fournisseur', annulation: 'Besoin annulé', annule: 'Achat annulé', demandeurPartenaire: 'Le demandeur',
  },
  en: {
    achats: 'Purchasing', compta: 'Accounting', rh: 'Human resources',
    commander: 'Order from a supplier', besoin: 'Purchase need approved', emise: 'Order issued', demandeur: 'The requesting department',
    acheteur: 'Buyer', resp: 'Purchasing manager', consulter: 'Consult listed suppliers', montant: 'Is the amount above €5,000?', oui: 'Yes', non: 'No', appelOffres: 'Launch a call for tenders', bon: 'Issue the purchase order',
    payer: 'Pay a supplier', facture: 'Invoice received', paye: 'Supplier paid', fournisseur: 'The supplier', comptable: 'Accountant', tresorier: 'Treasurer', rapprocher: 'Match invoice and order', conforme: 'Does the invoice match?', avoir: 'Ask the supplier for a corrected invoice', echeance: 'Next payment date', virement: 'Issue the transfer', logicielCompta: 'Accounting software', enregistrerPaiement: 'Record the payment in the ledger',
    sansReponse: 'No answer within 15 days', relancer: 'Chase the supplier', rejete: 'Transfer rejected by the bank', prevenir: 'Ask the supplier for bank details', suspendu: 'Payment on hold',
    accueillir: 'Welcome a new employee', contrat: 'Contract signed', operationnel: 'Employee up to speed', nouveau: 'The new employee', chargeRh: 'HR officer', manager: 'Manager', dsi: 'IT department',
    dossier: 'Create the employee file', plan: 'Prepare the onboarding plan', acces: 'Grant access', sansAcces: 'Every 3 days without access', relancerDsi: 'Chase the IT department', jour: 'First day', accueil: 'Welcome the employee', essai: 'Is the probation period successful?', notifier: 'Notify the end of probation', rompu: 'Contract terminated', bilan: 'Review the onboarding',
    reference: 'listed supplier', application: 'application the job needs',
    poste: 'What does the job require?', surSite: 'On-site work', deplacements: 'Frequent travel', generaux: 'Facilities', badge: 'Order the access badge', vehicule: 'Assign a company car',
    cloturer: 'Close the month', finDeMois: 'Every last working day of the month', cloture: 'Month closed', direction: 'The finance department', balance: 'Produce the trial balance', releves: 'Reconcile the bank statements', regulariser: 'Post the adjusting entries', justifier: 'Substantiate the accounts',
    recus: 'All statements in?', releveManquant: 'Bank statement missing', relevesIncomplets: 'Statements incomplete', reporter: 'Postpone the closing and request the statement', reportee: 'Closing postponed',
    ecart: 'A reconciliation gap exceeds my authority', ecartAArbitrer: 'Gap to settle', daf: 'Finance director', arbitrer: 'Settle the reconciliation gap',
    bonEnvoye: 'Purchase order', avisDePaiement: 'Supplier paid and notified', pieceFacture: 'Invoice',
    noteSeuil: 'Threshold set by the purchasing signature delegation', noteDelai: 'Payment at 30 days end of month, unless a shorter written agreement', noteJustifier: 'Every balance-sheet account above €10,000 is backed by a document',
    accuse: 'Acknowledgement', sansAccuse: 'No acknowledgement within 5 days', relancerTel: 'Call the supplier to chase',
    question: 'Question from a supplier', repondre: 'Answer the supplier', annulation: 'Need cancelled', annule: 'Purchase cancelled', demandeurPartenaire: 'The requester',
  },
} as const;

export const atelierDExemple = (gen: GenerateurId, langue: 'fr' | 'en' = 'fr'): { atelier: Atelier; ouvert: string } => {
  const m = MOTS[langue];
  const achat: Processus = {
    ...creerProcessus(gen, m.achats),
    nom: m.commander,
    declencheur: m.besoin,
    resultat: m.emise,
    beneficiaire: m.demandeur,
    etapes: [
      // Chaque fournisseur référencé est consulté, tous en même temps : une activité multi-instance parallèle.
      // Pendant la consultation, un fournisseur peut poser une question : on lui répond sans arrêter de consulter.
      // C'est un message de bordure non interruptif, en pointillés, relié au fournisseur par un flux de message.
      {
        ...creerActivite(gen, m.acheteur, m.consulter),
        repetition: { quoi: m.reference, mode: 'en-meme-temps' },
        imprevus: [{ ...creerImprevu(gen, 'message', m.question, [creerActivite(gen, m.acheteur, m.repondre)]), sansInterrompre: true, partenaire: m.fournisseur }],
      },
      {
        // Une note précise d'où vient le seuil : elle ne change rien au chemin, elle renseigne le lecteur.
        ...creerDecision(gen, m.acheteur, m.montant),
        notes: [creerNote(gen, m.noteSeuil)],
        chemins: [
          // Si le demandeur annule son besoin pendant l'appel d'offres, on l'arrête : un message de bordure interruptif.
          // L'achat annulé, tout s'arrête, même la réponse à un fournisseur encore en cours : une fin qui arrête tout.
          creerCheminDeDecision(gen, m.oui, [
            {
              ...creerActivite(gen, m.resp, m.appelOffres),
              imprevus: [{ ...creerImprevu(gen, 'message', m.annulation, [], { libelle: m.annule, arreteTout: true }), partenaire: m.demandeurPartenaire }],
            },
          ]),
          creerCheminDeDecision(gen, m.non),
        ],
      },
      // Le bon de commande est une pièce que l'activité laisse : le paiement, plus tard, la relira.
      { ...creerActivite(gen, m.acheteur, m.bon), documents: [creerDocument(gen, 'produit', m.bonEnvoye)] },
      // Le bon part vers le fournisseur : une enveloppe pleine, avant l'enveloppe vide de son accusé de réception.
      // Le fournisseur est hors du processus : il a sa piscine, et un flux de message va du bon jusqu'à elle.
      { ...creerEnvoi(gen, m.acheteur, m.bonEnvoye), partenaire: m.fournisseur },
      // Le premier qui arrive : l'accusé de réception, ou cinq jours de silence, et alors on relance.
      {
        ...creerCourse(gen, m.acheteur),
        chemins: [
          { ...creerCheminDeCourse(gen, 'message', m.accuse), partenaire: m.fournisseur },
          creerCheminDeCourse(gen, 'echeance', m.sansAccuse, [creerActivite(gen, m.acheteur, m.relancerTel)]),
        ],
      },
    ],
  };
  // Une reprise : on rapproche, et tant que la facture n'est pas conforme, on la fait rectifier.
  const verification = creerReprise(gen, m.comptable, m.conforme, [
    // Rapprocher, c'est lire deux pièces côte à côte : deux feuilles au-dessus du rectangle.
    { ...creerActivite(gen, m.comptable, m.rapprocher), documents: [creerDocument(gen, 'lu', m.pieceFacture), creerDocument(gen, 'lu', m.bonEnvoye)] },
  ]);
  const conformite: Reprise = {
    ...verification,
    sortie: m.oui,
    retour: m.non,
    // Si le fournisseur tarde à répondre, on le relance, puis on refait le rapprochement : une minuterie de bordure.
    chemins: verification.chemins.map((c, i) =>
      i === 1
        ? { ...c, etapes: [{ ...creerActivite(gen, m.comptable, m.avoir), imprevus: [creerImprevu(gen, 'delai', m.sansReponse, [creerActivite(gen, m.comptable, m.relancer)])] }] }
        : c,
    ),
  };
  const paie: Processus = {
    ...creerProcessus(gen, m.compta),
    nom: m.payer,
    declencheur: m.facture,
    // Une facture qui arrive : le processus part d'un message reçu, le cercle de début porte une enveloppe.
    natureDuDeclencheur: 'message',
    partenaireDuDeclencheur: m.fournisseur,
    // Le paiement fait, on prévient le fournisseur : la fin envoie un message, enveloppe pleine.
    resultat: m.avisDePaiement,
    natureDuResultat: 'message',
    partenaireDuResultat: m.fournisseur,
    beneficiaire: m.fournisseur,
    etapes: [
      conformite,
      creerAttente(gen, m.comptable, m.echeance),
      // Si la banque rejette le virement, le paiement s'arrête là : une erreur de bordure, et une fin à elle.
      {
        ...creerActivite(gen, m.tresorier, m.virement),
        notes: [creerNote(gen, m.noteDelai)],
        imprevus: [creerImprevu(gen, 'echec', m.rejete, [creerActivite(gen, m.tresorier, m.prevenir)], { libelle: m.suspendu })],
      },
      // Un travail que personne ne fait : le logiciel comptable l'enregistre seul.
      creerActivite(gen, m.logicielCompta, m.enregistrerPaiement, 'logiciel'),
    ],
  };
  const accueil: Processus = {
    ...creerProcessus(gen, m.rh),
    nom: m.accueillir,
    declencheur: m.contrat,
    resultat: m.operationnel,
    beneficiaire: m.nouveau,
    etapes: [
      creerActivite(gen, m.chargeRh, m.dossier),
      {
        ...creerParallele(gen),
        chemins: [
          creerCheminParallele(gen, [creerActivite(gen, m.manager, m.plan)]),
          creerCheminParallele(gen, [creerAppel(gen, m.manager, achat.id)]),
          // Les accès s'ouvrent application par application : une activité multi-instance séquentielle.
          // S'ils tardent, le chargé RH relance le service informatique, qui continue son travail :
          // une minuterie de bordure non interruptive, dont le chemin s'achève sur sa propre fin.
          creerCheminParallele(gen, [
            {
              ...creerActivite(gen, m.dsi, m.acces),
              repetition: { quoi: m.application, mode: 'a-la-suite' },
              imprevus: [{ ...creerImprevu(gen, 'relance', m.sansAcces, [creerActivite(gen, m.chargeRh, m.relancerDsi)]), repete: true }],
            },
          ]),
        ],
      },
      // Selon le poste, un badge, un véhicule, ou les deux : une passerelle inclusive, qui n'attend que ce qui a été lancé.
      {
        ...creerInclusive(gen, m.chargeRh, m.poste),
        chemins: [
          creerCheminInclusif(gen, m.surSite, [creerActivite(gen, m.generaux, m.badge)]),
          creerCheminInclusif(gen, m.deplacements, [creerActivite(gen, m.generaux, m.vehicule)]),
        ],
      },
      creerAttente(gen, m.manager, m.jour),
      creerActivite(gen, m.manager, m.accueil),
      {
        ...creerDecision(gen, m.manager, m.essai),
        chemins: [
          creerCheminDeDecision(gen, m.oui),
          creerCheminDeDecision(gen, m.non, [creerActivite(gen, m.chargeRh, m.notifier)], { libelle: m.rompu }),
        ],
      },
      creerActivite(gen, m.chargeRh, m.bilan),
    ],
  };
  // Personne ne lance la clôture : le calendrier s'en charge, le cercle de début porte une horloge.
  const cloture: Processus = {
    ...creerProcessus(gen, m.compta),
    nom: m.cloturer,
    declencheur: m.finDeMois,
    natureDuDeclencheur: 'echeance',
    resultat: m.cloture,
    beneficiaire: m.direction,
    etapes: [
      creerActivite(gen, m.logicielCompta, m.balance, 'logiciel'),
      // Un sous-processus : des étapes du comptable rangées sous un nom, dans un cadre du schéma. Dedans, le comptable
      // fait remonter un écart qui dépasse sa délégation ; le bord du cadre le rattrape, et le directeur financier
      // l'arbitre à côté, sans que la clôture s'arrête. S'il manque un relevé, au contraire, le sous-processus échoue :
      // l'éclair de son bord le rattrape, tout s'arrête dans le cadre, et la clôture est reportée.
      {
        ...creerSousProcessus(gen, m.comptable, m.justifier, [
          creerActivite(gen, '', m.releves),
          { ...creerDecision(gen, '', m.recus), chemins: [creerCheminDeDecision(gen, m.oui), creerCheminDeDecision(gen, m.non, [], { libelle: m.releveManquant, echec: true })] },
          creerEscalade(gen, '', m.ecart),
          creerActivite(gen, '', m.regulariser),
        ]),
        notes: [creerNote(gen, m.noteJustifier)],
        imprevus: [
          creerImprevu(gen, 'escalade', m.ecartAArbitrer, [creerActivite(gen, m.daf, m.arbitrer)]),
          creerImprevu(gen, 'echec', m.relevesIncomplets, [creerActivite(gen, m.comptable, m.reporter)], { libelle: m.reportee }),
        ],
      },
    ],
  };
  return { atelier: { processus: { [accueil.id]: accueil, [achat.id]: achat, [paie.id]: paie, [cloture.id]: cloture } }, ouvert: accueil.id };
};

/** Les identifiants d'un atelier, dans l'ordre où on les rencontre en le parcourant. */
const identifiantsDansLOrdre = (atelier: Atelier): string[] => {
  const ids: string[] = [];
  const parcourir = (valeur: unknown): void => {
    if (Array.isArray(valeur)) return valeur.forEach(parcourir);
    if (typeof valeur !== 'object' || valeur === null) return;
    for (const [cle, v] of Object.entries(valeur)) {
      if (cle === 'id' && typeof v === 'string' && !ids.includes(v)) ids.push(v);
      parcourir(v);
    }
  };
  parcourir(atelier);
  return ids;
};

/** L'atelier où chaque identifiant, en valeur comme en clé, devient son rang : deux exemples tirés à part se comparent alors. */
const sansIdentifiants = (valeur: unknown, rangs: ReadonlyMap<string, string>): unknown => {
  if (typeof valeur === 'string') return rangs.get(valeur) ?? valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => sansIdentifiants(v, rangs));
  if (typeof valeur !== 'object' || valeur === null) return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [rangs.get(cle) ?? cle, sansIdentifiants(v, rangs)]));
};

/** La forme que la mémoire du navigateur rend : l'atelier tout juste né et l'atelier relu se comparent sur le même pied. */
const commeRelu = (atelier: Atelier): Atelier | null => reconnaitreAtelier(JSON.parse(JSON.stringify(atelier)));

/**
 * L'exemple, tant que personne n'y a touché, parle la langue de l'écran : changer de langue le réécrit dans l'autre.
 * Rend l'atelier traduit, avec les mêmes identifiants (le processus ouvert reste ouvert) ; `null` dès que l'atelier
 * n'est plus l'exemple intact de la langue quittée : ce qu'une personne a écrit ne se traduit jamais à sa place.
 */
export const traduireLExemple = (atelier: Atelier, de: 'fr' | 'en', vers: 'fr' | 'en'): Atelier | null => {
  if (de === vers) return null;
  // La référence est l'exemple tiré avec des identifiants numérotés. Ses identifiants et ceux de l'atelier, rencontrés
  // dans le même ordre de parcours, se répondent un à un : l'exemple traduit, tiré à nouveau, reprend ceux de l'atelier.
  let n = 0;
  const numeroter: GenerateurId = (prefixe) => `${prefixe}-${n++}`;
  const reference = commeRelu(atelierDExemple(numeroter, de).atelier);
  const lu = commeRelu(atelier);
  if (!reference || !lu) return null;
  const ordreReference = identifiantsDansLOrdre(reference);
  const ordreAtelier = identifiantsDansLOrdre(lu);
  if (ordreReference.length !== ordreAtelier.length) return null;
  const rangs = (ordre: readonly string[]) => new Map(ordre.map((id, i) => [id, `#${i}`]));
  if (JSON.stringify(sansIdentifiants(reference, rangs(ordreReference))) !== JSON.stringify(sansIdentifiants(lu, rangs(ordreAtelier)))) return null;
  const correspondance = new Map(ordreReference.map((id, i) => [id, ordreAtelier[i]!]));
  let m = 0;
  const reprendre: GenerateurId = (prefixe) => {
    const id = `${prefixe}-${m++}`;
    return correspondance.get(id) ?? id;
  };
  return atelierDExemple(reprendre, vers).atelier;
};
