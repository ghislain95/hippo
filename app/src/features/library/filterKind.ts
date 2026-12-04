/** The filters chosen in a sheet. */
export type FilterKind = 'category' | 'type' | 'tags';

/** The kind of a sheet's route, null for anything else. */
export function filterKindOf(param: unknown): FilterKind | null {
  return param === 'category' || param === 'type' || param === 'tags' ? param : null;
}
