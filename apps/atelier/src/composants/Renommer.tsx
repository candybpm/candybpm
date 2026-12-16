import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { emploisDuNom, nomsEmployes, nomsProches, phrasesQuiCitent, rejeuxPerimes, renommer, reunitDeuxNoms, type Atelier, type EndroitDuNom } from '@atelier/domaine';
import { useTextes } from '../textes/langue';
import { Icone } from './Icone';

const cleDe = (e: EndroitDuNom) => `${e.role}:${e.processusId}`;

const CHAMP = 'mt-1 block w-full min-w-0 rounded-lg border border-trait-fort bg-papier px-3 py-2 text-[14px] text-encre focus:border-accent';
const DISCRET = 'rounded-lg px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-doux';

/**
 * Renommer partout, sans automatisme : la personne choisit le nom, écrit le nouveau, puis coche un à un les endroits
 * où il s'applique. Rien n'est coché d'avance, les noms qui se ressemblent ne sont qu'une question, et ce que le
 * geste entraîne (deux couloirs réunis, des cas à rejouer, des phrases inchangées) se lit avant de valider.
 */
export const Renommer = ({
  atelier,
  nomDeDepart = '',
  surValider,
  surFermer,
}: {
  atelier: Atelier;
  nomDeDepart?: string;
  surValider: (ancien: string, nouveau: string, endroits: readonly EndroitDuNom[]) => void;
  surFermer: () => void;
}) => {
  const t = useTextes();
  const [ancien, choisirAncien] = useState(nomDeDepart);
  const [nouveau, ecrireNouveau] = useState('');
  const [coches, cocher] = useState<ReadonlySet<string>>(new Set());
  const idTitre = useId();
  const idTexte = useId();
  const idNoms = useId();
  const cadre = useRef<HTMLFormElement>(null);
  // Le focus revient, à la fermeture, là d'où la fenêtre a été ouverte.
  const [origine] = useState(() => document.activeElement);

  const noms = useMemo(() => nomsEmployes(atelier).sort((a, b) => a.localeCompare(b, t.langue)), [atelier, t]);
  const proches = useMemo(() => nomsProches(atelier), [atelier]);
  const emplois = useMemo(() => (ancien ? emploisDuNom(atelier, ancien) : []), [atelier, ancien]);
  const phrases = useMemo(
    () => (ancien ? [...new Set([...new Set(emplois.map((e) => e.processusId))].flatMap((id) => phrasesQuiCitent(atelier.processus[id]!, ancien)))] : []),
    [atelier, ancien, emplois],
  );
  const choisis = emplois.filter((e) => coches.has(cleDe(e)));
  const vers = nouveau.trim();
  const pret = renommer(atelier, ancien, nouveau, choisis);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return surFermer();
      if (e.key !== 'Tab' || !cadre.current) return;
      // La tabulation tourne dans la fenêtre : la page derrière attend.
      const cibles = [...cadre.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, summary')];
      const bout = e.shiftKey ? cibles[0] : cibles.at(-1);
      if (document.activeElement !== bout && cadre.current.contains(document.activeElement)) return;
      e.preventDefault();
      (e.shiftKey ? cibles.at(-1) : cibles[0])?.focus();
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [surFermer]);
  useEffect(() => () => void (origine instanceof HTMLElement && origine.isConnected && origine.focus()), [origine]);

  /** Changer de nom à remplacer remet tout à décocher : les cases valaient pour l'autre. */
  const partirDe = (nom: string, propose = '') => {
    choisirAncien(nom);
    ecrireNouveau(propose);
    cocher(new Set());
  };
  const basculer = (cle: string) =>
    cocher((c) => {
      const suite = new Set(c);
      if (!suite.delete(cle)) suite.add(cle);
      return suite;
    });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-encre/40 p-4 backdrop-blur-[2px]">
      <form
        ref={cadre}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitre}
        aria-describedby={idTexte}
        // Entrée dans un champ ne valide pas : on ne renomme qu'en cliquant le bouton qui dit ce qu'il va faire.
        onSubmit={(e) => e.preventDefault()}
        className="apparait flex max-h-[min(46rem,92vh)] w-full max-w-xl flex-col rounded-2xl border border-trait bg-feuille shadow-feuille"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <h2 id={idTitre} className="flex items-center gap-2 text-[16px] font-semibold text-encre">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-doux text-accent">
              <Icone nom="pencil" taille={16} />
            </span>
            {t.renommer.titre}
          </h2>
          <p id={idTexte} className="mt-2 text-[14px] leading-relaxed text-encre-douce">
            {t.renommer.explication}
          </p>

          {!ancien && proches.length > 0 && (
            <section aria-label={t.renommer.proches} className="mt-4 rounded-xl bg-papier px-3.5 py-3">
              <h3 className="text-[13.5px] font-semibold text-encre">{t.renommer.proches}</h3>
              <p className="text-[13px] text-encre-douce">{t.renommer.prochesQuestion}</p>
              <ul className="mt-1.5 space-y-1">
                {proches.map(([a, b]) => (
                  <li key={`${a}\n${b}`} className="flex flex-wrap items-center gap-x-2 text-[13.5px] text-encre">
                    <span className="min-w-0 flex-1 basis-40">{t.renommer.paire(t.cite(a), t.cite(b))}</span>
                    {[
                      [b, a],
                      [a, b],
                    ].map(([remplace = '', garde = '']) => (
                      <button key={garde} type="button" onClick={() => partirDe(remplace, garde)} className={DISCRET}>
                        {t.renommer.garder(t.cite(garde))}
                      </button>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block min-w-0 text-[13px] text-encre">
              {t.renommer.ancien}
              <select autoFocus value={ancien} onChange={(e) => partirDe(e.target.value)} className={CHAMP}>
                <option value="">{t.renommer.choisir}</option>
                {noms.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0 text-[13px] text-encre">
              {t.renommer.nouveau}
              <input value={nouveau} onChange={(e) => ecrireNouveau(e.target.value)} list={idNoms} autoComplete="off" disabled={!ancien} className={`${CHAMP} disabled:opacity-50`} />
              <datalist id={idNoms}>
                {noms.filter((n) => n !== ancien).map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>
          </div>

          {emplois.length > 0 && (
            <fieldset className="mt-4 min-w-0">
              <legend className="text-[13.5px] font-semibold text-encre">{t.renommer.ou(t.cite(ancien))}</legend>
              <p className="text-[13px] text-encre-douce">{t.renommer.ouAide}</p>
              <ul className="mt-2 space-y-1.5">
                {emplois.map((e) => {
                  const cle = cleDe(e);
                  const p = atelier.processus[e.processusId]!;
                  const apres = vers ? renommer(atelier, ancien, vers, [e]) : null;
                  const perimes = apres?.ok ? rejeuxPerimes(p, apres.valeur.processus[p.id]!) : 0;
                  const reunit = vers !== '' && vers !== ancien && reunitDeuxNoms(atelier, e, vers);
                  return (
                    <li key={cle}>
                      <label className={`flex cursor-pointer gap-2.5 rounded-xl border px-3 py-2 text-[13.5px] text-encre ${coches.has(cle) ? 'border-accent bg-accent-doux/60' : 'border-trait hover:bg-papier'}`}>
                        <input type="checkbox" checked={coches.has(cle)} onChange={() => basculer(cle)} className="mt-0.5 h-4 w-4 shrink-0 accent-(--accent)" />
                        <span className="min-w-0">
                          <span className="font-medium">{p.nom.trim() || t.sansNom}</span>{' '}
                          <span className="text-encre-douce">{t.renommer.roles[e.role](e.fois)}</span>
                          {p.avancement && <span className="text-encre-douce">{` · ${t.suivi.etats[p.avancement]}`}</span>}
                          {reunit && <span className="block text-chaud">{t.renommer.reunit[e.role === 'acteur' ? 'acteur' : 'partenaire'](t.cite(vers))}</span>}
                          {perimes > 0 && <span className="block text-chaud">{t.renommer.perimes(perimes)}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {emplois.length > 1 && (
                <button type="button" onClick={() => cocher(choisis.length === emplois.length ? new Set() : new Set(emplois.map(cleDe)))} className={`mt-1.5 ${DISCRET}`}>
                  {choisis.length === emplois.length ? t.renommer.toutDecocher : t.renommer.toutCocher(emplois.length)}
                </button>
              )}
            </fieldset>
          )}

          {phrases.length > 0 && (
            <details className="mt-3 text-[13px] text-encre-douce">
              <summary className="cursor-pointer rounded font-medium text-encre">{t.renommer.phrases(phrases.length)}</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {phrases.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-trait px-5 py-3.5">
          <p role="status" className="min-w-0 flex-1 basis-60 text-[13px] text-encre">
            {!ancien
              ? ''
              : vers === ancien
                ? t.renommer.inchange
                : !vers
                  ? t.renommer.manqueLeNom
                  : !choisis.length
                    ? t.renommer.manqueLEndroit
                    : t.renommer.bilan(t.cite(ancien), t.cite(vers), choisis.length, emplois.length)}
          </p>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={surFermer} className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-encre-douce hover:bg-creux hover:text-encre">
              {t.renommer.annuler}
            </button>
            <button
              type="button"
              disabled={!pret.ok}
              onClick={() => surValider(ancien, vers, choisis)}
              className="rounded-lg bg-accent px-3 py-1.5 text-[13.5px] font-medium text-feuille transition-opacity hover:opacity-90 disabled:opacity-35"
            >
              {t.renommer.valider(choisis.length)}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
