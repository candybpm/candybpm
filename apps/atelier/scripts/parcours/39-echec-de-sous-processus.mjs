/** PR #56 : « Et si… ? », ça échoue, l'erreur qui sort du cadre d'un sous-processus. */

/** Avance le pas à pas, à la touche Entrée, jusqu'à ce qu'un choix réponde à `nom` ; le rend. */
export const avancerJusqua = async (p, nom, essais = 40) => {
  const zone = p.zoneDuDeroulement();
  for (let i = 0; i < essais; i++) {
    const choix = zone.getByRole('button', { name: nom });
    if (await choix.count()) return choix.first();
    await p.onglet.keyboard.press('Enter');
    await p.attendre(120);
  }
  throw new Error(`Le pas à pas n'a jamais proposé ${nom}.`);
};

export const parcours = [
  {
    id: 'P39',
    titre: 'Échec de sous-processus : le récit, le schéma, le pas à pas, les exports',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Clôturer le mois/);

      // Le récit dit, sous le sous-processus, ce qu'on fait quand il échoue.
      const recit = onglet.getByRole('region', { name: /récit/i }).first();
      await p.voir('Si le sous-processus échoue :');
      await p.voir('on l’arrête là et l’on fait plutôt :');
      await p.voir('Reporter la clôture et réclamer le relevé');
      void recit;

      // Le panneau « Ce symbole » lit l'éclair posé sur le bord du cadre…
      let panneau = await p.lireLeSymbole(/Relevés incomplets/);
      await p.voir('Erreur de bordure', panneau);
      await p.voir('Si le sous-processus « Justifier les comptes » échoue, sur une des fins à éclair de son cadre', panneau);
      await p.voir('Ici, l’échec se nomme « Relevés incomplets ».', panneau);
      // … et la fin à éclair, dans le cadre.
      panneau = await p.lireLeSymbole(/Relevé bancaire manquant/);
      await p.voir('Événement de fin erreur', panneau);
      await p.voir('L’erreur posée sur le bord du cadre rattrape cet échec', panneau);
      await p.capture('schema', p.schema());

      // Le pas à pas : « Non » fait échouer le sous-processus, et le jeton sort par le bord.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Dérouler pas à pas' }).click();
      await (await avancerJusqua(p, 'Répondre « Non »')).click();
      await (await avancerJusqua(p, 'Faire échouer le sous-processus : « Relevé bancaire manquant »')).click();
      await p.voir('Le jeton arrive sur un échec : « Relevé bancaire manquant »');
      await p.voir('l’erreur posée sur le bord du cadre le rattrape');
      // Le jeton ne s'arrête pas sur le bord : il part aussitôt sur le chemin de secours, seul en cours.
      await p.nePasVoir('D’autres chemins sont encore en cours');
      await (await avancerJusqua(p, 'Comptable : « Reporter la clôture et réclamer le relevé »')).click();
      await (await avancerJusqua(p, 'Arriver au bout : « Clôture reportée »')).click();
      await p.capture('pas-a-pas');
      await onglet.getByRole('button', { name: 'Arrêter' }).click();

      // Replié, le sous-processus garde l'éclair sur le bord de sa boîte.
      await onglet.getByRole('radio', { name: 'replié' }).first().check({ force: true });
      await p.attendre(300);
      p.verifier(await p.symbole(/Relevés incomplets/).isVisible(), 'Replié, le sous-processus devait garder l’éclair « Relevés incomplets » sur son bord.');
      await p.capture('replie', p.schema());
      await onglet.getByRole('radio', { name: 'déplié' }).first().check({ force: true });
      await p.attendre(300);

      // L'export BPMN porte l'erreur, et se rouvre.
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const bpmn = await p.telecharger(() => onglet.getByRole('menuitem', { name: /Le schéma en BPMN 2.0/ }).or(onglet.getByRole('button', { name: /Le schéma en BPMN 2.0/ })).first().click());
      p.verifier(/<bpmn:errorEventDefinition\b/.test(bpmn.contenu), 'Le fichier BPMN devait porter une errorEventDefinition.');
      p.verifier(bpmn.contenu.includes('Relevés incomplets'), 'Le fichier BPMN devait nommer « Relevés incomplets ».');

      // La procédure rédigée dit l'échec et ce qu'on fait alors.
      await onglet.locator('summary', { hasText: /^Exporter/ }).click();
      const procedure = await p.telecharger(() => onglet.getByRole('menuitem', { name: /La procédure rédigée/ }).or(onglet.getByRole('button', { name: /La procédure rédigée/ })).first().click());
      p.verifier(/S’il échoue \(«? ?Relevés incomplets ?»?\), on ne le poursuit pas :/.test(procedure.contenu), 'La procédure devait dire « S’il échoue (Relevés incomplets), on ne le poursuit pas : ».');
      p.verifier(/Le sous-processus échoue : Relevé bancaire manquant, et tout ce qui y est encore en cours s’arrête\./.test(procedure.contenu), 'La procédure devait dire « Le sous-processus échoue : Relevé bancaire manquant, et tout ce qui y est encore en cours s’arrête. ».');

      await onglet.locator('input[type="file"]').setInputFiles(bpmn.chemin);
      await p.attendre(500);
      const compris = onglet.getByRole('button', { name: /^Compris$/ });
      if (await compris.count()) await compris.click();
      p.verifier(await p.symbole(/Relevés incomplets/).isVisible(), 'Rouvert depuis le BPMN exporté, le processus devait garder l’éclair « Relevés incomplets ».');

      // Retirer l'échec du bord : l'éclair disparaît, le coach signale l'échec que rien ne rattrape, « Annuler » le rend.
      await p.choisirProcessus(/Clôturer le mois/);
      await onglet.getByRole('button', { name: 'Retirer ce que l’on fait quand le sous-processus échoue' }).first().click();
      await p.attendre(300);
      p.verifier(!(await p.symbole(/Relevés incomplets/).count()), 'L’éclair « Relevés incomplets » devait disparaître du schéma.');
      await p.voir('puis « ça échoue »');
      await p.voir('peut échouer, mais son bord ne prévoit rien.');
      await onglet.getByRole('button', { name: 'Annuler' }).first().click();
      await p.attendre(300);
      p.verifier(await p.symbole(/Relevés incomplets/).isVisible(), '« Annuler » devait rendre l’éclair « Relevés incomplets ».');
    },
  },
];
