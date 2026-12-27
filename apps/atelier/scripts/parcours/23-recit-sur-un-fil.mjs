/** PR #28, #29, #30 : le récit sur un fil entre ses deux bornes, les acteurs repérés par leur couleur. */
import { dansLeMenu, ouvrirLeMenu } from '../barre.mjs';
import { etapeDuChamp } from './20-pour-chaque.mjs';

/** Attend qu'une condition mesurée dans la page devienne vraie (défilement doux, transitions) ; rend la dernière mesure. */
const mesurerJusqua = async (p, mesure, ok, essais = 20) => {
  let m;
  for (let i = 0; i < essais; i++) {
    m = await mesure();
    if (ok(m)) return m;
    await p.attendre(80);
  }
  return m;
};

export const parcours = [
  {
    id: 'P23a',
    titre: 'Le récit sur un fil : les bornes suivent le schéma, et le schéma les ramène sous l’en-tête collant',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });

      // 1. Les deux bornes se modifient, et les cercles du schéma suivent.
      await recit.getByRole('textbox', { name: 'Tout commence quand' }).fill('Promesse d’embauche signée');
      await recit.getByRole('textbox', { name: 'C’est réussi quand' }).fill('Collaborateur autonome');
      await p.attendre(250);
      p.verifier(await p.symbole('Événement de début. Tout commence quand : « Promesse d’embauche signée ».').isVisible(), 'Le cercle de début devait suivre « Promesse d’embauche signée ».');
      p.verifier(await p.symbole('Événement de fin. Le processus a atteint son résultat : « Collaborateur autonome ».').isVisible(), 'Le cercle de fin devait suivre « Collaborateur autonome ».');
      // À l'œil : le fil part du cercle vert et s'achève sur le cercle rouge.
      await p.capture('fil', recit);

      // 5. Récit défilé vers le bas, le cercle de début ramène sa borne en haut, son titre visible sous l'en-tête collant.
      const amenee = (borne, titre) => () =>
        onglet.evaluate(
          ([b, t]) => {
            const entete = document.querySelector('.entete-collante').getBoundingClientRect();
            const titreDeLaBorne = [...document.querySelectorAll(`[data-borne="${b}"] p`)].find((x) => x.textContent.trim() === t);
            const r = titreDeLaBorne.getBoundingClientRect();
            const style = getComputedStyle(titreDeLaBorne);
            return { haut: Math.round(r.top), sousEntete: r.top >= entete.bottom - 1, dansLaFenetre: r.bottom <= innerHeight, majuscules: style.textTransform === 'uppercase', choisie: document.querySelector(`[data-borne="${b}"]`).hasAttribute('data-choisi') };
          },
          [borne, titre],
        );
      const defiler = (ou) => recit.evaluate((r, o) => {
        // Le récit défile dans son propre conteneur : le premier ancêtre (ou lui-même) qui défile.
        let e = r.querySelector('[data-recit]');
        while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
        e.scrollTop = o === 'bas' ? e.scrollHeight : 0;
      }, ou);

      await defiler('bas');
      await p.attendre(150);
      await p.lireLeSymbole(/^Événement de début\./);
      let m = await mesurerJusqua(p, amenee('declencheur', 'Tout commence quand'), (x) => x.sousEntete && x.dansLaFenetre);
      p.verifier(m.sousEntete && m.dansLaFenetre, `Le cercle de début devait amener « TOUT COMMENCE QUAND » sous l’en-tête collant ; on mesure ${JSON.stringify(m)}.`);
      p.verifier(m.majuscules && m.choisie, 'La borne « Tout commence quand » devait être choisie, son titre en capitales.');
      await p.capture('borne-de-debut');

      await defiler('haut');
      await p.attendre(150);
      await p.lireLeSymbole(/^Événement de fin\. Le processus a atteint son résultat/);
      m = await mesurerJusqua(p, amenee('resultat', 'C’est réussi quand'), (x) => x.sousEntete && x.dansLaFenetre);
      p.verifier(m.sousEntete && m.dansLaFenetre && m.choisie, `Le cercle de fin devait amener « C’EST RÉUSSI QUAND » sous l’en-tête collant ; on mesure ${JSON.stringify(m)}.`);

      // 6. Un clic dans une borne choisit son cercle, et le panneau l'explique.
      await p.rienChoisir();
      await recit.getByRole('textbox', { name: 'Tout commence quand' }).click();
      await p.attendre(250);
      const panneau = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await p.voir('Ce symbole', panneau);
      await p.voir('Événement de début', panneau);
      await p.voir('Tout commence quand : « Promesse d’embauche signée ».', panneau);
      p.verifier((await p.symbole(/^Événement de début\./).getAttribute('aria-pressed')) === 'true', 'Le cercle de début devait être choisi dans le schéma.');
    },
  },
  {
    id: 'P23b',
    titre: 'Qui intervient : survol, épingle à la souris et au clavier, voile des étapes, couloir éclairé',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      const acteurs = recit.getByRole('list', { name: 'Qui intervient' });
      const manager = acteurs.getByRole('button', { name: 'Manager', exact: true });

      /** Ce que montrent le récit et le schéma : les étapes voilées, leur acteur, le couloir éclairé. */
      const etat = () =>
        onglet.evaluate(() => {
          const recit = document.querySelector('[data-recit]');
          const tetes = [...document.querySelectorAll('[data-recit] [data-tete]')];
          const voilees = tetes.filter((t) => t.hasAttribute('data-montre'));
          const qui = (t) => t.querySelector('[aria-label="Qui ?"]')?.value ?? '';
          const fond = (t) => getComputedStyle(t).backgroundColor;
          const nettes = tetes.filter((t) => !t.hasAttribute('data-montre') && qui(t));
          const bande = (nom) => document.querySelector(`[data-bande="${nom}"] rect`)?.getAttribute('fill') ?? '';
          return {
            montre: recit.getAttribute('data-acteur-montre'),
            voilees: voilees.map(qui),
            fondVoile: voilees[0] ? fond(voilees[0]) : '',
            fondsNets: [...new Set(nettes.map(fond))],
            bandeManager: bande('Manager'),
            bandeChargeRH: bande('Chargé RH'),
          };
        });

      // Au repos, rien n'est voilé.
      let e = await etat();
      p.verifier(e.montre === null && e.voilees.length === 0, `Au repos, aucune étape ne devait être voilée ; on lit ${JSON.stringify(e)}.`);

      // 2. Survol : les étapes de Manager prennent un voile, les autres restent nettes, son couloir s'éclaire.
      await manager.hover();
      await p.attendre(250);
      e = await etat();
      p.verifier(e.montre === 'Manager', 'Survolé, « Manager » devait être montré dans le récit.');
      p.verifier(e.voilees.length >= 3 && e.voilees.every((q) => q === 'Manager'), `Seules les étapes de Manager devaient être voilées ; on lit ${JSON.stringify(e.voilees)}.`);
      p.verifier(e.fondVoile && !e.fondsNets.includes(e.fondVoile) && e.fondsNets.every((f) => f === 'rgba(0, 0, 0, 0)'), `Le voile devait teinter les étapes de Manager, et elles seules ; on lit ${JSON.stringify(e)}.`);
      p.verifier(e.bandeManager.includes('color-mix') && !e.bandeChargeRH.includes('color-mix'), `Le couloir de Manager devait s’éclairer, et lui seul ; on lit ${JSON.stringify([e.bandeManager, e.bandeChargeRH])}.`);
      p.verifier((await manager.getAttribute('aria-pressed')) === 'false', 'Survolé seulement, « Manager » ne devait pas être épinglé (aria-pressed="false").');
      // À l'œil : le voile est léger, et le couloir éclairé reste lisible.
      await p.capture('survol');

      // Le pointeur s'en va : tout redevient net.
      await onglet.mouse.move(1500, 980);
      await p.attendre(250);
      e = await etat();
      p.verifier(e.montre === null && e.voilees.length === 0, 'Le pointeur parti, plus rien ne devait être voilé.');

      // Le clic épingle l'acteur ; le second le relâche.
      await manager.click();
      await onglet.mouse.move(1500, 980);
      await p.attendre(250);
      e = await etat();
      p.verifier((await manager.getAttribute('aria-pressed')) === 'true' && e.montre === 'Manager', `Cliqué, « Manager » devait rester épinglé (aria-pressed="true") après le départ du pointeur ; on lit ${JSON.stringify(e)}.`);
      await manager.click();
      await onglet.mouse.move(1500, 980);
      await p.attendre(250);
      e = await etat();
      p.verifier((await manager.getAttribute('aria-pressed')) === 'false' && e.montre === null, `Recliqué, « Manager » devait être relâché ; on lit ${JSON.stringify(e)}.`);

      // Au clavier : Tab amène sur « Manager », Espace l'épingle.
      await acteurs.getByRole('button', { name: 'Chargé RH', exact: true }).focus();
      await onglet.keyboard.press('Tab');
      p.verifier(await manager.evaluate((b) => b === document.activeElement), 'Tab depuis « Chargé RH » devait amener sur « Manager ».');
      await p.attendre(150);
      p.verifier((await etat()).montre === 'Manager', 'Le focus sur « Manager » devait montrer ses étapes, comme le survol.');
      await onglet.keyboard.press('Space');
      await p.attendre(150);
      p.verifier((await manager.getAttribute('aria-pressed')) === 'true', 'Espace sur « Manager » devait l’épingler (aria-pressed="true").');
    },
  },
  {
    id: 'P23c',
    titre: 'Une action longue passe à la ligne, Entrée passe au champ suivant ; mode nuit ; branches sans liseré gauche',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);

      // 3. Une action longue passe à la ligne, sans déborder ni se rogner.
      const etape = await etapeDuChamp(onglet, 'Fait quoi ?', 'Créer le dossier du collaborateur');
      const champ = etape.getByRole('textbox', { name: 'Fait quoi ?' });
      const longue = 'Créer le dossier du collaborateur dans le logiciel de paie, avec la copie du contrat, la pièce d’identité et le relevé d’identité bancaire';
      const hauteurAvant = (await champ.boundingBox()).height;
      await champ.fill(longue);
      await p.attendre(200);
      const mesure = await champ.evaluate((c) => ({ haut: c.getBoundingClientRect().height, deborde: c.scrollWidth > c.clientWidth + 1, rogne: c.scrollHeight > c.clientHeight + 1, ligne: parseFloat(getComputedStyle(c).lineHeight) }));
      p.verifier(mesure.haut >= hauteurAvant + mesure.ligne * 0.9 && !mesure.deborde && !mesure.rogne, `L’action longue devait passer à la ligne, entière ; on mesure ${JSON.stringify({ hauteurAvant, ...mesure })}.`);

      // Entrée passe au champ suivant, sans couper l'action.
      await champ.press('End');
      await onglet.keyboard.press('Enter');
      await p.attendre(150);
      p.verifier(!(await champ.evaluate((c) => c === document.activeElement)), 'Entrée devait passer au champ suivant.');
      p.verifier((await champ.inputValue()) === longue, 'Entrée ne devait pas couper l’action en deux lignes.');

      // 7. Les branches sont des cartes teintées, sans liseré coloré sur le bord gauche.
      const cartes = await onglet.evaluate(() =>
        [...document.querySelectorAll('[data-recit] li')]
          .filter((li) => /^(D’un côté :|De l’autre :)/.test(li.textContent.trim()))
          .map((li) => {
            const s = getComputedStyle(li);
            return { fond: s.backgroundColor, gauche: `${s.borderLeftWidth} ${s.borderLeftColor}`, droite: `${s.borderRightWidth} ${s.borderRightColor}`, ombre: s.boxShadow };
          }),
      );
      p.verifier(cartes.length === 3, `On attendait les trois branches du bloc « En même temps » ; on en trouve ${cartes.length}.`);
      for (const c of cartes) {
        p.verifier(c.fond !== 'rgba(0, 0, 0, 0)', `Une branche devait être une carte teintée ; on lit ${JSON.stringify(c)}.`);
        p.verifier(c.gauche === c.droite && !/inset/.test(c.ombre), `Une branche ne devait pas porter de liseré gauche ; on lit ${JSON.stringify(c)}.`);
      }

      // 4. Mode nuit : la page passe en thème nuit, et le bouton propose de revenir au jour.
      await dansLeMenu(onglet, 'Passer en mode nuit');
      await p.attendre(250);
      p.verifier((await onglet.evaluate(() => document.documentElement.dataset.theme)) === 'nuit', 'La page devait passer en thème nuit.');
      p.verifier(await (await ouvrirLeMenu(onglet, 'menu')).getByRole('button', { name: 'Passer en mode jour' }).isVisible(), 'Le bouton devait proposer « Passer en mode jour ».');
      // À l'œil : les pastilles des acteurs et les cartes restent lisibles de nuit (le contraste ≥ 3:1 est déjà en test unitaire).
      await p.capture('nuit');
    },
  },
];
