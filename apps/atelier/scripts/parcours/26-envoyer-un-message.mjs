/** PR #33 : « On envoie un message », et le processus qui s'achève en envoyant un message. */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

// Outils partagés par les parcours P26 à P31 (le lanceur n'en fournit pas l'équivalent).

/** Le récit, la zone où l'on raconte. */
export const recit = (p) => p.onglet.getByRole('region', { name: /^(Le récit|The story)$/ });

/**
 * Ouvre le menu Exporter et télécharge l'export dont le nom répond à `nom`. Les espaces insécables de la
 * typographie française (avant « : », dans « » ) deviennent des espaces simples, pour comparer au texte attendu.
 */
export const exporter = async (p, nom) => {
  await p.onglet.locator('[data-menu="processus"] > summary').click();
  const fichier = await p.telecharger(() => p.onglet.getByRole('menuitem', { name: nom }).or(p.onglet.getByRole('button', { name: nom })).first().click());
  return { ...fichier, contenu: fichier.contenu.replace(/[  ]/g, ' ') };
};

/** Les symboles du schéma : identifiant, nom lu, centre (coordonnées du dessin). */
export const noeuds = (p) =>
  p.schema().evaluate((svg) =>
    [...svg.querySelectorAll('[data-noeud]')].map((g) => {
      const [, x, y] = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '') ?? [];
      return { id: g.getAttribute('data-noeud'), nom: g.getAttribute('aria-label') ?? '', x: Number(x), y: Number(y) };
    }),
  );

/** Les points par où passe un tracé SVG (M, L, et l'arrivée de chaque courbe Q), dans l'ordre. */
export const chemin = (d) =>
  [...d.matchAll(/([MLQ])([^MLQ]*)/g)].map(([, , nombres]) => {
    const n = nombres.trim().split(/[ ,]+/).map(Number);
    return { x: n.at(-2), y: n.at(-1) };
  });

/** Le symbole dont le nom lu répond à `re` ; échoue en le disant s'il n'y en a pas. */
export const leNoeud = async (p, re, quoi) => {
  const n = (await noeuds(p)).find((x) => re.test(x.nom));
  p.verifier(n, `Le schéma devait montrer ${quoi} ; aucun symbole ne répond à ${re}.`);
  return n;
};

/** Les bandes de gauche (couloirs des acteurs, piscines des partenaires) : nom, haut, hauteur, infobulle. */
export const bandes = (p) =>
  p.onglet.getByRole('region', { name: /^(Le schéma|The diagram)$/ }).evaluate((zone) =>
    [...zone.querySelectorAll('g[data-bande]')].map((g) => {
      const r = g.querySelector('rect');
      return {
        nom: g.getAttribute('data-bande'),
        y: Number(r?.getAttribute('y')),
        h: Number(r?.getAttribute('height')),
        texte: [...(zone.querySelector(`[data-nom-de-bande="${CSS.escape(g.getAttribute('data-bande'))}"]`)?.querySelectorAll('text') ?? [])].map((t) => t.textContent).join(' '),
        infobulle: g.querySelector(':scope > title')?.textContent ?? null,
      };
    }),
  );

/** Ouvre le menu « Et ensuite ? » donné et y choisit `choix`. */
export const ajouter = async (p, bouton, choix) => {
  await bouton.click();
  await p.onglet.getByRole('list', { name: /^(Que se passe-t-il ensuite \?|What happens next\?)$/ }).getByRole('button', { name: choix }).click();
  await p.attendre(250);
};

/** L'étape du récit (un élément de liste) qui contient `texte`, la plus intérieure. */
export const etape = (p, texte) => recit(p).getByRole('listitem').filter({ hasText: texte }).last();

export const parcours = [
  {
    id: 'P26',
    titre: 'Envoyer un message, fin par message : schéma, récit, coach, pas à pas, exports',
    jouer: async (p) => {
      const { onglet } = p;

      // 1. Commander : après « Émettre le bon de commande », un événement de message émis, enveloppe pleine.
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const envoi = await leNoeud(p, /^Événement intermédiaire de message émis\. Acheteur envoie ce message : « Bon de commande »/, 'l’envoi « Bon de commande »');
      const emettre = await leNoeud(p, /« Émettre le bon de commande »/, 'l’activité « Émettre le bon de commande »');
      p.verifier(envoi.x > emettre.x && envoi.y === emettre.y, 'L’envoi « Bon de commande » devait suivre « Émettre le bon de commande », sur la même ligne.');
      const enveloppe = (id) => p.schema().evaluate((svg, id) => svg.querySelector(`[data-noeud="${id}"] rect[rx="1"]`)?.parentElement.getAttribute('fill'), id);
      p.verifier((await enveloppe(envoi.id)) !== 'none', 'L’enveloppe de l’envoi « Bon de commande » devait être pleine.');
      const accuse = await leNoeud(p, /^Attente d’un message\. .*« Accusé de réception »/, 'l’attente « Accusé de réception »');
      p.verifier(accuse.x > envoi.x, 'L’attente « Accusé de réception » devait venir après l’envoi.');
      p.verifier((await enveloppe(accuse.id)) === 'none', 'L’enveloppe de l’attente « Accusé de réception » devait être creuse.');
      // Le récit se lit « Acheteur envoie le message : Bon de commande ».
      const etapeEnvoi = etape(p, 'envoie le message :');
      p.verifier((await etapeEnvoi.getByRole('combobox', { name: 'Qui ?' }).inputValue()) === 'Acheteur', 'Dans le récit, l’envoi devait être fait par « Acheteur ».');
      p.verifier((await etapeEnvoi.getByRole('textbox', { name: 'Quel message ?' }).inputValue()) === 'Bon de commande', 'Dans le récit, le message envoyé devait être « Bon de commande ».');

      // 4 (pas à pas). Le jeton traverse l'envoi sans s'arrêter : le pas suivant propose aussitôt la course.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Vérifier pas à pas' }).click();
      await (await avancerJusqua(p, 'Acheteur envoie : « Bon de commande »')).click();
      await p.voir('Acheteur envoie le message : « Bon de commande ». L’enveloppe pleine laisse passer le jeton aussitôt');
      const zone = p.zoneDuDeroulement();
      p.verifier(await zone.getByRole('button', { name: '« Accusé de réception » arrive en premier' }).count(), 'Juste après l’envoi, le pas à pas devait proposer « « Accusé de réception » arrive en premier ».');
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      // Les exports de « Commander » : l'envoi est un intermediateThrowEvent à messageEventDefinition.
      const bpmnCommander = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(
        /<bpmn:intermediateThrowEvent\b[^>]*name="Bon de commande"[^>]*>[\s\S]*?<bpmn:messageEventDefinition\b[\s\S]*?<\/bpmn:intermediateThrowEvent>/.test(bpmnCommander.contenu),
        'Le BPMN de « Commander » devait porter un intermediateThrowEvent « Bon de commande » avec une messageEventDefinition.',
      );
      const procCommander = await exporter(p, /La procédure rédigée/);
      p.verifier(procCommander.contenu.includes('**Acheteur** envoie un message, sans attendre de réponse : Bon de commande'), 'La procédure de « Commander » devait dire « Acheteur envoie un message, sans attendre de réponse : Bon de commande ».');

      // 2. Payer : la fin envoie un message ; la bascule « S’achève : » change le schéma et la vignette du récit.
      await p.choisirProcessus(/Payer un fournisseur/);
      const finMessage = /^Événement de fin message\. Le processus a atteint son résultat : « Fournisseur payé et prévenu »/;
      const fin = await leNoeud(p, finMessage, 'la fin par message « Fournisseur payé et prévenu »');
      const dessinDeFin = (id) => p.schema().evaluate((svg, id) => svg.querySelector(`[data-noeud="${id}"]`).innerHTML, id);
      const dessinFinMessage = await dessinDeFin(fin.id);
      p.verifier(/stroke-width="3\.9/.test(dessinFinMessage) && /rect[^>]*rx="1"/.test(dessinFinMessage), 'La fin devait être un cercle épais à enveloppe.');
      p.verifier((await enveloppe(fin.id)) !== 'none', 'L’enveloppe de la fin « Fournisseur payé et prévenu » devait être pleine.');
      const resultat = etape(p, 'C’est réussi quand');
      const vignette = () => resultat.locator('svg[aria-hidden="true"]').first().innerHTML();
      const vignetteMessage = await vignette();
      await resultat.getByRole('radio', { name: 'simplement' }).check({ force: true });
      await p.attendre(250);
      const finSimple = await leNoeud(p, /^Événement de fin\. Le processus a atteint son résultat : « Fournisseur payé et prévenu »/, 'une fin simple une fois « simplement » coché');
      p.verifier(!/rect[^>]*rx="1"/.test(await dessinDeFin(finSimple.id)), 'Avec « simplement », la fin ne devait plus porter d’enveloppe.');
      p.verifier(/rect[^>]*rx="1"/.test(vignetteMessage), 'La vignette du résultat, dans le récit, devait porter l’enveloppe tant que la fin envoie un message.');
      p.verifier(!/rect[^>]*rx="1"/.test(await vignette()), 'La vignette du résultat, dans le récit, devait perdre l’enveloppe à la bascule sur « simplement ».');
      await resultat.getByRole('radio', { name: 'en envoyant un message' }).check({ force: true });
      await p.attendre(250);
      await leNoeud(p, finMessage, 'de nouveau la fin par message une fois « en envoyant un message » coché');
      p.verifier(/rect[^>]*rx="1"/.test(await vignette()), 'Revenue à « en envoyant un message », la vignette devait reprendre l’enveloppe.');

      const bpmnPayer = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(
        /<bpmn:endEvent\b[^>]*name="Fournisseur payé et prévenu"[^>]*>[\s\S]*?<bpmn:messageEventDefinition\b[\s\S]*?<\/bpmn:endEvent>/.test(bpmnPayer.contenu),
        'Le BPMN de « Payer » devait porter un endEvent « Fournisseur payé et prévenu » avec une messageEventDefinition.',
      );

      // 3. Un envoi ajouté sans objet : le coach le demande ; rempli, l'enveloppe pleine apparaît dans le couloir de l'acteur.
      const finDuRecit = recit(p).getByRole('button', { name: '+ Et ensuite ?' }).last();
      await ajouter(p, finDuRecit, /^On prévient/);
      const nouvel = etape(p, 'envoie le message :');
      await p.voir('Conseil : Quel message envoie-t-on ?', nouvel);
      const qui = await nouvel.getByRole('combobox', { name: /^(Qui \?|Quel logiciel \?)$/ }).inputValue();
      await nouvel.getByRole('textbox', { name: 'Quel message ?' }).fill('Avis de paiement');
      await p.attendre(250);
      await p.nePasVoir('Quel message envoie-t-on ?', nouvel);
      const avis = await leNoeud(p, /^Événement intermédiaire de message émis\. .*« Avis de paiement »/, 'l’envoi « Avis de paiement »');
      const couloir = (await bandes(p)).find((b) => b.nom === qui);
      p.verifier(couloir, `Le schéma devait avoir un couloir « ${qui} ».`);
      p.verifier(avis.y > couloir.y && avis.y < couloir.y + couloir.h, `L’envoi « Avis de paiement » devait être dans le couloir de « ${qui} », celui qui l’envoie.`);

      // 5. Une attente sans objet : le coach demande « Qu’attend-on ? », et plus « Que attend-on ? ».
      await ajouter(p, recit(p).getByRole('button', { name: '+ Et ensuite ?' }).last(), /^On attend/);
      await p.voir('Conseil : Qu’attend-on ?');
      await p.nePasVoir('Que attend-on');
    },
  },
];
