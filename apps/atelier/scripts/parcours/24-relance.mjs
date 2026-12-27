/** PR #31, #35 : relancer sans interrompre le travail, une fois ou à chaque délai (minuterie à cycle). */
import { dansLeMenu } from '../barre.mjs';
import { avancerJusqua } from './39-echec-de-sous-processus.mjs';
import { etapeDuChamp, exporter } from './20-pour-chaque.mjs';

const RELANCE = /^Minuterie de bordure non interruptive\. Si le travail « Ouvrir les accès »/;

export const parcours = [
  {
    id: 'P24a',
    titre: 'Relance à chaque délai : le récit, le schéma, le panneau, le pas à pas',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);

      // 1. Le récit, sous « Ouvrir les accès ».
      const ouvrir = await etapeDuChamp(onglet, 'Fait quoi ?', 'Ouvrir les accès');
      await p.voir('Si ça traîne :', ouvrir);
      p.verifier((await ouvrir.getByRole('textbox', { name: 'Au bout de combien de temps relance-t-on ?' }).inputValue()) === 'Tous les 3 jours sans accès', 'La relance devait se lire « Si ça traîne : Tous les 3 jours sans accès ».');
      const quand = ouvrir.getByRole('group', { name: 'On relance :' });
      p.verifier(await quand.getByRole('radio', { name: 'à chaque délai' }).isChecked(), '« On relance : » devait être sur « à chaque délai ».');
      await p.voir('Puis cette relance s’arrête là ; une autre repartira au prochain délai si le travail n’est toujours pas fini.', ouvrir);
      // La relance ne propose pas d'issue : elle s'achève sur sa propre fin.
      const blocDeRelance = ouvrir.locator('li').filter({ hasText: 'Si ça traîne :' }).first();
      p.verifier(!(await blocDeRelance.getByRole('radio', { name: 'on reprend la suite' }).count()) && !(await blocDeRelance.getByRole('radio', { name: 'le processus se termine sur' }).count()), 'La relance ne devait pas proposer « on reprend la suite / le processus se termine sur ».');

      // Le schéma : un double cercle en pointillés, dont le libellé reste dans le couloir ; un chemin monte vers la relance, puis une fin sans nom.
      const forme = await p.symbole(RELANCE).evaluate((s) => {
        const cercles = [...s.querySelectorAll('circle')].filter((c) => c.getAttribute('stroke-dasharray'));
        const textes = [...s.querySelectorAll('text')].map((t) => t.getBoundingClientRect());
        const bande = [...document.querySelectorAll('[data-bande]')].find((b) => b.getAttribute('data-bande') === 'Service informatique').querySelector('rect').getBoundingClientRect();
        return {
          pointilles: cercles.length,
          libelle: textes.length ? { haut: Math.min(...textes.map((r) => r.top)), bas: Math.max(...textes.map((r) => r.bottom)) } : null,
          couloir: { haut: bande.top, bas: bande.bottom },
          y: s.getBoundingClientRect().top,
        };
      });
      p.verifier(forme.pointilles >= 2, `La minuterie devait être un double cercle en pointillés ; on compte ${forme.pointilles} cercle(s) en pointillés.`);
      p.verifier(forme.libelle && forme.libelle.haut >= forme.couloir.haut && forme.libelle.bas <= forme.couloir.bas, `Le libellé « Tous les 3 jours sans accès » ne devait pas déborder du couloir Service informatique ; on mesure ${JSON.stringify(forme)}.`);
      const relancer = await p.symbole('Activité. Chargé RH fait ce travail : « Relancer le service informatique ».').boundingBox();
      p.verifier(relancer && relancer.y < forme.y, 'Le chemin de la relance devait monter vers « Relancer le service informatique », dans le couloir du Chargé RH.');
      p.verifier(await p.symbole(/^Événement de fin\. La relance s’achève ici\./).isVisible(), 'La relance devait s’achever sur sa propre fin, sans nom.');
      await p.capture('schema', p.schema());

      // Le panneau : son nom, la minuterie à cycle, le délai cité sans parenthèses.
      const panneau = await p.lireLeSymbole(RELANCE);
      await p.voir('Minuterie de bordure non interruptive', panneau);
      const ici = await panneau.innerText();
      p.verifier(ici.includes('au bout du délai « Tous les 3 jours sans accès »') && !ici.includes('(Tous les 3 jours sans accès)'), 'Le panneau devait citer le délai entre guillemets, sans parenthèses.');
      p.verifier(/c’est une minuterie à cycle, dont le libellé dit le rythme\./.test(ici), 'Le panneau devait finir par « c’est une minuterie à cycle, dont le libellé dit le rythme ».');

      // 2. Le pas à pas : la relance part sans arrêter le travail, et repart tant qu'il n'est pas fait.
      await p.rienChoisir();
      await onglet.getByRole('button', { name: 'Vérifier pas à pas' }).click();
      const zone = p.zoneDuDeroulement();
      await (await avancerJusqua(p, 'Chargé RH : « Créer le dossier du collaborateur »')).click();
      await (await avancerJusqua(p, 'Lancer les chemins en même temps')).click();
      await (await avancerJusqua(p, 'Relancer sans attendre la fin : « Tous les 3 jours sans accès »')).click();
      await p.voir('C’est une minuterie à cycle : elle repartira à chaque délai, tant que le travail n’est pas fini.', zone);
      const faireOuvrir = zone.getByRole('button', { name: 'Service informatique, pour chaque « application du poste » : « Ouvrir les accès »' });
      p.verifier(await faireOuvrir.isVisible(), '« Ouvrir les accès » devait rester proposé pendant la relance.');
      const encore = zone.getByRole('button', { name: 'Relancer encore : « Tous les 3 jours sans accès »' });
      for (let i = 0; i < 2; i++) {
        await encore.click();
        await p.attendre(150);
        await p.voir('Le délai est repassé : la minuterie à cycle fait partir une nouvelle relance, avec son propre jeton.', zone);
        p.verifier(await faireOuvrir.isVisible(), '« Relancer encore » devait laisser le jeton devant « Ouvrir les accès ».');
      }
      await faireOuvrir.click();
      await p.attendre(150);
      p.verifier(!(await encore.count()), 'Une fois « Ouvrir les accès » fait, « Relancer encore » devait disparaître.');
      await p.capture('pas-a-pas');
    },
  },
  {
    id: 'P24b',
    titre: 'Relance sur une activité à soi : le coach, une fois ou à chaque délai, les exports, l’anglais',
    jouer: async (p) => {
      const { onglet } = p;
      await p.choisirProcessus(/Accueillir un nouveau collaborateur/);
      const recit = onglet.getByRole('region', { name: 'Le récit' });

      // 3. Une activité à soi, au bout du fil : « Vérifier les accès ».
      await recit.getByRole('button', { name: '+ Et ensuite ?' }).last().click();
      await recit.getByRole('button', { name: /^On fait quelque chose/ }).click();
      await p.attendre(200);
      await (await etapeDuChamp(onglet, 'Fait quoi ?', '')).getByRole('textbox', { name: 'Fait quoi ?' }).fill('Vérifier les accès');
      const etape = await etapeDuChamp(onglet, 'Fait quoi ?', 'Vérifier les accès');
      await etape.getByRole('textbox', { name: 'Fait quoi ?' }).click();
      await etape.getByRole('button', { name: 'Et si… ?' }).click();
      await etape.getByRole('button', { name: 'le temps passe', exact: true }).click();
      await etape.getByText('continue, et l’on relance', { exact: true }).last().click();
      await p.attendre(200);
      // Vide, la relance fait demander son délai et son geste.
      await p.voir('Au bout de combien de temps relance-t-on ?', etape);
      await p.voir('Que fait-on à la relance ?', etape);
      p.verifier(!(await etape.getByRole('button', { name: 'le temps passe', exact: true }).count()), 'Un mot posé, la question « Et si… ? » devait se refermer.');

      const delai = etape.getByRole('textbox', { name: 'Au bout de combien de temps relance-t-on ?' });
      const quand = etape.getByRole('group', { name: 'On relance :' });
      const conseils = async () => (await etape.locator('p').allInnerTexts()).join(' | ');

      // Un rythme dans le libellé, sur une relance unique : « Relance-t-on à chaque délai ? ».
      await delai.fill('Tous les 2 jours sans réponse');
      await p.attendre(200);
      p.verifier(await quand.getByRole('radio', { name: 'une fois' }).isChecked(), 'Une nouvelle relance devait partir « une fois ».');
      await p.voir('Relance-t-on à chaque délai ?', etape);
      await p.nePasVoir('Au bout de combien de temps relance-t-on ?', etape);
      // À chaque délai : le conseil se tait.
      await quand.getByText('à chaque délai').click();
      await p.attendre(200);
      p.verifier(await quand.getByRole('radio', { name: 'à chaque délai' }).isChecked(), '« à chaque délai » devait être choisi.');
      p.verifier(!(await conseils()).includes('Relance-t-on à chaque délai ?'), 'Sur « à chaque délai », le coach ne devait plus demander « Relance-t-on à chaque délai ? ».');
      p.verifier(await p.symbole(/^Minuterie de bordure non interruptive\. Si le travail « Vérifier les accès ».*minuterie à cycle/).isVisible(), 'Le schéma devait lire une minuterie à cycle sur « Vérifier les accès ».');
      // Un libellé sans rythme sur une relance répétée : « À quel rythme relance-t-on ? ».
      await delai.fill('2 jours sans réponse');
      await p.attendre(200);
      await p.voir('À quel rythme relance-t-on ?', etape);
      // Retour à « une fois » : plus rien à demander sur le rythme.
      await quand.getByText('une fois').click();
      await p.attendre(200);
      const c = await conseils();
      p.verifier(!c.includes('À quel rythme relance-t-on ?') && !c.includes('Relance-t-on à chaque délai ?'), `Revenu à « une fois », le coach ne devait plus parler de rythme ; on lit « ${c} ».`);
      // Toujours aucun geste à la relance.
      await p.voir('Que fait-on à la relance ?', etape);
      const bloc = etape.locator('li').filter({ hasText: 'Si ça traîne :' }).first();
      p.verifier(!(await bloc.getByRole('radio', { name: 'on reprend la suite' }).count()), 'La relance ne devait pas proposer « on reprend la suite / le processus se termine sur ».');

      // 4. Les exports : la procédure dit les deux relances, le BPMN la minuterie non interruptive et son cycle.
      const procedure = await exporter(p, /La procédure rédigée/);
      // La procédure pose une espace insécable avant les deux-points : on la lit comme une espace ordinaire.
      procedure.contenu = procedure.contenu.replace(/[\u00a0\u202f]/g, ' ');
      p.verifier(procedure.contenu.includes('Tant que ce n’est pas fini, on relance à chaque délai (Tous les 3 jours sans accès), sans l’abandonner :'), 'La procédure devait contenir « Tant que ce n’est pas fini, on relance à chaque délai (Tous les 3 jours sans accès), sans l’abandonner : ».');
      p.verifier(procedure.contenu.includes('Si ce n’est pas fini au bout du délai (2 jours sans réponse), on relance, sans l’abandonner :'), 'La procédure devait contenir « Si ce n’est pas fini au bout du délai (2 jours sans réponse), on relance, sans l’abandonner : ».');
      const bpmn = await exporter(p, /Le schéma en BPMN 2.0/);
      const bordures = bpmn.contenu.match(/<bpmn:boundaryEvent [^>]*>[\s\S]*?<\/bpmn:boundaryEvent>/g) ?? [];
      const cyclique = bordures.find((b) => b.includes('<bpmn:timeCycle>Tous les 3 jours sans accès</bpmn:timeCycle>'));
      p.verifier(cyclique && /cancelActivity="false"/.test(cyclique), 'Le BPMN devait porter la relance « Tous les 3 jours sans accès » en boundaryEvent cancelActivity="false", avec <bpmn:timeCycle>Tous les 3 jours sans accès</bpmn:timeCycle>.');
      const unique = bordures.find((b) => b.includes('name="2 jours sans réponse"'));
      p.verifier(unique && /cancelActivity="false"/.test(unique) && !unique.includes('timeCycle'), 'Le BPMN devait porter la relance unique « 2 jours sans réponse » en cancelActivity="false", sans timeCycle.');

      // 5. En anglais, le choix se lit « Follow up: once | at every delay ».
      await dansLeMenu(onglet, 'Switch to English');
      await p.attendre(300);
      const groupe = onglet.getByRole('region', { name: 'The story' }).getByRole('group', { name: 'Follow up:' }).first();
      p.verifier(await groupe.getByRole('radio', { name: 'once' }).count(), 'En anglais, le choix devait proposer « once ».');
      p.verifier(await groupe.getByRole('radio', { name: 'at every delay' }).count(), 'En anglais, le choix devait proposer « at every delay ».');
      await p.voir('Follow up:', groupe);
    },
  },
];
