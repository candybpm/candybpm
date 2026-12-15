/**
 * « On envoie un message » : une étape qui prévient quelqu'un hors du processus, sans attendre de réponse,
 * et une fin qui envoie un message en s'arrêtant. Récit, fichier, graphe, schéma, lecture, pas à pas, coach,
 * procédure et BPMN. Sur le schéma, ce sont les événements de message émis, à l'enveloppe pleine.
 */
import { describe, expect, it } from 'vitest';
import {
  creerActivite,
  creerEnvoi,
  definirNatureDuResultat,
  lireFichier,
  ouvrirFichier,
  reformulerEtape,
  versFichier,
  type Envoi,
  type Processus,
} from '@atelier/domaine';
import {
  coacher,
  commencer,
  exporterEnBpmn,
  exporterEnProcedure,
  franchir,
  intitulerLePas,
  jouerLesJetons,
  legende,
  lire,
  projeterEnGrapheDeFlux,
  raconterLePas,
  situer,
} from '@atelier/projections';
import { compteur, processusAvec } from './appui/recits';

const plat = (texte: string | null): string => (texte ?? '').replace(/[  ]/g, ' ');

/** On établit la facture, on l'envoie au client, et l'on prévient la comptabilité en finissant. */
const exemple = (): { p: Processus; envoi: Envoi } => {
  const gen = compteur();
  const envoi = creerEnvoi(gen, 'Commercial', 'Facture envoyée au client');
  const p = processusAvec(gen, [creerActivite(gen, 'Commercial', 'Établir la facture'), envoi], { nom: 'Facturer un client' });
  return { p: definirNatureDuResultat({ ...p, resultat: 'Comptabilité prévenue' }, 'message'), envoi };
};

describe('« On envoie un message », et une fin qui en envoie un', () => {
  it('se crée, se reformule, et la fin par message se retire sans laisser de trace', () => {
    const { p, envoi } = exemple();
    expect(envoi).toMatchObject({ type: 'envoi', acteur: 'Commercial', libelle: 'Facture envoyée au client' });
    const dit = reformulerEtape(p, envoi.id, { libelle: 'Relevé envoyé', acteur: 'Comptable', nature: 'message' });
    expect(dit.ok && dit.valeur.etapes[1]).toEqual({ ...envoi, libelle: 'Relevé envoyé', acteur: 'Comptable' });
    expect(p.natureDuResultat).toBe('message');
    expect('natureDuResultat' in definirNatureDuResultat(p, null)).toBe(false);
  });

  it('se relit depuis un fichier, se copie avec un identifiant neuf, et refuse une fin de nature inconnue', () => {
    const { p, envoi } = exemple();
    const fichier = JSON.parse(JSON.stringify(versFichier({ processus: { [p.id]: p } }, p.id)));
    const relu = lireFichier(fichier);
    expect(relu.ok && relu.fichier.processus.etapes[1]).toEqual(envoi);
    expect(relu.ok && relu.fichier.processus.natureDuResultat).toBe('message');
    const g = compteur();
    const copie = relu.ok ? ouvrirFichier({ processus: {} }, relu.fichier, 'copie', (x: string) => `neuf-${g(x)}`) : null;
    const copiee = copie?.ok ? Object.values(copie.valeur.atelier.processus)[0]!.etapes[1] : null;
    expect(copiee).toMatchObject({ type: 'envoi', libelle: 'Facture envoyée au client' });
    expect(copiee?.id).toMatch(/^neuf-env/);
    fichier.processus.natureDuResultat = 'pigeon';
    expect(lireFichier(fichier).ok).toBe(false);
    fichier.processus.natureDuResultat = 'message';
    delete fichier.processus.etapes[1].libelle;
    expect(lireFichier(fichier).ok).toBe(false);
  });

  it('devient une enveloppe pleine en cours de route, et une fin à enveloppe pleine', () => {
    const { p, envoi } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    expect(g.noeuds.find((n) => n.id === envoi.id)).toMatchObject({ genre: 'envoi-message', libelle: 'Facture envoyée au client', acteur: 'Commercial' });
    expect(g.noeuds.find((n) => n.id === 'fin')?.genre).toBe('fin-message');
    expect(projeterEnGrapheDeFlux(definirNatureDuResultat(p, null)).noeuds.find((n) => n.id === 'fin')?.genre).toBe('fin');
    expect(jouerLesJetons(g).sain).toBe(true);
    expect(legende(g).map((e) => e.cle)).toEqual(['debut', 'activite', 'envoi-message', 'fin-message']);
  });

  it('se lit avec les mots du récit, enveloppe pleine contre enveloppe vide', () => {
    const { p, envoi } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    const noeud = g.noeuds.find((n) => n.id === envoi.id)!;
    expect(lire(noeud, g).symbole).toBe('Événement intermédiaire de message émis');
    expect(plat(lire(noeud, g).ici)).toBe('Commercial envoie ce message : « Facture envoyée au client ». On n’attend pas de réponse : le processus continue aussitôt.');
    expect(lire(noeud, g, null, 'en').symbole).toBe('Intermediate message throw event');
    const fin = g.noeuds.find((n) => n.id === 'fin')!;
    expect(lire(fin, g).symbole).toBe('Événement de fin message');
    expect(plat(lire(fin, g).ici)).toMatch(/« Comptabilité prévenue »\. En s’arrêtant, il envoie un message\.$/);
    expect(lire(fin, g, null, 'en').ici).toMatch(/As it stops, it sends a message\.$/);
  });

  it('se joue pas à pas : l’envoi laisse passer le jeton aussitôt, la fin l’envoie en le consommant', () => {
    const { p, envoi } = exemple();
    const g = projeterEnGrapheDeFlux(p);
    let m = commencer(g);
    m = franchir(m, situer(g, m).pas[0]!); // Établir la facture
    const envoyer = situer(g, m).pas[0]!;
    expect(envoyer.noeudId).toBe(envoi.id);
    expect(plat(intitulerLePas(g, envoyer))).toBe('Commercial envoie : « Facture envoyée au client »');
    expect(intitulerLePas(g, envoyer, 'en')).toBe('Commercial sends: “Facture envoyée au client”');
    m = franchir(m, envoyer);
    expect(plat(raconterLePas(g, envoyer, m))).toMatch(/L’enveloppe pleine laisse passer le jeton aussitôt/);
    expect(raconterLePas(g, envoyer, m, 'en')).toMatch(/The filled envelope lets the token through at once/);
    const finir = situer(g, m).pas[0]!;
    expect(plat(intitulerLePas(g, finir))).toBe('Arriver au bout et envoyer le message : « Comptabilité prévenue »');
    expect(intitulerLePas(g, finir, 'en')).toBe('Reach the end and send the message: “Comptabilité prévenue”');
    const apres = franchir(m, finir);
    expect(plat(raconterLePas(g, finir, apres))).toMatch(/cette fin envoie un message en consommant le jeton/);
    expect(raconterLePas(g, finir, apres, 'en')).toMatch(/this end sends a message as it consumes the token/);
    expect(situer(g, apres).termine).toBe(true);
  });

  it('demande au coach quel message part', () => {
    const gen = compteur();
    const p = processusAvec(gen, [creerEnvoi(gen, 'A')]);
    expect(coacher(p, projeterEnGrapheDeFlux(p)).map((c) => plat(c.titre))).toContain('Quel message envoie-t-on ?');
    expect(coacher(p, projeterEnGrapheDeFlux(p), 'en').map((c) => c.titre)).toContain('What message is sent?');
    const { p: bon } = exemple();
    expect(coacher(bon, projeterEnGrapheDeFlux(bon)).some((c) => c.regle === 'envoi-sans-objet')).toBe(false);
  });

  it('sort en intermediateThrowEvent et endEvent à messageEventDefinition, et se lit en procédure', () => {
    const { p } = exemple();
    const atelier = { processus: { [p.id]: p } };
    const xml = exporterEnBpmn(atelier, p.id)!;
    expect(xml).toMatch(/<bpmn:intermediateThrowEvent id="[^"]+" name="Facture envoyée au client">[\s\S]*?<bpmn:messageEventDefinition/);
    expect(xml).toMatch(/<bpmn:endEvent id="[^"]+" name="Comptabilité prévenue">[\s\S]*?<bpmn:messageEventDefinition/);
    const procedure = plat(exporterEnProcedure(atelier, p.id));
    expect(procedure).toContain('2. **Commercial** envoie un message, sans attendre de réponse : Facture envoyée au client.');
    expect(procedure).toContain('- **C’est réussi quand** : Comptabilité prévenue (et l’on envoie un message en s’arrêtant)');
    expect(exporterEnProcedure(atelier, p.id, 'en')).toContain('**Commercial** sends a message, with no answer awaited: Facture envoyée au client.');
  });
});
