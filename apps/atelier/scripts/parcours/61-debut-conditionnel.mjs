/** « Tout commence quand le stock passe sous 10 » : le début conditionnel, la feuille lignée dans le cercle fin. */
import { exporter } from './20-pour-chaque.mjs';

export const parcours = [
  {
    id: 'P61',
    titre: 'Ça démarre dès qu’une condition est vraie : le coach la reconnaît, le cercle de début, sa lecture, la recherche, l’export',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.locator('[data-recit]');
      const borne = recit.locator('[data-borne="declencheur"]');
      const champ = borne.getByRole('textbox', { name: 'Tout commence quand' });
      const declenchePar = borne.getByRole('group', { name: 'Déclenché par :' });
      await onglet.getByRole('button', { name: 'Nouveau', exact: true }).click();
      await p.attendre(300);

      // Un seuil dans le déclencheur : le coach pose la question, et ne change rien lui-même.
      await champ.fill('Le stock passe sous 10');
      await p.attendre(300);
      await p.voir('Est-ce une condition que l’on surveille ?', borne);
      p.verifier(await declenchePar.getByRole('radio', { name: 'un événement' }).isChecked(), 'Le coach ne devait rien choisir à la place de la personne.');
      await p.capture('le-coach-demande', borne);
      await declenchePar.getByText('une condition', { exact: true }).click();
      await p.attendre(300);
      await p.nePasVoir('Est-ce une condition que l’on surveille ?', borne);
      await p.nePasVoir('de la part de :', borne);
      await p.capture('le-choix', borne);

      const panneau = await p.lireLeSymbole(/^Événement de début conditionnel\./);
      await p.voir('Tout commence dès que cette condition devient vraie : « Le stock passe sous 10 ». Personne ne l’annonce : il faut la surveiller.', panneau);
      await p.capture('lecture', panneau);
      await p.rienChoisir();
      await p.capture('schema', p.schema());

      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      p.verifier(/<bpmn:startEvent [^>]*name="Le stock passe sous 10"[^>]*>[\s\S]*?<bpmn:conditionalEventDefinition/.test(bpmn.contenu), 'Le startEvent du BPMN devait porter une conditionalEventDefinition.');

      // Une date n'est pas une condition qu'on surveille : le coach le fait remarquer.
      await champ.fill('Chaque lundi matin');
      await p.attendre(300);
      await p.voir('Est-ce le calendrier qui le lance ?', borne);

      // Avec ses mots : la recherche dit où cela se raconte.
      await recit.getByRole('button', { name: /Raconter la première étape/ }).click();
      await p.attendre(250);
      await recit.getByRole('textbox', { name: 'Ou dites-le avec vos mots' }).fill('ça démarre dès que le stock passe sous 10');
      await p.voir('Une condition qui lance le processus se dit en haut du récit', recit.getByRole('list', { name: 'Propositions' }));
    },
  },
];
