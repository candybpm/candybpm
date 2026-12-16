/** PR #49 : « Une précision ? », l'annotation textuelle : un crochet relié par des pointillés, qui ne change rien au déroulement. */
import { norm, avancerJusqua, ceQuiSePasse, champVide, choisirEtape, ecrire, exporter, lancerLePasAPas, recit, textesDuSchema } from './32-selon-le-cas.mjs';

/** Les notes du schéma : leur cadre, leurs lignes, et le bout de leurs pointillés (le point le plus bas). */
const notes = (p) =>
  p.schema().evaluate((svg) =>
    [...svg.querySelectorAll('g[data-note]')].map((g) => {
      const r = g.querySelector(':scope > rect').getBoundingClientRect();
      const trait = g.querySelector(':scope > path');
      const ctm = trait.getScreenCTM();
      const l = trait.getTotalLength();
      const bouts = [trait.getPointAtLength(0), trait.getPointAtLength(l)].map((q) => new DOMPoint(q.x, q.y).matrixTransform(ctm));
      return {
        id: g.getAttribute('data-note'),
        cadre: { x: r.left, y: r.top, d: r.right, b: r.bottom },
        lignes: [...g.querySelectorAll('text')].map((t) => {
          const b = t.getBoundingClientRect();
          return { texte: t.textContent, italique: t.getAttribute('font-style') === 'italic', d: b.right, x: b.left };
        }),
        bout: bouts.reduce((a, b) => (b.y > a.y ? b : a)),
      };
    }),
  );

/**
 * Ce qu'une note recouvre dans le schéma : un symbole, un libellé, une flèche (ou un flux de message, des pointillés
 * de document), le bord d'un couloir ou d'une piscine. Mesuré à l'écran ; les flèches sont échantillonnées tous les 3 px.
 */
const ceQueLesNotesRecouvrent = (p) =>
  p.schema().evaluate((svg) => {
    const dedans = (r, x, y, m = 1) => x > r.left + m && x < r.right - m && y > r.top + m && y < r.bottom - m;
    const croise = (a, b, m = 1) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
    const union = (els) => {
      const rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width || r.height);
      return rs.length ? { left: Math.min(...rs.map((r) => r.left)), top: Math.min(...rs.map((r) => r.top)), right: Math.max(...rs.map((r) => r.right)), bottom: Math.max(...rs.map((r) => r.bottom)) } : null;
    };
    const symboles = [...svg.querySelectorAll('g[data-noeud]')].map((g) => ({ nom: (g.getAttribute('aria-label') ?? '').slice(0, 50), r: union([...g.children].filter((e) => !e.classList.contains('halo') && e.tagName !== 'text')) }));
    const fleches = [...svg.querySelectorAll(':scope > path, g[data-document] > path')];
    const bords = [...svg.querySelectorAll(':scope > rect')].flatMap((r) => {
      const b = r.getBoundingClientRect();
      return b.width > 300 ? [b.top, b.bottom] : [];
    });
    const sortie = [];
    for (const g of svg.querySelectorAll('g[data-note]')) {
      const note = g.querySelector(':scope > rect').getBoundingClientRect();
      const qui = (g.querySelector('text')?.textContent ?? '').slice(0, 30);
      for (const s of symboles) if (s.r && croise(note, s.r)) sortie.push(`la note « ${qui}… » recouvre le symbole « ${s.nom}… »`);
      for (const t of svg.querySelectorAll('text')) {
        if (g.contains(t) || !t.textContent.trim()) continue;
        if (croise(note, t.getBoundingClientRect())) sortie.push(`la note « ${qui}… » recouvre le libellé « ${t.textContent.trim()} »`);
      }
      for (const f of fleches) {
        const ctm = f.getScreenCTM();
        const l = f.getTotalLength();
        for (let k = 0; k <= l; k += 3) {
          const q = f.getPointAtLength(k);
          const e = new DOMPoint(q.x, q.y).matrixTransform(ctm);
          if (dedans(note, e.x, e.y)) {
            sortie.push(`la note « ${qui}… » est traversée par une flèche (${f.getAttribute('d').slice(0, 40)}…)`);
            break;
          }
        }
      }
      for (const y of bords) if (y > note.top + 1 && y < note.bottom - 1) sortie.push(`la note « ${qui}… » chevauche le bord d’un couloir (y = ${y.toFixed(0)})`);
    }
    return sortie;
  });

const verifierQueRienNeSeRecouvre = async (p, ou) => {
  const recouvre = await ceQueLesNotesRecouvrent(p);
  p.verifier(!recouvre.length, `${ou} : aucune note ne devait chevaucher un symbole, un libellé, une flèche ou un bord de couloir ; ${recouvre.join(' ; ')}.`);
};

const noteDe = async (p, debut) => {
  const toutes = await notes(p);
  const n = toutes.find((x) => x.lignes.map((l) => l.texte).join(' ').startsWith(debut));
  p.verifier(n !== undefined, `Le schéma devait poser une note « ${debut}… » ; il pose : ${toutes.map((x) => x.lignes.map((l) => l.texte).join(' ')).join(' | ') || 'aucune'}.`);
  return n;
};

export const parcours = [
  {
    id: 'P34a',
    titre: 'Une précision ? : les notes des exemples, à leur place, sans rien recouvrir',
    jouer: async (p) => {
      // « Commander… » : la note du losange tient sur trois lignes, ses pointillés s'arrêtent au-dessus de la question.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const seuil = await noteDe(p, 'Seuil fixé par la');
      p.verifier(seuil.lignes.length === 3, `La note du losange devait tenir sur trois lignes ; elle en a ${seuil.lignes.length}.`);
      const question = (await textesDuSchema(p)).find((t) => t.texte.startsWith('Le montant dépasse-t-il'));
      p.verifier(seuil.bout.y <= question.y + 1, `Les pointillés de la note devaient s'arrêter au-dessus de la question (bout ${seuil.bout.y.toFixed(0)}, haut de la question ${question.y.toFixed(0)}).`);
      await verifierQueRienNeSeRecouvre(p, 'Commander auprès d’un fournisseur');
      await p.capture('commander', p.schema());

      // « Payer… » : la note de « Émettre le virement » ne touche ni flèche ni haut de couloir.
      await p.choisirProcessus(/Payer un fournisseur/);
      await noteDe(p, 'Paiement à 30 jours');
      await verifierQueRienNeSeRecouvre(p, 'Payer un fournisseur');
      await p.capture('payer', p.schema());

      // « Clôturer… » : les pointillés de la note de « Justifier les comptes » descendent jusqu'au bord du cadre.
      await p.choisirProcessus(/Clôturer le mois/);
      const justifier = await noteDe(p, 'Chaque compte de bilan');
      const cadre = await p.schema().evaluate((svg) => svg.querySelector('g[data-cadre] > rect').getBoundingClientRect().top);
      p.verifier(Math.abs(justifier.bout.y - cadre) <= 2, `Les pointillés de la note devaient descendre jusqu'au bord du cadre (bout ${justifier.bout.y.toFixed(0)}, bord ${cadre.toFixed(0)}).`);
      await verifierQueRienNeSeRecouvre(p, 'Clôturer le mois');
      await p.capture('cloturer', p.schema());
    },
  },
  {
    id: 'P34b',
    titre: 'Une précision ? : note vide, note qui décide, lecture et pas à pas, texte long, deux notes, retrait, export',
    jouer: async (p) => {
      const { onglet } = p;
      const r = recit(p);
      const etape = { nom: 'Fait quoi ?', valeur: 'Créer le dossier du collaborateur' };
      let ligne = await choisirEtape(p, etape.nom, etape.valeur);
      await ligne.getByRole('button', { name: 'Avec quoi ?' }).click();
      await ligne.getByRole('button', { name: 'une précision', exact: true }).click();
      await p.attendre(200);

      // Vide : le coach demande ce qu'elle dit, le schéma écrit « note ? » en italique.
      await p.voir('Que dit cette note ?', r);
      const vide = await noteDe(p, 'note ?');
      p.verifier(vide.lignes[0].italique, 'La note vide devait écrire « note ? » en italique.');

      // « Si… » : le coach soupçonne une décision cachée.
      const champ = await champVide(p, 'Quelle précision ?');
      await ecrire(p, champ, 'Si le collaborateur est cadre, prévoir un badge');
      await p.voir('Une décision cachée dans la note ?', r);
      await ecrire(p, champ, 'Le dossier est créé avant le premier jour');
      await p.nePasVoir('Une décision cachée dans la note ?', r);

      // La lecture du symbole et le pas à pas la rappellent.
      const panneau = await p.lireLeSymbole(/« Créer le dossier du collaborateur »/);
      await p.voir('Une note précise : « Le dossier est créé avant le premier jour »', panneau);
      await lancerLePasAPas(p);
      await (await avancerJusqua(p, 'Chargé RH : « Créer le dossier du collaborateur »')).click();
      const dit = await ceQuiSePasse(p);
      p.verifier(norm(dit).includes('À noter : « Le dossier est créé avant le premier jour »'), `Le pas à pas devait dire « À noter : « Le dossier est créé avant le premier jour » » ; il dit : ${dit}`);
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // Un texte long et une adresse sans espace ne débordent ni du crochet ni du récit.
      await ecrire(p, await (async () => (await choisirEtape(p, etape.nom, etape.valeur)).getByRole('textbox', { name: 'Quelle précision ?' }))(), 'Voir la liste https://intranet.exemple.fr/ressources-humaines/accueil/liste-du-premier-jour-version-complete.pdf avant de commencer, et prévenir le manager de tout retard dans la création du dossier');
      const longue = await noteDe(p, 'Voir la liste');
      for (const l of longue.lignes) p.verifier(l.d <= longue.cadre.d + 1, `La ligne « ${l.texte} » déborde du cadre de la note.`);
      const deborde = await onglet.getByRole('textbox', { name: 'Quelle précision ?' }).first().evaluate((e) => e.scrollWidth > e.clientWidth + 1);
      p.verifier(!deborde, 'Le champ de la note, dans le récit, ne devait pas déborder.');
      await verifierQueRienNeSeRecouvre(p, 'Note longue');
      await p.capture('note-longue', p.schema());

      // Une seconde note : un même crochet, deux paragraphes.
      ligne = await choisirEtape(p, etape.nom, etape.valeur);
      await ligne.getByRole('button', { name: 'Avec quoi ?' }).click();
      await ligne.getByRole('button', { name: 'une précision', exact: true }).click();
      await p.attendre(200);
      await ecrire(p, await champVide(p, 'Quelle précision ?'), 'Remettre le livret d’accueil');
      const toutes = (await notes(p)).filter((n) => n.lignes.some((l) => l.texte.startsWith('Voir la liste')));
      p.verifier(toutes.length === 1, 'Les deux notes de l’étape devaient partager un seul crochet.');
      p.verifier(toutes[0].lignes.some((l) => l.texte.startsWith('Remettre le livret')), 'Le crochet devait porter le second paragraphe, « Remettre le livret d’accueil ».');
      const panneau2 = await p.lireLeSymbole(/« Créer le dossier du collaborateur »/);
      await p.voir('Des notes précisent :', panneau2);
      await verifierQueRienNeSeRecouvre(p, 'Deux notes');
      await p.capture('deux-notes', p.schema());

      // Le BPMN porte les annotations.
      await p.rienChoisir();
      const bpmn = await exporter(p, 'bpmn');
      p.verifier(/<bpmn:textAnnotation\b/.test(bpmn.contenu) && bpmn.contenu.includes('Remettre le livret d’accueil'), 'Le BPMN devait contenir une textAnnotation « Remettre le livret d’accueil ».');

      // Retirer les notes : le crochet disparaît.
      ligne = await choisirEtape(p, etape.nom, etape.valeur);
      while (await ligne.getByRole('button', { name: 'Retirer cette note' }).count()) {
        await ligne.getByRole('button', { name: 'Retirer cette note' }).first().click();
        await p.attendre(150);
      }
      p.verifier(!(await notes(p)).length, 'Une fois les notes retirées, le schéma de l’accueil ne devait plus porter de crochet.');
    },
  },
  {
    id: 'P34c',
    titre: 'Une précision ? : un nombre n’est pas coupé entre deux lignes de la note',
    jouer: async (p) => {
      // « 10 000 € » est un seul nombre : il ne se lit pas « 10 » en fin de ligne, « 000 € » au début de la suivante.
      await p.choisirProcessus(/Clôturer le mois/);
      const n = await noteDe(p, 'Chaque compte de bilan');
      const lignes = n.lignes.map((l) => l.texte.trim());
      const coupe = lignes.findIndex((l, i) => i < lignes.length - 1 && /\d$/.test(l) && /^\d/.test(lignes[i + 1]));
      await p.capture('nombre', p.schema());
      p.verifier(coupe < 0, `La note coupe un nombre entre deux lignes : « ${lignes[coupe]} » / « ${lignes[coupe + 1]} ».`);
    },
  },
];
