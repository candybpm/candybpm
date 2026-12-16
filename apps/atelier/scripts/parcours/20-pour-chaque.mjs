/** PR #25 : « Pour chaque… », l'activité refaite pour chaque élément d'une liste (multi-instance). */
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';

/** Télécharge un des deux exports du menu « Exporter » ; `quoi` est le début de son libellé. */
export const exporter = async (p, quoi) => {
  const { onglet } = p;
  await onglet.locator('summary', { hasText: /^Exporter/ }).click();
  return p.telecharger(() => onglet.getByRole('menuitem', { name: quoi }).or(onglet.getByRole('button', { name: quoi })).first().click());
};

/**
 * Les trois barres posées en bas d'un rectangle du schéma : `null` s'il n'y en a pas, sinon leur mode
 * (`en-meme-temps`, `a-la-suite`) et leur sens mesuré sur les traits eux-mêmes (`debout`, `couchees`).
 */
export const barresDe = async (p, nom) =>
  p.symbole(nom).evaluate((s) => {
    const g = s.querySelector('[data-repetition]');
    if (!g) return null;
    const traits = [...g.querySelectorAll('line')].map((l) => ({ dx: Math.abs(+l.getAttribute('x2') - +l.getAttribute('x1')), dy: Math.abs(+l.getAttribute('y2') - +l.getAttribute('y1')) }));
    const sens = traits.length === 3 && traits.every((t) => t.dx < 0.01 && t.dy > 0) ? 'debout' : traits.length === 3 && traits.every((t) => t.dy < 0.01 && t.dx > 0) ? 'couchees' : 'autre';
    return { mode: g.getAttribute('data-repetition'), sens };
  });

/**
 * L'étape du récit dont un champ (par son nom accessible) porte cette valeur : le <li data-etape> le plus proche.
 * La valeur d'un champ React n'est pas un attribut : on la lit dans la page, puis on vise l'étape par son identifiant.
 */
export const etapeDuChamp = async (onglet, nomDuChamp, valeur) => {
  const id = await onglet.evaluate(
    ([nom, v]) => {
      const champs = [...document.querySelectorAll('input, textarea')].filter((c) => c.getAttribute('aria-label') === nom || c.labels?.[0]?.textContent?.trim() === nom);
      const champ = champs.reverse().find((c) => c.value === v);
      return champ?.closest('li[data-etape]')?.getAttribute('data-etape') ?? null;
    },
    [nomDuChamp, valeur],
  );
  if (!id) throw new Error(`Aucune étape du récit n’a de champ « ${nomDuChamp} » qui vaille « ${valeur} ».`);
  return onglet.locator(`li[data-etape="${id}"]`);
};

export const parcours = [
  {
    id: 'P20',
    titre: 'Pour chaque… : les barres, le panneau, le coach, le pas à pas, la légende, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.getByRole('region', { name: 'Le récit' });

      // 1. « Ouvrir les accès » est refait pour chaque application du poste, l'une après l'autre : trois barres couchées.
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const ouvrir = /^Activité multi-instance, séquentielle\. Service informatique fait ce travail : « Ouvrir les accès »/;
      let barres = await barresDe(p, ouvrir);
      p.verifier(barres?.mode === 'a-la-suite' && barres.sens === 'couchees', `« Ouvrir les accès » devait porter trois barres couchées ; on lit ${JSON.stringify(barres)}.`);
      let panneau = await p.lireLeSymbole(ouvrir);
      await p.voir('Activité multi-instance, séquentielle', panneau);
      await p.voir('Il est refait pour chaque « application du poste », l’un après l’autre', panneau);
      // Le récit dit la même chose : « Pour chaque [application du poste] [l’un après l’autre ▾] puis on poursuit. »
      const quoi = recit.getByRole('textbox', { name: 'Pour chaque quoi ?' });
      p.verifier((await quoi.first().inputValue()) === 'application du poste', 'Le récit devait dire « Pour chaque application du poste ».');
      const ordre = recit.getByRole('combobox', { name: 'Dans quel ordre ?' }).first();
      p.verifier((await ordre.locator('option:checked').innerText()) === 'l’un après l’autre', 'Le récit devait dire « l’un après l’autre » pour « Ouvrir les accès ».');
      await p.voir('puis on poursuit.', recit);

      // 2. « Consulter les fournisseurs référencés » : barres debout, qui se couchent quand on passe à « l’un après l’autre ».
      await p.choisirProcessus(/Commander auprès d’un fournisseur/);
      const consulter = (mode) => new RegExp(`^Activité multi-instance, ${mode}\\. Acheteur fait ce travail : « Consulter les fournisseurs référencés »`);
      barres = await barresDe(p, consulter('en parallèle'));
      p.verifier(barres?.mode === 'en-meme-temps' && barres.sens === 'debout', `« Consulter les fournisseurs référencés » devait porter trois barres debout ; on lit ${JSON.stringify(barres)}.`);

      // Le pas à pas dit la liste dans le geste (fait avant de rien changer : toute modification arrête le déroulement).
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      const geste = 'Acheteur, pour chaque « fournisseur référencé » : « Consulter les fournisseurs référencés »';
      await (await avancerJusqua(p, geste)).click();
      await p.voir('Ce travail a été fait pour chaque « fournisseur référencé », tous en même temps', p.zoneDuDeroulement());
      await onglet.getByRole('button', { name: 'Arrêter', exact: true }).click();

      await recit.getByRole('combobox', { name: 'Dans quel ordre ?' }).first().selectOption({ label: 'l’un après l’autre' });
      await p.attendre(250);
      barres = await barresDe(p, consulter('séquentielle'));
      p.verifier(barres?.mode === 'a-la-suite' && barres.sens === 'couchees', `Passées à « l’un après l’autre », les barres devaient se coucher ; on lit ${JSON.stringify(barres)}.`);

      // 3. Une nouvelle activité au bout du fil : « Vérifier le stock ».
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await recit.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      const vide = await etapeDuChamp(onglet, 'Fait quoi ?', '');
      await vide.getByRole('textbox', { name: 'Fait quoi ?' }).fill('Vérifier le stock');
      const etape = await etapeDuChamp(onglet, 'Fait quoi ?', 'Vérifier le stock');
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).click();

      // 4. « Pour chaque… » : le coach demande « Pour chaque quoi ? » tant que l'élément n'est pas nommé.
      const lien = etape.getByRole('button', { name: 'Plusieurs fois ?' });
      await lien.click();
      await etape.getByRole('button', { name: 'pour chaque élément d’une liste' }).click();
      await p.attendre(200);
      await p.voir('Pour chaque quoi ?', etape);
      const verifierLeStock = /^Activité multi-instance, en parallèle\. Acheteur fait ce travail : « Vérifier le stock »/;
      barres = await barresDe(p, verifierLeStock);
      p.verifier(barres?.sens === 'debout', `Par défaut, « Vérifier le stock » devait être refait « tous en même temps », barres debout ; on lit ${JSON.stringify(barres)}.`);
      await etape.getByRole('textbox', { name: 'Pour chaque quoi ?' }).fill('ligne de la commande');
      await p.attendre(250);
      await p.nePasVoir('Pour chaque quoi ?', etape);
      p.verifier(
        await p.symbole(/« Vérifier le stock »\. Il est refait pour chaque « ligne de la commande », tous en même temps/).isVisible(),
        'Le schéma devait lire « Vérifier le stock » refait pour chaque « ligne de la commande », tous en même temps.',
      );

      // 5. « Ne le faire qu'une fois » : les barres partent, et la question revient.
      await etape.getByRole('button', { name: 'Ne le faire qu’une fois' }).click();
      await p.attendre(250);
      const simple = /^Activité\. Acheteur fait ce travail : « Vérifier le stock »/;
      p.verifier((await barresDe(p, simple)) === null, '« Ne le faire qu’une fois » devait retirer les barres de « Vérifier le stock ».');
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).click();
      p.verifier(await lien.isVisible(), 'La question « Plusieurs fois ? » devait revenir sous l’étape.');

      // 6. La légende : l'entrée de l'activité multi-instance, et sa règle.
      await p.rienChoisir();
      const lecture = onglet.getByRole('complementary', { name: 'Lire le schéma' });
      await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
      await lecture.getByRole('list', { name: 'Les symboles de ce schéma' }).getByRole('button', { name: /^Activité multi-instance, séquentielle/ }).click();
      await p.voir('Les trois barres couchées disent que ce travail est fait pour chaque élément d’une liste, l’un après l’autre', lecture);
      await p.voir('Il est entouré dans le schéma.', lecture);
      // À l'œil : le rectangle désigné est bien entouré dans le schéma.
      await p.capture('legende');

      // 7. L'export BPMN porte la multi-instance, séquentielle ici.
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const tache = bpmn.contenu.match(/<bpmn:task [^>]*name="Consulter les fournisseurs référencés"[^>]*>[\s\S]*?<\/bpmn:task>/)?.[0] ?? '';
      p.verifier(/<bpmn:multiInstanceLoopCharacteristics [^>]*isSequential="true"/.test(tache), 'Dans le BPMN, « Consulter les fournisseurs référencés » devait porter multiInstanceLoopCharacteristics isSequential="true".');
      p.verifier(!/<bpmn:task [^>]*name="Vérifier le stock"[^>]*>[\s\S]*?multiInstance[\s\S]*?<\/bpmn:task>/.test(bpmn.contenu.replace(/<bpmn:task [^>]*name="Consulter[\s\S]*?<\/bpmn:task>/, '')), '« Vérifier le stock », fait une fois, ne devait pas être multi-instance dans le BPMN.');
    },
  },
];
