import { createContext, useContext, type ReactNode, type Ref } from 'react';
import { EN_TETE } from './boutons';
import { Icone } from './Icone';
import type { NomDIcone } from './icones-lucide';
import { rendreLeFocusAuMenu, useMenu } from './menu';

const Refermer = createContext<() => void>(() => undefined);
/** Pour une entrée qui n'est pas un simple bouton : referme le menu où elle se trouve. */
export const useRefermer = (): (() => void) => useContext(Refermer);

/**
 * Un menu de l'en-tête. La barre ne montre que ce qui sert à chaque instant ; le reste se range ici, chaque entrée
 * disant à quoi elle sert. Ce qu'il contient reste monté, refermé : une fenêtre ouverte depuis une entrée y survit.
 */
export const MenuDEnTete = ({ titre, icone, marque, aDroite = false, repere, dataGuide, children }: {
  titre: string;
  icone?: NomDIcone;
  /** À côté du titre, menu fermé : ce qui attend dedans. */
  marque?: ReactNode;
  /** Le menu est au bout de la barre : il s'ouvre vers la gauche. */
  aDroite?: boolean;
  /** Le nom par lequel on retrouve ce menu dans la page. */
  repere: string;
  dataGuide?: string;
  children: ReactNode;
}) => {
  const { menu, refermer } = useMenu();
  return (
    <details ref={menu} data-menu={repere} data-guide={dataGuide} className="group sm:relative">
      <summary className={`${EN_TETE} cursor-pointer list-none group-open:bg-creux group-open:text-encre [&::-webkit-details-marker]:hidden`}>
        {icone && <Icone nom={icone} />}
        {titre}
        {marque}
        <Icone nom="chevron-down" taille={14} className="transition-transform group-open:rotate-180" />
      </summary>
      {/* Sur un téléphone, il se cale sur la barre, toute la largeur : accroché à son bouton, il sortirait de l'écran.
          Il passe devant un panneau latéral (z-40), derrière la carte du guide et les fenêtres. */}
      <div className={`apparait absolute inset-x-3 z-[42] mt-1.5 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border border-trait bg-feuille p-1.5 shadow-lg sm:w-[21rem] ${aDroite ? 'sm:left-auto sm:right-0' : 'sm:left-0 sm:right-auto'}`}>
        <Refermer.Provider value={refermer}>{children}</Refermer.Provider>
      </div>
    </details>
  );
};

/** La forme d'une entrée, pour celles qui ne sont pas des boutons. */
export const ENTREE = 'flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-creux disabled:opacity-45 disabled:hover:bg-transparent';

/** Ce que montre une entrée : son signe, son nom, à quoi elle sert, et ce qui y attend. */
export const DansLEntree = ({ icone, titre, aide, marque, danger = false }: { icone?: NomDIcone | undefined; titre: ReactNode; aide?: string | undefined; marque?: ReactNode; danger?: boolean }) => (
  <>
    {icone && <Icone nom={icone} className={`mt-0.5 ${danger ? 'text-[var(--sym-fin)]' : 'text-encre-douce'}`} />}
    <span className="min-w-0 flex-1">
      <span className={`block break-words text-[14px] font-medium ${danger ? 'text-[var(--sym-fin)]' : 'text-encre'}`}>{titre}{marque}</span>
      {aide && <span className="block text-[13px] leading-snug text-encre-douce">{aide}</span>}
    </span>
  </>
);

/**
 * Une entrée du menu. Le menu se referme et rend le focus à son bouton avant d'agir : la fenêtre qui s'ouvre saura où
 * le rendre à son tour. `surClic` reçoit ce bouton, seul à être encore à l'écran.
 */
export const Entree = ({ surClic, refBouton, attributs, ...contenu }: Parameters<typeof DansLEntree>[0] & {
  surClic: (depuis: HTMLElement) => void;
  refBouton?: Ref<HTMLButtonElement>;
  attributs?: React.ButtonHTMLAttributes<HTMLButtonElement> & Readonly<Record<`data-${string}`, string | undefined>>;
}) => {
  const refermer = useRefermer();
  return (
    <button
      ref={refBouton}
      type="button"
      {...attributs}
      onClick={(e) => {
        const bouton = rendreLeFocusAuMenu(e.currentTarget) ?? e.currentTarget;
        refermer();
        surClic(bouton);
      }}
      className={ENTREE}
    >
      <DansLEntree {...contenu} />
    </button>
  );
};

/** Des entrées qui vont ensemble, séparées des autres par un trait ; leur titre, s'il aide à les lire. */
export const Rubrique = ({ titre, children }: { titre?: string; children: ReactNode }) => (
  <div role={titre ? 'group' : undefined} aria-label={titre} className="border-t border-trait py-1.5 first:border-t-0 first:pt-0 last:pb-0 empty:hidden">
    {titre && <p aria-hidden="true" className="px-3 pb-1 pt-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-encre-douce">{titre}</p>}
    {children}
  </div>
);
