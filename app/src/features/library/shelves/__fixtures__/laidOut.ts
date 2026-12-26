// The shelves laid out as iOS would, for what follows their scroll: jest lays nothing out. In a file that
// runs the real engine of Reanimated, after the import of what moves. Imported by tests only.
import { act, fireEvent } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { inTab, setHeaderHeight, settle, within } from '@/testing/renderApp';

const hidden = { includeHiddenElements: true };
const jestWindow = Dimensions.get('window');

/** The window of an iPhone, at the standard text size unless told otherwise. */
export const WINDOW = { width: 402, height: 874 };
/** The native bar, its large title and its search unfolded. */
export const HEADER = 200;

/** The gap between two blocks, between two lines, and the heights of each block. */
const [GAP, LINE_GAP] = [16, 12];
const HEIGHTS: Record<string, number> = {
  'shelves-top': 230,
  'shelf-part': 100,
  'tiles-heading': 40,
  'tile-line': 132,
  'tile-panel': 180,
  shore: 420,
};
const BLOCKS = /^(shelves-top|shelf-part|tiles-heading|tile-line|tile-panel|shore)$/;
const COLUMN = /^(shelves-top|shelf-part|tiles-section|shore)$/;

type Host = ReturnType<ReturnType<typeof inTab>['getByTestId']>;
type Laid = { block: Host; top: number; height: number };

const shelves = () => within(inTab('library').getAllByTestId('library-list', hidden)[0]!);

/** Before the drawing. */
export async function setWindow(fontScale = 1): Promise<void> {
  await act(async () => Dimensions.set({ window: { ...jestWindow, ...WINDOW, fontScale } }));
}

/** After the test. */
export async function resetWindow(): Promise<void> {
  await act(async () => Dimensions.set({ window: jestWindow }));
}

const layOut = (host: Host, y: number, height: number) =>
  fireEvent(host, 'layout', { nativeEvent: { layout: { x: 0, y, width: 370, height } } });

const heightOf = (host: Host) => HEIGHTS[String(host.props.testID)]!;

/** Lays `hosts` out one under the other from `y`; gives where the last one ends. */
async function stack(hosts: Host[], y: number, gap: number): Promise<number> {
  let next = y;
  for (const host of hosts) {
    await layOut(host, next, heightOf(host));
    next += heightOf(host) + gap;
  }
  return next - gap;
}

/** Lays out all the shelves drawn now, under their bar; gives where each block is from its top. */
export async function layOutShelves(): Promise<Laid[]> {
  await setHeaderHeight(HEADER);
  const laid: Laid[] = [];
  let y = 0;
  for (const block of shelves().getAllByTestId(COLUMN, hidden)) {
    if (block.props.testID !== 'tiles-section') {
      await layOut(block, y, heightOf(block));
      laid.push({ block, top: y, height: heightOf(block) });
      y += heightOf(block) + GAP;
      continue;
    }
    const heading = within(block).getByTestId('tiles-heading', hidden);
    const lines = within(block).getByTestId('tile-lines', hidden);
    const inside = within(lines).getAllByTestId(/^tile-(line|panel)$/, hidden);
    const from = heightOf(heading) + 8;
    await layOut(block, y, 1);
    await layOut(heading, 0, heightOf(heading));
    await layOut(lines, from, 1);
    const height = await stack(inside, 0, LINE_GAP);
    laid.push({ block: heading, top: y, height: heightOf(heading) });
    let line = y + from;
    for (const host of inside) {
      laid.push({ block: host, top: line, height: heightOf(host) });
      line += heightOf(host) + LINE_GAP;
    }
    y += from + height + GAP;
  }
  await settle(50);
  return laid;
}

/** The blocks of the shelves, from the first to the last. */
export const blocks = () => shelves().getAllByTestId(BLOCKS, hidden);

/** How far a view is below its place. */
export function lowerBy(host: Host): number {
  const { transform = [] } = drawnStyle(host);
  const { translateY = 0 } = Object.assign({}, ...transform) as Record<string, number>;
  // Reanimated ends a way up at -0.
  return translateY + 0;
}

/** Before the drawing: gives what scrolls the shelves to `distance` from their top, `ms` after the last. */
export function followShelves(): (distance: number, ms?: number) => Promise<void> {
  const scroll = followNativeScroll();
  // One more passes for the frame that draws it.
  return (distance, ms = 16) => scroll(distance - HEADER, ms - 1);
}
