/**
 * What makes two names one ingredient (RG-109, shopping-list design D4): the case and the plural do
 * not count, the accents do (« pâte », « pâté »), and « pâtes » are no plural.
 */
export function nameKey(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/’/g, "'")
    .replace(/\p{L}+/gu, (word) => (word === 'pâtes' ? word : word.replace(/^(.+)[sx]$/, '$1')))
    .replace(/\s+/g, ' ')
    .trim();
}

/** As a row starts: « Œufs ». */
export function capitalised(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
