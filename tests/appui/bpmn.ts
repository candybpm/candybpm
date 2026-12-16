/** Appuis de test pour les fichiers BPMN exportés. */

/**
 * Le fichier, chaque identifiant remplacé par son rang d'apparition. Un récit relu reçoit des identifiants neufs, comme
 * tout récit nouveau : deux fichiers qui ne diffèrent que par là disent la même chose, dans le même ordre.
 */
export const sansIdentifiants = (xml: string): string => {
  const rangs = new Map([...new Set([...xml.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1] as string))].map((id, k) => [id, `n${k + 1}`]));
  return xml.replace(/"([^"]+)"|>([^<>\s]+)</g, (tout, attribut?: string, texte?: string) => {
    const rang = rangs.get((attribut ?? texte) as string);
    return rang === undefined ? tout : tout.replace((attribut ?? texte) as string, rang);
  });
};
