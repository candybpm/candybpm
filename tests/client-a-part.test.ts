/**
 * « Un client à part » : celui avec qui l'on échange un message, hors du processus, est nommé dans le récit.
 * Récit, fichier, graphe, schéma, lecture, légende, coach, procédure et BPMN. Sur le schéma, chaque partenaire
 * a sa piscine fermée, sous les couloirs, reliée aux enveloppes par des flux de message en pointillés.
 */
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerAttente,
  creerCheminDeCourse,
  creerCourse,
  creerEnvoi,
  definirPartenaire,
  lireFichier,
  partenaires,
  reformulerChemin,
  reformulerEtape,
  versFichier,
  type Attente,
  type Course,
  type Envoi,
  type Processus,
} from '@atelier/domaine';
import { coacher, disposer, exporterEnBpmn, exporterEnProcedure, legende, lire, partenairesDe, porteLaCle, projeterEnGrapheDeFlux } from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/**
 * Le client envoie sa demande ; on lui envoie un devis, puis l'on attend sa réponse ou huit jours ;
 * le processus s'achève en lui envoyant la confirmation.
 */
const exemple = (): { p: Processus; envoi: Envoi; course: Course } => {
  const gen = compteur();
  const envoi: Envoi = { ...creerEnvoi(gen, 'Commercial', 'Devis'), partenaire: 'Le client' };
  const course: Course = {
    ...creerCourse(gen, 'Commercial'),
    chemins: [{ ...creerCheminDeCourse(gen, 'message', 'Réponse'), partenaire: 'Le client' }, creerCheminDeCourse(gen, 'echeance', '8 jours')],
  };
  const p = processusAvec(gen, [creerActivite(gen, 'Commercial', 'Établir le devis'), envoi, course], {
    nom: 'Répondre à une demande de devis',
    declencheur: 'Demande reçue',
    natureDuDeclencheur: 'message',
    partenaireDuDeclencheur: 'Le client',
    resultat: 'Commande confirmée',
    natureDuResultat: 'message',
    partenaireDuResultat: 'Le client',
  });
  return { p, envoi, course };
};

describe('« Un client à part », le partenaire d’un message et sa piscine', () => {
  it('se nomme sur un envoi, une attente, une course ou une borne, et se retire sans laisser de trace', () => {
    const gen = compteur();
    const envoi = creerEnvoi(gen, 'A', 'Devis');
    const attente: Attente = { ...creerAttente(gen, 'A', 'Réponse'), nature: 'message' };
    const p = processusAvec(gen, [envoi, attente]);
    const nomme = reformulerEtape(p, envoi.id, { partenaire: 'Le client' });
    expect(nomme.ok && nomme.valeur.etapes[0]).toEqual({ ...envoi, partenaire: 'Le client' });
    const retire = nomme.ok ? reformulerEtape(nomme.valeur, envoi.id, { partenaire: '   ' }) : null;
    expect(retire?.ok && retire.valeur.etapes[0]).toEqual(envoi);
    // Changer le libellé ne touche pas au partenaire.
    const recu = reformulerEtape(p, attente.id, { partenaire: 'La banque' });
    const renomme = recu.ok ? reformulerEtape(recu.valeur, attente.id, { libelle: 'Accord' }) : null;
    expect(renomme?.ok && renomme.valeur.etapes[1]).toMatchObject({ libelle: 'Accord', partenaire: 'La banque' });
    // Une course aussi, chemin par chemin.
    const { course } = exemple();
    const q = processusAvec(gen, [course]);
    const sans = reformulerChemin(q, course.chemins[0]!.id, { partenaire: '' });
    expect(sans.ok && (sans.valeur.etapes[0] as Course).chemins[0]).not.toHaveProperty('partenaire');
    // Les bornes : qui envoie le déclencheur, à qui part le résultat.
    const borne = definirPartenaire(p, 'declencheur', 'Le client');
    expect(borne.partenaireDuDeclencheur).toBe('Le client');
    expect(definirPartenaire(borne, 'declencheur', '')).toEqual(p);
    expect(definirPartenaire(p, 'resultat', 'Le fournisseur').partenaireDuResultat).toBe('Le fournisseur');
  });

  it('liste les partenaires du récit, chacun une fois, dans l’ordre où on les rencontre', () => {
    const { p } = exemple();
    expect(partenaires(p)).toEqual(['Le client']);
    const autre = definirPartenaire(p, 'resultat', 'Le fournisseur');
    expect(partenaires(autre)).toEqual(['Le client', 'Le fournisseur']);
  });

  it('se relit depuis un fichier, et refuse un partenaire vide ou qui n’est pas un texte', () => {
    const { p } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus).toEqual(p);
    for (const gacher of [
      (f: { processus: Record<string, unknown> & { etapes: Record<string, unknown>[] } }) => (f.processus.etapes[1]!.partenaire = ''),
      (f: { processus: Record<string, unknown> & { etapes: Record<string, unknown>[] } }) => (f.processus.etapes[1]!.partenaire = 3),
      (f: { processus: Record<string, unknown> }) => (f.processus.partenaireDuDeclencheur = ' '),
      (f: { processus: Record<string, unknown> }) => (f.processus.partenaireDuResultat = null),
    ]) {
      const copie = JSON.parse(JSON.stringify(fichier));
      gacher(copie);
      expect(lireFichier(copie).ok).toBe(false);
    }
  });

  it('ne relie que les messages : une attente de date garde son partenaire pour elle, sans piscine', () => {
    const { p } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.filter((n) => n.partenaire === 'Le client').map((n) => n.genre)).toEqual(['debut-message', 'envoi-message', 'attente-message', 'fin-message']);
    expect(partenairesDe(g)).toEqual(['Le client']);
    const gen = compteur();
    const date: Attente = { ...creerAttente(gen, 'A', 'Fin du mois'), partenaire: 'La banque' };
    const sansMessage = { ...processusAvec(gen, [date]), partenaireDuDeclencheur: 'Le client' };
    expect(partenairesDe(projeterEnGrapheDeFlux(sansMessage))).toEqual([]);
    expect(disposer(projeterEnGrapheDeFlux(sansMessage)).piscines).toEqual([]);
  });

  it('dessine une piscine sous les couloirs, et un flux qui va de l’émetteur au destinataire', () => {
    const { p, envoi, course } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const d = disposer(g);
    expect(d.piscines).toHaveLength(1);
    const piscine = d.piscines[0]!;
    const bas = Math.max(...d.couloirs.map((c) => c.y + c.hauteur));
    expect(piscine.y).toBeGreaterThan(bas);
    expect(d.hauteur).toBeGreaterThan(piscine.y + piscine.hauteur);
    const emis = d.flux.find((f) => f.noeud === envoi.id)!;
    expect(emis.emis).toBe(true);
    expect(emis.points.at(-1)![1]).toBe(piscine.y);
    const recu = d.flux.find((f) => f.noeud === course.chemins[0]!.id)!;
    expect(recu.emis).toBe(false);
    expect(recu.points[0]![1]).toBe(piscine.y);
    expect(d.flux.map((f) => f.noeud).sort()).toEqual(['debut', 'fin', envoi.id, course.chemins[0]!.id].sort());
    // Sans partenaire, rien ne change : ni piscine ni flux.
    const seul = processusAvec(compteur(), [creerEnvoi(compteur(), 'A', 'Devis')]);
    expect(disposer(projeterEnGrapheDeFlux(seul))).toMatchObject({ piscines: [], flux: [] });
  });

  it('se lit sur l’enveloppe, et entre dans la légende avec la piscine et le flux de message', () => {
    const { p, envoi } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const noeud = g.noeuds.find((n) => n.id === envoi.id)!;
    expect(plat(lire(noeud, g).ici)).toMatch(/Le message part vers « Le client », hors du processus : sa piscine est dessinée à part/);
    expect(plat(lire(g.noeuds.find((n) => n.id === 'debut')!, g).ici)).toMatch(/Le message vient de « Le client »/);
    expect(lire(noeud, g, null, 'en').ici).toMatch(/The message goes to “Le client”, outside the process/);
    const entrees = legende(g);
    expect(entrees.slice(-2).map((e) => e.cle)).toEqual(['flux-de-message', 'piscine']);
    expect(entrees.at(-1)).toMatchObject({ symbole: 'Piscine (participant)' });
    expect(plat(entrees.at(-1)!.regle)).toMatch(/entre deux participants, on n’échange que des messages/);
    expect(legende(g, 'en').at(-2)).toMatchObject({ symbole: 'Message flow' });
    // Une seule piscine, mais quatre flux de message.
    expect(entrees.at(-1)!.noeuds).toHaveLength(1);
    expect(entrees.at(-2)!.noeuds).toHaveLength(4);
    expect(porteLaCle(noeud, 'piscine')).toBe(true);
    // Sans partenaire, la légende n'en parle pas.
    const seul = processusAvec(compteur(), [creerEnvoi(compteur(), 'A', 'Devis')]);
    expect(legende(projeterEnGrapheDeFlux(seul)).some((e) => e.cle === 'piscine' || e.cle === 'flux-de-message')).toBe(false);
  });

  it('fait demander au coach avec qui l’on échange un message qui ne nomme personne', () => {
    const { p } = exemple();
    expect(coacher(p, projeterEnGrapheDeFlux(p)).some((c) => c.regle === 'message-sans-partenaire')).toBe(false);
    const gen = compteur();
    const anonyme = processusAvec(gen, [creerEnvoi(gen, 'A', 'Devis'), { ...creerAttente(gen, 'A', 'Réponse'), nature: 'message' }], {
      natureDuDeclencheur: 'message',
      natureDuResultat: 'message',
    });
    const reperes = coacher(anonyme, projeterEnGrapheDeFlux(anonyme)).filter((c) => c.regle === 'message-sans-partenaire');
    expect(reperes).toHaveLength(4);
    expect(reperes.every((c) => c.niveau === 'repere')).toBe(true);
    expect(plat(reperes[0]!.titre)).toBe('Avec qui échange-t-on ce message ?');
    expect(coacher(anonyme, projeterEnGrapheDeFlux(anonyme), 'en').find((c) => c.regle === 'message-sans-partenaire')?.titre).toBe('Who is this message exchanged with?');
    // Une attente de date n'échange avec personne.
    const date = processusAvec(gen, [creerAttente(gen, 'A', 'Fin du mois')]);
    expect(coacher(date, projeterEnGrapheDeFlux(date)).some((c) => c.regle === 'message-sans-partenaire')).toBe(false);
  });

  it('se lit en procédure, avec qui l’on échange chaque message', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('Demande reçue (à la réception de ce message) (de la part de : Le client, hors du processus)');
    expect(procedure).toContain('envoie un message, sans attendre de réponse : Devis (à : Le client, hors du processus).');
    expect(procedure).toContain('Réponse (de la part de : Le client, hors du processus)');
    expect(procedure).toContain('Commande confirmée (et l’on envoie un message en s’arrêtant, à : Le client, hors du processus)');
    const en = exporterEnProcedure(atelier, p.id, 'en');
    expect(en).toContain('Devis (to: Le client, outside the process)');
  });

  it('sort en participant fermé, relié par des flux de message, dessinés comme dans l’atelier', () => {
    const { p } = exemple();
    const xml = exporterEnBpmn({ processus: { [p.id]: p } }, p.id)!;
    expect(xml).toMatch(/<bpmn:participant id="Partenaire_proc-\d+_1" name="Le client" \/>/);
    expect(xml.match(/<bpmn:messageFlow /g)).toHaveLength(4);
    // Le message émis part de l'enveloppe ; le message reçu part de la piscine.
    expect(xml).toMatch(/<bpmn:messageFlow id="Element_[\w.-]+_Message" sourceRef="Element_[\w.-]+" targetRef="Partenaire_proc-\d+_1" \/>/);
    expect(xml).toMatch(/<bpmn:messageFlow id="Element_[\w.-]+_Message" sourceRef="Partenaire_proc-\d+_1" targetRef="Element_[\w.-]+" \/>/);
    // Tous les participants avant le premier flux, comme le veut le schéma XML.
    expect(xml.lastIndexOf('<bpmn:participant ')).toBeLessThan(xml.indexOf('<bpmn:messageFlow '));
    expect(xml).toMatch(/<bpmndi:BPMNShape id="Partenaire_proc-\d+_1_di" bpmnElement="Partenaire_proc-\d+_1" isHorizontal="true">/);
    expect(xml.match(/<bpmndi:BPMNEdge id="Element_[\w.-]+_Message_di"/g)).toHaveLength(4);
    // Sans partenaire, le fichier n'en dit rien.
    const seul = processusAvec(compteur(), [creerEnvoi(compteur(), 'A', 'Devis')]);
    expect(exporterEnBpmn({ processus: { [seul.id]: seul } }, seul.id)).not.toMatch(/messageFlow|Partenaire/);
  });
});
