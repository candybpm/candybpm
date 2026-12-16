/**
 * Chercher un geste avec ses mots, et la planche de tous les symboles : ce que le lexique reconnaît, ce qu'il tait, et
 * la garantie que rien de ce que l'atelier sait dessiner n'est oublié.
 */
import { describe, expect, it } from 'vitest';
import { creerParGeste, GESTES, motDe, MOTS_DU_GESTE, instantOuTravail } from '@atelier/domaine';
import { chercherUnGeste, ORDRE_DE_LECTURE, planche, PROPOSITIONS, type Langue, type Proposition } from '@atelier/projections';
import { compteur } from './appui/recits';

const dire = (p: Proposition | undefined): string => (!p ? '(rien)' : p.sorte === 'etape' ? p.mot : p.sorte === 'sous-l-etape' ? `sous:${p.quoi}` : `ailleurs:${p.ou}`);
const premiere = (texte: string, langue: Langue = 'fr'): string => dire(chercherUnGeste(texte, langue)[0]);

describe('Chercher un geste avec ses mots', () => {
  it.each([
    // Les phrases de la recette du propriétaire.
    ['On prépare le poste et le badge en même temps', 'tous'],
    ['On attend la réponse du client, ou 8 jours', 'premier'],
    ['Le comptable valide la facture ; si ça traîne, on relance au bout de 3 jours', 'sous:relance'],
    // Une par proposition, ou presque.
    ['Remplir le formulaire à la main', 'main'],
    ['Saisir la commande dans le logiciel', 'ecran'],
    ['Remplir la demande', 'personne'],
    ['Le calcul est fait automatiquement par le logiciel', 'logiciel'],
    ['on attend la fin du mois', 'echeance'],
    ['attendre la réponse du fournisseur', 'message'],
    ['prévenir le client', 'envoi'],
    ['faire remonter un problème au responsable', 'escalade'],
    ['on accepte ou on refuse la demande', 'un-seul'],
    ['selon le cas', 'plusieurs'],
    ['on corrige et on recommence', 'reprise'],
    ['regrouper ces étapes', 'sur-place'],
    ['réutiliser un autre processus', 'ailleurs'],
    ['ÇA PREND TROP LONGTEMPS', 'sous:temps'],
    ['si ça échoue', 'sous:echec'],
    ['le client annule sa commande', 'sous:message'],
    ['pour chaque établissement', 'sous:liste'],
    ['joindre un document', 'sous:lu'],
    ['imprimer le compte rendu', 'sous:produit'],
    ['ajouter une précision', 'sous:note'],
    ['tous les lundis', 'ailleurs:calendrier'],
    ['le processus démarre quand', 'ailleurs:debut'],
    ['le processus se termine', 'ailleurs:fin'],
    ['dans les autres cas', 'ailleurs:sinon'],
  ])('« %s » → %s', (texte, attendu) => expect(premiere(texte)).toBe(attendu));

  it.each([
    ['at the same time', 'tous'],
    ['wait for the answer, 8 days at most', 'premier'],
    ['send a reminder: we remind them after 3 days', 'sous:relance'],
    ['for each branch', 'sous:liste'],
    ['we correct it and start again', 'reprise'],
    ['let them know', 'envoi'],
    ['the customer cancels the order', 'sous:message'],
    ['every Monday', 'ailleurs:calendrier'],
  ])('en anglais, « %s » → %s', (texte, attendu) => expect(premiere(texte, 'en')).toBe(attendu));

  it('ne suppose rien de mots qu’il ne connaît pas, ni d’un champ vide', () => {
    for (const texte of ['', '   ', '?!', 'xylophone', 'girafe bleue']) expect(chercherUnGeste(texte)).toEqual([]);
  });

  it('se moque des accents, des majuscules et de la ponctuation', () => {
    expect(chercherUnGeste('Ça traîne… ?')).toEqual(chercherUnGeste('ca traine'));
    expect(chercherUnGeste('EN MÊME TEMPS')).toEqual(chercherUnGeste('en meme temps'));
  });

  it('connaît tous les mots de tous les gestes : un symbole nouveau doit pouvoir se chercher', () => {
    const connus = PROPOSITIONS.flatMap((p) => (p.sorte === 'etape' ? [`${p.geste}:${p.mot}`] : []));
    expect([...connus].sort()).toEqual(GESTES.flatMap((g) => [...new Set(MOTS_DU_GESTE[g].flatMap((m) => [m, ...instantOuTravail(m)]))].map((m) => `${g}:${m}`)).sort());
  });
});

describe('Poser une étape avec son mot', () => {
  it('donne l’étape que dit ce mot, hors et dans un sous-processus', () => {
    for (const geste of GESTES)
      for (const mot of MOTS_DU_GESTE[geste]) {
        expect(motDe(creerParGeste(geste, compteur(), 'A', false, mot))).toBe(mot);
        // On n'ouvre pas un sous-processus dans un autre : le geste y pose un appel.
        expect(motDe(creerParGeste(geste, compteur(), 'A', true, mot))).toBe(mot === 'sur-place' ? 'ailleurs' : mot);
      }
  });
});

describe('La planche', () => {
  it.each(['fr', 'en'] as const)('range chaque symbole que l’atelier sait dessiner, une fois, avec sa règle (%s)', (langue) => {
    const symboles = planche(langue).flatMap((r) => r.symboles);
    expect(symboles.map((s) => s.cle).sort()).toEqual([...ORDRE_DE_LECTURE].sort());
    for (const s of symboles) for (const texte of [s.symbole, s.forme, s.regle]) expect(texte.trim(), s.cle).not.toBe('');
  });
});
