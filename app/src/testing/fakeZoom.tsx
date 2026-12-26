// The two bricks that open a screen by growing (`ui/ZoomLink`, `ui/ContextMenu` with `opens`) draw
// nothing in jest, their child included (cards-that-open design D9): their doubles draw the plain link
// that `useZoom` asks for, and note what each screen grew from. Imported by tests only.
import { Link, type Href } from 'expo-router';
import { screen, type RenderRouterResult } from 'expo-router/testing-library';
import { useEffect, useId, type ReactElement } from 'react';

import { useZoom, type Opening } from '@/ui/zoom';

/** The label of each card drawn that a screen can grow from, by its source. */
const sources = new Map<string, string>();
const grown: { path: string; source: string }[] = [];

export function resetZoom(): void {
  sources.clear();
  grown.length = 0;
}

/** The path of each screen that grew from a card since the app started, in order: a push adds none. */
export function grownScreens(): string[] {
  return grown.map(({ path }) => path);
}

/**
 * The label of the card that the last screen that grew would go back into, were it closed now; null once
 * that card has gone: iOS then closes the screen to the middle.
 */
export function closesInto(): string | null {
  const last = grown.at(-1);
  if (last === undefined) {
    throw new Error('No screen grew from a card yet');
  }
  return sources.get(last.source) ?? null;
}

type Card = ReactElement<{ accessibilityLabel?: string }>;

/** How expo-router tells a screen what it grew from (`expo-router/build/navigationParams`). */
const SOURCE = '__internal_expo_router_zoom_transition_source_id';

export function GrowingLink({ children, ...opening }: Opening & { children: Card }) {
  const { grows, href, onPress } = useZoom(opening);
  // As in expo-router, the source follows the component, not what it shows: without a key, the card of
  // the next item is still the source of the screen of the one before.
  const source = useId();
  const label = String(children.props.accessibilityLabel);
  useEffect(() => {
    if (!grows) {
      return;
    }
    sources.set(source, label);
    return () => void sources.delete(source);
  }, [grows, label, source]);
  const { pathname, params } = href;
  return (
    <Link
      href={grows ? ({ pathname, params: { ...params, [SOURCE]: source } } as Href) : href}
      asChild
      onPress={(event) => {
        // The event of a press in jest prevents nothing, unlike a real one.
        Object.assign(event, {
          preventDefault: () => Object.assign(event, { defaultPrevented: true }),
        });
        onPress(event);
        const path = pathOf(opening.href);
        // A touch that opens nothing by itself, or that finds the screen already open.
        if (event.defaultPrevented) {
          return;
        }
        if (grows && (screen as RenderRouterResult).getPathname() !== path) {
          grown.push({ path, source });
        }
      }}
    >
      {children}
    </Link>
  );
}

/** « /item/[id] » with its parameters in their place. */
function pathOf({ pathname, params }: Opening['href']): string {
  const values: Record<string, unknown> = { ...params };
  return pathname.replace(/\[(\w+)\]/g, (_, name: string) => String(values[name]));
}
