/**
 * PR #45 et #46 : la passerelle inclusive « Selon le cas… », ses conditions sur les flèches, son pas à pas.
 *
 * Ce fichier exporte aussi les gestes communs aux parcours P32 à P38 (récit, schéma, exports) : les fichiers
 * 33 à 38 les importent d'ici plutôt que de les recopier.
 */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

/** Les espaces insécables de la typographie française deviennent des espaces simples, pour comparer. */
export const norm = (texte) => texte.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

/** Le champ du récit qui porte ce nom accessible et contient exactement `valeur`. */
export const champ = async (p, nom, valeur) => {
  const tous = p.onglet.getByRole('textbox', { name: nom });
  const n = await tous.count();
  for (let i = 0; i < n; i++) if ((await tous.nth(i).inputValue()) === valeur) return tous.nth(i);
  throw new Error(`Le récit devait contenir un champ « ${nom} » valant « ${valeur} ».`);
};

/** Choisit une étape du récit en entrant dans un de ses champs ; rend la ligne choisie (ses questions s'y montrent). */
export const choisirEtape = async (p, nom, valeur) => {
  await (await champ(p, nom, valeur)).focus();
  await p.attendre(150);
  return p.onglet.locator('li[data-choisi]').last();
};

/** Ouvre le menu « Et ensuite ? » par `bouton` et y choisit la sorte d'étape dont le libellé commence par `choix`. */
export const ajouterEtape = async (p, bouton, choix) => {
  await bouton.click();
  await p.attendre(150);
  const menu = p.onglet.getByRole('list', { name: 'Que se passe-t-il ensuite ?' }).last();
  // Le premier clic dans un chemin pas encore choisi le choisit, et le récit se redessine : le menu peut s'être refermé.
  if (!(await menu.count())) {
    await bouton.click();
    await p.attendre(150);
  }
  await menu.getByRole('button', { name: new RegExp(`^${choix}`) }).click();
  await p.attendre(200);
};

/** Tape dans un champ comme une personne : tout remplacer, puis laisser le schéma se recalculer. */
export const ecrire = async (p, locator, texte) => {
  await locator.fill(texte);
  await p.attendre(150);
};

/** Le dernier champ vide qui porte ce nom : celui que le geste précédent vient de faire apparaître. */
export const champVide = (p, nom) => champ(p, nom, '');

/**
 * Les textes visibles du schéma, avec leur boîte à l'écran : libellés des symboles, des flèches, des documents,
 * des notes. Le schéma peut déborder de l'écran : getBoundingClientRect mesure quand même.
 */
export const textesDuSchema = (p) =>
  p.schema().evaluate((svg) =>
    [...svg.querySelectorAll('text')]
      .filter((t) => t.textContent.trim())
      .map((t) => {
        const r = t.getBoundingClientRect();
        return { texte: t.textContent.trim(), x: r.left, y: r.top, d: r.right, b: r.bottom, l: r.width, h: r.height, italique: getComputedStyle(t).fontStyle === 'italic' || t.getAttribute('font-style') === 'italic' };
      }),
  );

/** Le texte du schéma qui commence par `debut` ; une erreur qui dit ce qu'on cherchait, sinon. */
export const texteDuSchema = async (p, debut) => {
  const tous = await textesDuSchema(p);
  const t = tous.find((x) => norm(x.texte).startsWith(debut));
  p.verifier(t !== undefined, `Le schéma devait écrire « ${debut}… » ; il écrit : ${tous.map((x) => x.texte).join(' | ')}.`);
  return t;
};

const seCroisent = (a, b, marge = 0.5) => a.x < b.d - marge && b.x < a.d - marge && a.y < b.b - marge && b.y < a.b - marge;

/** Les paires de libellés du schéma qui se recouvrent : la liste doit rester vide. */
export const libellesQuiSeRecouvrent = async (p) => {
  const t = await textesDuSchema(p);
  const paires = [];
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (seCroisent(t[i], t[j])) paires.push(`« ${t[i].texte} » et « ${t[j].texte} »`);
  return paires;
};

/** La boîte à l'écran d'un symbole du schéma. */
export const boite = async (locator) => {
  const r = await locator.evaluate((e) => {
    const b = e.getBoundingClientRect();
    return { x: b.left, y: b.top, d: b.right, b: b.bottom, l: b.width, h: b.height };
  });
  return { ...r, cx: r.x + r.l / 2, cy: r.y + r.h / 2 };
};

/** La bande d'un couloir (ou d'une piscine) du schéma, par son nom ; `null` s'il n'y en a pas. */
export const bande = (p, nom) =>
  p.onglet.evaluate((nom) => {
    const g = [...document.querySelectorAll('g[data-bande]')].find((e) => e.getAttribute('data-bande') === nom);
    const r = g?.querySelector('rect')?.getBoundingClientRect();
    return r ? { y: r.top, b: r.bottom } : null;
  }, nom);

/** Ouvre le menu Exporter et télécharge l'un de ses deux fichiers : 'bpmn' ou 'procedure'. */
export const exporter = async (p, quoi) => {
  const { onglet } = p;
  await onglet.locator('summary', { hasText: /^(Exporter|Export)/ }).click();
  const nom = quoi === 'bpmn' ? /Le schéma en BPMN 2.0|The diagram as BPMN 2.0/ : /La procédure rédigée|The written procedure/;
  return p.telecharger(() => onglet.getByRole('menuitem', { name: nom }).or(onglet.getByRole('button', { name: nom })).first().click());
};

/** Lance le pas à pas (après avoir rendu le panneau à la légende). */
export const lancerLePasAPas = async (p) => {
  await p.rienChoisir();
  await p.onglet.getByRole('button', { name: /^(Dérouler pas à pas|Step through)/ }).click();
  await p.attendre(200);
};

/** Clique un choix du pas à pas par son nom exact (ou une expression). */
export const cliquerLePas = async (p, nom) => {
  const choix = p.zoneDuDeroulement().getByRole('button', { name: nom });
  try {
    await choix.first().waitFor({ state: 'visible', timeout: 2000 });
  } catch {
    const offerts = await choixDuPas(p);
    throw new Error(`Le pas à pas devait proposer ${nom} ; il propose : ${offerts.join(' | ')}.`);
  }
  await choix.first().click();
  await p.attendre(120);
};

/**
 * Avance le pas à pas jusqu'à ce que `nom` soit proposé, en choisissant chaque fois le premier choix qui ne répond
 * pas à `eviter` : utile quand un second jeton doit rester où il est.
 */
export const avancerSans = async (p, nom, eviter, essais = 40) => {
  const zone = p.zoneDuDeroulement();
  for (let i = 0; i < essais; i++) {
    if (await zone.getByRole('button', { name: nom }).count()) return zone.getByRole('button', { name: nom }).first();
    const boutons = zone.getByRole('list').last().getByRole('button');
    const n = await boutons.count();
    let fait = false;
    for (let k = 0; k < n && !fait; k++) {
      const texte = norm(await boutons.nth(k).innerText());
      if (!eviter.test(texte)) {
        await boutons.nth(k).click();
        fait = true;
      }
    }
    if (!fait) throw new Error(`Le pas à pas ne propose plus que ce qu'il fallait éviter (${eviter}).`);
    await p.attendre(100);
  }
  throw new Error(`Le pas à pas n'a jamais proposé ${nom}.`);
};

/** Les choix que propose le pas à pas, en texte normalisé. */
export const choixDuPas = async (p) => (await p.zoneDuDeroulement().getByRole('list').last().getByRole('button').allInnerTexts()).map(norm);

/** Ce que dit « Ce qui vient de se passer », dans le panneau du pas à pas. */
export const ceQuiSePasse = (p) => p.zoneDuDeroulement().locator('[aria-live="polite"]').innerText();

/** Les conseils du coach visibles dans le récit (titres compris). */
export const recit = (p) => p.onglet.getByRole('region', { name: /^(Le récit|The story)$/ }).first();

export { avancerJusqua };

export const parcours = [
  {
    id: 'P32a',
    titre: 'Selon le cas : le losange à rond de l’accueil, son panneau, ses couloirs, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      // L'accueil s'ouvre de lui-même dans un navigateur neuf.
      await p.voir('Que demande le poste ?');

      // Le losange à rond, sa question au-dessus.
      const losange = p.symbole(/^Passerelle inclusive\. La question « Que demande le poste \? »/);
      p.verifier(await losange.count(), 'Le schéma devait porter une passerelle inclusive « Que demande le poste ? ».');
      const question = await texteDuSchema(p, 'Que demande le poste');
      const forme = await boite(losange.locator('polygon').first());
      p.verifier(question.b <= forme.y + 1, `La question devait être écrite au-dessus du losange (bas du texte ${question.b.toFixed(0)}, haut du losange ${forme.y.toFixed(0)}).`);
      // Le losange porte un rond, pas une croix ni un « + ».
      p.verifier((await losange.locator('circle').count()) > 0, 'Le losange inclusif devait porter un rond.');

      // Il vient après le bloc « en même temps », et sa jonction avant « Jour d'arrivée ».
      const jonctionParallele = await boite(p.symbole(/^Passerelle parallèle, en jonction/));
      const jonctionInclusive = await boite(p.symbole(/^Passerelle inclusive, en jonction/));
      const jour = await boite(p.symbole(/Attente d’une échéance.*Jour d’arrivée/));
      const centre = await boite(losange);
      p.verifier(jonctionParallele.cx < centre.cx, 'Le losange à rond devait venir après la jonction du bloc « en même temps ».');
      p.verifier(jonctionInclusive.cx > centre.cx && jonctionInclusive.cx < jour.cx, 'Un losange à rond devait rejoindre les chemins avant « Jour d’arrivée ».');

      // Les deux chemins descendent vers le couloir « Services généraux ».
      const services = await bande(p, 'Services généraux');
      p.verifier(services !== null, 'Le schéma devait avoir un couloir « Services généraux ».');
      for (const nom of [/Commander le badge d’accès/, /Attribuer un véhicule de service/]) {
        const b = await boite(p.symbole(nom));
        p.verifier(b.cy > services.y && b.cy < services.b, `${nom} devait être dans le couloir « Services généraux ».`);
        p.verifier(b.cy > centre.cy, `${nom} devait être plus bas que le losange : le chemin descend.`);
      }
      // Les conditions sont écrites sur les flèches (coupées si la place manque : la lecture les dit en entier).
      await texteDuSchema(p, 'Travail sur');
      await texteDuSchema(p, 'Déplacement');
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);
      await p.capture('schema', p.schema());

      // Le panneau « Ce symbole » nomme la passerelle et la compare à la croix et au « + ».
      const panneau = await p.lireLeSymbole(/^Passerelle inclusive\. La question/);
      await p.voir('Passerelle inclusive', panneau);
      await p.voir('Un losange marqué d’un rond', panneau);
      await p.voir('la croix n’en suit qu’un, le « + » les lance tous sans rien demander', panneau);

      // L'export BPMN porte les passerelles inclusives et leurs conditions.
      await p.rienChoisir();
      const bpmn = await exporter(p, 'bpmn');
      p.verifier((bpmn.contenu.match(/<bpmn:inclusiveGateway\b/g) ?? []).length === 2, 'Le BPMN devait contenir deux inclusiveGateway (l’ouverture et la jonction).');
      p.verifier(/name="Travail sur site"/.test(bpmn.contenu) && /name="Déplacements fréquents"/.test(bpmn.contenu), 'Le BPMN devait nommer les flèches « Travail sur site » et « Déplacements fréquents ».');
      void onglet;
    },
  },
  {
    id: 'P32b',
    titre: 'Selon le cas : le pas à pas propose trois choix, la jonction n’attend que les chemins pris',
    jouer: async (p) => {
      const { onglet } = p;
      await lancerLePasAPas(p);
      // Trois choix : chaque chemin seul, ou les deux.
      await avancerJusqua(p, 'Suivre « Travail sur site »');
      const choix = await choixDuPas(p);
      const attendus = ['Suivre « Travail sur site »', 'Suivre « Déplacements fréquents »', 'Suivre « Travail sur site » et « Déplacements fréquents »'];
      for (const a of attendus) p.verifier(choix.includes(a), `Le pas à pas devait proposer « ${a} » ; il propose : ${choix.join(' | ')}.`);

      // Un seul chemin : la jonction le laisse passer sans rien attendre d'autre.
      await cliquerLePas(p, 'Suivre « Travail sur site »');
      await p.voir('seule la condition « Travail sur site » est vraie', p.zoneDuDeroulement());
      await cliquerLePas(p, 'Services généraux : « Commander le badge d’accès »');
      await p.nePasVoir('La jonction inclusive attend', p.zoneDuDeroulement());
      await cliquerLePas(p, 'Réunir les chemins pris');
      await p.voir('Le seul chemin pris est terminé', p.zoneDuDeroulement());

      // Les deux chemins, un seul avancé : la jonction dit attendre l'autre.
      await onglet.getByRole('button', { name: 'Recommencer' }).first().click();
      await avancerJusqua(p, 'Suivre « Travail sur site » et « Déplacements fréquents »');
      await cliquerLePas(p, 'Suivre « Travail sur site » et « Déplacements fréquents »');
      await p.voir('2 conditions sont vraies', p.zoneDuDeroulement());
      await cliquerLePas(p, 'Services généraux : « Commander le badge d’accès »');
      await p.voir('La jonction inclusive attend : 1 chemin sur les 2 pris est arrivé.', p.zoneDuDeroulement());
      p.verifier(!(await p.zoneDuDeroulement().getByRole('button', { name: 'Réunir les chemins pris' }).count()), 'La jonction ne devait pas laisser passer avant l’arrivée du second chemin pris.');
      await p.capture('attente', p.zoneDuDeroulement());
      await cliquerLePas(p, 'Services généraux : « Attribuer un véhicule de service »');
      await cliquerLePas(p, 'Réunir les chemins pris');
      await p.voir('Les 2 chemins pris sont terminés', p.zoneDuDeroulement());
    },
  },
  {
    id: 'P32c',
    titre: 'Selon le cas : l’écrire dans le récit, conditions sur les flèches, condition vide relevée par le coach',
    jouer: async (p) => {
      const { onglet } = p;
      const r = recit(p);
      // Le « + Et ensuite ? » du bout du récit, juste avant « C'est réussi quand ».
      await ajouterEtape(p, r.getByRole('button', { name: '+ Et ensuite ?' }).last(), 'Les chemins se séparent');
      await onglet.locator('[data-mot]').getByText('un ou plusieurs', { exact: true }).click();
      await p.attendre(250);
      await p.voir('Chaque chemin dont la condition est vraie est suivi, en même temps que les autres');
      await ecrire(p, await champVide(p, 'Que regarde-t-on pour savoir quels chemins suivre ?'), 'Quel matériel faut-il ?');
      await ecrire(p, await champVide(p, 'Condition de ce chemin'), 'Un ordinateur portable');
      await ecrire(p, await champVide(p, 'Condition de ce chemin'), 'Un téléphone');
      // Les deux conditions sont sur les flèches du nouveau losange.
      // Sur un chemin encore vide, la flèche est courte et la condition se coupe (« Un… ») : on vérifie qu'elle est
      // là, et la capture dit à l'œil si ce qui en reste se lit. La lecture du losange les dit en entier.
      await texteDuSchema(p, 'Un ordinateur');
      p.verifier((await textesDuSchema(p)).filter((t) => norm(t.texte).startsWith('Un')).length >= 2, 'Les deux conditions devaient être écrites sur les flèches du nouveau losange.');
      await p.capture('conditions', p.schema());
      p.verifier(
        (await p.symbole(/^Passerelle inclusive\. La question « Quel matériel faut-il \? »/).count()) === 1,
        'Le schéma devait dessiner un second losange à rond, « Quel matériel faut-il ? ».',
      );

      // Un troisième cas, laissé sans condition : le coach demande quand on le suit.
      await r.getByRole('button', { name: '+ Un autre cas possible' }).last().click();
      await p.attendre(200);
      await p.voir('Quand suit-on chaque chemin ?');
      await p.capture('condition-vide', r);
      void onglet;
    },
  },
  {
    id: 'P32d',
    titre: 'Selon le cas après une décision qui s’arrête : chaque condition sur sa flèche, rien ne se recouvre',
    jouer: async (p) => {
      const { onglet } = p;
      // Le récit de la PR #46, raconté dans un processus neuf.
      await onglet.getByRole('button', { name: 'Nouveau' }).click();
      await p.attendre(300);
      const r = recit(p);
      await ajouterEtape(p, r.getByRole('button', { name: /Raconter la première étape|\+ Et ensuite \?/ }).last(), 'Les chemins se séparent');
      await ecrire(p, await champVide(p, 'Quelle question ?'), 'Le contrat est-il signé ?');
      // « Non » finit sur « Contrat rompu ».
      const reponses = onglet.getByRole('textbox', { name: 'Réponse' });
      if (!(await reponses.nth(0).inputValue())) await ecrire(p, reponses.nth(0), 'Oui');
      if (!(await reponses.nth(1).inputValue())) await ecrire(p, reponses.nth(1), 'Non');
      const non = onglet.getByRole('group', { name: /Après « Non » :/ });
      await non.getByRole('radio', { name: 'le processus se termine sur' }).check({ force: true });
      await ecrire(p, await champVide(p, 'Nom de cette issue'), 'Contrat rompu');
      // Puis « Selon le cas », deux conditions, une activité sur chaque chemin.
      await ajouterEtape(p, r.getByRole('button', { name: '+ Et ensuite ?' }).last(), 'Les chemins se séparent');
      await onglet.locator('[data-mot]').getByText('un ou plusieurs', { exact: true }).click();
      await p.attendre(250);
      await ecrire(p, await champVide(p, 'Que regarde-t-on pour savoir quels chemins suivre ?'), 'Quelle couleur a le dossier ?');
      await ecrire(p, await champVide(p, 'Condition de ce chemin'), 'dossier blanc');
      await ecrire(p, await champVide(p, 'Condition de ce chemin'), 'Dossier rouge');
      const inclusive = onglet.locator('li[data-etape]').filter({ has: onglet.getByText('regarde ce qui s’applique :') }).last();
      for (const [rang, activite] of [[0, 'valide'], [1, 'Envoi au SI']]) {
        void rang;
        await ajouterEtape(p, inclusive.getByRole('button', { name: '+ Que se passe-t-il sur ce chemin ?' }).first(), 'On fait quelque chose');
        await ecrire(p, await champVide(p, 'Fait quoi ?'), activite);
      }
      await p.rienChoisir();
      await p.capture('recit-46', p.schema());

      // « dossier blanc » sur la flèche droite vers « valide ». La flèche du bas descend entre deux colonnes : son
      // arrivée devant « Envoi au SI » est trop courte, et geometrie.ts (ancrer) pose alors « Dossier rouge » sous la
      // sortie du losange, à gauche de la verticale qui descend. Sur ces flèches courtes, les deux conditions se
      // coupent (« dossier… », « Dossier… ») : la capture dit à l'œil si on les distingue encore.
      const textes = await textesDuSchema(p);
      const blanc = textes.find((t) => t.texte.startsWith('dossier'));
      const rouge = textes.find((t) => t.texte.startsWith('Dossier'));
      p.verifier(blanc && rouge, `Les deux conditions devaient être écrites sur leurs flèches ; le schéma écrit : ${textes.map((t) => t.texte).join(' | ')}.`);
      const valide = await boite(p.symbole(/« valide »/));
      const envoi = await boite(p.symbole(/« Envoi au SI »/));
      p.verifier(blanc.d <= valide.x + 2 && blanc.b > valide.y && blanc.y < valide.b, `« dossier blanc » devait être sur la flèche qui mène à « valide », à sa gauche et à sa hauteur (libellé ${JSON.stringify(blanc)}, activité ${JSON.stringify(valide)}).`);
      p.verifier(rouge.d <= envoi.x + 2 && rouge.y > blanc.b - 1, `« Dossier rouge » devait être sous « dossier blanc », à gauche de la flèche qui descend vers « Envoi au SI » (libellé ${JSON.stringify(rouge)}, activité ${JSON.stringify(envoi)}).`);
      const recouvrements = await libellesQuiSeRecouvrent(p);
      p.verifier(!recouvrements.length, `Aucun libellé ne devait en recouvrir un autre : ${recouvrements.join(' ; ')}.`);

      // Les « Oui / Non » des autres exemples restent lisibles, sans recouvrement ; leur place se juge sur les captures.
      for (const [nom, fichier] of [[/Payer un fournisseur/, 'payer'], [/Commander auprès d’un fournisseur/, 'commander']]) {
        await p.choisirProcessus(nom);
        await texteDuSchema(p, 'Oui');
        await texteDuSchema(p, 'Non');
        const r2 = await libellesQuiSeRecouvrent(p);
        p.verifier(!r2.length, `${nom} : aucun libellé ne devait en recouvrir un autre : ${r2.join(' ; ')}.`);
        await p.capture(fichier, p.schema());
      }
    },
  },
  {
    id: 'P32e',
    titre: 'Selon le cas, en anglais : « Inclusive gateway » et des boutons « Follow … »',
    langue: 'en-GB',
    jouer: async (p) => {
      // Le panneau anglais s'appelle « Read the diagram » : l'outil commun lireLeSymbole ne le trouve pas, on le choisit ici.
      await p.symbole(/^Inclusive gateway\./).focus();
      await p.onglet.keyboard.press('Enter');
      const panneau = p.onglet.getByRole('complementary', { name: 'Read the diagram' });
      await p.voir('Inclusive gateway', panneau);
      await p.voir('A diamond marked with a circle', panneau);
      await lancerLePasAPas(p);
      // Le bloc « en même temps » propose d'abord ses chemins, dont « Follow up… » : on ne s'arrête qu'au losange à rond.
      await avancerJusqua(p, /^Follow “/);
      const choix = await choixDuPas(p);
      p.verifier(choix.filter((c) => c.startsWith('Follow ')).length === 3, `Le pas à pas devait proposer trois boutons « Follow … » ; il propose : ${choix.join(' | ')}.`);
      p.verifier(choix.includes('Follow “On-site work” and “Frequent travel”'), `Un bouton devait dire « Follow “On-site work” and “Frequent travel” » ; il propose : ${choix.join(' | ')}.`);
    },
  },
];
