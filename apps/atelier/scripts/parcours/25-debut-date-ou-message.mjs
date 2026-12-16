/** PR #32 et #36 : un processus qui commence à une date (le calendrier) ou à la réception d'un message. */
import { exporter } from './20-pour-chaque.mjs';

/** Le nom du symbole de début, tel que le lit un lecteur d'écran. */
const debut = async (p) => p.schema().getByRole('button', { name: /^Événement de début/ }).first().getAttribute('aria-label');

/** La première entrée de la légende, une fois dépliée. */
const premiereEntree = async (p) => {
  const lecture = p.onglet.getByRole('complementary', { name: 'Lire le schéma' });
  const legende = lecture.getByRole('list', { name: 'Les symboles de ce schéma' });
  if (!(await legende.count())) await lecture.getByRole('button', { name: 'Les symboles de ce schéma' }).click();
  return (await legende.getByRole('button').first().innerText()).trim();
};

export const parcours = [
  {
    id: 'P25a',
    titre: 'Début à une date ou par message : les exemples, le panneau, la légende, les exports',
    jouer: async (p) => {
      const { onglet } = p;
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      const declenchePar = recit.getByRole('group', { name: 'Déclenché par :' });

      // 1. « Clôturer le mois » (Comptabilité) : le cercle de début porte une horloge, c'est le calendrier qui le lance.
      await onglet.getByRole('combobox', { name: 'Processus', exact: true }).click();
      const groupe = await onglet.getByRole('listbox').getByRole('option', { name: /Clôturer le mois/ }).evaluate((o) => o.closest('[role="group"]')?.getAttribute('aria-label') ?? '');
      await onglet.keyboard.press('Escape');
      p.verifier(/Comptabilité/.test(groupe), `« Clôturer le mois » devait être rangé sous Comptabilité ; on lit « ${groupe} ».`);
      await p.choisirProcessus(/Clôturer le mois/);
      p.verifier(
        (await debut(p)) === 'Événement de début minuterie. Tout commence à une date, ou selon un rythme : « Chaque dernier jour ouvré du mois ». Personne n’a à lancer le processus.',
        `Le cercle de début de « Clôturer le mois » devait être une minuterie, « Chaque dernier jour ouvré du mois » ; on lit « ${await debut(p)} ».`,
      );
      p.verifier(await declenchePar.getByRole('radio', { name: 'le calendrier' }).isChecked(), '« Déclenché par » devait être sur « le calendrier ».');
      const panneau = await p.lireLeSymbole(/^Événement de début minuterie/);
      await p.voir('Événement de début minuterie', panneau);
      await p.voir('Un cercle au trait fin, avec une horloge', panneau);
      await p.voir('personne n’a à le lancer, le calendrier s’en charge', panneau);
      await p.capture('cloturer-debut', p.schema());
      // La minuterie de début arrive en tête de la légende.
      await p.rienChoisir();
      const tete = await premiereEntree(p);
      p.verifier(tete.startsWith('Événement de début minuterie'), `« Événement de début minuterie » devait ouvrir la légende ; elle commence par « ${tete} ».`);
      const procedure = await exporter(p, /La procédure rédigée/);
      p.verifier(procedure.contenu.replace(/[  ]/g, ' ').includes('(une date, un rythme : personne n’a à le lancer)'), 'La procédure devait contenir « (une date, un rythme : personne n’a à le lancer) ».');
      let bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      let depart = bpmn.contenu.match(/<bpmn:startEvent [^>]*>[\s\S]*?<\/bpmn:startEvent>/)?.[0] ?? '';
      p.verifier(depart.includes('<bpmn:timerEventDefinition'), 'Le startEvent du BPMN de « Clôturer le mois » devait porter une timerEventDefinition.');

      // 2. « Payer un fournisseur » : une enveloppe « Facture reçue », « un message », et de la part de qui.
      await p.choisirProcessus(/Payer un fournisseur/);
      p.verifier((await debut(p)).startsWith('Événement de début message. Tout commence quand ce message arrive : « Facture reçue ».'), `Le cercle de début de « Payer un fournisseur » devait être une enveloppe « Facture reçue » ; on lit « ${await debut(p)} ».`);
      p.verifier(await declenchePar.getByRole('radio', { name: 'un message' }).isChecked(), '« Déclenché par » devait être sur « un message ».');
      const borne = recit.locator('[data-borne="declencheur"]');
      await p.voir('de la part de :', borne);
      p.verifier((await borne.getByRole('combobox', { name: 'Qui envoie ce message, hors du processus ?' }).inputValue()) === 'Le fournisseur', 'Sous le déclencheur, « de la part de : » devait dire « Le fournisseur ».');
      bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      depart = bpmn.contenu.match(/<bpmn:startEvent [^>]*>[\s\S]*?<\/bpmn:startEvent>/)?.[0] ?? '';
      p.verifier(depart.includes('<bpmn:messageEventDefinition'), 'Le startEvent du BPMN de « Payer un fournisseur » devait porter une messageEventDefinition.');
    },
  },
  {
    id: 'P25b',
    titre: 'Début à une date ou par message : le repère du coach, le cercle qui change, le clavier',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });
      const borne = recit.locator('[data-borne="declencheur"]');
      const declenchePar = borne.getByRole('group', { name: 'Déclenché par :' });
      const reperer = 'Est-ce le calendrier qui le lance ?';

      // 3. Un déclencheur qui parle d'un rythme : le coach demande si c'est le calendrier.
      await p.nePasVoir(reperer, borne);
      await borne.getByRole('textbox', { name: 'Tout commence quand' }).fill('Chaque lundi matin');
      await p.attendre(250);
      await p.voir(reperer, borne);
      p.verifier((await debut(p)).startsWith('Événement de début. '), 'Tant qu’on n’a pas choisi le calendrier, le cercle de début devait rester simple.');

      // Le cercle change à chaque choix : horloge, enveloppe, cercle simple ; « de la part de » ne vit qu'avec le message.
      await declenchePar.getByText('le calendrier').click();
      await p.attendre(250);
      p.verifier((await debut(p)).startsWith('Événement de début minuterie. '), `Sur « le calendrier », le cercle de début devait porter une horloge ; on lit « ${await debut(p)} ».`);
      await p.nePasVoir(reperer, borne);
      await p.nePasVoir('de la part de :', borne);
      await declenchePar.getByText('un message').click();
      await p.attendre(250);
      p.verifier((await debut(p)).startsWith('Événement de début message. '), `Sur « un message », le cercle de début devait porter une enveloppe ; on lit « ${await debut(p)} ».`);
      await p.voir('de la part de :', borne);
      await declenchePar.getByText('un événement').click();
      await p.attendre(250);
      p.verifier((await debut(p)).startsWith('Événement de début. '), `Sur « un événement », le cercle de début devait redevenir simple ; on lit « ${await debut(p)} ».`);
      await p.nePasVoir('de la part de :', borne);

      // 4. Au clavier : Tab depuis le déclencheur amène dans le groupe, les flèches changent le choix.
      await borne.getByRole('textbox', { name: 'Tout commence quand' }).focus();
      await onglet.keyboard.press('Tab');
      const actif = () => onglet.evaluate(() => (document.activeElement?.type === 'radio' ? document.activeElement.labels?.[0]?.textContent?.trim() || document.activeElement.getAttribute('aria-label') || document.activeElement.value : `${document.activeElement?.tagName} ${document.activeElement?.getAttribute('aria-label') ?? ''}`));
      p.verifier((await actif()) === 'un événement', `Tab depuis « Tout commence quand » devait amener sur le choix « un événement » ; le focus est sur « ${await actif()} ».`);
      const attendus = [
        ['le calendrier', 'Événement de début minuterie. '],
        ['un message', 'Événement de début message. '],
        ['une condition', 'Événement de début conditionnel. '],
        ['un événement', 'Événement de début. '],
      ];
      for (const [choix, symbole] of attendus) {
        await onglet.keyboard.press('ArrowRight');
        await p.attendre(200);
        p.verifier(await declenchePar.getByRole('radio', { name: choix }).isChecked(), `La flèche devait choisir « ${choix} » ; le focus est sur « ${await actif()} ».`);
        p.verifier((await debut(p)).startsWith(symbole), `Sur « ${choix} », le cercle de début devait se lire « ${symbole.trim()} » ; on lit « ${await debut(p)} ».`);
      }
      await onglet.keyboard.press('ArrowLeft');
      await p.attendre(200);
      p.verifier(await declenchePar.getByRole('radio', { name: 'une condition' }).isChecked(), 'La flèche gauche devait revenir sur « une condition ».');

      // 5. De nouveau sur le calendrier : la minuterie de début ouvre la légende, et le BPMN la porte.
      await declenchePar.getByText('le calendrier').click();
      await p.attendre(250);
      await p.rienChoisir();
      const tete = await premiereEntree(p);
      p.verifier(tete.startsWith('Événement de début minuterie'), `« Événement de début minuterie » devait ouvrir la légende ; elle commence par « ${tete} ».`);
      await p.capture('legende');
      const procedure = await exporter(p, /La procédure rédigée/);
      p.verifier(procedure.contenu.replace(/[  ]/g, ' ').includes('Chaque lundi matin (une date, un rythme : personne n’a à le lancer)'), 'La procédure devait dire « Chaque lundi matin (une date, un rythme : personne n’a à le lancer) ».');
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const depart = bpmn.contenu.match(/<bpmn:startEvent [^>]*>[\s\S]*?<\/bpmn:startEvent>/)?.[0] ?? '';
      p.verifier(depart.includes('name="Chaque lundi matin"') && depart.includes('<bpmn:timerEventDefinition'), 'Le startEvent « Chaque lundi matin » du BPMN devait porter une timerEventDefinition.');
    },
  },
];
