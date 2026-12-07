/**
 * The URL that opens Apple Plans on the search of a place (design D6): its `maps_query`,
 * percent-encoded. Pure.
 */
export function mapsUrl(query: string): string {
  return `https://maps.apple.com/?q=${encodeURIComponent(query)}`;
}
