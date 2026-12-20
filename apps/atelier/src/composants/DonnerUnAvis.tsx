import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MoyensDeLAvis } from '../adaptateurs/avis';
import { useTextes } from '../textes/langue';
import { Avis } from './Avis';
import { Icone } from './Icone';
import { NUMERO } from './Version';

/**
 * Le bouton qui ouvre la fenêtre d'avis, toujours en vue dans l'en-tête : au début de la vie de l'outil, ce que disent
 * les personnes compte plus que tout. Il n'interrompt jamais : ni bulle, ni rappel. Le texte commencé est gardé ici.
 */
export const DonnerUnAvis = ({ moyens }: { moyens: MoyensDeLAvis }) => {
  const t = useTextes();
  const bouton = useRef<HTMLButtonElement>(null);
  const [ouvert, ouvrir] = useState(false);
  const [commentaire, commenter] = useState('');
  const fermer = useCallback(() => {
    ouvrir(false);
    bouton.current?.focus();
  }, []);
  return (
    <>
      <button ref={bouton} type="button" onClick={() => ouvrir(true)} title={t.avis.bouton} aria-label={t.avis.titre} className="bouton-avis">
        <Icone nom="message-circle-heart" />
        {/* Sur un téléphone, le cœur reste seul : le bouton garde son nom pour qui ne le voit pas. */}
        <span className="hidden min-[480px]:inline">{t.avis.titre}</span>
      </button>
      {ouvert && createPortal(<Avis numero={NUMERO} moyens={moyens} commentaire={commentaire} ecrire={commenter} surFermer={fermer} />, document.body)}
    </>
  );
};
