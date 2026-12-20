import { useEffect, useRef } from 'react';
import { useTextes, type Langue } from '../textes/langue';
import { Icone } from './Icone';

/** La version construite dans la page (vite.config.ts) ; dans les tests, il n'y en a pas. */
const VERSION = typeof __VERSION__ === 'undefined' ? null : __VERSION__;
export const NUMERO = VERSION?.numero ?? 'dev';

/** Le texte anglais de la licence, celui qui fait foi ; la même adresse que dans LICENSE.md. */
export const ADRESSE_DE_LA_LICENCE = 'https://polyformproject.org/licenses/shield/1.0.0';

/** Une page construite à partir de l'atelier, sous d'autres conditions, dit les siennes à la construction. */
const CONDITIONS = typeof __CONDITIONS__ === 'undefined' ? null : __CONDITIONS__;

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
 */
export const Version = ({ langue }: { langue: Langue }) => {
  const t = useTextes();
  const menu = useRef<HTMLDetailsElement>(null);
  const conditions = CONDITIONS?.[langue] ?? { ...t.version.licence, lien: { lire: t.version.lireLaLicence, adresse: ADRESSE_DE_LA_LICENCE } };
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

  return (
    <details ref={menu} className="group sm:relative">
      <summary className="flex cursor-pointer list-none items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums tracking-wide text-encre-douce ring-1 ring-inset ring-trait transition-colors hover:bg-creux hover:text-encre group-open:bg-creux group-open:text-encre [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true">{t.version.pastille(NUMERO)}</span>
        <span className="sr-only">{t.version.nom(NUMERO)}</span>
      </summary>
      {/* Sur un téléphone, elle se cale sur la barre, toute la largeur : accrochée à la pastille, elle sortirait de l'écran. */}
      <div className="apparait absolute inset-x-3 z-30 mt-2 sm:left-0 sm:right-auto sm:w-[18.5rem] overflow-hidden rounded-2xl border border-trait bg-feuille shadow-lg">
        {/* Le ruban sucré de candyBPM, en haut de la carte : un trait sur toute la largeur, jamais sur le côté. */}
        <span aria-hidden="true" className="block h-[3px] w-full" style={{ background: 'linear-gradient(90deg, var(--sucre), var(--sucre-second) 55%, #4338ca)' }} />
        <div className="px-4 pb-4 pt-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-encre-douce">{t.version.titre}</p>
          <p className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-encre">{NUMERO}</p>
          <p className="text-[12.5px] text-encre-douce">
            {VERSION ? t.version.construite(jourLisible(VERSION.construite, langue)) : t.version.developpement}
          </p>
          <p className="mt-3 border-t border-trait pt-3 text-[12.5px] leading-snug text-encre-douce">{t.version.horsLigne}</p>
          <a
            href={adresseDeVerification(NUMERO, langue)}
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
          <p className="mt-3 border-t border-trait pt-3 text-[12.5px] leading-snug text-encre-douce">
            <strong className="font-semibold text-encre">{conditions.titre}</strong> {conditions.texte}{' '}
            {conditions.lien && (
              <a href={conditions.lien.adresse} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-accent underline underline-offset-2">
                {conditions.lien.lire}
                <span className="sr-only"> {t.version.nouvelOnglet}</span>
              </a>
            )}
          </p>
        </div>
      </div>
    </details>
  );
};
