/**
 * Jeu de jetons : on fait circuler des jetons dans le graphe de flux, comme le
 * ferait un moteur BPMN, et on explore tous les déroulements possibles.
 *
 * Un graphe est sain si aucun déroulement ne se bloque, si aucun arc ne porte
 * deux jetons à la fois et si chaque nœud est traversé par au moins un
 * déroulement. Une fin qui arrête tout vide le marquage : ce qui tournait encore
 * ne bloque rien, puisqu'il n'est plus. L'échec d'un sous-processus vide de même
 * tout ce qui est dans son cadre, et pose un jeton sur le chemin de son bord.
 * C'est la propriété que la bonne formation du récit doit garantir.
 */

import { cadreGuette, choixInclusifs, estUnBordACote, estUnDebut, estUnMoment, interieurDuCadre, partACote, rattrapageDe, type GrapheDeFlux } from './graphe-de-flux';

export type Defaut =
  | { readonly sorte: 'blocage'; readonly arcsEnAttente: readonly string[] }
  | { readonly sorte: 'jeton-en-double'; readonly arcId: string }
  | { readonly sorte: 'noeud-jamais-atteint'; readonly noeudId: string };

export interface BilanDesJetons {
  readonly sain: boolean;
  readonly defauts: readonly Defaut[];
  /** Faux si l'exploration a été interrompue par la limite : le bilan ne prouve alors rien. */
  readonly complet: boolean;
  readonly etatsExplores: number;
}

type Marquage = readonly number[];

interface Tir {
  readonly noeud: number;
  readonly suivant: Marquage;
}

export const jouerLesJetons = (graphe: GrapheDeFlux, limite = 50_000): BilanDesJetons => {
  const rangDuNoeud = new Map(graphe.noeuds.map((n, i) => [n.id, i]));
  const entrants: number[][] = graphe.noeuds.map(() => []);
  const sortants: number[][] = graphe.noeuds.map(() => []);
  graphe.arcs.forEach((arc, i) => {
    entrants[rangDuNoeud.get(arc.vers) as number]?.push(i);
    sortants[rangDuNoeud.get(arc.de) as number]?.push(i);
  });
  // Une relance partie laisse le jeton devant son activité, mais sur une place à part, après les arcs :
  // c'est elle qui retient que la relance a eu lieu, pour qu'elle ne parte qu'une fois. L'escalade d'un sous-processus
  // replié fait de même : on ne voit pas l'étape qui la fait remonter.
  const relancee = new Map<number, number>();
  const devant: number[][] = entrants.map((e) => [...e]);
  // L'escalade qu'une étape fait remonter, quand le cadre qui l'entoure la rattrape : elle lance son chemin à côté.
  const rattrapee = new Map<number, number>();
  graphe.noeuds.forEach((noeud, n) => {
    const bord = noeud.genre === 'escalade' ? rattrapageDe(graphe, noeud) : undefined;
    if (bord) rattrapee.set(n, rangDuNoeud.get(bord.id) ?? -1);
  });
  graphe.noeuds.forEach((noeud, n) => {
    if (!partACote(graphe, noeud) || noeud.accroche === undefined) return;
    const place = graphe.arcs.length + relancee.size;
    relancee.set(n, place);
    devant[rangDuNoeud.get(noeud.accroche) ?? -1]?.push(place);
  });
  // Ce qu'une ouverture inclusive retient pour sa jonction : une place par chemin, marquée s'il a été pris.
  const prisDuBrin = new Map<string, number>();
  for (const arc of graphe.arcs) if (arc.brin !== undefined && !prisDuBrin.has(arc.brin)) prisDuBrin.set(arc.brin, graphe.arcs.length + relancee.size + prisDuBrin.size);
  const places = graphe.arcs.length + relancee.size + prisDuBrin.size;
  // L'échec d'un sous-processus, ou le problème qui remonte et l'arrête : les places de son cadre, qu'il vide, et le chemin de son bord, où il pose le jeton.
  const echecs = new Map<number, { readonly videes: readonly number[]; readonly secours: readonly number[] }>();
  // Les flèches du dedans, ce qu'y retenaient les ouvertures inclusives, et les relances parties de ses activités.
  const placesDuCadre = (cadre: string): readonly number[] => {
    const { dedans } = interieurDuCadre(graphe, cadre);
    const videes = [
      ...graphe.arcs.flatMap((arc, a) => (dedans.has(arc.de) && dedans.has(arc.vers) ? [a, ...(arc.brin === undefined ? [] : [prisDuBrin.get(arc.brin) as number])] : [])),
      ...graphe.noeuds.flatMap((m, k) => (dedans.has(m.id) && relancee.has(k) ? [relancee.get(k) as number] : [])),
    ];
    return [...new Set(videes)];
  };
  graphe.noeuds.forEach((noeud, n) => {
    if ((noeud.genre !== 'fin-erreur' && noeud.genre !== 'fin-escalade') || noeud.dans === undefined) return;
    const bord = rattrapageDe(graphe, noeud);
    echecs.set(n, { videes: placesDuCadre(noeud.dans), secours: bord ? (sortants[rangDuNoeud.get(bord.id) ?? -1] ?? []) : [] });
  });

  // Une minuterie, un message ou une condition posé sur le cadre d'un sous-processus déplié : il peut survenir tant qu'un jeton y est en cours.
  // Ce qui interrompt vide le cadre, comme un échec ; ce qui part à côté n'y touche pas, et lance seulement son chemin.
  const placeDe = (id: string): number | undefined => {
    const arc = graphe.arcs.findIndex((a) => a.id === id);
    return arc >= 0 ? arc : relancee.get(rangDuNoeud.get(id) ?? -1);
  };
  const guetteurs = graphe.noeuds.flatMap((noeud, n) => {
    const cadre = cadreGuette(graphe, noeud);
    if (cadre === undefined) return [];
    const guettees = [...interieurDuCadre(graphe, cadre).enCours].flatMap((id) => placeDe(id) ?? []);
    return [{ n, guettees, videes: placesDuCadre(cadre), aCote: estUnBordACote(noeud.genre) }];
  });

  const deplacer = (m: Marquage, pris: readonly number[], poses: readonly number[]): Marquage => {
    const suivant = [...m];
    for (const a of pris) suivant[a] = (suivant[a] ?? 0) - 1;
    for (const a of poses) suivant[a] = (suivant[a] ?? 0) + 1;
    return suivant;
  };

  /*
   * Le chemin d'une relance ne rejoint jamais la suite : il s'achève sur sa propre fin. Dans une boucle,
   * une relance peut repartir avant que la précédente ait fini ; chaque fois, c'est une instance à part
   * de ce chemin, ce que BPMN permet, et qui ne partage rien avec les autres jetons. On l'explore donc
   * à part, avec un seul jeton, dès que la relance a pu partir : le tir de la relance ne pose, ici, que
   * la marque « déjà relancé ».
   * Une relance qui se répète n'y change rien : chaque nouveau départ lance une instance de plus du même
   * chemin, identique à celle déjà explorée. Le déroulement pas à pas, lui, la laisse repartir.
   */
  const relancesParties: number[] = [];

  const tirsPossibles = (m: Marquage): Tir[] => {
    const tirs: Tir[] = [];
    graphe.noeuds.forEach((noeud, n) => {
      const s = sortants[n] ?? [];
      // Ce qui est posé sur un cadre ne guette pas une flèche, mais tout ce qui y est en cours : voir `explorer`.
      if (cadreGuette(graphe, noeud) !== undefined) return;
      // Une relance part à côté : le jeton reste devant l'activité, sur la place qui dit « déjà relancé ».
      const place = relancee.get(n);
      if (place !== undefined) {
        for (const a of entrants[rangDuNoeud.get(noeud.accroche ?? '') ?? -1] ?? [])
          if ((m[a] ?? 0) > 0) tirs.push({ noeud: n, suivant: deplacer(m, [a], [place]) });
        return;
      }
      // Un sous-processus replié dont aucun chemin ne rend la main ne finit jamais de lui-même : seul son bord prend le jeton.
      if (noeud.genre === 'sous-processus' && !s.length) return;
      // Un événement de bordure prend le jeton qui attend devant son activité : c'est lui ou elle, jamais les deux.
      const e = (noeud.accroche === undefined ? devant[n] : devant[rangDuNoeud.get(noeud.accroche) ?? -1]) ?? [];
      if (noeud.genre === 'jonction-parallele') {
        if (e.length && e.every((a) => (m[a] ?? 0) > 0)) tirs.push({ noeud: n, suivant: deplacer(m, e, s) });
        return;
      }
      // Une jonction inclusive n'attend que les chemins pris : ceux dont l'ouverture a marqué la place.
      if (noeud.genre === 'jonction-inclusive') {
        const pris = e.flatMap((a) => {
          const marque = prisDuBrin.get(graphe.arcs[a]?.brin ?? '');
          return marque !== undefined && (m[marque] ?? 0) > 0 ? [[a, marque] as const] : [];
        });
        if (pris.length && pris.every(([a]) => (m[a] ?? 0) > 0)) tirs.push({ noeud: n, suivant: deplacer(m, pris.flat(), s) });
        return;
      }
      for (const a of e) {
        if ((m[a] ?? 0) === 0) continue;
        // Après une passerelle basée sur les événements, un seul chemin est suivi : celui du premier arrivé.
        if (noeud.genre === 'aiguillage' || noeud.genre === 'controle-reprise' || noeud.genre === 'ouverture-evenements') for (const choix of s) tirs.push({ noeud: n, suivant: deplacer(m, [a], [choix]) });
        // Une ouverture inclusive prend un chemin, plusieurs ou tous, ou son seul chemin par défaut, et retient lesquels pour sa jonction.
        else if (noeud.genre === 'ouverture-inclusive')
          for (const choix of choixInclusifs(s, (c) => graphe.arcs[c]?.parDefaut === true)) {
            const marques = choix.flatMap((c) => {
              const o = graphe.arcs[c]?.origine;
              const marque = o?.sorte === 'chemin' ? prisDuBrin.get(o.cheminId) : undefined;
              return marque === undefined ? [] : [marque];
            });
            tirs.push({ noeud: n, suivant: deplacer(m, [a], [...choix, ...marques]) });
          }
        // Une fin qui arrête tout emporte tous les jetons, et ce que les ouvertures retenaient : plus rien n'attend.
        else if (noeud.genre === 'fin-arret') tirs.push({ noeud: n, suivant: vide() });
        else if (echecs.has(n)) {
          // L'échec emporte tout ce qui est dans le cadre, puis le bord prend la suite. Le bord n'est pas un nœud
          // qu'on tire : il est atteint avec l'échec.
          const { videes, secours } = echecs.get(n) as { videes: readonly number[]; secours: readonly number[] };
          const suivant = [...deplacer(m, [a], [])];
          for (const p of videes) suivant[p] = 0;
          tirs.push({ noeud: n, suivant: deplacer(suivant, [], secours) });
        } else tirs.push({ noeud: n, suivant: deplacer(m, [a], s) });
      }
    });
    return tirs;
  };

  const defauts = new Map<string, Defaut>();
  const atteints = new Set<number>();
  const parGenre = (id: string): string | undefined => graphe.noeuds[rangDuNoeud.get(id) ?? -1]?.genre;
  let explores = 0;
  let complet = true;
  const vide = (): Marquage => Array.from({ length: places }, () => 0);

  /** Explore tous les déroulements depuis ces marquages ; une relance atteinte sera explorée à son tour. */
  const explorer = (depart: readonly Marquage[]): void => {
    const vus = new Set<string>();
    const aFaire: Marquage[] = [...depart];
    while (aFaire.length) {
      const m = aFaire.pop() as Marquage;
      const cle = m.join(',');
      if (vus.has(cle)) continue;
      if (explores >= limite) {
        complet = false;
        break;
      }
      vus.add(cle);
      explores += 1;
      m.forEach((jetons, a) => {
        const arcId = graphe.arcs[a]?.id ?? '';
        if (jetons > 1) defauts.set(`double:${arcId}`, { sorte: 'jeton-en-double', arcId });
      });
      // Un arc à deux jetons est déjà un défaut : on n'explore pas plus loin, l'espace serait sans borne.
      if (m.some((jetons) => jetons > 1)) continue;
      const tirs = tirsPossibles(m);
      if (!tirs.length && m.some((jetons) => jetons > 0)) {
        const arcsEnAttente = graphe.arcs.filter((_, a) => (m[a] ?? 0) > 0).map((arc) => arc.id);
        defauts.set(`blocage:${arcsEnAttente.join(',')}`, { sorte: 'blocage', arcsEnAttente });
      }
      // Ce que guettent les cadres, après le bilan du blocage : un cadre bloqué reste un défaut, même si le temps ou un message l'en sort.
      for (const { n, guettees, videes, aCote } of guetteurs) {
        if (!guettees.some((p) => (m[p] ?? 0) > 0)) continue;
        atteints.add(n);
        if (aCote) {
          if (!relancesParties.includes(n)) relancesParties.push(n);
          continue;
        }
        const suivant = [...m];
        for (const p of videes) suivant[p] = 0;
        aFaire.push(deplacer(suivant, [], sortants[n] ?? []));
      }
      for (const tir of tirs) {
        atteints.add(tir.noeud);
        if (relancee.has(tir.noeud) && !relancesParties.includes(tir.noeud)) relancesParties.push(tir.noeud);
        // Une escalade qui remonte lance le chemin de son bord, à part, comme une relance.
        const bord = rattrapee.get(tir.noeud);
        if (bord !== undefined && !relancesParties.includes(bord)) atteints.add(bord), relancesParties.push(bord);
        // Un échec rattrapé atteint le bord qui le rattrape : le jeton est déjà sur son chemin.
        const rattrape = echecs.has(tir.noeud) ? rattrapageDe(graphe, graphe.noeuds[tir.noeud] as (typeof graphe.noeuds)[number]) : undefined;
        if (rattrape) atteints.add(rangDuNoeud.get(rattrape.id) ?? -1);
        // Le bord d'un sous-processus replié qui ne finit jamais de lui-même : le jeton l'a atteint avant d'en sortir.
        const porteur = graphe.noeuds[tir.noeud]?.accroche;
        if (porteur !== undefined && parGenre(porteur) === 'sous-processus') atteints.add(rangDuNoeud.get(porteur) ?? -1);
        aFaire.push(tir.suivant);
      }
    }
  };

  graphe.noeuds.forEach((noeud, n) => {
    if (!estUnDebut(noeud.genre)) return;
    atteints.add(n);
    explorer([deplacer(vide(), [], sortants[n] ?? [])]);
  });
  // Ce qui peut arriver à tout moment arrive, ou non, tant que le processus est en cours. Qu'il arrête tout, et il est alors
  // seul, ou qu'on le traite à côté, son chemin ne partage rien avec les autres : on l'explore à part, comme une relance.
  graphe.noeuds.forEach((noeud, n) => {
    if (estUnMoment(noeud.genre)) atteints.add(n), relancesParties.push(n);
  });
  // Chaque relance partie lance son chemin, exploré seul ; il peut lui-même en faire partir d'autres.
  for (let i = 0; i < relancesParties.length && complet; i += 1) explorer([deplacer(vide(), [], sortants[relancesParties[i] as number] ?? [])]);

  if (complet)
    graphe.noeuds.forEach((noeud, n) => {
      if (!atteints.has(n)) defauts.set(`jamais:${noeud.id}`, { sorte: 'noeud-jamais-atteint', noeudId: noeud.id });
    });
  const liste = [...defauts.values()];
  return { sain: complet && liste.length === 0, defauts: liste, complet, etatsExplores: explores };
};
