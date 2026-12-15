/** Le téléchargement d'un fichier par le navigateur : c'est ici, hors du cœur, que l'export devient un fichier. */
export const telechargerDansLeNavigateur = (nomDeFichier: string, contenu: string, type: string): void => {
  const url = URL.createObjectURL(new Blob([contenu], { type: `${type};charset=utf-8` }));
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomDeFichier;
  document.body.append(lien);
  lien.click();
  lien.remove();
  // Le navigateur a pris le fichier ; l'adresse temporaire peut être rendue.
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
