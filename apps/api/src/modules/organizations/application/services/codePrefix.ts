/** Words that say what the business is rather than who it is. */
const FILLER = new Set(['and', 'the', 'of', 'pvt', 'ltd', 'private', 'limited', 'llp', 'co', 'company', 'travel', 'travels', 'tour', 'tours', 'trip', 'trips', 'holiday', 'holidays', 'agency']);

/**
 * The letters at the front of an agency's numbers (IT-00001 becomes HE-IT-00001 for
 * "Himalayan Escapes Pvt Ltd"): the initials of the name's main words, or the first three
 * letters when there is only one. Always 2 to 4 capital letters.
 */
export const makeCodePrefix = (name: string): string => {
  const words = name
    .normalize('NFKD')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const main = words.filter((w) => !FILLER.has(w));
  const pool = main.length ? main : words;
  const letters = pool.map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean);
  let prefix = letters.length >= 2 ? letters.map((w) => w[0]).join('').slice(0, 4) : (letters[0] ?? '').slice(0, 3);
  if (prefix.length < 2) prefix = (prefix + 'ag').slice(0, 2);
  return prefix.toUpperCase();
};
