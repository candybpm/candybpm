/** FNV-1a sur 32 bits, en hexadécimal : assez pour voir qu'un texte a changé, pas pour le protéger. */
export const hacher = (texte: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};
