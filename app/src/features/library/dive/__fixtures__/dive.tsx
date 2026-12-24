// « Plonger » on the app's real routes, on an iPhone 393 points wide, and what iOS tells its list: jest
// lays nothing out. Imported by tests only.
import { act, fireEvent, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import {
  inTop,
  renderApp,
  screenText,
  scrollCommands,
  setHeaderHeight,
  settle,
  styleOf,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { crossing } from '@/ui/motion/line';

import { DIVE_LINE } from '../DiveLine';

export const WINDOW = { width: 393, height: 852 };
/** The native bar, the status bar included. */
export const BAR = 98;
/** Dates are written without an offset: in the time of the phone, as the stops are cut. */
export const WEDNESDAY = '2026-12-16T10:00:00';

const jestWindow = Dimensions.get('window');

/** An iPhone of this width, at this text size; without them, the window of jest again. */
export const setWindow = (size?: { width: number; fontScale: number }) =>
  act(async () =>
    Dimensions.set({
      window: size === undefined ? jestWindow : { ...jestWindow, ...WINDOW, ...size },
    }),
  );

export const captured = (date: string, overrides: Partial<Item> = {}): Item =>
  anItem({ created_at: new Date(date).toISOString(), ...overrides });

/** `count` items an hour apart, the newest at `date`, titled « Élément 1 » (the newest) and on. */
export const several = (count: number, date: string, overrides: Partial<Item> = {}): Item[] =>
  Array.from({ length: count }, (_, n) =>
    captured(new Date(Date.parse(date) - n * 3_600_000).toISOString(), {
      title: `Élément ${n + 1}`,
      ...overrides,
    }),
  );

type Host = ReturnType<ReturnType<typeof within>['getByTestId']>;

/** Opens `/dive`, its bar and its list laid out as iOS does. */
export async function showDive(
  { now = WEDNESDAY, ...options }: AppOptions,
  { width = WINDOW.width, fontScale = 1 } = {},
): Promise<App> {
  await setWindow({ width, fontScale });
  const app = await renderApp({ initialUrl: '/dive', now, ...options });
  await setHeaderHeight(BAR);
  if (inTop('library').queryByTestId('dive-list') !== null) {
    await layOutDive();
  }
  scrollCommands();
  return app;
}

const layoutOf = (y: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y, width: WINDOW.width, height } },
});

/** iOS laying out the list of « Plonger », just drawn. */
export async function layOutDive(): Promise<void> {
  const list = diveList();
  await act(async () => {
    list.props.onLayout(layoutOf(0, WINDOW.height));
    list.props.onContentSizeChange(WINDOW.width, 100_000);
  });
  await settle(100);
}

export const diveList = () => inTop('library').getByTestId('dive-list');

/** Scrolls « Plonger » to `y`, as iOS tells it. */
export async function scrollDive(y: number): Promise<void> {
  await fireEvent.scroll(diveList(), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: WINDOW.width, height: 100_000 },
      layoutMeasurement: WINDOW,
    },
  });
  await settle(100);
}

export type DrawnStop = { heading: string; cards: string[]; more: string | null };

const labelOf = (host: Host) => String(host.props.accessibilityLabel);

export const drawnStopHosts = () => within(diveList()).queryAllByTestId('dive-stop');

type Box = { left: number; top: number; width: number; height: number };

/**
 * Where the line drawn under the stops passes, `y` points from the top of the first one: read on its
 * pieces, each at its place, whose drawings `app/art/dive.test.js` compares with `crossing`. Null where
 * nothing is drawn.
 */
export function lineDrawnAt(y: number): number | null {
  const line = inTop('library').getByTestId('dive-line', { includeHiddenElements: true });
  for (const piece of within(line).queryAllByTestId(/^dive-line-/, {
    includeHiddenElements: true,
  })) {
    const { left, top, width, height, transform } = styleOf(piece) as Box & {
      transform?: object[];
    };
    if (piece.props.testID === 'dive-line-straight') {
      if (y >= top && y <= top + height) {
        return left + width / 2;
      }
      continue;
    }
    const ends = piece.props.testID === 'dive-line-end';
    const drawing = ends ? DIVE_LINE.end : DIVE_LINE.crossing;
    const down = (height * drawing.down) / drawing.height;
    if (y >= top && y <= top + down) {
      const share = crossing((y - top) / down);
      // The end comes from the right; the crossing goes there, or to the left in a mirror.
      const across = drawing.margin + (ends ? 1 - share : share) * drawing.across;
      const seen = transform === undefined ? across : drawing.width - across;
      return left + (seen * width) / drawing.width;
    }
  }
  return null;
}

/** The stops drawn, in order, as VoiceOver reads them. */
export function drawnStops(): DrawnStop[] {
  return drawnStopHosts().map((stop) => {
    const buttons = within(stop).queryAllByRole('button').map(labelOf);
    return {
      heading: labelOf(within(stop).getByRole('header')),
      cards: buttons.filter((label) => !label.startsWith('Tout voir')),
      more: buttons.find((label) => label.startsWith('Tout voir')) ?? null,
    };
  });
}

/** The stop drawn whose heading starts with `title`. */
export function stopNamed(title: string): ReturnType<typeof within> {
  const stop = drawnStopHosts().find((host) =>
    labelOf(within(host).getByRole('header')).startsWith(title),
  );
  if (stop === undefined) {
    throw new Error(`The stop « ${title} » is not drawn`);
  }
  return within(stop);
}

export const cardNamed = (title: string) =>
  within(diveList()).getByRole('button', { name: new RegExp(`^${title}, `) });

/** What is written on a card, one text after the other. */
export const writtenOn = (card: Host) => screenText(card).split('\n').join('');

/**
 * iOS laying out rows whose height nobody knew, where nothing is measured in advance: each drawn row
 * under the one before, the spaces the list keeps between them included, then the list told of it, as
 * often as something moves; and what the list then asks to scroll to, held within its content. Gives
 * where the list is at last, and where the title of each stop drawn is in the window.
 */
export async function layOutFreely(
  heightOf: (heading: string) => number,
): Promise<{ y: number; titles: Record<string, number> }> {
  let y = 0;
  let seen = '';
  for (let round = 0; round < 100; round += 1) {
    const list = diveList();
    const [content] = list.children as Host[];
    let at = BAR;
    const cells: [Host, number, number][] = [];
    const titles: Record<string, number> = {};
    for (const child of (content?.children ?? []) as Host[]) {
      const [stop] = within(child).queryAllByTestId('dive-stop');
      const heading =
        stop === undefined ? null : labelOf(within(stop).getByRole('header')).split(',')[0]!;
      // The bottom is at least that high; what is left are the spaces, each with its height.
      const [bottom] = within(child).queryAllByTestId('dive-bottom');
      const height =
        heading !== null
          ? heightOf(heading)
          : Number(bottom === undefined ? styleOf(child).height : styleOf(bottom).minHeight);
      if (heading !== null) {
        titles[heading] = at;
      }
      cells.push([child, at, height]);
      at += height;
    }
    // The content first, its rows after it: the order in which iOS tells them.
    await act(async () => {
      list.props.onContentSizeChange(WINDOW.width, at);
      for (const [cell, top, height] of cells) {
        cell.props.onLayout?.(layoutOf(top, height));
      }
    });
    await settle(100);
    for (const command of scrollCommands() as { y: number }[]) {
      y = Math.min(Math.max(command.y, 0), at - WINDOW.height);
    }
    await fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: WINDOW.width, height: at },
        layoutMeasurement: WINDOW,
      },
    });
    await settle(100);
    const now = JSON.stringify([y, at, titles]);
    if (now === seen) {
      return {
        y,
        titles: Object.fromEntries(Object.entries(titles).map(([name, top]) => [name, top - y])),
      };
    }
    seen = now;
  }
  throw new Error('The list never comes to rest');
}
