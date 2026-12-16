import { useEffect, useId, useRef, useState } from 'react';
import { ADRESSE_DES_AVIS, LONGUEUR_DU_LIEN_MAX, lienDuCourriel, type MoyensDeLAvis } from '../adaptateurs/avis';
import { HORS_CAPTURE } from '../adaptateurs/capture';
import { useTextes } from '../textes/langue';
import { Capture } from './Capture';
import { Icone } from './Icone';

const DISCRET = 'rounded-full px-3.5 py-1.5 text-[13.5px] font-medium text-encre-douce hover:bg-creux hover:text-encre';
const PRINCIPAL = 'bouton-sucre rounded-full px-4 py-2 text-[13.5px] font-semibold text-white disabled:opacity-35';
const FICHIER = 'candybpm-capture.png';

/** Le mail préparé : son texte, l'image si on en a joint une, et si elle est bien dans le presse-papiers. */
interface Prepare {
  readonly corps: string;
  readonly image: Promise<Blob> | null;
  readonly copiee: boolean;
}

const enPng = (toile: HTMLCanvasElement): Promise<Blob> =>
  new Promise((rendre, refuser) => toile.toBlob((b) => (b ? rendre(b) : refuser(new Error('image vide'))), 'image/png'));

/**
 * Donner un avis : une phrase, une capture si la personne le veut, et sa messagerie s'ouvre, le mail déjà écrit.
 * Rien ne part d'ici. La capture n'est prise que si on la demande, et le texte ajouté se lit avant de partir.
 */
export const Avis = ({
  numero,
  moyens,
  commentaire,
  ecrire,
  surFermer,
}: {
  numero: string;
  moyens: MoyensDeLAvis;
  /** Gardé par l'appelant : une fenêtre fermée par mégarde ne perd pas ce qu'on a écrit. */
  commentaire: string;
  ecrire: (texte: string) => void;
  surFermer: () => void;
}) => {
  const t = useTextes();
  const [joindre, vouloirJoindre] = useState(false);
  const [photo, montrer] = useState<HTMLCanvasElement | null>(null);
  const [rate, constaterRate] = useState(false);
  const [prepare, preparer] = useState<Prepare | null>(null);
  const [fait, dire] = useState('');
  const idTitre = useId();
  const idTexte = useId();
  const idAide = useId();
  const cadre = useRef<HTMLFormElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const titre = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return surFermer();
      if (e.key !== 'Tab' || !cadre.current) return;
      // La tabulation tourne dans la fenêtre : la page derrière attend.
      const cibles = [...cadre.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, canvas')];
      const bout = e.shiftKey ? cibles[0] : cibles.at(-1);
      if (document.activeElement !== bout && cadre.current.contains(document.activeElement)) return;
      e.preventDefault();
      (e.shiftKey ? cibles.at(-1) : cibles[0])?.focus();
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [surFermer]);

  // La seconde vue remplace la première : le focus va à son titre, pour qu'elle se lise.
  useEffect(() => void (prepare && titre.current?.focus()), [prepare !== null]);

  // La photo se prend quand la case est cochée, jamais avant ; décochée, elle disparaît.
  useEffect(() => {
    if (!joindre) return;
    let encore = true;
    moyens.photographier().then(
      (p) => encore && montrer(p),
      () => {
        if (!encore) return;
        constaterRate(true);
        vouloirJoindre(false);
      },
    );
    return () => {
      encore = false;
    };
  }, [joindre, moyens]);

  const contexte = [`candyBPM ${numero}`, moyens.navigateur, t.avis.langue, `${window.innerWidth}\u00a0×\u00a0${window.innerHeight}`].filter(Boolean).join(' · ');
  const corpsAvec = (mentionDeLImage: string) => [commentaire.trim(), mentionDeLImage, contexte].filter(Boolean).join('\n\n');
  const tropLong = lienDuCourriel(t.avis.sujet, corpsAvec(t.avis.aJoindre(FICHIER))).length > LONGUEUR_DU_LIEN_MAX;

  const telecharger = async (image: Promise<Blob>) => moyens.telechargerLImage(FICHIER, await image);
  const ecrireLeMail = async () => {
    const image = photo && toile.current ? enPng(toile.current) : null;
    let copiee = false;
    if (image)
      try {
        await moyens.copierLImage(image);
        copiee = true;
      } catch {
        await telecharger(image).catch(() => undefined);
      }
    const corps = corpsAvec(image ? (copiee ? t.avis.aColler : t.avis.aJoindre(FICHIER)) : '');
    preparer({ corps, image, copiee });
    moyens.ouvrirLaMessagerie(lienDuCourriel(t.avis.sujet, corps));
  };
  const copier = (geste: Promise<void>, reussi: string) => geste.then(() => dire(reussi), () => dire(t.avis.copieRefusee));

  return (
    <div {...{ [HORS_CAPTURE]: '' }} className="fixed inset-0 z-50 grid place-items-center bg-encre/40 p-4 backdrop-blur-[2px]">
      <form
        ref={cadre}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        onSubmit={(e) => e.preventDefault()}
        // Annuler une frappe, ici, n'annule pas un geste du récit derrière la fenêtre.
        onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.stopPropagation()}
        className={`apparait flex max-h-[94vh] w-full flex-col overflow-hidden rounded-3xl border border-trait bg-feuille shadow-feuille ${photo && !prepare ? 'max-w-4xl' : 'max-w-lg'}`}
      >
        {/* Le ruban sucré de candyBPM, comme sur la carte « À propos ». */}
        <span aria-hidden="true" className="ruban-sucre block h-1 w-full shrink-0" />
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5 pt-5">
          <h2 id={idTitre} ref={titre} tabIndex={-1} className="flex items-center gap-3 text-[20px] font-semibold tracking-tight text-encre outline-none">
            <span className="bouton-sucre grid h-10 w-10 shrink-0 place-items-center rounded-full text-white">
              <Icone nom={prepare ? 'check' : 'message-circle-heart'} taille={20} />
            </span>
            {prepare ? t.avis.pret : t.avis.titre}
          </h2>

          {prepare ? (
            <>
              <p className="mt-3 text-[14px] leading-relaxed text-encre">{prepare.image ? (prepare.copiee ? t.avis.collez : t.avis.joignez(FICHIER)) : t.avis.envoyez}</p>
              <p className="mt-4 border-t border-trait pt-3 text-[13px] leading-relaxed text-encre-douce">
                {t.avis.sansMessagerie} <span className="select-all font-medium text-encre">{ADRESSE_DES_AVIS}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => void copier(moyens.copierLeTexte(prepare.corps), t.avis.texteCopie)} className={`${DISCRET} border border-trait`}>
                  {t.avis.copierLeTexte}
                </button>
                {prepare.copiee && (
                  <button type="button" onClick={() => void copier(moyens.copierLImage(prepare.image!), t.avis.imageCopiee)} className={`${DISCRET} border border-trait`}>
                    {t.avis.copierLImage}
                  </button>
                )}
                {prepare.image && (
                  <button type="button" onClick={() => void telecharger(prepare.image!)} className={`${DISCRET} border border-trait`}>
                    {t.avis.telechargerLImage}
                  </button>
                )}
              </div>
              <p role="status" className="mt-2 min-h-5 text-[13px] text-encre-douce">
                {fait}
              </p>
            </>
          ) : (
            <>
              <label htmlFor={idTexte} className="mt-4 block text-[15px] font-medium text-encre">
                {t.avis.question}
              </label>
              <p id={idAide} className="mt-0.5 text-[13.5px] leading-relaxed text-encre-douce">
                {t.avis.questionAide}
              </p>
              <textarea
                id={idTexte}
                aria-describedby={idAide}
                autoFocus
                rows={photo ? 2 : 4}
                value={commentaire}
                onChange={(e) => ecrire(e.target.value)}
                className="champ-avis mt-2.5 block w-full resize-y rounded-2xl border border-trait-fort bg-papier px-4 py-3 text-[14.5px] font-normal leading-relaxed text-encre focus:border-accent"
              />
              <p role="status" className="text-[13px] text-chaud">
                {tropLong ? t.avis.tropLong : rate ? t.avis.captureRatee : ''}
              </p>
              <label className="mt-3 flex cursor-pointer gap-3 rounded-2xl bg-creux px-4 py-3 text-[14px] text-encre">
                <input
                  type="checkbox"
                  checked={joindre}
                  onChange={(e) => {
                    constaterRate(false);
                    montrer(null);
                    vouloirJoindre(e.target.checked);
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-(--accent)"
                />
                <span>
                  {t.avis.joindre}
                  <span className="block text-[13px] text-encre-douce">{t.avis.joindreAide}</span>
                </span>
              </label>
              {photo && <Capture photo={photo} toile={toile} />}
              <p className="mt-4 border-t border-trait pt-3 text-[13px] leading-relaxed text-encre-douce">
                {t.avis.contexte(contexte)} {t.avis.rienNePart}
              </p>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-trait px-6 py-3.5">
          {prepare ? (
            <button
              type="button"
              onClick={() => {
                ecrire('');
                surFermer();
              }}
              className={PRINCIPAL}
            >
              {t.avis.terminer}
            </button>
          ) : (
            <>
              <button type="button" onClick={surFermer} className={DISCRET}>
                {t.avis.annuler}
              </button>
              <button type="button" disabled={!commentaire.trim() || tropLong || (joindre && !photo)} onClick={() => void ecrireLeMail()} className={PRINCIPAL}>
                {t.avis.valider}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
};
