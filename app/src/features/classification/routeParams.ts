import type { CardTab } from './card/cardState';
import { filingTexts } from './filingTexts';
import { FILING_KINDS, type FilingKind } from './sheet/FilingKinds';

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

/** A type key of a route, null unless it has the contract's form. */
export function typeKeyOf(param: string | string[] | undefined): string | null {
  return typeof param === 'string' && TYPE_KEY.test(param) ? param : null;
}

/** What « Ranger » opens on (`filingHref`): the categories, unless its route names another kind. */
export function filingKindOf(param: string | string[] | undefined): FilingKind {
  return FILING_KINDS.find((kind) => kind === param) ?? 'category';
}

/** What the sheet is titled: « Corriger » from a « Corriger » (`correctHref`), else « Ranger ». */
export function filingTitleOf(param: string | string[] | undefined): string {
  return param === 'correct' ? filingTexts.correctTitle : filingTexts.title;
}

/** The tab the card of a category opens on: the place for « Déplacer vers… », else its colour. */
export function cardTabOf(param: string | string[] | undefined): CardTab {
  return param === 'place' ? 'place' : 'look';
}

/** The source of a merge sheet: a category or tag id, or a type key (contract's pattern). */
export function mergeRouteOf(
  kind: string | string[] | undefined,
  id: string | string[] | undefined,
): { kind: 'category' | 'type' | 'tag'; id: string } | null {
  if (kind === 'category' || kind === 'tag') {
    const parsed = idOf(id);
    return parsed === null ? null : { kind, id: String(parsed) };
  }
  if (kind === 'type') {
    const key = typeKeyOf(id);
    return key === null ? null : { kind, id: key };
  }
  return null;
}
