/** « 0 résultat », « 1 résultat », « 2 résultats »: what a search or a filter found (RG-96). */
export function resultCount(count: number): string {
  return `${count} ${count < 2 ? 'résultat' : 'résultats'}`;
}
