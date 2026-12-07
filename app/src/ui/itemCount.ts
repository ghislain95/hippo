/** « 0 élément », « 1 élément », « 3 éléments »: singular below two, as French counts. */
export function itemCount(count: number): string {
  return `${count} ${count < 2 ? 'élément' : 'éléments'}`;
}
