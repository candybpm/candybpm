/** Une valeur JSON dont les clés sont rangées : deux contenus égaux donnent le même texte. */
export const ranger = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(ranger);
  if (typeof v !== 'object' || v === null) return v;
  const objet = v as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(objet)
      .filter((k) => objet[k] !== undefined)
      .sort()
      .map((k) => [k, ranger(objet[k])]),
  );
};
