/** Donner un avis : une phrase, une capture si on la veut, et sa messagerie s'ouvre, le mail déjà écrit. Rien ne part de l'atelier. */
import { statSync } from 'node:fs';

/** En deux morceaux : ce fichier est publié, et les robots y cherchent des adresses. */
const ADRESSE = ['contact', 'candybpm.com'].join('@');

/** Retient le mail que la page ouvre, sans lancer de messagerie. */
const guetterLeMail = (onglet) =>
  onglet.evaluate(() => {
    window.mails = [];
    document.addEventListener('click', (e) => {
      const lien = e.target.closest?.('a[href^="mailto:"]');
      if (!lien) return;
      e.preventDefault();
      window.mails.push(lien.getAttribute('href'));
    }, true);
  });

const mailOuvert = async (p) => {
  const mails = await p.onglet.evaluate(() => window.mails);
  p.verifier(mails.length === 1, `Un mail devait s’ouvrir, un seul ; il y en a ${mails.length}.`);
  const url = new URL(mails[0]);
  return { a: url.pathname, sujet: url.searchParams.get('subject'), corps: url.searchParams.get('body'), longueur: mails[0].length };
};

const ouvrir = async (p, nom = 'Donner un avis') => {
  await p.onglet.locator('header').getByRole('button', { name: nom, exact: true }).click();
  return p.onglet.getByRole('dialog', { name: nom });
};

/** La couleur d'un point de l'image, en parts de sa largeur et de sa hauteur. */
const couleur = (toile, x, y) =>
  toile.evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data].slice(0, 3).join(','), [x, y]);

const tracer = async (p, toile, [x1, y1], [x2, y2]) => {
  const b = await toile.boundingBox();
  await p.onglet.mouse.move(b.x + b.width * x1, b.y + b.height * y1);
  await p.onglet.mouse.down();
  await p.onglet.mouse.move(b.x + b.width * x2, b.y + b.height * y2, { steps: 4 });
  await p.onglet.mouse.up();
  await p.attendre(100);
};

const MASQUE = '17,24,39';

export const parcours = [
  {
    id: 'P67',
    titre: 'Donner un avis, depuis l’en-tête, sans capture : rien n’est photographié, le mail est prêt, rien de confidentiel ne s’y glisse',
    jouer: async (p) => {
      const { onglet } = p;
      await guetterLeMail(onglet);
      const fenetre = await ouvrir(p);
      const bouton = fenetre.getByRole('button', { name: 'Préparer le mail' });
      p.verifier(!(await fenetre.getByRole('checkbox').isChecked()), 'La capture ne devait pas être cochée d’avance.');
      p.verifier((await fenetre.locator('canvas').count()) === 0, 'Aucune image ne devait être prise sans la demander.');
      p.verifier(await bouton.isDisabled(), 'Sans un mot écrit, il n’y a pas de mail à préparer.');
      await fenetre.getByRole('textbox').fill('Je voulais ajouter une étape.\nElle est arrivée à la fin.');
      await p.voir(/Le mail dira aussi : candyBPM \d+\.\d+\.\d+ · .*français · 1600\s×\s1000\./, fenetre);
      await p.attendre(300);
      await p.capture('sans-capture');
      // Échap referme ; rouverte, la fenêtre a gardé ce qu'on avait écrit.
      await onglet.keyboard.press('Escape');
      p.verifier((await onglet.getByRole('dialog').count()) === 0, 'Échap devait refermer la fenêtre.');
      await ouvrir(p);
      p.verifier((await fenetre.getByRole('textbox').inputValue()).startsWith('Je voulais'), 'Le texte écrit devait être gardé.');
      // Trop long pour un mail préparé : c'est dit, rien n'est coupé en douce.
      const ecrit = await fenetre.getByRole('textbox').inputValue();
      await fenetre.getByRole('textbox').fill('très long '.repeat(200));
      await p.voir('raccourcissez', fenetre);
      p.verifier(await bouton.isDisabled(), 'Un texte trop long ne devait pas pouvoir partir coupé.');
      await fenetre.getByRole('textbox').fill(ecrit);
      await bouton.click();
      await p.voir('Le mail est prêt');
      const mail = await mailOuvert(p);
      p.verifier(mail.a === ADRESSE, `Le mail devait aller à ${ADRESSE} ; il va à ${mail.a}.`);
      p.verifier(!(await onglet.evaluate(() => document.documentElement.outerHTML.includes('mailto:' + 'contact'))), 'Aucun lien portant l’adresse ne devait rester dans la page.');
      p.verifier(mail.sujet === 'Avis sur candyBPM', `L’objet devait être « Avis sur candyBPM » ; c’est « ${mail.sujet} ».`);
      p.verifier(mail.corps.startsWith('Je voulais ajouter une étape.\r\nElle est arrivée à la fin.'), `Le mail devait commencer par l’avis ; il dit : ${mail.corps}`);
      p.verifier(!/capture/i.test(mail.corps), 'Sans capture, le mail ne devait pas en parler.');
      p.verifier(!/collaborateur|Manager|Chargé RH/.test(mail.corps), 'Le mail ne devait rien reprendre du processus ouvert.');
      await onglet.getByRole('button', { name: 'Terminer' }).click();
      await ouvrir(p);
      p.verifier((await fenetre.getByRole('textbox').inputValue()) === '', 'Un avis terminé devait laisser la place au suivant.');
    },
  },
  {
    id: 'P67b',
    titre: 'Donner un avis avec capture : la page sans la fenêtre, entourer, masquer pour de bon, retirer, coller dans le mail',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await guetterLeMail(onglet);
      const fenetre = await ouvrir(p);
      await fenetre.getByRole('textbox').fill('La flèche traverse une étape.');
      await fenetre.getByRole('checkbox', { name: /Joindre une capture/ }).check();
      const toile = fenetre.locator('canvas');
      await toile.waitFor();
      await p.attendre(300);
      // L'image est la page, au clair : ni la fenêtre ni son voile n'y sont.
      p.verifier((await couleur(toile, 0.5, 0.01)) === '255,255,255', `Le haut de la capture devait être la barre, sans voile ; on y lit ${await couleur(toile, 0.5, 0.01)}.`);
      await tracer(p, toile, [0.4, 0.3], [0.7, 0.5]);
      await fenetre.getByRole('button', { name: 'Masquer' }).click();
      await tracer(p, toile, [0.3, 0.3], [0.02, 0.15]);
      p.verifier((await couleur(toile, 0.1, 0.2)) === MASQUE, 'Le masque devait couvrir l’image pour de bon.');
      await tracer(p, toile, [0.8, 0.8], [0.9, 0.9]);
      p.verifier((await couleur(toile, 0.85, 0.85)) === MASQUE, 'Le second masque devait être posé.');
      await fenetre.getByRole('button', { name: 'Retirer le dernier cadre' }).click();
      p.verifier((await couleur(toile, 0.85, 0.85)) !== MASQUE, 'Le dernier cadre devait être retiré.');
      await p.capture('capture-marquee');
      // Au clavier : une flèche fait venir un cadre, Maj l'agrandit, Entrée le pose ; Échap y renonce sans fermer.
      await toile.focus();
      await onglet.keyboard.press('ArrowRight');
      await onglet.keyboard.press('Escape');
      p.verifier(await fenetre.isVisible(), 'Échap sur un cadre en cours ne devait pas fermer la fenêtre.');
      await onglet.keyboard.press('ArrowRight');
      await onglet.keyboard.press('Shift+ArrowDown');
      await onglet.keyboard.press('Enter');
      p.verifier((await couleur(toile, 0.5, 0.45)) === MASQUE, 'Le cadre posé au clavier devait masquer l’image.');
      await fenetre.getByRole('button', { name: 'Préparer le mail' }).click();
      await p.voir('collez la capture');
      await p.attendre(200);
      await p.capture('mail-pret');
      const mail = await mailOuvert(p);
      p.verifier(/\[Collez la capture ici/.test(mail.corps), `Le mail devait dire où coller la capture ; il dit : ${mail.corps}`);
      // Ce qui est dans le presse-papiers est bien l'image marquée.
      const collee = await onglet.evaluate(async () => {
        const [objet] = await navigator.clipboard.read();
        const image = await createImageBitmap(await objet.getType('image/png'));
        const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        c.getContext('2d').drawImage(image, 0, 0);
        return { largeur: image.width, masque: [...c.getContext('2d').getImageData(Math.round(image.width * 0.1), Math.round(image.height * 0.2), 1, 1).data].slice(0, 3).join(',') };
      });
      p.verifier(collee.largeur === 1600 && collee.masque === MASQUE, `L’image copiée devait porter le masque ; on y lit ${JSON.stringify(collee)}.`);
      await onglet.getByRole('button', { name: 'Copier le texte' }).click();
      await p.voir('Texte copié.');
    },
  },
  {
    id: 'P67c',
    titre: 'Donner un avis, en anglais et la nuit, quand le navigateur refuse la copie : la capture se télécharge',
    langue: 'en-GB',
    theme: 'dark',
    jouer: async (p) => {
      const { onglet } = p;
      await guetterLeMail(onglet);
      await onglet.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new Error('refusé')); });
      const fenetre = await ouvrir(p, 'Give feedback');
      await fenetre.getByRole('textbox').fill('The arrow crosses a step.');
      await fenetre.getByRole('checkbox', { name: /Attach a screenshot/ }).check();
      await fenetre.locator('canvas').waitFor();
      await p.attendre(300);
      await p.capture('anglais-nuit');
      const fichier = await p.telecharger(() => fenetre.getByRole('button', { name: 'Prepare the email' }).click());
      p.verifier(fichier.nom === 'candybpm-capture.png' && statSync(fichier.chemin).size > 20000, `La capture devait se télécharger ; on a reçu ${fichier.nom}.`);
      await p.voir('The screenshot is in your downloads');
      const mail = await mailOuvert(p);
      p.verifier(/\[Attach the downloaded screenshot: candybpm-capture\.png\]/.test(mail.corps), `Le mail devait dire quel fichier joindre ; il dit : ${mail.corps}`);
      // Décochée, la capture disparaît.
      await onglet.getByRole('button', { name: 'Done', exact: true }).click();
      await ouvrir(p, 'Give feedback');
      await fenetre.getByRole('checkbox').check();
      await fenetre.locator('canvas').waitFor();
      await fenetre.getByRole('checkbox').uncheck();
      p.verifier((await fenetre.locator('canvas').count()) === 0, 'Décochée, la capture devait disparaître.');
    },
  },
];
