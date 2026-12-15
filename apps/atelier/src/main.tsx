import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Atelier } from './Atelier';
import { dossiersDuNavigateur } from './adaptateurs/dossier-partage';
import { aujourdhuiDuNavigateur, maintenantDuNavigateur } from './adaptateurs/horloge';
import { identifiantsDuNavigateur } from './adaptateurs/identifiants';
import { garder, garderApparence, garderSignataire, relire, relireApparence, relireSignataire } from './adaptateurs/memoire-locale';
import { pleinEcranDuNavigateur } from './adaptateurs/plein-ecran';
import { telechargerDansLeNavigateur } from './adaptateurs/telechargement';
import { atelierDExemple } from './exemple';
import './styles.css';

const apparence = relireApparence();
const garde = relire();
const exemple = garde ? null : atelierDExemple(identifiantsDuNavigateur, apparence.langue);
const racine = document.getElementById('racine');

if (racine)
  createRoot(racine).render(
    <StrictMode>
      <Atelier
        depart={garde ?? exemple!.atelier}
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
        dossiers={dossiersDuNavigateur()}
      />
    </StrictMode>,
  );
