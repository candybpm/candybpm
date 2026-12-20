/**
 * Ce que le navigateur prête à l'avis : photographier la page, copier l'image, ouvrir la messagerie de la personne.
 * Aucun envoi ici. L'atelier n'appelle pas le réseau : c'est la personne qui envoie, depuis sa propre messagerie.
 */
import { photographierLaPage } from './capture';

/**
 * Brouillée : les robots qui ramassent les adresses lisent la page et le code publié. Ce n'est pas un secret, la personne
 * la voit en préparant son mail. La construction et l'export public refusent de sortir l'adresse en clair.
 */
export const ADRESSE_DES_AVIS = [116, 119, 119, 110, 122, 127, 105, 87, 123, 120, 116, 127, 101, 127, 103, 117, 55, 121, 116, 113]
  .map((n, i) => String.fromCharCode(n ^ (23 + (i % 7))))
  .join('');

/** Au-delà, Windows et certaines messageries coupent le texte sans le dire. */
export const LONGUEUR_DU_LIEN_MAX = 2000;

/** Le lien qui ouvre un mail déjà rempli ; un mail passe à la ligne par CR LF (RFC 6068). */
export const lienDuCourriel = (sujet: string, corps: string): string =>
  `mailto:${ADRESSE_DES_AVIS}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps.replace(/\r?\n/g, '\r\n'))}`;

/** L'ordre compte : Edge et Opera se disent aussi Chrome, et Chrome se dit aussi Safari. */
const NAVIGATEURS: readonly (readonly [string, RegExp])[] = [
  ['Edge', /Edg\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Firefox', /Firefox\/(\d+)/],
  ['Chrome', /Chrome\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari/],
];
const SYSTEMES: readonly (readonly [string, RegExp])[] = [
  ['Windows', /Windows/],
  ['Android', /Android/],
  ['iOS', /iPhone|iPad/],
  ['macOS', /Mac OS X/],
  ['Linux', /Linux/],
];

/** « Chrome 142, Windows » : de quoi refaire le cas, rien qui désigne la personne. Ce qu'on ne reconnaît pas se tait. */
export const navigateurLisible = (agent: string): string => {
  const navigateur = NAVIGATEURS.map(([nom, motif]) => [nom, motif.exec(agent)?.[1]] as const).find(([, version]) => version);
  return [navigateur?.join(' '), SYSTEMES.find(([, motif]) => motif.test(agent))?.[0]].filter(Boolean).join(', ');
};

export interface MoyensDeLAvis {
  readonly navigateur: string;
  readonly photographier: () => Promise<HTMLCanvasElement>;
  /** Copient dans le presse-papiers ; échouent si le navigateur le refuse. */
  readonly copierLImage: (image: Promise<Blob>) => Promise<void>;
  readonly copierLeTexte: (texte: string) => Promise<void>;
  readonly telechargerLImage: (nom: string, image: Blob) => void;
  readonly ouvrirLaMessagerie: (lien: string) => void;
}

const suivreUnLien = (href: string, fichier?: string) => {
  const lien = document.createElement('a');
  lien.href = href;
  if (fichier) lien.download = fichier;
  document.body.append(lien);
  lien.click();
  lien.remove();
};

export const avisDuNavigateur: MoyensDeLAvis = {
  navigateur: navigateurLisible(navigator.userAgent),
  photographier: photographierLaPage,
  // L'image est promise, pas attendue : Safari n'accepte la copie que dans le geste même du clic.
  copierLImage: async (image) => navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]),
  copierLeTexte: async (texte) => navigator.clipboard.writeText(texte),
  telechargerLImage: (nom, image) => {
    const url = URL.createObjectURL(image);
    suivreUnLien(url, nom);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  ouvrirLaMessagerie: (lien) => suivreUnLien(lien),
};
