import type { Href } from 'expo-router';

import { useReducedMotion } from './useReducedMotion';

export type Opening = {
  /** An object: a parameter is added to its own (`useZoom`). */
  href: Extract<Href, object>;
  /** Runs just before the screen opens, whichever way it does. */
  ready?: () => void;
};

/**
 * How a card opens its screen (cards-that-open design D2): by growing from its place, the native zoom
 * of iOS, or by an ordinary push with reduced motion. For what draws the link, `ZoomLink` and
 * `ContextMenu`. The screen that grows is told so (`opened: 'zoom'`): pulled down, it closes. `grows`
 * always false makes every opening a push again.
 */
export function useZoom({ href, ready }: Opening) {
  const grows = !useReducedMotion();
  return {
    grows,
    href: grows ? ({ ...href, params: { ...href.params, opened: 'zoom' } } as Href) : href,
    onPress: () => ready?.(),
  };
}
