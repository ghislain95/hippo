// The ink thread of Aujourd'hui as its tests read it, on the real engine of Reanimated. jest lays nothing
// out: the blocks are given heights here, and each is put right under the one before, as the column of the
// screen does. To import right after the fixtures of the scene, before the rest.
import {
  advance,
  drawn,
  END,
  hidden,
  layOut,
  layOutScene,
  phone,
  scrollTo,
  today,
} from '@/features/today/scene/__fixtures__/scene';

import { fireEvent, within } from 'expo-router/testing-library';
import { showEdition, stories } from '@/features/edition/__fixtures__/edition';
import { anItem, type Edition, type Item } from '@/features/offline/__fixtures__/builders';
import { drawnStyle } from '@/testing/motion';
import { styleOf } from '@/testing/renderApp';
import { SWIMMER } from '@/ui/art/ThreadMascot';
import { THREAD } from '@/ui/motion/thread';

export type Host = ReturnType<ReturnType<typeof today>['getByTestId']>;

export const GAP = 'thread-gap';
/** The blocks of the screen that the thread links, then those of its edition, in points. */
const HEIGHTS: Record<string, number> = {
  edition: 1_700,
  'today-resume': 330,
  'today-reading': 1_100,
  'today-forgotten': 190,
  'followed-section': 160,
  'edition-general': 640,
  'edition-tech': 400,
};
/** What the edition says before its first section, with its gap. */
const EDITION_TITLE = 114;
/** Under the scene, the line of the sync and its two gaps. */
export const FIRST = END + 50;

/** An item in progress, five to read, and one captured long ago. */
export const everyItem = (): Item[] => [
  anItem({ title: 'Spring Boot 4', read_status: 'in_progress', read_progress: 0.4 }),
  ...['12-14', '12-13', '12-12', '12-11', '12-10', '10-06'].map((day) =>
    anItem({ title: `Élément du ${day}`, created_at: `2026-${day}T09:00:00Z` }),
  ),
];

/** « Tu suis » and the two sections. */
export const wholeEdition: Partial<Edition> = {
  followed_quiet: 1,
  general: stories(2),
  tech: stories(1, 'Outil'),
};

/** Aujourd'hui with every block the thread links, laid out. */
export async function showWhole(options: Parameters<typeof showEdition>[1] = {}) {
  const app = await showEdition(wholeEdition, { content: { items: everyItem() }, ...options });
  await layOutScene();
  await layOutPage();
  return app;
}

const idOf = (host: Host) => String(host.props.testID);
/** The rooms and the blocks under a view, in order, but those that are in one of them. */
function childrenOf(testID: string): Host[] {
  const found = within(drawn(testID)).queryAllByTestId(
    new RegExp(`^(${[GAP, ...Object.keys(HEIGHTS)].join('|')})$`),
    hidden,
  );
  return found.filter((host) => {
    for (let around = host.parent; around !== null; around = around.parent) {
      if (idOf(around) === testID) {
        return true;
      }
      if (found.includes(around)) {
        return false;
      }
    }
    return false;
  });
}

const place = (host: Host, y: number, height: number) =>
  fireEvent(host, 'layout', { nativeEvent: { layout: { x: 0, y, width: phone.width, height } } });

/** Lays the children of a view out, one right under the other, and tells where each one is. */
async function layOutColumn(
  testID: string,
  from: number,
  heights: typeof HEIGHTS,
): Promise<{ id: string; y: number }[]> {
  const places = [];
  let y = from;
  for (const host of childrenOf(testID)) {
    const id = idOf(host);
    const height = id === GAP ? THREAD.height : heights[id]!;
    await place(host, y, height);
    places.push({ id, y });
    y += height;
  }
  return [...places, { id: 'end', y }];
}

/** Of the page laid out: where its rooms are, from top to bottom, and how far it can be scrolled. */
export const page = {
  rooms: [] as number[],
  end: 0,
  /** Where each block is, down the page, and how high. */
  blocks: {} as Record<string, { y: number; height: number }>,
};

/** What iOS lays out under the scene, the scene being laid out already, before any image is drawn. */
export async function placePage(from = FIRST, others: typeof HEIGHTS = {}): Promise<void> {
  const heights = { ...HEIGHTS, ...others };
  const inEdition =
    today().queryByTestId('edition-view', hidden) === null
      ? []
      : await layOutColumn('edition-view', EDITION_TITLE, heights);
  if (inEdition.length > 0) {
    await layOut('edition-view', 0, 1_440);
  }
  const column = await layOutColumn('today-screen', from, heights);
  const yOf = (id: string) => column.find((child) => child.id === id)?.y ?? 0;
  const content = yOf('end') + 16;
  await tellContent(content);
  page.end = Math.max(content - visible(), 0);
  page.blocks = Object.fromEntries(
    [...column, ...inEdition.map(({ id, y }) => ({ id, y: yOf('edition') + y }))].map(
      ({ id, y }) => [id, { y, height: heights[id] ?? 0 }],
    ),
  );
  page.rooms = [...column, ...inEdition.map(({ id, y }) => ({ id, y: yOf('edition') + y }))]
    .filter(({ id }) => id === GAP)
    .map(({ y }) => y)
    .toSorted((one, other) => one - other);
}
/** How high the content of the page is, as iOS tells it. */
export const tellContent = (height: number) =>
  fireEvent(drawn('today-screen'), 'contentSizeChange', phone.width, height);

export async function layOutPage(...given: Parameters<typeof placePage>): Promise<void> {
  await placePage(...given);
  await advance(50);
}

/** What shows of the page between its bars. */
export const visible = () => phone.height - phone.bar - phone.tabs;

export const roomHosts = () => today().queryAllByTestId(GAP, hidden);

/** The steps of a transform as one object. */
const stepsOf = (host: Host) =>
  Object.assign({}, ...(drawnStyle(host).transform ?? [])) as Partial<Record<string, number>>;

const mascotOf = (host: Host) => {
  const { translateX = NaN, translateY = NaN, ...others } = stepsOf(host);
  return { ...others, translateX, translateY, opacity: drawnStyle(host).opacity ?? 1 };
};

/** A room of the thread, as it is drawn now. */
export function roomOf(host: Host) {
  const inRoom = (testID: string) => within(host).queryByTestId(testID, hidden);
  const [frame, content, mascot] = ['thread-frame', 'thread-content', 'thread-mascot'].map(inRoom);
  const cut = frame ? stepsOf(frame).translateY! : 0;
  // The frame cuts the crossing, which stays where it is.
  expect(frame ? styleOf(frame).overflow : 'hidden').toBe('hidden');
  expect(content ? stepsOf(content).translateY! + cut : 0).toBeCloseTo(0, 10);
  const right = stepsOf(host).scaleX === 1;
  return {
    starts: right ? 'left' : 'right',
    ends: right ? 'right' : 'left',
    drawn: 1 + cut / THREAD.height,
    mascot: mascot ? mascotOf(mascot) : null,
  };
}
export const rooms = () => roomHosts().map(roomOf);

/** Whether something of the mascot of a room is seen: past its edges, the room cuts it whole. */
export const isSeen = ({ mascot }: Pick<ReturnType<typeof roomOf>, 'mascot'>) =>
  mascot !== null &&
  mascot.opacity > 0 &&
  mascot.translateY > -SWIMMER.reach &&
  mascot.translateY < THREAD.height + SWIMMER.reach;

/** How far the page is scrolled when the tip is `into` a room `top` points down it, away from its end. */
export const tipIn = (top: number, into: number) => top + into - 0.6 * visible();

/** One event of the scroll and the image that follows it: enough for what the scroll alone moves. */
export async function pass(distance: number): Promise<void> {
  await fireEvent.scroll(drawn('today-screen'), {
    nativeEvent: { contentOffset: { x: 0, y: distance - phone.bar } },
  });
}

/** Scrolls there and waits: the mascot, which a page that goes fast loses, is back. */
export async function comeTo(distance: number): Promise<void> {
  await scrollTo(distance);
  await advance(400);
}

/** The page goes from one place to another, `speed` points a millisecond: what is read at each image. */
export async function roll<Seen>(from: number, to: number, speed: number, read: () => Seen) {
  const images = Math.ceil(Math.abs(to - from) / speed / 16);
  const seen: Seen[] = [];
  for (let image = 1; image <= images; image += 1) {
    await pass(from + ((to - from) * image) / images);
    await advance(16);
    seen.push(read());
  }
  return seen;
}
