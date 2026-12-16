/** A category or tag id of a route, null unless a positive integer. */
export function idOf(param: string | string[] | undefined): number | null {
  if (typeof param !== 'string' || !/^[1-9][0-9]{0,15}$/.test(param)) {
    return null;
  }
  const id = Number(param);
  return Number.isSafeInteger(id) ? id : null;
}

/** The category ids of a route (`1,9`), those that are none left out. */
export function idsOf(param: string | string[] | undefined): number[] {
  return typeof param === 'string' ? param.split(',').flatMap((part) => idOf(part) ?? []) : [];
}

const TYPE_KEY = /^[a-z][a-z0-9_]{1,30}$/;

/** The source of a merge sheet: a category or tag id, or a type key (contract's pattern). */
export function mergeRouteOf(
  kind: string | string[] | undefined,
  id: string | string[] | undefined,
): { kind: 'category' | 'type' | 'tag'; id: string } | null {
  if (kind === 'category' || kind === 'tag') {
    const parsed = idOf(id);
    return parsed === null ? null : { kind, id: String(parsed) };
  }
  if (kind === 'type' && typeof id === 'string' && TYPE_KEY.test(id)) {
    return { kind, id };
  }
  return null;
}
