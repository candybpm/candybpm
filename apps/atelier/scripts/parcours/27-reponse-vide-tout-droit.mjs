/** PR #34 : une réponse qui ne fait rien file tout droit jusqu'à la jonction, sans prendre de rangée. */
import { bandes, leNoeud, noeuds } from './26-envoyer-un-message.mjs';

/** Les flèches pleines du schéma (flux de séquence), chacune en liste de points. */
const fleches = (p) =>
  p.schema().evaluate((svg) =>
    [...svg.querySelectorAll(':scope > path[marker-end="url(#pointe)"]')].map((c) =>
      [...(c.getAttribute('d') ?? '').matchAll(/[ML]\s*([-\d.]+)[ ,]([-\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) })),
    ),
  );

export const parcours = [
  {
    id: 'P27',
    titre: 'Une réponse vide file tout droit : « Non » va droit à la jonction, « Oui » descend et remonte',
    jouer: async (p) => {
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const question = await leNoeud(p, /^Passerelle exclusive\. La question « Le montant dépasse-t-il 5 000 € \? »/, 'la question « Le montant dépasse-t-il 5 000 € ? »');
      const jonctions = (await noeuds(p)).filter((n) => /^Passerelle exclusive, en jonction\./.test(n.nom) && n.x > question.x).sort((a, b) => a.x - b.x);
      const jonction = jonctions[0];
      p.verifier(jonction, 'Après la question, le schéma devait montrer le second losange, la jonction.');
      p.verifier(jonction.y === question.y, `Le second losange devait être sur la ligne de la question (y ${question.y}) ; il est à y ${jonction.y}.`);

      // « Non » : une seule flèche, horizontale, du bord droit de la question au bord gauche de la jonction.
      const toutes = await fleches(p);
      const droite = toutes.find((f) => f[0].x > question.x && f[0].y === question.y && f.at(-1).x < jonction.x && f.at(-1).y === jonction.y);
      p.verifier(droite, '« Non » devait filer de la question à la jonction par une flèche.');
      p.verifier(
        droite.every((pt) => pt.y === question.y),
        `La flèche « Non » devait aller tout droit ; elle passe par ${droite.map((pt) => `${pt.x},${pt.y}`).join(' → ')}.`,
      );
      const etiquetteNon = await p.schema().evaluate(
        (svg, [x1, x2, y]) => [...svg.querySelectorAll('text')].some((t) => t.textContent === 'Non' && +t.getAttribute('x') > x1 && +t.getAttribute('x') < x2 && Math.abs(+t.getAttribute('y') - y) < 20),
        [question.x, jonction.x, question.y],
      );
      p.verifier(etiquetteNon, 'L’étiquette « Non » devait être posée sur la flèche droite.');

      // « Oui » : descend chez « Responsable achats » vers « Lancer un appel d’offres », puis remonte à la jonction.
      const appel = await leNoeud(p, /^Activité\. Responsable achats fait ce travail : « Lancer un appel d’offres »/, '« Lancer un appel d’offres »');
      const couloirs = await bandes(p);
      const responsable = couloirs.find((b) => b.nom === 'Responsable achats');
      p.verifier(appel.y > responsable.y && appel.y < responsable.y + responsable.h, '« Lancer un appel d’offres » devait être dans le couloir « Responsable achats ».');
      const descente = toutes.find((f) => f[0].x > question.x && f[0].y === question.y && f.at(-1).y === appel.y && f.at(-1).x < appel.x);
      p.verifier(descente, 'Une flèche devait descendre de la question vers « Lancer un appel d’offres ».');
      const remontee = toutes.find((f) => f[0].y === appel.y && f[0].x > appel.x && f.at(-1).x === jonction.x && f.at(-1).y > jonction.y);
      p.verifier(remontee, 'Une flèche devait remonter de « Lancer un appel d’offres » jusque sous la jonction.');

      // Le couloir « Acheteur » : la réponse vide n'y prend pas de rangée. Il en a trois : la ligne principale, le
      // message traité à côté (« Question d’un fournisseur », PR #50, venu après la PR #34) et la relance « 5 jours ».
      const acheteur = couloirs.find((b) => b.nom === 'Acheteur');
      const dansAcheteur = (await noeuds(p)).filter((n) => n.y > acheteur.y && n.y < acheteur.y + acheteur.h && !/de bordure/.test(n.nom));
      const rangees = [...new Set(dansAcheteur.map((n) => n.y))].sort((a, b) => a - b);
      p.verifier(rangees.length === 3, `Le couloir « Acheteur » devait avoir trois rangées (ligne principale, message à côté, relance) ; il en a ${rangees.length} (y ${rangees.join(', ')}).`);
      p.verifier(
        !dansAcheteur.some((n) => n.x > question.x && n.x < jonction.x && n.y !== question.y && !/Répondre au fournisseur|Le message est traité/.test(n.nom)),
        'Entre la question et la jonction, rien ne devait occuper une rangée du couloir « Acheteur » pour la réponse « Non ».',
      );
      // La forme d'ensemble se juge à l'œil.
      await p.capture('schema', p.schema());
    },
  },
];
