import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Atelier, type Props } from './Atelier';
import { langueDeLAdresse } from './adaptateurs/adresse';
import { avisDuNavigateur } from './adaptateurs/avis';
import { dossiersDuNavigateur } from './adaptateurs/dossier-partage';
import { aujourdhuiDuNavigateur, maintenantDuNavigateur } from './adaptateurs/horloge';
import { identifiantsDuNavigateur } from './adaptateurs/identifiants';
import { garder, garderApparence, garderSignataire, memoireDuGuide, relire, relireApparence, relireSignataire } from './adaptateurs/memoire-locale';
import { pleinEcranDuNavigateur } from './adaptateurs/plein-ecran';
import { telechargerDansLeNavigateur } from './adaptateurs/telechargement';
import { atelierDExemple, traduireLExemple } from './exemple';

/**
 * Branche l'atelier sur le navigateur et le montre dans la page. `enPlus` sert à une page bâtie sur l'atelier, qui lui
 * ajoute quelque chose sans le recopier ; la page de l'atelier n'ajoute rien. `sansExemples` : au premier lancement,
 * l'atelier est vide ; les exemples restent à un clic, dans la liste des processus.
 */
export const monterLAtelier = (enPlus: Partial<Props> = {}, { sansExemples = false }: { readonly sansExemples?: boolean } = {}): void => {
  // La langue que l'adresse demande (?lang=en, depuis le site anglais) passe avant celle du navigateur et de la dernière visite.
  const demandee = langueDeLAdresse(location.search);
  const apparence = demandee ? { ...relireApparence(), langue: demandee } : relireApparence();
  const relu = relire();
  // L'exemple gardé d'une visite en français, rouvert depuis le site anglais, passe en anglais s'il est resté intact.
  const garde = relu && (traduireLExemple(relu, apparence.langue === 'fr' ? 'en' : 'fr', apparence.langue) ?? relu);
  const exemple = garde || sansExemples ? null : atelierDExemple(identifiantsDuNavigateur, apparence.langue);
  const racine = document.getElementById('racine');

  if (racine)
    createRoot(racine).render(
      <StrictMode>
        <Atelier
          depart={garde ?? exemple?.atelier ?? { processus: {} }}
          ouvert={exemple?.ouvert ?? null}
          gen={identifiantsDuNavigateur}
          garder={garder}
          apparence={apparence}
          garderApparence={garderApparence}
          telecharger={telechargerDansLeNavigateur}
          aujourdhui={aujourdhuiDuNavigateur}
          maintenant={maintenantDuNavigateur}
          signataire={relireSignataire()}
          garderSignataire={garderSignataire}
          pleinEcran={pleinEcranDuNavigateur}
          moyensDeLAvis={avisDuNavigateur}
          dossiers={dossiersDuNavigateur()}
          guide={memoireDuGuide}
          {...enPlus}
        />
      </StrictMode>,
    );
};
