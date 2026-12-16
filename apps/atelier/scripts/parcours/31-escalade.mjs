/** PR #44 : l'escalade, qu'une étape du sous-processus lance et que le bord de son cadre rattrape, sans l'arrêter. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';
import { ajouter, bandes, leNoeud, recit } from './26-envoyer-un-message.mjs';

/** Le cadre dessiné du sous-processus. */
const cadre = (p) =>
  p.schema().evaluate((svg) => {
    const r = svg.querySelector('g[data-cadre] rect');
    return r && { x: +r.getAttribute('x'), y: +r.getAttribute('y'), l: +r.getAttribute('width'), h: +r.getAttribute('height') };
  });

/** La pointe d'un symbole d'escalade est-elle pleine ? Son contour est-il en pointillés ? */
const dessin = (p, id) =>
  p.schema().evaluate(
    (svg, id) => {
      const g = svg.querySelector(`[data-noeud="${id}"]`);
      return { pleine: g.querySelector('polygon')?.getAttribute('fill') !== 'none', pointilles: g.querySelector('circle')?.hasAttribute('stroke-dasharray') ?? false };
    },
    id,
  );

const menu = (p) => p.onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });

export const parcours = [
  {
    id: 'P31a',
    titre: 'Escalade dans « Clôturer le mois » : les deux cercles, leurs panneaux, le pas à pas, les intervenants',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Clôturer le mois/);
      const c = await cadre(p);

      // L'escalade lancée : dans le cadre, après « Rapprocher les relevés bancaires » (la question « Relevés tous
      // reçus ? », venue avec la PR #56, s'intercale : l'escalade est sur sa réponse « Oui »), cercle à pointe pleine.
      const rapprocher = await leNoeud(p, /« Rapprocher les relevés bancaires »/, '« Rapprocher les relevés bancaires »');
      const lancee = await leNoeud(p, /^Événement intermédiaire d’escalade émis\. Comptable fait remonter ce problème : « Un écart de rapprochement dépasse ma délégation »/, 'l’escalade lancée');
      p.verifier(lancee.x > rapprocher.x && lancee.y === rapprocher.y, 'L’escalade lancée devait venir après « Rapprocher les relevés bancaires », sur sa ligne.');
      p.verifier(lancee.x > c.x && lancee.x < c.x + c.l && lancee.y > c.y && lancee.y < c.y + c.h, 'L’escalade lancée devait être dans le cadre « Justifier les comptes ».');
      const dLancee = await dessin(p, lancee.id);
      p.verifier(dLancee.pleine && !dLancee.pointilles, 'L’escalade lancée devait être un cercle plein à pointe pleine.');

      // L'escalade rattrapée : sur le bas du cadre, en pointillés, pointe creuse ; son chemin descend chez le directeur financier.
      const rattrapee = await leNoeud(p, /^Escalade de bordure non interruptive\. .*« Écart à arbitrer »/, 'l’escalade rattrapée « Écart à arbitrer »');
      p.verifier(rattrapee.y === c.y + c.h && rattrapee.x > c.x && rattrapee.x < c.x + c.l, 'L’escalade rattrapée devait être posée sur le bas du cadre.');
      const dRattrapee = await dessin(p, rattrapee.id);
      p.verifier(!dRattrapee.pleine && dRattrapee.pointilles, 'L’escalade rattrapée devait être un cercle en pointillés à pointe creuse.');
      const arbitrer = await leNoeud(p, /^Activité\. Directeur financier fait ce travail : « Arbitrer l’écart de rapprochement »/, '« Arbitrer l’écart de rapprochement »');
      const df = (await bandes(p)).find((b) => b.nom === 'Directeur financier');
      p.verifier(df && arbitrer.y > df.y && arbitrer.y < df.y + df.h && arbitrer.y > rattrapee.y, 'Le chemin de l’escalade devait descendre vers « Arbitrer l’écart de rapprochement », dans le couloir du directeur financier.');
      await p.capture('schema', p.schema());

      // Chaque cercle a son panneau et sa règle.
      let panneau = await p.lireLeSymbole(/^Événement intermédiaire d’escalade émis/);
      await p.voir('Événement intermédiaire d’escalade émis', panneau);
      await p.voir('À retenir', panneau);
      await p.voir('La pointe tournée vers le haut dit qu’on fait remonter un problème', panneau);
      panneau = await p.lireLeSymbole(/^Escalade de bordure non interruptive/);
      await p.voir('Escalade de bordure non interruptive', panneau);
      await p.voir('À retenir', panneau);
      await p.voir('Posée sur le bord d’un sous-processus, la pointe creuse attend', panneau);

      // « Directeur financier » figure parmi les intervenants, avec sa couleur.
      const intervenants = recit(p).getByRole('list', { name: 'Qui intervient' }).getByRole('button');
      const couleurs = await intervenants.evaluateAll((bs) =>
        bs.map((b) => {
          const pastille = [...b.querySelectorAll('*')].find((e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' && e.getBoundingClientRect().width < 16);
          return { nom: b.textContent.trim(), couleur: pastille ? getComputedStyle(pastille).backgroundColor : null };
        }),
      );
      const directeur = couleurs.find((x) => x.nom === 'Directeur financier');
      p.verifier(directeur, `« Directeur financier » devait figurer dans la liste des intervenants ; elle donne ${couleurs.map((x) => x.nom).join(', ')}.`);
      p.verifier(directeur.couleur && couleurs.filter((x) => x.couleur === directeur.couleur).length === 1, '« Directeur financier » devait avoir sa propre couleur parmi les intervenants.');

      // Le pas à pas : au franchissement de l'escalade, deux jetons : l'un reste dans le sous-processus, l'autre part chez le directeur financier.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      await (await avancerJusqua(p, 'Répondre « Oui »')).click();
      await (await avancerJusqua(p, 'Comptable fait remonter : « Un écart de rapprochement dépasse ma délégation »')).click();
      await p.voir('Le bord du sous-processus rattrape ce problème : un second jeton part, à côté, sur le chemin de qui doit le traiter.');
      const zone = p.zoneDuDeroulement();
      p.verifier(await zone.getByRole('button', { name: 'Comptable : « Passer les écritures de régularisation »' }).count(), 'Après l’escalade, un jeton devait rester dans le sous-processus, devant « Passer les écritures de régularisation ».');
      p.verifier(await zone.getByRole('button', { name: /Un problème remonte : « Écart à arbitrer »|Directeur financier : « Arbitrer l’écart de rapprochement »/ }).count(), 'Après l’escalade, un second jeton devait partir vers le directeur financier.');
      await p.capture('pas-a-pas');
    },
  },
  {
    id: 'P31b',
    titre: 'Escalade dans un nouveau processus : proposée dans un sous-processus seulement, rattrapée au bord, signalée si rien ne la lance',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);

      // À la racine, « On prévient » ne propose pas le responsable : rien ne rattraperait le problème.
      await recit(p).getByRole('button', { name: '+ Raconter la première étape' }).click();
      await menu(p).waitFor();
      await menu(p).getByRole('button', { name: /^On prévient/ }).click();
      await p.attendre(250);
      p.verifier(!(await onglet.locator('[data-mot]').getByText('le responsable, d’un problème', { exact: true }).count()), 'À la racine, prévenir le responsable d’un problème ne devait pas être proposé.');
      await onglet.getByRole('button', { name: 'Annuler' }).first().click();
      await p.attendre(250);
      await recit(p).getByRole('button', { name: '+ Raconter la première étape' }).click();
      await menu(p).waitFor();
      await menu(p).getByRole('button', { name: /^On regroupe, on réutilise/ }).click();
      await p.attendre(250);
      const sp = recit(p).getByRole('listitem').filter({ hasText: 'mène le sous-processus :' }).last();
      await sp.getByRole('textbox', { name: 'Quel sous-processus ?' }).fill('Traiter la demande');

      // Dans le sous-processus, il l'est.
      await sp.getByRole('button', { name: '+ Quelle est la première étape du sous-processus ?' }).click();
      await menu(p).waitFor();
      await menu(p).getByRole('button', { name: /^On prévient/ }).click();
      await p.attendre(250);
      const remonter = onglet.locator('[data-mot]').getByText('le responsable, d’un problème', { exact: true });
      p.verifier(await remonter.count(), 'Dans le sous-processus, prévenir le responsable d’un problème devait être proposé.');
      await remonter.click();
      await p.attendre(250);

      // « Et si… ? », un problème remonte : l'escalade rattrapée apparaît sur le bord du cadre.
      // On choisit le sous-processus en cliquant le bord de son cadre, dans le schéma ; son étape montre alors ses imprévus.
      const avantBord = await cadre(p);
      await onglet.locator('g[data-cadre] rect').click({ position: { x: 1, y: avantBord.h / 2 } });
      await p.attendre(250);
      await sp.getByRole('button', { name: 'Et si… ?' }).click();
      await sp.getByRole('button', { name: 'un problème remonte', exact: true }).click();
      await p.attendre(250);
      const c = await cadre(p);
      const bord = await leNoeud(p, /^Escalade de bordure non interruptive\./, 'l’escalade rattrapée');
      p.verifier(c && bord.y === c.y + c.h, 'L’escalade rattrapée devait apparaître sur le bord du cadre.');

      // Une étape sur le chemin du bord : elle a son propre « Qui ? ».
      const chemin = sp.getByRole('listitem').filter({ hasText: 'Quand un problème remonte :' }).last();
      await ajouter(p, chemin.getByRole('button', { name: '+ Qui le traite, et que fait-on ?' }), /^On fait quelque chose/);
      p.verifier(await chemin.getByRole('combobox', { name: 'Qui ?' }).count(), 'L’étape du chemin du bord devait avoir son propre « Qui ? ».');

      // Retirer l'étape qui fait remonter : le récit signale le chemin du bord, jamais suivi.
      const lanceuse = sp.getByRole('listitem').filter({ hasText: 'fait remonter un problème :' }).last();
      await lanceuse.getByRole('button', { name: 'Supprimer cette étape' }).click();
      await p.attendre(300);
      p.verifier(!(await p.schema().getByRole('button', { name: /^Événement intermédiaire d’escalade émis/ }).count()), 'L’étape qui fait remonter le problème devait être retirée du schéma.');
      await p.voir('« Traiter la demande » rattrape les problèmes qui remontent, mais aucune de ses étapes n’en fait remonter.');
      await p.voir('Le chemin posé sur son bord ne serait jamais suivi.');
    },
  },
];
