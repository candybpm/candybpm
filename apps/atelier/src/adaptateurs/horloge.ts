/** Le jour qu'il est, AAAA-MM-JJ, à l'heure locale : c'est ici, hors du domaine, que l'horloge entre (règle 4). */
export const aujourdhuiDuNavigateur = (): string => {
  const d = new Date();
  const deux = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
};

/** L'instant qu'il est, AAAA-MM-JJTHH:MM, à l'heure locale : pour signer un enregistrement. */
export const maintenantDuNavigateur = (): string => {
  const d = new Date();
  return `${aujourdhuiDuNavigateur()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
