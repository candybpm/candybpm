/**
 * PR #26 : l'avancement d'un processus, et « Modifié par…, le… à… » posé à l'enregistrement.
 * L'essai à deux postes sur le dossier partagé ne se rejoue pas ici : il faut deux personnes et un vrai réseau.
 */
import { etapeDuChamp } from './20-pour-chaque.mjs';

/** L'étiquette d'avancement que montre la liste des processus pour `nom` (la liste est refermée ensuite). */
const noteDansLaListe = async (p, nom) => {
  const { onglet } = p;
  await onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
  const option = onglet.getByRole('listbox').getByRole('option', { name: nom }).first();
  const texte = await option.innerText();
  await onglet.keyboard.press('Escape');
  await p.attendre(150);
  return texte;
};

/** Enregistre le processus ouvert ; rend le fichier relu. */
const enregistrer = async (p) => {
  const f = await p.telecharger(() => p.onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
  await p.attendre(150);
  return JSON.parse(f.contenu);
};

export const parcours = [
  {
    id: 'P21',
    titre: 'Avancement et « Modifié par…, le… » : la liste, l’enregistrement, le nom retenu, 320 px',
    jouer: async (p) => {
      const { onglet } = p;
      // L'heure est figée, pour que la signature se lise exactement, et qu'on puisse la faire avancer.
      await onglet.clock.install({ time: new Date('2026-12-14T09:05:00') });
      await onglet.reload();
      await p.attendre(400);
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const cadre = onglet.getByRole('region', { name: 'Le cadre du processus' });

      // 1. On signe de son nom.
      await cadre.getByRole('textbox', { name: 'Vous signez' }).fill('Camille Martin');

      // 2. L'avancement passe à « À relire », puis à « Validé » ; la liste des processus le montre aussi.
      const avancement = cadre.getByRole('combobox', { name: 'Avancement' });
      await avancement.selectOption({ label: 'À relire' });
      let note = await noteDansLaListe(p, /Accueillir un nouveau collaborateur/);
      p.verifier(note.includes('À relire'), `La liste des processus devait marquer « Accueillir un nouveau collaborateur » « À relire » ; elle montre « ${note} ».`);
      await avancement.selectOption({ label: 'Validé' });
      note = await noteDansLaListe(p, /Accueillir un nouveau collaborateur/);
      p.verifier(note.includes('Validé'), `La liste des processus devait marquer « Accueillir un nouveau collaborateur » « Validé » ; elle montre « ${note} ».`);
      p.verifier(!note.includes('À relire'), 'Passé à « Validé », le processus ne devait plus être marqué « À relire » dans la liste.');
      await p.nePasVoir(/^Modifié /, cadre);

      // 3. Enregistrer signe le processus : à l'écran et dans le fichier.
      let fichier = await enregistrer(p);
      await p.voir('Modifié par Camille Martin le 14/12/2026 à 09:05', cadre);
      p.verifier(fichier.processus?.avancement === 'valide', `Le fichier devait porter l’avancement « valide » ; il porte ${JSON.stringify(fichier.processus?.avancement)}.`);
      p.verifier(
        fichier.processus?.modification?.par === 'Camille Martin' && fichier.processus.modification.le === '2026-12-14T09:05',
        `Le fichier devait être signé « Camille Martin », le 2026-12-14T09:05 ; il porte ${JSON.stringify(fichier.processus?.modification)}.`,
      );

      // Une heure plus tard, enregistrer sans rien changer ne refait pas de vous l'auteur d'une modification.
      await onglet.clock.setSystemTime(new Date('2026-12-14T10:30:00'));
      fichier = await enregistrer(p);
      await p.voir('Modifié par Camille Martin le 14/12/2026 à 09:05', cadre);
      p.verifier(fichier.processus?.modification?.le === '2026-12-14T09:05', `Sans modification, la signature devait rester celle de 09:05 ; le fichier porte ${JSON.stringify(fichier.processus?.modification)}.`);

      // Une vraie modification, puis enregistrer : la signature prend la nouvelle heure.
      const etape = await etapeDuChamp(onglet, 'Fait quoi ?', 'Accueillir le collaborateur');
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Accueillir le collaborateur à son arrivée');
      fichier = await enregistrer(p);
      await p.voir('Modifié par Camille Martin le 14/12/2026 à 10:30', cadre);
      p.verifier(fichier.processus?.modification?.le === '2026-12-14T10:30', `Après une modification, la signature devait passer à 10:30 ; le fichier porte ${JSON.stringify(fichier.processus?.modification)}.`);

      // Le nom est retenu par le navigateur : il est encore là après rechargement.
      await onglet.reload();
      await p.attendre(400);
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const nom = await cadre.getByRole('textbox', { name: 'Vous signez' }).inputValue();
      p.verifier(nom === 'Camille Martin', `Après rechargement, « Vous signez » devait garder « Camille Martin » ; il montre « ${nom} ».`);

      // À 320 px, « Vous signez » passe au-dessus de son champ plutôt que de rogner l'exemple (RGAA 10.11) :
      // le champ vide doit montrer son exemple en entier, sans que la page déborde.
      const champ = cadre.getByRole('textbox', { name: 'Vous signez' });
      const disposition = () =>
        champ.evaluate((c) => {
          const libelle = c.closest('label');
          const texte = [...libelle.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim() === 'Vous signez');
          const r = document.createRange();
          r.selectNodeContents(texte);
          const t = r.getBoundingClientRect();
          const b = c.getBoundingClientRect();
          // La largeur de l'exemple, mesurée dans la police du champ, contre la place utile du champ.
          const s = getComputedStyle(c);
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          const utile = c.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
          return {
            dessous: b.top >= t.bottom - 1,
            exempleEntier: ctx.measureText(c.placeholder).width <= utile + 0.5,
            dansLeCadre: b.right <= libelle.getBoundingClientRect().right + 1,
            debordement: document.documentElement.scrollWidth - innerWidth,
          };
        });
      await champ.fill('');
      const large = await disposition();
      p.verifier(!large.dessous && large.exempleEntier, `À 1600 px, le champ « Vous signez » devait tenir sur la ligne de son invite, exemple entier ; on mesure ${JSON.stringify(large)}.`);
      await onglet.setViewportSize({ width: 320, height: 900 });
      await p.attendre(300);
      const etroit = await disposition();
      p.verifier(etroit.dessous, 'À 320 px, le champ vide « Vous signez » devait passer sous son invite.');
      p.verifier(etroit.exempleEntier, 'À 320 px, l’exemple « votre nom, pour vos enregistrements » devait se lire en entier dans le champ.');
      p.verifier(etroit.dansLeCadre && etroit.debordement <= 0, `À 320 px, le champ ne devait pas déborder (débordement horizontal de la page : ${etroit.debordement} px).`);
      await p.capture('320px', cadre);

      // Enregistré sans nom : l'atelier le dit. Le nom donné, enregistrer de nouveau signe, sans rien changer au récit.
      await onglet.setViewportSize({ width: 1600, height: 900 });
      const changee = await etapeDuChamp(onglet, 'Fait quoi ?', 'Accueillir le collaborateur à son arrivée');
      await changee.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Accueillir le collaborateur au matin');
      fichier = await enregistrer(p);
      await p.voir('Enregistré sans nom');
      p.verifier(fichier.processus?.modification?.par === '', `Sans nom donné, le fichier ne devait être signé de personne ; il porte ${JSON.stringify(fichier.processus?.modification)}.`);
      await champ.fill('Camille Martin');
      fichier = await enregistrer(p);
      p.verifier(fichier.processus?.modification?.par === 'Camille Martin', `Le nom donné, enregistrer devait signer ; le fichier porte ${JSON.stringify(fichier.processus?.modification)}.`);
      await p.nePasVoir('Enregistré sans nom');
    },
  },
];
