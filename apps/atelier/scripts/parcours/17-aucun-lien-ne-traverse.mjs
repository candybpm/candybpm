/**
 * PR #20, #21, #22 : aucun lien ne traverse une boîte, dans la page comme dans le fichier BPMN exporté.
 * Le rendu dans Camunda (étiquette sur le trait d'un couloir, texte sur l'engrenage) reste à l'œil humain :
 * on ne vérifie ici que les positions écrites dans le fichier.
 */

/** Un segment [a, b] coupe-t-il l'intérieur d'une boîte (rétrécie de `marge`) ? Découpage de Liang-Barsky. */
export const traverse = ([ax, ay], [bx, by], { x0, x1, y0, y1 }, marge = 1) => {
  const [gx, dx, hy, by_] = [x0 + marge, x1 - marge, y0 + marge, y1 - marge];
  if (gx >= dx || hy >= by_) return false;
  let t0 = 0;
  let t1 = 1;
  const vx = bx - ax;
  const vy = by - ay;
  for (const [p, q] of [
    [-vx, ax - gx],
    [vx, dx - ax],
    [-vy, ay - hy],
    [vy, by_ - ay],
  ]) {
    if (p === 0) {
      if (q <= 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 >= t1) return false;
    }
  }
  return t1 - t0 > 1e-6;
};

/** La boîte qui contient un point, à `tolerance` près : l'extrémité d'un lien touche le bord de sa boîte. */
const boiteDuPoint = (boites, [x, y], tolerance = 2) =>
  boites.filter((b) => x >= b.x0 - tolerance && x <= b.x1 + tolerance && y >= b.y0 - tolerance && y <= b.y1 + tolerance);

/** Les liens qui traversent une boîte autre que leurs deux extrémités, dits en clair. */
export const traversees = (boites, liens) => {
  const fautes = [];
  for (const lien of liens) {
    const exclues = new Set([...(lien.de ?? boiteDuPoint(boites, lien.pts[0])), ...(lien.vers ?? boiteDuPoint(boites, lien.pts.at(-1)))]);
    for (let i = 0; i + 1 < lien.pts.length; i++)
      for (const b of boites)
        if (!exclues.has(b) && traverse(lien.pts[i], lien.pts[i + 1], b))
          fautes.push(`le lien ${lien.nom ?? lien.pts.map((p) => p.map(Math.round).join(',')).join(' → ')} traverse « ${b.nom} »`);
  }
  return [...new Set(fautes)];
};

/** Les boîtes (symboles) et les liens (flux de séquence et de message) du schéma affiché, en coordonnées du SVG. */
const mesurerLeSchema = (onglet) =>
  onglet.evaluate(() => {
    const svg = document.querySelector('svg[role="group"]');
    const boites = [...svg.querySelectorAll('g[data-noeud]')].map((g) => {
      const [, x, y] = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute('transform')).map(Number);
      // Le halo déborde de 7 du symbole, de chaque côté (Schema.tsx).
      const halo = g.querySelector('rect.halo');
      const l = -Number(halo.getAttribute('x')) - 7;
      const h = -Number(halo.getAttribute('y')) - 7;
      return { nom: (g.getAttribute('aria-label') ?? '').split('. ').slice(0, 2).join('. '), x0: x - l, x1: x + l, y0: y - h, y1: y + h };
    });
    // Le tracé arrondit les coins (L entrée, Q coin, sortie) : tous ses points sont sur la ligne brisée d'origine.
    const liens = [...svg.querySelectorAll('path[marker-end="url(#pointe)"], path[data-flux]')].map((p) => {
      // Un pont (L entrée, A, L, A sortie) enjambe la flèche croisée : on le remet à plat, pour lire la ligne d'origine.
      const aPlat = p.getAttribute('d').replace(/ L\S+ A\S+ 0 0 [01] \S+ L\S+ A\S+ 0 0 [01] \S+/g, '');
      const n = (aPlat.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const pts = [];
      for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
      return { pts };
    });
    return { boites, liens };
  });

/** Les couples de liens qui se coupent ; deux liens qui se touchent à un bout ne se coupent pas. */
const croisements = (liens) => {
  const troncons = liens.flatMap(({ pts }, lien) => pts.slice(1).map((q, i) => ({ lien, p: pts[i], q })));
  const entre = (v, a, b) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
  return troncons.flatMap((h) =>
    h.p[1] !== h.q[1] ? [] : troncons.filter((v) => v.lien !== h.lien && v.p[0] === v.q[0] && entre(v.p[0], h.p[0], h.q[0]) && entre(h.p[1], v.p[1], v.q[1])).map((v) => `${Math.round(v.p[0])},${Math.round(h.p[1])}`),
  );
};

/** Une facture payée par un acteur, ou renvoyée par un autre : le chemin du paiement remonte au résultat. */
const FACTURE = {"format": "atelier-de-processus/processus", "version": 1, "processus": {"id": "proc-d6d8122c", "nom": "Payer une facture fournisseur", "service": "Comptabilité", "declencheur": "Facture reçue", "resultat": "Facture payée", "beneficiaire": "Le fournisseur", "etapes": [{"id": "act-3277cf89", "type": "activite", "libelle": "Vérifier la facture", "acteur": "Comptable", "executant": "personne"}, {"id": "dec-de033a8c", "type": "decision", "libelle": "Facture conforme ?", "acteur": "Comptable", "chemins": [{"id": "ch-547add43", "reponse": "Oui", "etapes": [{"id": "act-73852941", "type": "activite", "libelle": "Valider le paiement", "acteur": "Responsable", "executant": "personne"}], "fin": null}, {"id": "ch-9341a492", "reponse": "Non", "etapes": [{"id": "act-522a0762", "type": "activite", "libelle": "Renvoyer au fournisseur", "acteur": "Comptable", "executant": "personne"}], "fin": {"libelle": "Facture renvoyée"}}]}], "rejeux": [], "modification": {"par": "", "le": "2026-12-16T02:59"}}, "appeles": []};

const EXEMPLES = ['Payer un fournisseur', 'Commander auprès d’un fournisseur', 'Accueillir un nouveau collaborateur', 'Clôturer le mois'];

export const parcours = [
  {
    id: 'P17a',
    titre: 'Aucun lien ne traverse une boîte dans le schéma (les quatre exemples, récit replié)',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/^Payer un fournisseur/);

      // Replier le récit : le schéma prend toute la place, le récit disparaît.
      const largeurAvant = (await onglet.getByRole('region', { name: 'Le schéma' }).boundingBox()).width;
      await onglet.getByRole('button', { name: 'Replier le récit, pour laisser toute la place au schéma' }).click();
      await p.attendre(300);
      p.verifier(!(await onglet.getByRole('region', { name: 'Le récit' }).isVisible().catch(() => false)), 'Replié, le récit ne devait plus être visible.');
      p.verifier(await onglet.getByRole('button', { name: 'Déplier le récit' }).isVisible(), 'Replié, on devait voir le bouton « Déplier le récit ».');
      const largeurApres = (await onglet.getByRole('region', { name: 'Le schéma' }).boundingBox()).width;
      p.verifier(largeurApres > largeurAvant + 100, `Replié, le schéma devait s'élargir ; il passe de ${Math.round(largeurAvant)} à ${Math.round(largeurApres)} px.`);

      // La flèche de l'horloge « Prochaine échéance de paiement » mène à « Émettre le virement », dans le couloir
      // « Trésorier », sans toucher « Demander une facture rectifiée au fournisseur ».
      let { boites, liens } = await mesurerLeSchema(onglet);
      const boite = (debut) => boites.find((b) => b.nom.includes(debut));
      const horloge = boite('« Prochaine échéance de paiement »') ?? boite('Attente d’une échéance');
      const virement = boite('« Émettre le virement »');
      const rectifiee = boite('« Demander une facture rectifiée au fournisseur »');
      const enregistrer = boite('« Enregistrer le paiement en comptabilité »');
      p.verifier(horloge && virement && rectifiee && enregistrer, 'Le schéma de « Payer un fournisseur » devait montrer l’horloge, « Émettre le virement », « Demander une facture rectifiée… » et « Enregistrer le paiement… ».');
      const deLHorloge = liens.find((l) => boiteDuPoint([horloge], l.pts[0]).length && boiteDuPoint([virement], l.pts.at(-1)).length);
      p.verifier(deLHorloge, 'Une flèche devait aller de l’horloge « Prochaine échéance de paiement » à « Émettre le virement ».');
      p.verifier(deLHorloge.pts.every(([x]) => x > rectifiee.x1), 'La flèche de l’horloge devait passer à droite de « Demander une facture rectifiée au fournisseur ».');
      const versLeLogiciel = liens.find((l) => boiteDuPoint([virement], l.pts[0]).length && boiteDuPoint([enregistrer], l.pts.at(-1)).length);
      p.verifier(versLeLogiciel, 'Une flèche devait aller de « Émettre le virement » à « Enregistrer le paiement en comptabilité ».');
      let fautes = traversees(boites, liens);
      p.verifier(!fautes.length, `Payer un fournisseur : ${fautes.join(' ; ')}.`);
      await p.capture('payer-replie', p.schema());

      // Les autres exemples, à la même règle.
      for (const nom of EXEMPLES.slice(1)) {
        await p.choisirProcessus(new RegExp(`^${nom}`));
        ({ boites, liens } = await mesurerLeSchema(onglet));
        p.verifier(liens.length > 3, `${nom} : le schéma devait avoir des liens à mesurer.`);
        fautes = traversees(boites, liens);
        p.verifier(!fautes.length, `${nom} : ${fautes.join(' ; ')}.`);
      }
    },
  },
  {
    id: 'P17b',
    titre: 'Export BPMN : fichier bien formé, chaque lien dessiné sans traverser de forme, libellés dans leur couloir',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/^Payer un fournisseur/);
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const bpmn = await p.telecharger(() => onglet.getByRole('button', { name: /^Le schéma en BPMN 2\.0/ }).click());
      p.verifier(bpmn.nom === 'payer-un-fournisseur.bpmn', `Le fichier devait s'appeler payer-un-fournisseur.bpmn ; il s'appelle ${bpmn.nom}.`);

      // Le fichier est relu par l'analyseur XML du navigateur, comme le ferait un outil de modélisation.
      const lu = await onglet.evaluate((texte) => {
        const doc = new DOMParser().parseFromString(texte, 'application/xml');
        if (doc.querySelector('parsererror')) return { erreur: doc.querySelector('parsererror').textContent };
        const BPMN = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
        const DI = 'http://www.omg.org/spec/BPMN/20100524/DI';
        const DC = 'http://www.omg.org/spec/DD/20100524/DC';
        const DDI = 'http://www.omg.org/spec/DD/20100524/DI';
        const tous = (ns, nom) => [...doc.getElementsByTagNameNS(ns, nom)];
        const bornes = (el) => {
          const b = el && [...el.children].find((c) => c.namespaceURI === DC && c.localName === 'Bounds');
          if (!b) return null;
          const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => Number(b.getAttribute(a)));
          return { x0: x, y0: y, x1: x + w, y1: y + h };
        };
        const formes = {};
        const libelles = {};
        for (const s of tous(DI, 'BPMNShape')) {
          formes[s.getAttribute('bpmnElement')] = bornes(s);
          const l = [...s.children].find((c) => c.localName === 'BPMNLabel');
          if (l) libelles[s.getAttribute('bpmnElement')] = bornes(l);
        }
        const traces = {};
        for (const e of tous(DI, 'BPMNEdge')) traces[e.getAttribute('bpmnElement')] = tous(DDI, 'waypoint').filter((w) => w.parentNode === e).map((w) => [Number(w.getAttribute('x')), Number(w.getAttribute('y'))]);
        const nomDe = (id) => doc.querySelector(`[id="${id}"]`)?.getAttribute('name') ?? id;
        const genreDe = (id) => doc.querySelector(`[id="${id}"]`)?.localName ?? '?';
        const flux = tous(BPMN, 'sequenceFlow').map((f) => ({ id: f.getAttribute('id'), de: f.getAttribute('sourceRef'), vers: f.getAttribute('targetRef') }));
        const noeuds = tous(BPMN, 'process').flatMap((pr) => [...pr.children].filter((c) => /(Event|Task|task|Gateway|subProcess|callActivity)$/.test(c.localName)).map((c) => c.getAttribute('id')));
        const couloirs = tous(BPMN, 'lane').map((l) => ({ id: l.getAttribute('id'), nom: l.getAttribute('name'), membres: tous(BPMN, 'flowNodeRef').filter((r) => r.parentNode === l).map((r) => r.textContent.trim()) }));
        return { formes, libelles, traces, flux, noeuds, couloirs, noms: Object.fromEntries([...noeuds, ...flux.map((f) => f.id)].map((id) => [id, `${genreDe(id)} « ${nomDe(id)} »`])) };
      }, bpmn.contenu);
      p.verifier(!lu.erreur, `Le fichier BPMN devait être du XML bien formé ; l'analyseur dit : ${lu.erreur}`);

      // Chaque symbole a sa forme, chaque lien son tracé.
      const sansForme = lu.noeuds.filter((id) => !lu.formes[id]);
      p.verifier(!sansForme.length, `Chaque symbole devait être dessiné (BPMNShape) ; il manque : ${sansForme.map((id) => lu.noms[id]).join(', ')}.`);
      const sansTrace = lu.flux.filter((f) => !(lu.traces[f.id]?.length >= 2));
      p.verifier(!sansTrace.length, `Chaque lien devait être dessiné (BPMNEdge) ; il manque : ${sansTrace.map((f) => f.id).join(', ')}.`);

      // Aucun lien ne traverse une forme autre que sa source et sa cible.
      const boites = lu.noeuds.map((id) => ({ id, nom: lu.noms[id], ...lu.formes[id] }));
      const liens = lu.flux.map((f) => ({ nom: `${lu.noms[f.de]} → ${lu.noms[f.vers]}`, pts: lu.traces[f.id], de: boites.filter((b) => b.id === f.de), vers: boites.filter((b) => b.id === f.vers) }));
      const fautes = traversees(boites, liens);
      p.verifier(!fautes.length, `Dans le fichier exporté : ${fautes.join(' ; ')}.`);

      // Le libellé d'une question tient dans son couloir : il ne chevauche pas le trait qui le sépare du suivant.
      for (const c of lu.couloirs) {
        const bande = lu.formes[c.id];
        for (const id of c.membres.filter((m) => lu.noms[m]?.startsWith('exclusiveGateway') && lu.libelles[m])) {
          const l = lu.libelles[id];
          p.verifier(l.y0 >= bande.y0 && l.y1 <= bande.y1, `Le libellé de ${lu.noms[id]} (y ${l.y0} à ${l.y1}) devait tenir dans le couloir « ${c.nom} » (y ${bande.y0} à ${bande.y1}).`);
        }
      }
    },
  },
  {
    id: 'P17c',
    titre: 'Une réponse qui s’arrête, l’autre chez un autre acteur : leurs flèches ne se croisent pas',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.locator('input[type="file"]').first().setInputFiles({ name: 'facture.processus.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(FACTURE)) });
      await p.voir('Payer une facture fournisseur', onglet.getByRole('combobox', { name: 'Processus', exact: true }));
      await p.attendre(300);
      const { boites, liens } = await mesurerLeSchema(onglet);
      p.verifier(liens.length === 6, `Le schéma devait avoir six flèches ; il en a ${liens.length}.`);
      const coupes = croisements(liens);
      p.verifier(!coupes.length, `Aucune flèche ne devait en croiser une autre ; croisement en ${coupes.join(' et ')}.`);
      const fautes = traversees(boites, liens);
      p.verifier(!fautes.length, `${fautes.join(' ; ')}.`);
      await p.capture('facture', p.schema());
    },
  },
];
