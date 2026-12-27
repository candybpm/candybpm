/**
 * PR #38 et #39 : ce que l'audit RGAA (scripts/audit-rgaa.mjs) ne vérifie pas déjà. L'audit passe axe, fait le tour
 * au clavier (tout a un nom, un focus visible, rien ne reste coincé), mesure le défilement horizontal à 320 px,
 * photographie la page sans styles. Ici : les liens d'évitement mènent où ils disent, le projecteur du récit
 * désature sans pâlir, le focus a la couleur d'accent, le bouton de langue, le panneau de la relance, le symbole
 * atteint au clavier se montre en entier, et à 320 px les étiquettes passent au-dessus de leur champ.
 */
import { dansLeMenu, ouvrirLeMenu } from '../barre.mjs';
import { etape, recit } from './26-envoyer-un-message.mjs';

/** Où est le focus : son nom, sa boîte à l'écran, la zone qui le contient. */
const focus = (p) =>
  p.onglet.evaluate(() => {
    const e = document.activeElement;
    const r = e.getBoundingClientRect();
    return {
      nom: e.getAttribute('aria-label') || e.textContent?.trim().slice(0, 60) || '',
      id: e.id,
      boite: { x: r.x, y: r.y, l: r.width, h: r.height },
      zone: e.closest('section[id]')?.id ?? null,
    };
  });

/** La couleur d'accent du thème, en rgb(), telle que le navigateur l'écrit. */
const accent = (p) =>
  p.onglet.evaluate(() => {
    const t = document.createElement('span');
    t.style.color = 'var(--accent)';
    document.body.append(t);
    const c = getComputedStyle(t).color;
    t.remove();
    return c;
  });

export const parcours = [
  {
    id: 'P29a',
    titre: 'Liens d’évitement : ils apparaissent au clavier et mènent au récit, au schéma',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.keyboard.press('Tab');
      let f = await focus(p);
      p.verifier(f.nom === 'Aller au récit', `Le premier Tab devait atteindre « Aller au récit » ; il atteint « ${f.nom} ».`);
      p.verifier(f.boite.y >= 0 && f.boite.l > 40 && f.boite.h > 20, '« Aller au récit » devait apparaître à l’écran une fois atteint.');
      await onglet.keyboard.press('Tab');
      f = await focus(p);
      p.verifier(f.nom === 'Aller au schéma', `Le second Tab devait atteindre « Aller au schéma » ; il atteint « ${f.nom} ».`);
      p.verifier(f.boite.y >= 0 && f.boite.l > 40 && f.boite.h > 20, '« Aller au schéma » devait apparaître à l’écran une fois atteint.');
      await p.capture('evitement');
      await onglet.keyboard.press('Enter');
      await p.attendre(150);
      f = await focus(p);
      p.verifier(f.id === 'le-schema', `Entrée sur « Aller au schéma » devait porter le focus sur la zone du schéma ; il est sur « ${f.nom} ».`);
      await onglet.keyboard.press('Tab');
      f = await focus(p);
      p.verifier(f.zone === 'le-schema', `Après « Aller au schéma », Tab devait atteindre un bouton du schéma ; il atteint « ${f.nom} », hors du schéma.`);
      // Et « Aller au récit » mène au récit.
      await onglet.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => {});
      await onglet.evaluate(() => document.activeElement?.blur());
      await onglet.getByRole('link', { name: 'Aller au récit' }).focus();
      await onglet.keyboard.press('Enter');
      await p.attendre(150);
      f = await focus(p);
      p.verifier(f.id === 'le-recit', `Entrée sur « Aller au récit » devait porter le focus sur le récit ; il est sur « ${f.nom} ».`);
      await onglet.keyboard.press('Tab');
      f = await focus(p);
      p.verifier(f.zone === 'le-recit', `Après « Aller au récit », Tab devait atteindre un champ du récit ; il atteint « ${f.nom} ».`);
    },
  },
  {
    id: 'P29b',
    titre: 'Projecteur du récit : les autres étapes perdent leurs couleurs sans pâlir, le survol les rend',
    jouer: async (p) => {
      const { onglet } = p;
      const aspect = (loc) => loc.evaluate((e) => ({ filtre: getComputedStyle(e).filter, opacite: getComputedStyle(e).opacity }));
      // On écrit dans une étape : elle reste en couleurs.
      const ecrite = etape(p, 'Créer le dossier du collaborateur');
      await ecrite.getByRole('textbox', { name: 'Fait quoi ?' }).click();
      await p.attendre(350);
      const blocs = recit(p).locator('[data-bloc]');
      const etats = await blocs.evaluateAll((bs) =>
        bs.map((b) => ({ dedans: b.contains(document.activeElement), filtre: getComputedStyle(b).filter, opacite: getComputedStyle(b).opacity, texte: b.textContent.slice(0, 40) })),
      );
      const eteints = etats.filter((e) => !e.dedans && e.filtre.includes('saturate'));
      p.verifier(eteints.length > 2, `Les autres étapes devaient perdre leurs couleurs (filtre saturate) ; ${eteints.length} seulement l’ont perdue.`);
      p.verifier(eteints.every((e) => e.opacite === '1'), 'Les étapes éteintes devaient passer en gris sans pâlir (opacité 1, pour garder le contraste du texte).');
      // Survolée, une étape grisée reprend ses couleurs.
      const grise = etape(p, 'Accueillir le collaborateur');
      const bloc = grise.locator('[data-bloc]').first().or(grise).first();
      const avant = await aspect(bloc);
      p.verifier(avant.filtre.includes('saturate'), `« Accueillir le collaborateur » devait être grisée avant le survol (filtre ${avant.filtre}).`);
      await bloc.hover();
      await p.attendre(350);
      const apres = await aspect(bloc);
      p.verifier(apres.filtre === 'none', `Survolée, « Accueillir le collaborateur » devait reprendre ses couleurs (filtre ${apres.filtre}).`);
      // La nuance de gris se juge à l'œil.
      await p.capture('projecteur', recit(p));
    },
  },
  {
    id: 'P29c',
    titre: 'Focus d’accent sur « Ouvrir… », entrée de langue marquée, panneau de la relance sans parenthèses',
    jouer: async (p) => {
      const { onglet } = p;
      // Tab jusqu'au menu au bout de la barre, Entrée, puis Tab jusqu'à « Ouvrir… » : son contour est la couleur d'accent.
      const surLeMenu = () => onglet.evaluate(() => document.activeElement?.matches('summary') && /^Menu/.test(document.activeElement.textContent.trim()));
      for (let i = 0; i < 25 && !(await surLeMenu()); i++) await onglet.keyboard.press('Tab');
      p.verifier(await surLeMenu(), 'Tab devait atteindre « Menu » parmi les premiers arrêts.');
      await onglet.keyboard.press('Enter');
      let trouve = null;
      for (let i = 0; i < 15 && !trouve; i++) {
        await onglet.keyboard.press('Tab');
        const nom = await onglet.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
        if (/^Ouvrir le fichier d’un processus/.test(nom)) trouve = nom;
      }
      p.verifier(trouve, 'Tab devait atteindre « Ouvrir… » parmi les premiers arrêts.');
      const contour = await onglet.evaluate(() => {
        const e = document.activeElement;
        const s = getComputedStyle(e);
        return { style: s.outlineStyle, largeur: parseFloat(s.outlineWidth), couleur: s.outlineColor };
      });
      const couleurAccent = await accent(p);
      p.verifier(contour.style !== 'none' && contour.largeur >= 2, '« Ouvrir… » devait prendre un contour de focus d’au moins 2 px.');
      p.verifier(contour.couleur === couleurAccent, `Le contour de « Ouvrir… » devait être la couleur d’accent (${couleurAccent}) ; il est ${contour.couleur}.`);
      await p.capture('focus-ouvrir');
      await onglet.keyboard.press('Escape');
      p.verifier(await surLeMenu(), 'Échap devait refermer le menu et rendre le focus à « Menu ».');
      p.verifier(!(await onglet.locator('label', { hasText: 'Ouvrir…' }).isVisible()), 'Échap devait refermer le menu « Menu ».');

      // L'entrée de langue se lit dans l'autre langue, et en porte la marque.
      const entree = async (nom) => (await ouvrirLeMenu(onglet, 'menu')).getByRole('button', { name: nom });
      p.verifier((await (await entree('Switch to English')).getAttribute('lang')) === 'en', '« Switch to English » devait être marqué en anglais.');
      await dansLeMenu(onglet, 'Switch to English');
      await p.attendre(900);
      p.verifier((await (await entree('Passer en français')).getAttribute('lang')) === 'fr', '« Passer en français » devait être marqué en français.');
      await dansLeMenu(onglet, 'Passer en français');
      await p.attendre(900);

      // L'horloge de « Ouvrir les accès » : la phrase cite le délai, sans parenthèses.
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const panneau = await p.lireLeSymbole(/« Tous les 3 jours sans accès »/);
      const phrase = await p.voir('n’est pas fini au bout du délai « Tous les 3 jours sans accès », on relance', panneau);
      p.verifier(!(await phrase.innerText()).includes('('), 'La phrase du panneau sur la relance ne devait pas porter de parenthèses.');
    },
  },
  {
    id: 'P29d',
    titre: 'Fenêtre étroite : chaque symbole atteint au clavier se montre en entier, avec son halo',
    ecran: { width: 1000, height: 700 },
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      // Le cadre qui défile autour du dessin : le plus proche ancêtre du schéma qui coupe ce qui dépasse.
      const vue = () =>
        p.schema().evaluate((svg) => {
          let e = svg.parentElement;
          while (e && !/(auto|scroll|hidden)/.test(getComputedStyle(e).overflow + getComputedStyle(e).overflowX)) e = e.parentElement;
          const r = (e ?? document.documentElement).getBoundingClientRect();
          return { x: r.x, y: r.y, d: Math.min(r.right, innerWidth), b: Math.min(r.bottom, innerHeight) };
        });
      await p.symbole(/^Événement de début/).focus();
      const vus = [];
      for (let i = 0; i < 20; i++) {
        await onglet.keyboard.press('Tab');
        await p.attendre(120);
        const s = await onglet.evaluate(() => {
          const e = document.activeElement;
          if (!e?.closest('svg[role="group"]')) return null;
          const halo = e.querySelector(':scope > .halo');
          const r = (halo ?? e).getBoundingClientRect();
          return { nom: e.getAttribute('aria-label').slice(0, 60), x: r.x, y: r.y, d: r.right, b: r.bottom, halo: halo ? getComputedStyle(halo).opacity : null };
        });
        if (!s) break;
        const v = await vue();
        vus.push(s.nom);
        p.verifier(s.halo === '1', `Atteint au clavier, « ${s.nom} » devait montrer son halo.`);
        p.verifier(
          s.x >= v.x - 1 && s.y >= v.y - 1 && s.d <= v.d + 1 && s.b <= v.b + 1,
          `Atteint au clavier, « ${s.nom} » devait apparaître en entier (symbole ${Math.round(s.x)},${Math.round(s.y)}–${Math.round(s.d)},${Math.round(s.b)} ; vue ${Math.round(v.x)},${Math.round(v.y)}–${Math.round(v.d)},${Math.round(v.b)}).`,
        );
      }
      p.verifier(vus.length >= 10, `Tab devait parcourir les symboles du schéma ; il en a atteint ${vus.length}.`);
      await p.capture('symbole-au-clavier');
    },
  },
  {
    id: 'P29e',
    titre: 'À 320 px : les étiquettes du cadre passent au-dessus de leur champ, l’exemple se lit en entier',
    ecran: { width: 320, height: 640 },
    jouer: async (p) => {
      const { onglet } = p;
      const cadre = onglet.getByRole('region', { name: 'Le cadre du processus' });
      // « Pour le bénéfice de » au-dessus de « Le nouveau collaborateur », en entier.
      const terme = cadre.getByRole('term').filter({ hasText: 'Pour le bénéfice de' });
      const champ = cadre.getByRole('textbox', { name: 'Pour le bénéfice de' });
      p.verifier((await champ.inputValue()) === 'Le nouveau collaborateur', 'Dans « Accueillir », le bénéficiaire devait être « Le nouveau collaborateur ».');
      const [bt, bc] = [await terme.boundingBox(), await champ.boundingBox()];
      p.verifier(bt.y + bt.height <= bc.y + 1, '« Pour le bénéfice de » devait passer au-dessus de son champ.');
      const entier = await champ.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth);
      p.verifier(entier, '« Le nouveau collaborateur » devait se lire en entier, dans la largeur de l’écran.');

      // « Vous signez » au-dessus de son champ, et l'exemple « votre nom, pour vos enregistrements » en entier.
      const signe = cadre.getByRole('textbox', { name: 'Vous signez' });
      // Le texte lui-même, et non l'étiquette qui peut envelopper aussi le champ.
      const be = await cadre.evaluate((zone) => {
        const marcheur = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
        for (let n = marcheur.nextNode(); n; n = marcheur.nextNode())
          if (n.textContent.trim() === 'Vous signez') {
            const r = document.createRange();
            r.selectNodeContents(n);
            const b = r.getBoundingClientRect();
            return { y: b.y, height: b.height };
          }
        return null;
      });
      const bs = await signe.boundingBox();
      p.verifier(be, 'Le cadre devait porter le texte « Vous signez ».');
      p.verifier(be.y + be.height <= bs.y + 1, '« Vous signez » devait passer au-dessus de son champ.');
      const exemple = await signe.evaluate((e) => {
        const s = getComputedStyle(e, '::placeholder');
        const c = document.createElement('canvas').getContext('2d');
        c.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const interieur = e.clientWidth - parseFloat(getComputedStyle(e).paddingLeft) - parseFloat(getComputedStyle(e).paddingRight);
        return { texte: e.placeholder, largeur: c.measureText(e.placeholder).width, place: interieur, droite: e.getBoundingClientRect().right };
      });
      p.verifier(exemple.texte === 'votre nom, pour vos enregistrements', `L’exemple de « Vous signez » devait être « votre nom, pour vos enregistrements » ; il est « ${exemple.texte} ».`);
      p.verifier(
        exemple.largeur <= exemple.place + 1 && exemple.droite <= 321,
        `L’exemple « ${exemple.texte} » devait se lire en entier (${Math.round(exemple.largeur)} px de texte pour ${Math.round(exemple.place)} px de champ).`,
      );
      await cadre.scrollIntoViewIfNeeded();
      await p.capture('320-cadre', cadre);
    },
  },
  {
    id: 'P29f',
    titre: 'Jour et nuit : photographies à comparer à l’œil',
    theme: 'dark',
    jouer: async (p) => {
      // La nuit, puis le jour par le bouton du thème : que chaque thème garde ses couleurs se juge à l'œil.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      await p.capture('nuit');
      await dansLeMenu(p.onglet, /Passer en mode jour|mode jour/i);
      await p.attendre(300);
      await p.capture('jour');
    },
  },
];
