import type { Disposition, GrapheDeFlux } from '@atelier/projections';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { couleursDuJour, texteXml } from '../adaptateurs/image-svg';
import { FournisseurDeTextes, TEXTES, type Langue } from '../textes/langue';
import { Schema } from './Schema';
import type { Teintes } from './teintes';

const SVG = 'http://www.w3.org/2000/svg';
const POLICE = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Ce qui ne sert qu'à la page : le clavier, la souris, le lecteur d'écran, le repérage des tests. */
const DE_LA_PAGE = /^(class|style|role|tabindex|aria-.*|data-.*)$/;

/**
 * Le schéma en image, pour un README, un wiki ou un document : le dessin de l'écran, par le même composant, sans rien
 * de choisi. Toujours aux couleurs du jour, sur fond plein : il reste lisible sur une page sombre. Le fichier se suffit :
 * aucune variable, aucune classe, rien à charger.
 */
export const schemaEnSvg = ({ graphe, disposition, nomsAppeles, teintes, titre, langue }: {
  readonly graphe: GrapheDeFlux;
  readonly disposition: Disposition;
  readonly nomsAppeles: ReadonlyMap<string, string>;
  readonly teintes: Teintes;
  readonly titre: string;
  readonly langue: Langue;
}): string => {
  const atelier = document.createElement('div');
  const racine = createRoot(atelier);
  flushSync(() =>
    racine.render(
      <FournisseurDeTextes value={TEXTES[langue]}>
        <Schema graphe={graphe} disposition={disposition} nomsAppeles={nomsAppeles} teintes={teintes} choisi={null} surChoix={() => undefined} nomsDansLesBandes />
      </FournisseurDeTextes>,
    ),
  );
  // À l'écran, les noms des acteurs sont un second dessin, qui reste en vue au défilement ; ici, les deux n'en font qu'un.
  const [acteurs, schema] = [...atelier.querySelectorAll('svg')].map((s) => s.cloneNode(true) as SVGSVGElement) as [SVGSVGElement, SVGSVGElement];
  racine.unmount();
  schema.append(...acteurs.childNodes);

  for (const inutile of schema.querySelectorAll('.halo, [data-arret-du-cadre]')) inutile.remove();
  for (const el of [schema, ...schema.querySelectorAll('*')])
    for (const nom of el.getAttributeNames()) if (DE_LA_PAGE.test(nom)) el.removeAttribute(nom);

  const nom = document.createElementNS(SVG, 'title');
  nom.textContent = titre;
  const fond = document.createElementNS(SVG, 'rect');
  for (const [cle, valeur] of [['width', '100%'], ['height', '100%'], ['fill', 'var(--fond, #fff)']] as const) fond.setAttribute(cle, valeur);
  schema.prepend(nom, fond);
  schema.setAttribute('role', 'img');
  schema.setAttribute('font-family', POLICE);
  return `${couleursDuJour(texteXml(schema))}\n`;
};
