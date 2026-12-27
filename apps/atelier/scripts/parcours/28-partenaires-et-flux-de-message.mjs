/** PR #36 et #51 : les partenaires hors du processus, leurs piscines fermées, les flux de message, l'infobulle des noms coupés. */
import { dansLeMenu } from '../barre.mjs';
import { ajouter, bandes, etape, exporter, leNoeud, recit } from './26-envoyer-un-message.mjs';

/** Les flux de message (pointillés) : identifiant du symbole relié, points, pointillés, pointe d'arrivée. */
const flux = (p) =>
  p.schema().evaluate((svg) =>
    [...svg.querySelectorAll('path[data-flux]')].map((c) => ({
      id: c.getAttribute('data-flux'),
      points: [...(c.getAttribute('d') ?? '').matchAll(/[ML]\s*([-\d.]+)[ ,]([-\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) })),
      pointilles: c.getAttribute('stroke-dasharray'),
      pointe: c.getAttribute('marker-end'),
    })),
  );

/** La pointe d'un flux de message est-elle creuse (remplie du fond de la feuille) ? */
const pointeCreuse = (p) => p.schema().evaluate((svg) => svg.querySelector('marker#pointe-du-message path')?.getAttribute('fill') === 'var(--feuille, #fff)');

/** Un segment horizontal ou vertical traverse-t-il la boîte carrée de demi-côté `r` autour de `n` ? */
const traverse = (points, n, r = 22) =>
  points.slice(1).some((b, i) => {
    const a = points[i];
    const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [y1, y2] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    return x2 >= n.x - r && x1 <= n.x + r && y2 >= n.y - r && y1 <= n.y + r;
  });

const valeurDe = async (dans, nom) => dans.getByRole('combobox', { name: nom }).inputValue();

export const parcours = [
  {
    id: 'P28a',
    titre: 'Partenaires : récit, piscines, flux de message, panneau, légende, coach, exports, anglais',
    jouer: async (p) => {
      const { onglet } = p;

      // 1. Commander : « à : Le fournisseur » sous l'envoi, « de la part de : Le fournisseur » sous l'accusé de réception.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const envoi = etape(p, 'envoie le message :');
      p.verifier((await valeurDe(envoi, 'À qui part ce message, hors du processus ?')) === 'Le fournisseur', 'Sous l’envoi « Bon de commande », le récit devait dire « à : Le fournisseur ».');
      await p.voir('à :', envoi);
      const accuse = recit(p).getByRole('listitem').filter({ has: onglet.getByRole('textbox', { name: 'Qu’attend-on ?' }) }).filter({ hasText: 'de la part de :' }).last();
      p.verifier(await accuse.count(), 'Sous « Si … arrive en premier », le récit devait porter « de la part de : ».');
      p.verifier(
        (await accuse.getByRole('textbox', { name: 'Qu’attend-on ?' }).inputValue()) === 'Accusé de réception' && (await valeurDe(accuse, 'Qui envoie ce message, hors du processus ?')) === 'Le fournisseur',
        'Sous « Si Accusé de réception arrive en premier », le récit devait dire « de la part de : Le fournisseur ».',
      );

      // Le schéma : une piscine « Le fournisseur », sous les couloirs, marquée « hors du processus ».
      const lesBandes = await bandes(p);
      const fournisseur = lesBandes.find((b) => b.nom === 'Le fournisseur');
      p.verifier(fournisseur, 'Le schéma devait montrer une piscine « Le fournisseur ».');
      p.verifier(fournisseur.texte.includes('hors du processus'), 'La piscine « Le fournisseur » devait être marquée « hors du processus ».');
      const couloirs = lesBandes.filter((b) => ['Acheteur', 'Responsable achats'].includes(b.nom));
      p.verifier(couloirs.every((c) => fournisseur.y >= c.y + c.h), 'La piscine « Le fournisseur » devait être sous les couloirs du processus.');
      p.verifier(await p.onglet.getByRole('img', { name: /^Piscine de « Le fournisseur », hors du processus/ }).count(), 'La piscine devait se lire « Piscine de « Le fournisseur », hors du processus… ».');

      // Les flux, en pointillés : l'un descend du « Bon de commande », pointe creuse ; l'autre remonte vers « Accusé
      // de réception » en contournant « 5 jours sans accusé de réception ».
      p.verifier(await pointeCreuse(p), 'La pointe d’un flux de message devait être creuse.');
      const bon = await leNoeud(p, /^Événement intermédiaire de message émis\. Acheteur envoie ce message : « Bon de commande »/, 'l’envoi « Bon de commande »');
      const recu = await leNoeud(p, /^Attente d’un message\. .*« Accusé de réception »/, 'l’attente « Accusé de réception »');
      const cinqJours = await leNoeud(p, /« 5 jours sans accusé de réception »/, 'l’échéance « 5 jours sans accusé de réception »');
      const lesFlux = await flux(p);
      const fBon = lesFlux.find((f) => f.id === bon.id);
      p.verifier(fBon?.pointilles, 'Un flux de message en pointillés devait partir du « Bon de commande ».');
      p.verifier(fBon.points[0].y > bon.y && fBon.points.at(-1).y === fournisseur.y, 'Le flux du « Bon de commande » devait descendre jusqu’à la piscine « Le fournisseur ».');
      p.verifier(fBon.pointe === 'url(#pointe-du-message)', 'Le flux du « Bon de commande » devait finir sur la pointe creuse d’un flux de message.');
      const fRecu = lesFlux.find((f) => f.id === recu.id);
      p.verifier(fRecu?.pointilles, 'Un flux de message en pointillés devait arriver à « Accusé de réception ».');
      p.verifier(fRecu.points[0].y === fournisseur.y && fRecu.points.at(-1).y > recu.y && fRecu.points.at(-1).y < recu.y + 25, 'Le flux d’« Accusé de réception » devait remonter de la piscine jusqu’à l’enveloppe.');
      p.verifier(!traverse(fRecu.points, cinqJours), `Le flux d’« Accusé de réception » devait contourner « 5 jours sans accusé de réception » ; il passe par ${fRecu.points.map((pt) => `${pt.x},${pt.y}`).join(' → ')}.`);
      await p.capture('commander', p.schema());

      // 3. Le panneau de l'enveloppe « Bon de commande ».
      const panneau = await p.lireLeSymbole(/^Événement intermédiaire de message émis\. Acheteur envoie ce message : « Bon de commande »/);
      await p.voir('Événement intermédiaire de message émis', panneau);
      await p.voir('Le message part vers « Le fournisseur », hors du processus : sa piscine est dessinée à part', panneau);

      // 4. La légende : « Piscine (participant) », puis « Flux de message ».
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      const legende = onglet.getByRole('list', { name: 'Les symboles de ce schéma' });
      for (const [entree, forme] of [
        ['Piscine (participant)', 'Une grande bande fermée, au nom d’un partenaire, sous les couloirs du processus'],
        ['Flux de message', 'Une ligne en pointillés, un petit cercle à son départ et une pointe creuse à son arrivée'],
      ]) {
        const bouton = legende.getByRole('button', { name: new RegExp(entree.replace(/[()]/g, '\\$&')) });
        p.verifier(await bouton.count(), `La légende devait proposer « ${entree} ».`);
        await bouton.first().click();
        await p.attendre(200);
        await p.voir(forme);
      }

      // 2. Payer : « de la part de : Le fournisseur » sous le déclencheur, « à : Le fournisseur » sous le résultat ;
      // un flux monte vers « Facture reçue », un autre descend de la fin.
      await p.choisirProcessus(/Payer un fournisseur/);
      p.verifier((await valeurDe(etape(p, 'Tout commence quand'), 'Qui envoie ce message, hors du processus ?')) === 'Le fournisseur', 'Sous le déclencheur de « Payer », le récit devait dire « de la part de : Le fournisseur ».');
      p.verifier((await valeurDe(etape(p, 'C’est réussi quand'), 'À qui part ce message, hors du processus ?')) === 'Le fournisseur', 'Sous le résultat de « Payer », le récit devait dire « à : Le fournisseur ».');
      const debut = await leNoeud(p, /^Événement de début message\. .*« Facture reçue »/, 'le début par message « Facture reçue »');
      const fin = await leNoeud(p, /^Événement de fin message\. .*« Fournisseur payé et prévenu »/, 'la fin par message « Fournisseur payé et prévenu »');
      const piscinePayer = (await bandes(p)).find((b) => b.nom === 'Le fournisseur');
      const fluxPayer = await flux(p);
      const fDebut = fluxPayer.find((f) => f.id === debut.id);
      const fFin = fluxPayer.find((f) => f.id === fin.id);
      p.verifier(fDebut && fDebut.points[0].y === piscinePayer.y && fDebut.points.at(-1).y > debut.y, 'Un flux devait monter de la piscine vers « Facture reçue ».');
      p.verifier(fFin && fFin.points[0].y > fin.y && fFin.points.at(-1).y === piscinePayer.y, 'Un flux devait descendre de la fin « Fournisseur payé et prévenu » vers la piscine.');
      await p.capture('payer', p.schema());

      // 5. Accueillir : un envoi « Contrat signé » ; le coach demande avec qui ; la liste propose « Le fournisseur » ;
      // « La banque » fait naître sa piscine, qui disparaît quand on efface le nom.
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      await ajouter(p, recit(p).getByRole('button', { name: '+ Et ensuite ?' }).last(), /^On prévient/);
      const nouvel = etape(p, 'envoie le message :');
      await nouvel.getByRole('textbox', { name: 'Quel message ?' }).fill('Contrat signé');
      await p.voir('Avec qui échange-t-on ce message ?', nouvel);
      const proposes = await onglet.locator('datalist#partenaires-connus option').evaluateAll((os) => os.map((o) => o.value));
      p.verifier(proposes.includes('Le fournisseur'), `La liste de « à : » devait proposer « Le fournisseur » ; elle propose ${proposes.join(', ') || 'rien'}.`);
      const aQui = nouvel.getByRole('combobox', { name: 'À qui part ce message, hors du processus ?' });
      await aQui.fill('La banque');
      await p.attendre(250);
      p.verifier((await bandes(p)).some((b) => b.nom === 'La banque'), 'Une piscine « La banque » devait apparaître.');
      await p.nePasVoir('Avec qui échange-t-on ce message ?', nouvel);
      await aQui.fill('');
      await p.attendre(250);
      p.verifier(!(await bandes(p)).some((b) => b.nom === 'La banque'), 'La piscine « La banque » devait disparaître une fois le nom effacé.');

      // 6. Les exports de « Commander » : la procédure nomme le partenaire ; le BPMN a un participant sans processus et des messageFlow.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const procedure = await exporter(p, /La procédure rédigée/);
      p.verifier(procedure.contenu.includes('Bon de commande (à : Le fournisseur, hors du processus)'), 'La procédure devait contenir « Bon de commande (à : Le fournisseur, hors du processus) ».');
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const participants = [...bpmn.contenu.matchAll(/<bpmn:participant\b[^>]*>/g)].map((m) => m[0]);
      p.verifier(participants.some((m) => /name="Le fournisseur"/.test(m) && !/processRef=/.test(m)), 'Le BPMN devait avoir un participant « Le fournisseur » sans processus (piscine fermée).');
      p.verifier((bpmn.contenu.match(/<bpmn:messageFlow\b/g) ?? []).length >= 2, 'Le BPMN devait porter des messageFlow.');

      // En anglais : « to: », « from: », « Pool (participant) », « Message flow ».
      await dansLeMenu(onglet, /Switch to English/);
      await p.attendre(300);
      await p.voir('to:');
      await p.voir('from:');
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'The symbols in this diagram' }).click();
      const legendeEn = onglet.getByRole('list', { name: 'The symbols in this diagram' });
      p.verifier(await legendeEn.getByRole('button', { name: /Pool \(participant\)/ }).count(), 'La légende anglaise devait proposer « Pool (participant) ».');
      p.verifier(await legendeEn.getByRole('button', { name: /Message flow/ }).count(), 'La légende anglaise devait proposer « Message flow ».');
    },
  },
  {
    id: 'P28b',
    titre: 'Noms coupés : l’infobulle d’une bande donne le nom entier, seulement s’il est coupé',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      // Les noms courts n'ont pas d'infobulle.
      const courts = await bandes(p);
      for (const nom of ['Acheteur', 'Le demandeur']) {
        const b = courts.find((x) => x.nom === nom);
        p.verifier(b, `Le schéma devait montrer la bande « ${nom} ».`);
        p.verifier(b.infobulle === null && !b.texte.includes('…'), `« ${nom} » tient en entier : sa bande ne devait pas avoir d’infobulle.`);
      }

      // Un partenaire au nom long : sa piscine le coupe, et l'infobulle le donne en entier.
      const long = 'Le fournisseur professionnel de Lyon';
      await etape(p, 'envoie le message :').getByRole('combobox', { name: 'À qui part ce message, hors du processus ?' }).fill(long);
      await p.attendre(300);
      const piscine = (await bandes(p)).find((b) => b.nom === long);
      p.verifier(piscine, `Le schéma devait montrer la piscine « ${long} ».`);
      p.verifier(piscine.texte.includes('…'), `Le nom « ${long} » devait être coupé dans sa bande ; elle affiche « ${piscine.texte} ».`);
      p.verifier(piscine.infobulle === long, `L’infobulle de la piscine devait donner « ${long} » ; elle donne ${piscine.infobulle === null ? 'rien' : `« ${piscine.infobulle} »`}.`);

      // Un acteur au nom long : même chose pour son couloir.
      const acteur = 'Responsable des achats indirects et des frais généraux';
      await etape(p, 'envoie le message :').getByRole('combobox', { name: 'Qui ?' }).fill(acteur);
      await p.attendre(300);
      const couloir = (await bandes(p)).find((b) => b.nom === acteur);
      p.verifier(couloir, `Le schéma devait montrer le couloir « ${acteur} ».`);
      p.verifier(couloir.texte.includes('…'), `Le nom « ${acteur} » devait être coupé dans son couloir ; il affiche « ${couloir.texte} ».`);
      p.verifier(couloir.infobulle === acteur, `L’infobulle du couloir devait donner « ${acteur} » ; elle donne ${couloir.infobulle === null ? 'rien' : `« ${couloir.infobulle} »`}.`);
      // La bande d'un nom coupé reçoit la souris (sinon l'infobulle ne s'ouvrirait jamais).
      const recoit = await onglet.locator(`g[data-bande="${acteur}"]`).evaluate((g) => getComputedStyle(g).pointerEvents);
      p.verifier(recoit !== 'none', 'La bande d’un nom coupé devait recevoir la souris, pour montrer son infobulle.');
      await p.capture('noms-coupes', onglet.getByRole('region', { name: 'Le schéma' }));
    },
  },
];
