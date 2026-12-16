/**
 * PR #53, #54, #55 : ouvrir un schéma BPMN venu d'un autre outil, et les fichiers piégés, qui ne font rien de plus
 * que ce qu'ils disent. Les fichiers piégés sont fabriqués ici, en mémoire, et passés au champ de fichier.
 */
import { resolve } from 'node:path';
import { exporter, norm } from './32-selon-le-cas.mjs';

const AUTRE_OUTIL = resolve(import.meta.dirname, '..', '..', '..', '..', 'tests', 'appui', 'bpmn', 'autre-outil.bpmn');

/** Un BPMN minimal : début, une tâche, fin ; `entete` se place avant la racine, `nom` est écrit tel quel dans l'attribut. */
const bpmnSimple = ({ nom = 'Tâche', processus = 'Processus piégé', entete = '', dedans = '' } = {}) =>
  `<?xml version="1.0" encoding="UTF-8"?>${entete}
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">
  <bpmn:process id="P" name="${processus}">
    <bpmn:startEvent id="S" name="Début" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="T" />
    <bpmn:task id="T" name="${nom}">${dedans}</bpmn:task>
    <bpmn:sequenceFlow id="f2" sourceRef="T" targetRef="E" />
    <bpmn:endEvent id="E" name="Fin" />
  </bpmn:process>
</bpmn:definitions>`;

/** Deux processus : « Traiter une demande » appelle « Vérifier l'identité », que personne d'autre n'appelle. */
const bpmnDeuxProcessus = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">
  <bpmn:process id="Verifier" name="Vérifier l’identité">
    <bpmn:startEvent id="S2" /><bpmn:sequenceFlow id="g1" sourceRef="S2" targetRef="T2" />
    <bpmn:task id="T2" name="Contrôler la pièce d’identité" /><bpmn:sequenceFlow id="g2" sourceRef="T2" targetRef="E2" />
    <bpmn:endEvent id="E2" name="Identité vérifiée" />
  </bpmn:process>
  <bpmn:process id="Traiter" name="Traiter une demande">
    <bpmn:startEvent id="S1" name="Demande reçue" /><bpmn:sequenceFlow id="h1" sourceRef="S1" targetRef="A1" />
    <bpmn:callActivity id="A1" name="Vérifier l’identité" calledElement="Verifier" /><bpmn:sequenceFlow id="h2" sourceRef="A1" targetRef="T1" />
    <bpmn:task id="T1" name="Répondre au demandeur" /><bpmn:sequenceFlow id="h3" sourceRef="T1" targetRef="E1" />
    <bpmn:endEvent id="E1" name="Demande traitée" />
  </bpmn:process>
</bpmn:definitions>`;

/** Une passerelle complexe, que le récit n'a pas : elle sera approchée. */
const bpmnComplexe = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">
  <bpmn:process id="P" name="Répondre selon le canal">
    <bpmn:startEvent id="S" /><bpmn:sequenceFlow id="f0" sourceRef="S" targetRef="G" />
    <bpmn:complexGateway id="G" name="Par quel canal ?" />
    <bpmn:sequenceFlow id="f1" name="Courriel" sourceRef="G" targetRef="A" /><bpmn:sequenceFlow id="f2" name="Courrier" sourceRef="G" targetRef="B" />
    <bpmn:task id="A" name="Répondre par courriel" /><bpmn:task id="B" name="Répondre par courrier" />
    <bpmn:sequenceFlow id="f3" sourceRef="A" targetRef="J" /><bpmn:sequenceFlow id="f4" sourceRef="B" targetRef="J" />
    <bpmn:complexGateway id="J" /><bpmn:sequenceFlow id="f5" sourceRef="J" targetRef="E" /><bpmn:endEvent id="E" />
  </bpmn:process>
</bpmn:definitions>`;

/** Un schéma rendu exécutable dans Camunda : une classe sur la tâche, une condition sous le nom d'une flèche. */
const bpmnExecutable = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D">
  <bpmn:process id="P" name="Traiter une offre" isExecutable="true">
    <bpmn:startEvent id="S" name="Offre reçue" /><bpmn:sequenceFlow id="f0" sourceRef="S" targetRef="G" />
    <bpmn:exclusiveGateway id="G" name="L’offre convient-elle ?" />
    <bpmn:sequenceFlow id="f1" name="Oui" sourceRef="G" targetRef="T"><bpmn:conditionExpression>\${accord}</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="f2" name="Non" sourceRef="G" targetRef="J" />
    <bpmn:serviceTask id="T" name="Répondre au fournisseur" camunda:class="test" /><bpmn:sequenceFlow id="f3" sourceRef="T" targetRef="J" />
    <bpmn:exclusiveGateway id="J" /><bpmn:sequenceFlow id="f4" sourceRef="J" targetRef="E" /><bpmn:endEvent id="E" name="Offre traitée" />
  </bpmn:process>
</bpmn:definitions>`;

/** Un schéma emmêlé : deux chemins partis du même « + » se retrouvent en des points différents. */
const bpmnEmmele = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">
  <bpmn:process id="P" name="Schéma emmêlé">
    <bpmn:startEvent id="S" /><bpmn:sequenceFlow id="f0" sourceRef="S" targetRef="G" />
    <bpmn:parallelGateway id="G" />
    <bpmn:sequenceFlow id="f1" sourceRef="G" targetRef="A" /><bpmn:sequenceFlow id="f2" sourceRef="G" targetRef="B" /><bpmn:sequenceFlow id="f3" sourceRef="G" targetRef="C" />
    <bpmn:task id="A" name="Faire A" /><bpmn:task id="B" name="Faire B" /><bpmn:task id="C" name="Faire C" />
    <bpmn:sequenceFlow id="f4" sourceRef="A" targetRef="J1" /><bpmn:sequenceFlow id="f5" sourceRef="B" targetRef="J1" />
    <bpmn:parallelGateway id="J1" /><bpmn:sequenceFlow id="f6" sourceRef="J1" targetRef="J2" />
    <bpmn:sequenceFlow id="f7" sourceRef="C" targetRef="J2" /><bpmn:parallelGateway id="J2" />
    <bpmn:sequenceFlow id="f8" sourceRef="J2" targetRef="E" /><bpmn:endEvent id="E" />
  </bpmn:process>
</bpmn:definitions>`;

/** Cinquante et une décisions emboîtées les unes dans les autres, chacune bien refermée. */
const bpmnProfond = (n = 51) => {
  const x = [];
  x.push('<bpmn:startEvent id="S" />', '<bpmn:sequenceFlow id="d0" sourceRef="S" targetRef="O1" />');
  for (let i = 1; i <= n; i++) {
    x.push(`<bpmn:exclusiveGateway id="O${i}" name="Question ${i} ?" />`, `<bpmn:exclusiveGateway id="J${i}" />`);
    x.push(`<bpmn:sequenceFlow id="non${i}" name="Non" sourceRef="O${i}" targetRef="J${i}" />`);
    x.push(`<bpmn:sequenceFlow id="oui${i}" name="Oui" sourceRef="O${i}" targetRef="${i < n ? `O${i + 1}` : 'T'}" />`);
    x.push(`<bpmn:sequenceFlow id="r${i}" sourceRef="${i < n ? `J${i + 1}` : 'T'}" targetRef="J${i}" />`);
  }
  x.push('<bpmn:task id="T" name="Au fond" />', '<bpmn:sequenceFlow id="dz" sourceRef="J1" targetRef="E" />', '<bpmn:endEvent id="E" />');
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D"><bpmn:process id="P" name="Processus trop profond">${x.join('')}</bpmn:process></bpmn:definitions>`;
};

/** Passe un fichier au champ « Ouvrir… », comme si on l'avait choisi. */
const ouvrir = async (p, nom, contenu) => {
  await p.onglet.locator('input[type="file"]').setInputFiles({ name: nom, mimeType: nom.endsWith('.json') ? 'application/json' : 'application/xml', buffer: Buffer.isBuffer(contenu) ? contenu : Buffer.from(contenu, 'utf8') });
  await p.attendre(400);
};

/** Le message d'état affiché sous la barre (rapport d'import ou avis), sans le bouton « Compris ». */
const etat = async (p) => norm(await p.onglet.getByRole('status').first().innerText({ timeout: 3000 }));

/** Ferme le rapport ou l'avis. */
const compris = async (p) => {
  const b = p.onglet.getByRole('button', { name: /^Compris$/ });
  if (await b.count()) await b.first().click();
  await p.attendre(150);
};

/** Les noms des processus de la liste. */
const processus = async (p) => {
  await p.onglet.getByRole('combobox', { name: /^Processus$/ }).click();
  const noms = (await p.onglet.getByRole('listbox').getByRole('option').allInnerTexts()).map(norm);
  await p.onglet.keyboard.press('Escape');
  return noms;
};

/** Rien n'a été exécuté : ni script, ni gestionnaire d'image, ni prototype pollué. */
const rienDExecute = async (p) => {
  const r = await p.onglet.evaluate(() => ({ pirate: window.__pirate, pollue: {}.pollue, images: document.querySelectorAll('img[onerror], script:not([type])').length }));
  p.verifier(r.pirate === undefined, `Un script du fichier s'est exécuté (window.__pirate = ${r.pirate}).`);
  p.verifier(r.pollue === undefined, 'Le fichier a pollué le prototype des objets.');
  return r;
};

export const parcours = [
  {
    id: 'P37a',
    titre: 'Import BPMN : un fichier d’un autre outil, son rapport, deux processus dont l’un appelle l’autre',
    jouer: async (p) => {
      const { onglet } = p;
      await onglet.locator('input[type="file"]').setInputFiles(AUTRE_OUTIL);
      await p.attendre(400);
      let dit = await etat(p);
      p.verifier(dit.includes('Un processus importé de « autre-outil.bpmn ». Le schéma est recalculé à partir du récit'), `Le rapport devait dire « Un processus importé de « autre-outil.bpmn »… » ; il dit : ${dit}`);
      await onglet.locator('summary', { hasText: /points? à revoir/ }).click();
      dit = await etat(p);
      // Ce qui est laissé de côté se dit en nom courant, suivi du nom technique.
      for (const attendu of ['Groupe (group)', 'Entrepôt de données (dataStoreReference) « Base clients »', 'Événement émis, signal (intermediateThrowEvent · signal) « Litige instruit »', 'laissé de côté, le récit n’a rien pour le dire'])
        p.verifier(dit.includes(attendu), `Le rapport devait mentionner « ${attendu} » ; il dit : ${dit}`);
      await p.capture('rapport');
      await compris(p);
      p.verifier((await onglet.getByRole('combobox', { name: /^Processus$/ }).innerText()).includes('Traiter une réclamation'), 'Le processus importé, « Traiter une réclamation », devait s’ouvrir.');

      // Deux processus : chacun entre comme récit nouveau, et s'ouvre celui que personne n'appelle.
      await ouvrir(p, 'deux-processus.bpmn', bpmnDeuxProcessus);
      dit = await etat(p);
      p.verifier(dit.includes('2 processus importés de « deux-processus.bpmn »'), `Le rapport devait dire « 2 processus importés… » ; il dit : ${dit}`);
      await compris(p);
      p.verifier((await onglet.getByRole('combobox', { name: /^Processus$/ }).innerText()).includes('Traiter une demande'), 'Des deux processus, devait s’ouvrir « Traiter une demande », que personne n’appelle.');
      const noms = await processus(p);
      p.verifier(noms.some((n) => n.startsWith('Vérifier l’identité')), `« Vérifier l’identité » devait entrer dans la liste : ${noms.join(' | ')}.`);

      // Ce qui est approché : une passerelle complexe devient la décision la plus proche, marquée « à revoir ».
      await ouvrir(p, 'complexe.bpmn', bpmnComplexe);
      await onglet.locator('summary', { hasText: /points? à revoir/ }).click().catch(() => {});
      dit = await etat(p);
      p.verifier(dit.includes('Passerelle complexe (complexGateway)') && dit.includes('traduit par l’étape la plus proche, marquée « à revoir »'), `Le rapport devait dire que la passerelle complexe est traduite par l’étape la plus proche, marquée « à revoir » ; il dit : ${dit}`);
      await compris(p);
      const precisions = await onglet.getByRole('textbox', { name: 'Quelle précision ?' }).evaluateAll((l) => l.map((e) => e.value));
      p.verifier(precisions.some((v) => v.includes('revoir')), `L’étape approchée devait porter une note « à revoir » ; les notes du récit : ${precisions.join(' | ') || 'aucune'}.`);

      // Un schéma emmêlé est refusé, avec sa raison en clair.
      await ouvrir(p, 'emmele.bpmn', bpmnEmmele);
      dit = await etat(p);
      p.verifier(dit.includes('Rien n’a été importé de « emmele.bpmn »'), `Le rapport devait dire « Rien n’a été importé de « emmele.bpmn ». » ; il dit : ${dit}`);
      p.verifier(dit.includes('« Schéma emmêlé » n’a pas été importé : des chemins partis d’un même choix se retrouvent en des points différents.'), `Le rapport devait dire pourquoi, en clair ; il dit : ${dit}`);
      await compris(p);
    },
  },
  {
    id: 'P37b',
    titre: 'Import BPMN : l’aller-retour export → import rend le même schéma',
    jouer: async (p) => {
      const { onglet } = p;
      const lire = () => p.schema().evaluate((svg) => [...svg.querySelectorAll('[data-noeud]')].map((g) => g.getAttribute('aria-label')).sort());
      for (const nom of ['Payer un fournisseur', 'Commander auprès d’un fournisseur', 'Clôturer le mois', 'Accueillir un nouveau collaborateur']) {
        await p.choisirProcessus(new RegExp(nom));
        const avant = await lire();
        const bpmn = await exporter(p, 'bpmn');
        await onglet.locator('input[type="file"]').setInputFiles(bpmn.chemin);
        await p.attendre(400);
        const dit = await etat(p);
        p.verifier(/(Un processus importé|\d+ processus importés) de/.test(dit), `${nom} : l’export devait se rouvrir ; la page dit : ${dit}`);
        await compris(p);
        const apres = await lire();
        const manquent = avant.filter((a) => !apres.includes(a));
        const enTrop = apres.filter((a) => !avant.includes(a));
        p.verifier(!manquent.length && !enTrop.length, `${nom} : rouvert depuis son export, le schéma devait être le même. Rapport : ${dit}\n  Perdu : ${manquent.join('\n    ')}\n  Ajouté : ${enTrop.join('\n    ')}`);
      }
    },
  },
  {
    id: 'P37d',
    titre: 'Import BPMN : un schéma rendu exécutable dans Camunda ; le rapport dit d’emblée ce qui n’est pas gardé',
    jouer: async (p) => {
      await ouvrir(p, 'executable.bpmn', bpmnExecutable);
      // Sans un clic : le rapport est déjà déplié.
      const dit = await etat(p);
      for (const attendu of [
        'Réglages propres à Camunda 7, sur « Répondre au fournisseur » : l’atelier ne les garde pas, un nouvel export ne les contiendra plus. Conservez le fichier d’origine.',
        'Conditions ou scripts d’exécution, sur « Oui » : l’atelier ne les garde pas',
      ])
        p.verifier(dit.includes(attendu), `Le rapport devait dire, sans clic : « ${attendu} » ; il dit : ${dit}`);
      await p.capture('reglages-d-execution');
      await compris(p);
      const bpmn = await exporter(p, 'bpmn');
      p.verifier(!/camunda|accord/.test(bpmn.contenu ?? ''), 'L’export ne devait plus porter les réglages, comme le rapport l’annonce.');
    },
  },
  {
    id: 'P37c',
    titre: 'Fichiers piégés : balises, entités, profondeur, taille, prototype ; chacun refusé ou montré tel quel, sans rien exécuter',
    jouer: async (p) => {
      const { onglet } = p;
      const avant = await processus(p);

      // Un nom qui contient des balises : il s'affiche tel quel, rien ne s'exécute.
      const piege = '<script>window.__pirate=1</script><img src=x onerror="window.__pirate=2">';
      const echappe = piege.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
      await ouvrir(p, 'balises.bpmn', bpmnSimple({ processus: echappe, nom: echappe }));
      await compris(p);
      p.verifier((await onglet.getByRole('textbox', { name: 'Nom du processus' }).inputValue()) === piege, 'Le nom du processus devait s’afficher tel quel, balises comprises.');
      p.verifier(await p.symbole(/<script>window\.__pirate=1<\/script>/).count(), 'Le nom de la tâche devait se lire tel quel dans le schéma.');
      await p.attendre(300);
      await rienDExecute(p);

      // Des entités déclarées (fichier local, « milliard de rires ») : refusé, rien n'est lu.
      const refusXml = 'Ce fichier n’est ni un processus de l’atelier, ni un schéma BPMN lisible : rien n’a été ouvert.';
      const externe = bpmnSimple({ entete: '\n<!DOCTYPE d [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>', nom: '&xxe;' });
      const rires = bpmnSimple({
        entete: `\n<!DOCTYPE d [<!ENTITY lol "lol">${Array.from({ length: 9 }, (_, i) => `<!ENTITY lol${i + 1} "${`&lol${i || ''};`.repeat(10)}">`).join('')}]>`,
        nom: '&lol9;',
      });
      const imbrique = bpmnSimple({ dedans: `<bpmn:extensionElements>${'<x>'.repeat(250)}${'</x>'.repeat(250)}</bpmn:extensionElements>` });
      for (const [nom, contenu] of [['entites-externes.bpmn', externe], ['milliard-de-rires.bpmn', rires], ['imbrique-250.bpmn', imbrique]]) {
        await ouvrir(p, nom, contenu);
        const dit = await etat(p);
        p.verifier(dit.includes(refusXml), `${nom} devait être refusé : « ${refusXml} » ; la page dit : ${dit}`);
        await compris(p);
      }

      // Plus de 10 Mo : refusé sans être lu.
      await ouvrir(p, 'enorme.bpmn', Buffer.concat([Buffer.from(bpmnSimple({ processus: 'Énorme' })), Buffer.alloc(10.5 * 1024 * 1024, ' ')]));
      let dit = await etat(p);
      p.verifier(dit.includes('Ce fichier dépasse 10 Mo : ce n’est pas un processus à ouvrir ici, rien n’a été lu.'), `Le fichier de plus de 10 Mo devait être refusé sans être lu ; la page dit : ${dit}`);
      await compris(p);

      // « &constructor; » n'est pas une entité qu'on cherche dans le prototype : il reste écrit tel quel.
      await ouvrir(p, 'constructeur.bpmn', bpmnSimple({ processus: 'Processus &constructor;', nom: 'Faire &constructor; et &__proto__;' }));
      await compris(p);
      p.verifier((await onglet.getByRole('textbox', { name: 'Nom du processus' }).inputValue()) === 'Processus &constructor;', '« &constructor; » devait rester écrit tel quel dans le nom du processus.');

      // Plus de cinquante blocs emboîtés : refusé, avec la raison.
      await ouvrir(p, 'profond.bpmn', bpmnProfond());
      dit = await etat(p);
      p.verifier(dit.includes('Rien n’a été importé de « profond.bpmn »') && dit.includes('plus de cinquante blocs s’y emboîtent'), `Le BPMN de 51 blocs emboîtés devait être refusé avec sa raison ; la page dit : ${dit}`);
      await compris(p);

      // Un fichier de processus (JSON) qui glisse « __proto__ » : rien n'est pollué ; à la racine, il n'est pas un fichier lisible.
      await p.choisirProcessus(/Payer un fournisseur/);
      const enregistre = await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click());
      const fichier = JSON.parse(enregistre.contenu);
      const pollueur = `{"__proto__":{"pollue":"oui"},${JSON.stringify({ ...fichier, processus: { ...fichier.processus, id: 'proc-pollueur', nom: 'Payer, avec un prototype piégé' } }).slice(1, -1).replace('"etapes":', '"__proto__":{"pollue":"oui"},"etapes":')}}`;
      await ouvrir(p, 'pollueur.processus.json', pollueur);
      await compris(p);
      await rienDExecute(p);
      await ouvrir(p, 'proto-racine.processus.json', '{"__proto__":{"format":"atelier-de-processus/processus","version":1}}');
      dit = await etat(p);
      p.verifier(dit.includes('Ce fichier n’est pas le fichier d’un processus de l’atelier : rien n’a été ouvert.'), `Un format caché dans « __proto__ » ne devait pas passer ; la page dit : ${dit}`);
      await compris(p);
      await rienDExecute(p);

      // 3 000 sous-processus emboîtés : refusé, sans épuiser la pile.
      const sp = fichier.processus.etapes.find((e) => e.type === 'sous-processus') ?? null;
      let gigogne;
      if (sp === null) {
        // « Payer… » n'a pas de sous-processus : on prend celui de « Clôturer le mois ».
        await p.choisirProcessus(/Clôturer le mois/);
        const cloture = JSON.parse((await p.telecharger(() => onglet.getByRole('button', { name: 'Enregistrer', exact: true }).click())).contenu);
        const modele = cloture.processus.etapes.find((e) => e.type === 'sous-processus');
        let dedans = [];
        for (let i = 0; i < 3000; i++) dedans = [{ ...modele, id: `sp-${i}`, imprevus: [], notes: [], etapes: dedans }];
        gigogne = JSON.stringify({ ...cloture, processus: { ...cloture.processus, id: 'proc-gigogne', etapes: dedans } });
      }
      await ouvrir(p, 'gigogne.processus.json', gigogne);
      dit = await etat(p);
      p.verifier(dit.includes('Ce fichier n’est pas le fichier d’un processus de l’atelier : rien n’a été ouvert.'), `3 000 sous-processus emboîtés devaient être refusés ; la page dit : ${dit}`);
      await compris(p);

      // Après tout cela, l'atelier tient debout : les processus d'avant sont toujours là.
      const apres = await processus(p);
      for (const n of avant) p.verifier(apres.includes(n), `« ${n} » devait toujours être dans la liste.`);
      await rienDExecute(p);
    },
  },
];
