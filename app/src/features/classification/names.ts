import { pathOf } from '@/features/offline/categoryTree';

/**
 * The line breaks: LF, VT, FF, CR, NEL, LS, PS, from their code points (an escaped LS can be
 * turned into a raw one by tools, and a raw one ends a regular expression literal).
 */
const LINE_BREAKS = new RegExp(
  `[${String.fromCodePoint(0x0a, 0x0b, 0x0c, 0x0d, 0x85, 0x2028, 0x2029)}]+`,
  'g',
);

/** A name the AI wrote over several lines, shown on one: each run of line breaks is a space. */
export function oneLine(name: string): string {
  return name.replace(LINE_BREAKS, ' ');
}

/** A length in characters as the contract counts them: code points, not UTF-16 units. */
export function lengthOf(text: string): number {
  return [...text].length;
}

/** The path of the categories above one: « Tech › Dev »; null for a root. */
export function pathAbove(parents: readonly { name: string }[]): string | null {
  const parent = parents.at(-1);
  return parent === undefined ? null : oneLine(pathOf(parent, parents.slice(0, -1)));
}

/**
 * Where a category is, read by VoiceOver after its name in every list of categories: « dans Tech ›
 * Dev »; null for a root.
 */
export function placeLabel(parents: readonly { name: string }[]): string | null {
  const path = pathAbove(parents);
  return path === null ? null : `dans ${path}`;
}
