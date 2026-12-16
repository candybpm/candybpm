import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MoyensDeLAvis } from '../adaptateurs/avis';
import { useTextes, type Langue } from '../textes/langue';
import { Avis } from './Avis';
import { Icone } from './Icone';

/** La version construite dans la page (vite.config.ts) ; dans les tests, il n'y en a pas. */
const VERSION = typeof __VERSION__ === 'undefined' ? null : __VERSION__;

/** Le site public : c'est lui qui dit si une version plus récente existe. La page, elle, n'appelle jamais le réseau. */
const SITE = 'https://candybpm.com';

/** L'adresse de la vérification, dans la langue de l'écran, avec le numéro de cette version. */
export const adresseDeVerification = (numero: string, langue: Langue): string =>
  `${SITE}${langue === 'en' ? '/en' : ''}/version/?v=${encodeURIComponent(numero)}`;

const jourLisible = (jour: string, langue: Langue): string =>
  new Date(`${jour}T12:00:00`).toLocaleDateString(langue === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * La version de la page, discrète à côté du nom ; un clic ouvre « À propos ». Un fichier téléchargé vit des mois
 * sur un poste : la vérification se fait à la demande, en ouvrant le site dans un nouvel onglet. Rien ne part tout seul.
 * C'est aussi là, et seulement là, qu'on donne son avis : une ligne, hors du chemin de qui raconte un processus.
 */
export const Version = ({ langue, avis }: { langue: Langue; avis?: MoyensDeLAvis | undefined }) => {
  const t = useTextes();
  const menu = useRef<HTMLDetailsElement>(null);
  const [donneSonAvis, ouvrirLAvis] = useState(false);
  const [commentaire, commenter] = useState('');
  // Comme les autres menus : il se referme quand on clique ailleurs ou qu'on appuie sur Échap.
  useEffect(() => {
    const fermer = (e: Event) => {
      const dehors = e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current?.contains(e.target as Node);
      if (!dehors || !menu.current?.open) return;
      menu.current.removeAttribute('open');
      if (e instanceof KeyboardEvent) menu.current.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('pointerdown', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, []);

  const numero = VERSION?.numero ?? 'dev';
  const fermerLAvis = useCallback(() => {
    ouvrirLAvis(false);
    menu.current?.querySelector('summary')?.focus();
  }, []);
  return (
    <details ref={menu} className="group relative">
      <summary className="flex cursor-pointer list-none items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums tracking-wide text-encre-douce ring-1 ring-inset ring-trait transition-colors hover:bg-creux hover:text-encre group-open:bg-creux group-open:text-encre [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true">{t.version.pastille(numero)}</span>
        <span className="sr-only">{t.version.nom(numero)}</span>
      </summary>
      <div className="apparait absolute left-0 z-30 mt-2 w-[18.5rem] overflow-hidden rounded-2xl border border-trait bg-feuille shadow-lg">
        {/* Le ruban sucré de candyBPM, en haut de la carte : un trait sur toute la largeur, jamais sur le côté. */}
        <span aria-hidden="true" className="block h-[3px] w-full" style={{ background: 'linear-gradient(90deg, #e6096b, #e8590c 55%, #4338ca)' }} />
        <div className="px-4 pb-4 pt-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-encre-douce">{t.version.titre}</p>
          <p className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-encre">{numero}</p>
          <p className="text-[12.5px] text-encre-douce">
            {VERSION ? t.version.construite(jourLisible(VERSION.construite, langue)) : t.version.developpement}
          </p>
          <p className="mt-3 border-t border-trait pt-3 text-[12.5px] leading-snug text-encre-douce">{t.version.horsLigne}</p>
          <a
            href={adresseDeVerification(numero, langue)}
            target="_blank"
            rel="noopener noreferrer"
            title={t.version.verifierAide}
            onClick={() => menu.current?.removeAttribute('open')}
            className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-accent px-3.5 py-2.5 text-[13.5px] font-medium text-feuille no-underline transition-opacity hover:opacity-90"
          >
            <span>
              {t.version.verifier}
              <span className="sr-only"> — {t.version.verifierAide}</span>
            </span>
            <Icone nom="arrow-up-right" />
          </a>
          <p className="mt-2.5 text-[12px] leading-snug text-encre-douce">{t.version.avant}</p>
          {avis && (
            <button
              type="button"
              onClick={() => {
                menu.current?.removeAttribute('open');
                ouvrirLAvis(true);
              }}
              className="mt-3 flex w-full items-center gap-2 border-t border-trait pt-3 text-left text-[13.5px] font-medium text-accent hover:underline"
            >
              <Icone nom="mail" taille={15} />
              {t.avis.titre}
            </button>
          )}
        </div>
      </div>
      {avis && donneSonAvis && createPortal(<Avis numero={numero} moyens={avis} commentaire={commentaire} ecrire={commenter} surFermer={fermerLAvis} />, document.body)}
    </details>
  );
};
