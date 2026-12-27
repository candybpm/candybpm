/** PR #40 à #43 : le sous-processus déplié ou replié, la sélection de son cadre, l'ordre de tabulation. */
import { dansLeMenu } from '../barre.mjs';
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';
import { ajouter, chemin, etape, exporter, leNoeud, noeuds, recit } from './26-envoyer-un-message.mjs';

/** Le cadre dessiné du sous-processus, et l'arrêt de tabulation qui le représente. */
const cadre = (p) =>
  p.schema().evaluate((svg) => {
    const r = svg.querySelector('g[data-cadre] rect');
    const arret = svg.querySelector('[data-arret-du-cadre]');
    return r
      ? {
          x: +r.getAttribute('x'),
          y: +r.getAttribute('y'),
          l: +r.getAttribute('width'),
          h: +r.getAttribute('height'),
          trait: r.getAttribute('stroke'),
          titre: svg.querySelector('g[data-cadre] text')?.textContent ?? '',
          choisi: arret?.getAttribute('aria-pressed') === 'true',
        }
      : null;
  });

/** L'étape du récit qui mène le sous-processus « Justifier les comptes ». */
const etapeDuCadre = (p) => recit(p).getByRole('listitem').filter({ hasText: 'mène le sous-processus :' }).first();

/** Les flèches pleines, en listes de points. */
const fleches = async (p) => (await p.schema().evaluate((svg) => [...svg.querySelectorAll(':scope > path[marker-end="url(#pointe)"]')].map((c) => c.getAttribute('d') ?? ''))).map(chemin);

export const parcours = [
  {
    id: 'P30a',
    titre: 'Sous-processus « Justifier les comptes » : cadre, flèches, récit, replié, légende, pas à pas, exports, anglais',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Clôturer le mois/);

      // Le cadre « Justifier les comptes », dans le couloir Comptable : un début, les deux activités, une fin.
      const c = await cadre(p);
      p.verifier(c?.titre === 'Justifier les comptes', 'Le schéma devait montrer un cadre « Justifier les comptes ».');
      const dedans = (n) => n.x > c.x && n.x < c.x + c.l && n.y > c.y && n.y < c.y + c.h;
      for (const [re, quoi] of [
        [/^Début du sous-processus\./, 'son début'],
        [/« Rapprocher les relevés bancaires »/, '« Rapprocher les relevés bancaires »'],
        [/« Passer les écritures de régularisation »/, '« Passer les écritures de régularisation »'],
        [/^Fin du sous-processus\./, 'sa fin'],
      ]) {
        const n = await leNoeud(p, re, quoi);
        p.verifier(dedans(n), `Le cadre « Justifier les comptes » devait contenir ${quoi}.`);
      }
      const comptable = (await onglet.getByRole('region', { name: 'Le schéma' }).evaluate((z) => {
        const r = z.querySelector('g[data-bande="Comptable"] rect');
        return r && { y: +r.getAttribute('y'), h: +r.getAttribute('height') };
      }));
      p.verifier(comptable && c.y >= comptable.y && c.y + c.h <= comptable.y + comptable.h, 'Le cadre devait tenir dans le couloir « Comptable ».');

      // Les flèches entrent par le bord gauche et sortent par le bord droit ; l'entrée finit sur un trait horizontal d'au moins 20 px.
      const toutes = await fleches(p);
      const entree = toutes.find((f) => f.at(-1).x === c.x && f.at(-1).y > c.y && f.at(-1).y < c.y + c.h);
      p.verifier(entree, 'Une flèche devait entrer par le bord gauche du cadre.');
      const [a, b] = entree.slice(-2);
      p.verifier(a.y === b.y && b.x - a.x >= 20, `La flèche d’entrée devait finir sur un trait horizontal net d’au moins 20 px ; il en fait ${b.x - a.x}.`);
      p.verifier(toutes.some((f) => f[0].x === c.x + c.l && f[0].y > c.y && f[0].y < c.y + c.h), 'Une flèche devait sortir par le bord droit du cadre.');
      await p.capture('cadre', p.schema());

      // Le récit : dedans, l'acteur est écrit sans champ, avec une bulle d'aide ; le menu du dedans ne propose pas de sous-processus.
      const sp = etapeDuCadre(p);
      await p.voir('Dedans, tout est chez Comptable :', sp);
      const acteurDedans = await sp.evaluate((e) =>
        [...e.querySelectorAll('[title]')].map((x) => ({ texte: x.textContent.trim(), aide: x.getAttribute('title') })).find((x) => x.texte === 'Comptable'),
      );
      p.verifier(acteurDedans, 'Dedans, l’acteur « Comptable » devait être écrit sans champ, avec une bulle d’aide.');
      p.verifier(acteurDedans.aide.startsWith('Dans un sous-processus, chaque étape est chez Comptable'), `La bulle d’aide de l’acteur devait expliquer « Dans un sous-processus, chaque étape est chez Comptable… » ; elle dit « ${acteurDedans.aide} ».`);
      await sp.getByRole('button', { name: '+ Et ensuite ?' }).first().click();
      const menu = onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' });
      await menu.waitFor();
      p.verifier(await menu.getByRole('button', { name: /^On réutilise un autre processus/ }).count(), 'Dedans, le sixième geste devait être « On réutilise un autre processus ».');
      p.verifier(!(await menu.getByRole('button', { name: /^On regroupe/ }).count()), 'Le menu du dedans ne devait pas proposer de regrouper des étapes.');
      await onglet.keyboard.press('Escape');
      if (await menu.count()) await recit(p).getByRole('button', { name: 'Fermer' }).first().click();

      // Replié : un rectangle « + », dont le panneau dit « Sous-processus replié » et le distingue de l'appel ; « Annuler » redéplie.
      await sp.getByRole('radio', { name: 'replié' }).check({ force: true });
      await p.attendre(300);
      p.verifier(!(await cadre(p)), 'Replié, le cadre devait disparaître du schéma.');
      const panneau = await p.lireLeSymbole(/^Sous-processus replié/);
      await p.voir('Sous-processus replié', panneau);
      await p.voir('Ne la confondez pas avec l’appel', panneau);
      await p.capture('replie', p.schema());
      await onglet.getByRole('button', { name: 'Annuler', exact: true }).first().click();
      await p.attendre(300);
      p.verifier((await cadre(p))?.titre === 'Justifier les comptes', '« Annuler » devait redéplier le sous-processus.');
      p.verifier(await sp.getByRole('radio', { name: 'déplié' }).isChecked(), 'Après « Annuler », le récit devait dire « déplié ».');

      // La légende contient « Sous-processus déplié ».
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      p.verifier(
        await onglet.getByRole('list', { name: 'Les symboles de ce schéma' }).getByRole('button', { name: /Sous-processus déplié/ }).count(),
        'La légende devait contenir « Sous-processus déplié ».',
      );
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();

      // Le pas à pas entre dans le sous-processus, puis en sort.
      await onglet.getByRole('button', { name: 'Vérifier pas à pas' }).click();
      await (await avancerJusqua(p, 'Entrer dans le sous-processus « Justifier les comptes »')).click();
      await p.voir('Le jeton franchit le bord du cadre et entre dans le sous-processus « Justifier les comptes »');
      await (await avancerJusqua(p, 'Répondre « Oui »')).click();
      await (await avancerJusqua(p, 'Sortir du sous-processus « Justifier les comptes »')).click();
      await p.voir('Le sous-processus « Justifier les comptes » est fini');
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // La procédure écrit le contenu en retrait, puis « fin du sous-processus ; on reprend la suite ».
      const procedure = await exporter(p, /La procédure rédigée/);
      const lignes = procedure.contenu.split('\n');
      const iSp = lignes.findIndex((l) => l.includes('Justifier les comptes'));
      const iRapprocher = lignes.findIndex((l) => l.includes('Rapprocher les relevés bancaires'));
      const iFin = lignes.findIndex((l) => l.includes('→ fin du sous-processus ; on reprend la suite.'));
      p.verifier(iSp >= 0 && iRapprocher > iSp && iFin > iRapprocher, 'La procédure devait écrire le sous-processus, son contenu, puis « → fin du sous-processus ; on reprend la suite. ».');
      const retrait = (l) => l.length - l.trimStart().length;
      p.verifier(retrait(lignes[iRapprocher]) > retrait(lignes[iSp]), 'Dans la procédure, le contenu du sous-processus devait être en retrait.');

      // Le BPMN : un sous-processus déplié (isExpanded) qui contient ses étapes.
      const deplie = await exporter(p, /Le schéma en BPMN 2.0/);
      const sousProcessus = /<bpmn:subProcess\b[^>]*name="Justifier les comptes"[^>]*>([\s\S]*?)<\/bpmn:subProcess>/.exec(deplie.contenu);
      p.verifier(sousProcessus && /Rapprocher les relevés bancaires/.test(sousProcessus[1]), 'Le BPMN devait porter un subProcess « Justifier les comptes » qui contient « Rapprocher les relevés bancaires ».');
      p.verifier(/<bpmndi:BPMNShape\b[^>]*isExpanded="true"/.test(deplie.contenu), 'Déplié, le sous-processus devait être dessiné ouvert (isExpanded="true") dans le BPMN.');
      // Replié : la boîte est fermée, et son contenu a son propre diagramme.
      await sp.getByRole('radio', { name: 'replié' }).check({ force: true });
      await p.attendre(300);
      const replie = await exporter(p, /Le schéma en BPMN 2.0/);
      const idSp = /<bpmn:subProcess\b[^>]*id="([^"]+)"[^>]*name="Justifier les comptes"/.exec(replie.contenu)?.[1] ?? /<bpmn:subProcess\b[^>]*name="Justifier les comptes"[^>]*id="([^"]+)"/.exec(replie.contenu)?.[1];
      p.verifier(idSp, 'Replié, le BPMN devait garder le subProcess « Justifier les comptes ».');
      p.verifier(new RegExp(`<bpmndi:BPMNShape\\b[^>]*bpmnElement="${idSp}"[^>]*isExpanded="false"|<bpmndi:BPMNShape\\b[^>]*isExpanded="false"[^>]*bpmnElement="${idSp}"`).test(replie.contenu), 'Replié, le sous-processus devait être dessiné fermé (isExpanded="false").');
      p.verifier(new RegExp(`<bpmndi:BPMNPlane\\b[^>]*bpmnElement="${idSp}"`).test(replie.contenu), 'Replié, le contenu du sous-processus devait avoir son propre diagramme (un BPMNPlane à son nom).');

      // En anglais : « expanded / collapsed », et « Expanded sub-process ».
      await sp.getByRole('radio', { name: 'déplié' }).check({ force: true });
      await dansLeMenu(onglet, /Switch to English/);
      await p.attendre(300);
      p.verifier(await recit(p).getByRole('radio', { name: 'expanded', exact: true }).count(), 'En anglais, le récit devait proposer « expanded ».');
      p.verifier(await recit(p).getByRole('radio', { name: 'collapsed', exact: true }).count(), 'En anglais, le récit devait proposer « collapsed ».');
      const panneauEn = await p.lireLeSymbole(/^Expanded sub-process/);
      p.verifier(await panneauEn.getByText('Expanded sub-process', { exact: true }).isVisible(), 'En anglais, le panneau du cadre devait s’intituler « Expanded sub-process ».');
    },
  },
  {
    id: 'P30b',
    titre: 'Sous-processus : choisir le cadre à la souris, depuis le récit ; un clic dedans choisit l’étape',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Clôturer le mois/);
      const panneau = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      const choisiAuRecit = () => recit(p).locator('[data-choisi]').evaluateAll((es) => es.map((e) => e.textContent));
      const leCadreEstChoisi = async (comment) => {
        const c = await cadre(p);
        p.verifier(c.choisi && c.trait === 'var(--accent, #000)', `${comment}, le cadre devait s’entourer de la couleur d’accent.`);
        p.verifier((await choisiAuRecit()).some((t) => t.includes('mène le sous-processus :')), `${comment}, l’étape « Comptable mène le sous-processus » devait s’éclairer dans le récit.`);
        await p.voir('Sous-processus déplié', panneau);
      };
      // Le titre, le bord, le fond du cadre.
      await onglet.locator('g[data-cadre] text').click();
      await p.attendre(250);
      await leCadreEstChoisi('Au clic sur le titre');
      await p.capture('cadre-choisi', p.schema());
      await p.rienChoisir();
      const c = await cadre(p);
      await onglet.locator('g[data-cadre] rect').click({ position: { x: 1, y: c.h / 2 } });
      await p.attendre(250);
      await leCadreEstChoisi('Au clic sur le bord');
      await p.rienChoisir();
      // Le fond : un point vide du cadre, sous sa ligne de symboles et loin de tout symbole.
      const vide = await (async () => {
        const ns = await noeuds(p);
        for (let x = c.x + 40; x < c.x + c.l - 40; x += 20) {
          const y = c.y + c.h - 12;
          if (ns.every((n) => Math.abs(n.x - x) > 60 || Math.abs(n.y - y) > 45)) return { x: x - c.x, y: y - c.y };
        }
        return null;
      })();
      p.verifier(vide, 'Le cadre devait laisser un fond libre où cliquer.');
      await onglet.locator('g[data-cadre] rect').click({ position: vide });
      await p.attendre(250);
      await leCadreEstChoisi('Au clic sur le fond');

      // Une autre étape du récit, puis « Justifier les comptes » dans le récit : le cadre s'éclaire à nouveau.
      await etape(p, 'Éditer la balance des comptes').getByRole('textbox', { name: 'Fait quoi ?' }).click();
      await p.attendre(250);
      p.verifier(!(await cadre(p)).choisi, 'Une autre étape choisie dans le récit, le cadre ne devait plus être choisi.');
      await etapeDuCadre(p).getByRole('textbox', { name: 'Quel sous-processus ?' }).click();
      await p.attendre(250);
      const depuisLeRecit = await cadre(p);
      p.verifier(depuisLeRecit.choisi && depuisLeRecit.trait === 'var(--accent, #000)', 'Choisi depuis le récit, « Justifier les comptes » devait éclairer le cadre.');

      // Un clic à l'intérieur choisit l'étape, pas le cadre.
      await p.symbole(/« Rapprocher les relevés bancaires »/).click();
      await p.attendre(250);
      p.verifier(!(await cadre(p)).choisi, 'Un clic sur « Rapprocher les relevés bancaires » ne devait pas choisir le cadre.');
      p.verifier((await p.symbole(/« Rapprocher les relevés bancaires »/).getAttribute('aria-pressed')) === 'true', 'Un clic dans le cadre devait choisir l’étape « Rapprocher les relevés bancaires ».');
    },
  },
  {
    id: 'P30c',
    titre: 'Sous-processus au clavier : le cadre, puis son début, puis ses étapes ; Maj+Tab revient, un seul contour à la fois',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Clôturer le mois/);
      // Où est le focus, et combien de contours de focus se voient : un halo allumé qui n'est pas celui d'un symbole
      // choisi (le choix a son propre halo, plein) compte comme un contour de focus.
      const ou = () =>
        onglet.evaluate(() => {
          const e = document.activeElement;
          const allumes = [...document.querySelectorAll('svg[role="group"] .halo')]
            .filter((h) => parseFloat(getComputedStyle(h).opacity) > 0)
            .map((h) => h.closest('[role="button"]'))
            .filter((b) => b === e || b.getAttribute('aria-pressed') !== 'true');
          const autres = allumes.filter((b) => b !== e);
          return { nom: e.getAttribute('aria-label') ?? '', halo: allumes.filter((b) => b === e).length, autresFocus: autres.length, autres: autres.map((b) => (b.getAttribute('aria-label') ?? '').slice(0, 50)).join(' ; ') };
        });
      // Le départ : « Éditer la balance des comptes », cliqué dans le schéma.
      await p.symbole(/« Éditer la balance des comptes »/).click();
      // La souris s'écarte : un symbole survolé allume aussi son halo, ce qui n'est pas un contour de focus.
      await onglet.mouse.move(800, 5);
      await p.attendre(200);
      const attendus = [
        [/^Sous-processus déplié\./, 'le cadre entier, « Sous-processus déplié… »'],
        [/^Début du sous-processus\./, 'le rond vert seul, « Début du sous-processus… »'],
        [/« Rapprocher les relevés bancaires »/, '« Rapprocher les relevés bancaires »'],
      ];
      const parcourus = [];
      for (const [re, quoi] of attendus) {
        await onglet.keyboard.press('Tab');
        await p.attendre(250);
        const f = await ou();
        parcourus.push(f.nom);
        p.verifier(re.test(f.nom), `Tab devait atteindre ${quoi} ; il atteint « ${f.nom.slice(0, 70)} ».`);
        p.verifier(f.halo === 1 && f.autresFocus === 0, `${quoi} devait montrer un seul contour de focus, le sien (halo allumé : ${f.halo} ; autres contours : ${f.autres || 'aucun'}).`);
      }
      // Ensuite, les étapes du cadre jusqu'à « Passer les écritures de régularisation » (la question, l'échec et
      // l'escalade, venus après la PR #43, s'intercalent).
      let vu = false;
      for (let i = 0; i < 6 && !vu; i++) {
        await onglet.keyboard.press('Tab');
        await p.attendre(250);
        const f = await ou();
        parcourus.push(f.nom);
        p.verifier(f.halo === 1 && f.autresFocus === 0, `« ${f.nom.slice(0, 60)} » devait montrer un seul contour de focus, le sien.`);
        vu = /« Passer les écritures de régularisation »/.test(f.nom);
      }
      p.verifier(vu, 'Tab devait atteindre ensuite « Passer les écritures de régularisation ».');
      // Maj+Tab refait le chemin inverse, jusqu'au point de départ.
      for (const attendu of [...parcourus.slice(0, -1).reverse(), null]) {
        await onglet.keyboard.press('Shift+Tab');
        await p.attendre(250);
        const f = await ou();
        if (attendu === null) p.verifier(/« Éditer la balance des comptes »/.test(f.nom), `Maj+Tab devait revenir à « Éditer la balance des comptes » ; il atteint « ${f.nom.slice(0, 70)} ».`);
        else p.verifier(f.nom === attendu, `Maj+Tab devait revenir sur « ${attendu.slice(0, 60)} » ; il atteint « ${f.nom.slice(0, 60)} ».`);
        p.verifier(f.halo === 1 && f.autresFocus === 0, `Au retour, « ${f.nom.slice(0, 60)} » devait montrer un seul contour de focus, le sien (halo ${f.halo}, autres ${f.autresFocus}).`);
      }
    },
  },
  {
    id: 'P30d',
    titre: 'Créer un sous-processus : le nommer, y raconter une étape et une question ; la réponse ne termine pas le processus',
    jouer: async (p) => {
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      await ajouter(p, recit(p).getByRole('button', { name: '+ Et ensuite ?' }).last(), /^On regroupe, on réutilise/);
      const sp = recit(p).getByRole('listitem').filter({ hasText: 'mène le sous-processus :' }).last();
      await sp.getByRole('textbox', { name: 'Quel sous-processus ?' }).fill('Préparer le poste');
      // La première étape du sous-processus est une question : ses réponses ne proposent pas de terminer le processus.
      await ajouter(p, sp.getByRole('button', { name: '+ Quelle est la première étape du sous-processus ?' }), /^Les chemins se séparent/);
      await sp.getByRole('textbox', { name: 'Quelle question ?' }).fill('Le poste est-il prêt ?');
      await p.attendre(250);
      const reponses = sp.getByRole('group', { name: /^Après « / });
      p.verifier(await reponses.count(), 'La question devait proposer, pour chaque réponse, ce qui se passe après.');
      for (let i = 0; i < (await reponses.count()); i++) {
        const g = reponses.nth(i);
        p.verifier(!(await g.getByRole('radio', { name: 'le processus se termine sur' }).count()), 'Sur une réponse, dans un sous-processus, « le processus se termine sur » ne devait pas être proposé.');
        p.verifier(await g.getByRole('radio', { name: 'le sous-processus échoue sur' }).count(), 'Sur une réponse, dans un sous-processus, « le sous-processus échoue sur » devait être proposé à la place.');
      }
      const c = await cadre(p);
      p.verifier(c?.titre === 'Préparer le poste' && (await noeuds(p)).some((n) => /« Le poste est-il prêt \? »/.test(n.nom)), 'Le schéma devait dessiner le cadre « Préparer le poste » et sa question.');
    },
  },
  {
    id: 'P30e',
    titre: 'Sous-processus : après avoir écrit dans une étape du dedans, un clic sur « Et ensuite ? » ouvre le menu',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Clôturer le mois/);
      const sp = etapeDuCadre(p);
      // On retouche « Passer les écritures de régularisation », la dernière étape du dedans… (sans la touche Fin :
      // sur Mac, elle fait défiler tout le document au lieu d'aller au bout de la ligne.)
      const champ = sp.getByRole('textbox', { name: 'Fait quoi ?' }).filter({ hasText: 'Passer les écritures' }).first();
      await champ.click();
      await onglet.keyboard.type(' du mois');
      // … puis on clique « Et ensuite ? », celui qui suit cette étape, pour ajouter la suite dans le sous-processus.
      // Le premier clic doit suffire : le choix de l'étape ne doit pas déplacer le bouton sous la souris.
      const ensuite = champ.locator('xpath=ancestor::li[@data-etape][1]').locator('xpath=following::button[contains(., "Et ensuite ?")][1]');
      await ensuite.click();
      await p.attendre(200);
      p.verifier(await onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).count(), 'Un clic sur « Et ensuite ? », sous l’étape qu’on vient d’écrire dans le sous-processus, devait ouvrir le menu.');
    },
  },
];
