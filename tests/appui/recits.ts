/** Appuis de test : compteur d'identifiants déterministe et récits d'exemple (données fictives). */

import {
  creerActivite,
  creerAppel,
  creerAttente,
  creerCheminDeDecision,
  creerCheminParallele,
  creerDecision,
  creerParallele,
  creerProcessus,
  type Atelier,
  type Etape,
  type GenerateurId,
  type Processus,
} from '@atelier/domaine';

export const compteur = (): GenerateurId => {
  let n = 0;
  return (prefixe) => `${prefixe}-${++n}`;
};

export const processusAvec = (gen: GenerateurId, etapes: readonly Etape[], cadre: Partial<Processus> = {}): Processus => ({
  ...creerProcessus(gen, 'Service'),
  nom: 'Traiter une demande',
  declencheur: 'Demande reçue',
  resultat: 'Demande traitée',
  beneficiaire: 'Le demandeur',
  ...cadre,
  etapes,
});

/** Trois services ; « Accueillir » appelle « Commander » depuis un chemin parallèle. */
export const atelierExemple = (gen: GenerateurId = compteur()): { atelier: Atelier; accueil: Processus; achat: Processus; paie: Processus } => {
  const achat = processusAvec(
    gen,
    [
      creerActivite(gen, 'Acheteur', 'Consulter les fournisseurs référencés'),
      {
        ...creerDecision(gen, 'Acheteur', 'Le montant dépasse-t-il 5 000 € ?'),
        chemins: [
          creerCheminDeDecision(gen, 'Oui', [creerActivite(gen, 'Responsable achats', 'Lancer un appel d’offres')]),
          creerCheminDeDecision(gen, 'Non'),
        ],
      },
      creerActivite(gen, 'Acheteur', 'Émettre le bon de commande'),
    ],
    { nom: 'Commander auprès d’un fournisseur', service: 'Achats' },
  );
  const paie = processusAvec(
    gen,
    [
      creerActivite(gen, 'Comptable', 'Rapprocher la facture et la commande'),
      creerAttente(gen, 'Comptable', 'Prochaine échéance de paiement'),
      creerActivite(gen, 'Trésorier', 'Émettre le virement'),
    ],
    { nom: 'Payer un fournisseur', service: 'Comptabilité' },
  );
  const accueil = processusAvec(
    gen,
    [
      creerActivite(gen, 'Chargé RH', 'Créer le dossier du collaborateur'),
      {
        ...creerParallele(gen),
        chemins: [
          creerCheminParallele(gen, [creerActivite(gen, 'Manager', 'Préparer le plan d’intégration')]),
          creerCheminParallele(gen, [creerAppel(gen, 'Manager', achat.id)]),
          creerCheminParallele(gen, [creerActivite(gen, 'Service informatique', 'Ouvrir les accès')]),
        ],
      },
      creerAttente(gen, 'Manager', 'Jour d’arrivée'),
      creerActivite(gen, 'Manager', 'Accueillir le collaborateur'),
      {
        ...creerDecision(gen, 'Manager', 'La période d’essai est-elle concluante ?'),
        chemins: [
          creerCheminDeDecision(gen, 'Oui'),
          creerCheminDeDecision(gen, 'Non', [creerActivite(gen, 'Chargé RH', 'Notifier la fin de la période d’essai')], {
            libelle: 'Contrat rompu',
          }),
        ],
      },
      creerActivite(gen, 'Chargé RH', 'Faire le bilan d’intégration'),
    ],
    { nom: 'Accueillir un nouveau collaborateur', service: 'Ressources humaines' },
  );
  return { atelier: { processus: { [accueil.id]: accueil, [achat.id]: achat, [paie.id]: paie } }, accueil, achat, paie };
};
