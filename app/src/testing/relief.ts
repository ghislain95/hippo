// What casts a shadow, and at which level (ink-relief): read by its ink, which no light changes.
// Imported by tests only.
import type { screen } from '@testing-library/react-native';
import { StyleSheet, type BoxShadowValue } from 'react-native';

import { SHADOW_LEVELS, themeFor, type ShadowLevel } from '@/ui/theme/theme';

type Host = ReturnType<typeof screen.getByRole>;

/** The shadows of a view, each a layer iOS draws apart. */
export const layersOf = (host: Host) =>
  ((StyleSheet.flatten(host.props.style) as { boxShadow?: BoxShadowValue[] } | undefined)
    ?.boxShadow ?? []) as BoxShadowValue[];

/** The level a view is raised at; null for a flat one. */
export function levelOf(host: Host, scheme: 'light' | 'dark' = 'light'): ShadowLevel | null {
  const [shadow] = layersOf(host);
  const { shadows } = themeFor(scheme);
  return shadow === undefined
    ? null
    : SHADOW_LEVELS.find((level) => shadows[level].color === shadow.color)!;
}

/** The part of a normal curve before `x` deviations (Abramowitz and Stegun 7.1.27, to 0.0005). */
export function normal(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const tail =
    0.5 / (1 + 0.278393 * z + 0.230389 * z ** 2 + 0.000972 * z ** 3 + 0.078108 * z ** 4) ** 4;
  return x < 0 ? tail : 1 - tail;
}

/** Every view that casts a shadow, a view or what it holds. */
export const raisedIn = (root: Host): Host[] =>
  [root, ...root.queryAll(() => true)].filter((host) => layersOf(host).length > 0);

/** The gap between what is in a view, a page that scrolls included. */
function gapIn(host: Host): number {
  const { gap } = (StyleSheet.flatten([
    host.props.style,
    // The content of a `ScrollView` is styled by the view around it.
    host.parent?.props.contentContainerStyle,
  ]) ?? {}) as { gap?: number };
  return gap ?? 0;
}

/**
 * The last raised surface above a text, and how far under it the text is at least: the gap of the
 * column that holds both. jest lays nothing out: what else is between the two only takes it further.
 */
export function surfaceAbove(text: Host): { surface: Host; gap: number } {
  let child = text;
  for (let around = text.parent; around !== null; child = around, around = around.parent) {
    const before = around.children.slice(0, around.children.indexOf(child));
    const raised = before.flatMap((host) => (typeof host === 'string' ? [] : raisedIn(host)));
    if (raised.length > 0) {
      return { surface: raised.at(-1)!, gap: gapIn(around) };
    }
  }
  throw new Error('Nothing is raised above this text');
}
