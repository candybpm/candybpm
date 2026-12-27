/** PR #8, #9, #37 : la légende vivante « Les symboles de ce schéma ». */
import { dansLeMenu } from '../barre.mjs';
import { contient, dansLaVue, finirPar, lisible, rectangle } from './01-premier-ecran.mjs';

const panneau = (p) => p.onglet.getByRole('complementary', { name: /^(Lire le schéma|Read the diagram)$/ });
const bascule = (p) => panneau(p).getByRole('button', { name: /^(Les symboles de ce schéma|The symbols in this diagram)$/ });
const pastille = (p, nom) => panneau(p).getByRole('list', { name: /^(Les symboles de ce schéma|The symbols in this diagram)$/ }).getByRole('button', { name: nom });
const defileur = (p) => p.schema().locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " overflow-auto ")][1]');

/** Les mesures qui disent si la description se lit sans défilement manuel. */
const mesures = async (p) => {
  const aside = panneau(p);
  const zone = await rectangle(aside.locator('xpath=..'));
  const a = await rectangle(aside);
  const description = aside.locator('[data-description]');
  const d = (await description.count()) ? await rectangle(description) : null;
  return { hauteur: a.height, part: a.height / zone.height, entiere: d !== null && d.top >= a.top - 1 && d.bottom <= a.bottom + 1, d, a };
};

/** La règle du panneau « Ce symbole » : le paragraphe qui suit « À retenir ». */
const regleDuSymbole = (p) =>
  panneau(p).evaluate((aside) => {
    const titre = [...aside.querySelectorAll('p')].find((e) => /^(À retenir|Remember)$/.test(e.textContent.trim()));
    return titre?.nextElementSibling?.textContent ?? '';
  });

/** Choisit une pastille ; vérifie la règle, le compte des symboles entourés, la hauteur du panneau et la description entière. */
const choisirLaPastille = async (p, nom, { regle, designes }) => {
  const avant = await mesures(p);
  await pastille(p, nom).click();
  p.verifier((await pastille(p, nom).getAttribute('aria-pressed')) === 'true', `La pastille ${nom} devait être choisie.`);
  const description = panneau(p).locator('[data-description]');
  await contient(p, description, regle, `La description de ${nom}`);
  await contient(p, description, designes === 1 ? 'Il est entouré dans le schéma.' : `${designes} symboles de ce genre sont entourés dans le schéma.`, `Le compte de ${nom}`);
  const entoures = await p.onglet.locator('.halo.designe').count();
  // Une piscine se désigne par les enveloppes reliées à son partenaire : il peut y en avoir plus que de piscines.
  p.verifier(String(nom).includes('Piscine') ? entoures >= designes : entoures === designes, `${designes} symbole(s) ${nom} devaient être entourés d’un halo dans le schéma ; ${entoures} le sont.`);
  // Le schéma défile jusqu'au premier symbole entouré.
  const premier = p.onglet.locator('g[data-noeud]:has(> .halo.designe)').first();
  await finirPar(p, () => dansLaVue(premier, defileur(p)), `Le schéma devait défiler jusqu’au premier ${nom} entouré.`);
  // Le panneau s'agrandit, jusqu'aux trois quarts de la zone du schéma au plus, et montre la description entière.
  await finirPar(p, async () => (await mesures(p)).entiere, `La description de ${nom} devait se lire entière sans défilement manuel ; ${JSON.stringify(await mesures(p))}.`);
  const apres = await mesures(p);
  p.verifier(apres.part <= 0.75 + 0.01, `Le panneau devait occuper au plus les 3/4 de la zone du schéma ; il en occupe ${Math.round(apres.part * 100)} %.`);
  return { avant, apres, entoures };
};

export const parcours = [
  {
    id: 'P06a',
    titre: 'Légende vivante sur « Payer un fournisseur » : repliée, pastilles dans l’ordre de lecture, règle, halo, hauteur, punaise',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Payer un fournisseur/);
      await p.rienChoisir();

      // Repliée par défaut, sur une ligne : le titre et les vignettes, sans liste.
      p.verifier((await bascule(p).getAttribute('aria-expanded')) === 'false', 'La légende devait être repliée par défaut.');
      const vignettes = await bascule(p).locator('svg').count();
      const titre = await rectangle(bascule(p));
      p.verifier(titre.height < 40, `Repliée, la légende devait tenir sur une ligne ; son titre fait ${titre.height} px de haut.`);

      // Dépliée : une pastille par symbole présent, avec un compte, dans l'ordre de lecture.
      await bascule(p).click();
      const pastilles = (await panneau(p).getByRole('list').getByRole('button').allInnerTexts()).map(lisible);
      p.verifier(pastilles.length >= 10 && vignettes >= pastilles.length, `Chaque pastille devait avoir sa vignette sur la ligne repliée ; ${vignettes} vignettes (chevron compris) pour ${pastilles.length} pastilles.`);
      const activites = await p.schema().getByRole('button', { name: /^Activité\./ }).count();
      p.verifier(pastilles.includes(`Activité ×${activites}`), `La pastille « Activité » devait compter ${activites} ; on lit : ${pastilles.join(' | ')}.`);
      const rang = (debut) => pastilles.findIndex((x) => x.startsWith(debut));
      const ordre = ['Événement de début', 'Activité', 'Attente d’une échéance', 'Passerelle exclusive', 'Événement de fin', 'Flux de message', 'Piscine'].map(rang);
      p.verifier(ordre.every((r, i) => r >= 0 && (i === 0 || r > ordre[i - 1])), `Les pastilles devaient suivre l’ordre de lecture (début, activités, attentes, passerelles, fin) ; on lit : ${pastilles.join(' | ')}.`);

      // La piscine : la règle va jusqu'à « on n'échange que des messages », suivie de « Il est entouré dans le schéma ».
      const piscine = await choisirLaPastille(p, /^Piscine \(participant\)/, { regle: 'entre deux participants, on n’échange que des messages. Il est entouré dans le schéma.', designes: 1 });
      p.verifier(piscine.apres.hauteur > piscine.avant.hauteur, `Le panneau devait s’agrandir pour la description ; ${piscine.avant.hauteur} → ${piscine.apres.hauteur} px.`);
      await p.attendre(300); // la description apparaît en fondu : on la photographie une fois posée
      await p.capture('piscine');
      // Pour la piscine, ce sont les enveloppes reliées au partenaire qui sont entourées, pas la bande : à l'œil de juger.
      await choisirLaPastille(p, /^Flux de message/, { regle: 'Il relie deux participants', designes: 2 });
      await choisirLaPastille(p, /^Erreur de bordure/, { regle: 'L’éclair dit que le travail a échoué', designes: 1 });
      const regleDeLaLegende = lisible(await panneau(p).locator('[data-description] p').nth(1).textContent());

      // Recliquer le symbole choisi rend au panneau sa hauteur habituelle.
      await pastille(p, /^Erreur de bordure/).click();
      await finirPar(p, async () => (await mesures(p)).hauteur <= piscine.avant.hauteur + 1, `Recliqué, le panneau devait reprendre sa hauteur (${piscine.avant.hauteur} px) ; il fait ${(await mesures(p)).hauteur} px.`);
      p.verifier(!(await onglet.locator('.halo.designe').count()), 'Recliqué, plus aucun symbole ne devait être entouré.');

      // Le texte de la légende est celui de la lecture du symbole.
      await p.lireLeSymbole(/^Erreur de bordure\./);
      const regleDuPanneau = lisible(await regleDuSymbole(p));
      p.verifier(regleDuPanneau === regleDeLaLegende, `La légende et la lecture de l’erreur de bordure devaient dire la même règle ; légende : « ${regleDeLaLegende} » ; lecture : « ${regleDuPanneau} ».`);

      // Au retour au schéma, la légende s'est repliée d'elle-même.
      await p.rienChoisir();
      p.verifier((await bascule(p).getAttribute('aria-expanded')) === 'false', 'Après un symbole choisi puis le retour au schéma, la légende devait s’être repliée.');

      // Épinglée, elle reste ouverte.
      await bascule(p).click();
      await panneau(p).getByRole('button', { name: 'Garder la légende ouverte' }).click();
      const punaise = panneau(p).getByRole('button', { name: 'Laisser la légende se replier' });
      p.verifier((await punaise.getAttribute('aria-pressed')) === 'true', 'La punaise devait être enfoncée.');
      await p.lireLeSymbole(/^Erreur de bordure\./);
      await p.rienChoisir();
      p.verifier((await bascule(p).getAttribute('aria-expanded')) === 'true', 'Épinglée, la légende devait rester ouverte au retour au schéma.');

      // En anglais, même accord entre la légende et la lecture.
      await dansLeMenu(onglet, 'Switch to English');
      await pastille(p, /^Boundary error event/).click();
      const enLegende = lisible(await panneau(p).locator('[data-description] p').nth(1).textContent());
      await p.lireLeSymbole(/^Boundary error event\./);
      const enLecture = lisible(await regleDuSymbole(p));
      p.verifier(enLegende === enLecture, `En anglais aussi, la légende et la lecture devaient dire la même règle ; légende : « ${enLegende} » ; lecture : « ${enLecture} ».`);

      // La punaise est oubliée au rechargement.
      await onglet.reload();
      await p.attendre(400);
      await p.rienChoisir();
      p.verifier((await bascule(p).getAttribute('aria-expanded')) === 'false', 'Rechargée, la page devait avoir oublié la punaise : légende repliée.');
    },
  },
  {
    id: 'P06b',
    titre: 'Légende vivante en fenêtre basse (1440×800) : chaque description se lit sans défilement manuel',
    ecran: { width: 1440, height: 800 },
    jouer: async (p) => {
      await p.choisirProcessus(/Payer un fournisseur/);
      await p.rienChoisir();
      await bascule(p).click();
      const { avant } = await choisirLaPastille(p, /^Piscine \(participant\)/, { regle: 'on n’échange que des messages. Il est entouré dans le schéma.', designes: 1 });
      await p.attendre(300);
      await p.capture('fenetre-basse-piscine');
      await choisirLaPastille(p, /^Flux de message/, { regle: 'Il relie deux participants', designes: 2 });
      await choisirLaPastille(p, /^Erreur de bordure/, { regle: 'L’éclair dit que le travail a échoué', designes: 1 });
      await p.attendre(300);
      await p.capture('fenetre-basse-erreur');
      await pastille(p, /^Erreur de bordure/).click();
      await finirPar(p, async () => (await mesures(p)).hauteur <= avant.hauteur + 1, `Recliqué, le panneau devait reprendre sa hauteur (${avant.hauteur} px).`);
    },
  },
];
