// The mascot at the tip of the ink thread of Aujourd'hui (today-thread, living-today design D8): where it
// swims, when it is there, and what the scroll moves.
import {
  advance,
  aroundEachTest,
  drag,
  film,
  hidden,
  inTheme,
  moved,
  moving,
  PHONE,
  scrollTo,
  stopAt,
  today,
  WATER,
} from './scene/__fixtures__/scene';
import {
  comeTo,
  everyItem,
  FIRST,
  isSeen,
  layOutPage,
  page,
  pass,
  placePage,
  roll,
  roomHosts,
  roomOf,
  rooms,
  showWhole,
  tellContent,
  tipIn,
  visible,
  type Host,
} from './__fixtures__/thread';

import { within } from 'expo-router/testing-library';
import { watchWrites } from '@/testing/motion';
import { styleOf } from '@/testing/renderApp';
import { bodies, STRIPS } from '@/ui/art/mascotCut';
import { mascotPieces } from '@/ui/art/mascotPieces';
import { SWIMMER } from '@/ui/art/ThreadMascot';
import { crossing } from '@/ui/motion/line';
import { stripsOf } from '@/ui/motion/sway';
import { THREAD } from '@/ui/motion/thread';

import { sceneSizes, TAIL } from './scene/sceneSizes';

aroundEachTest();

const { height } = THREAD;

/** From one end of a room to the other, and a little over and under it, by small steps. */
const across = Array.from({ length: 33 }, (_, step) => step * 4 - 28);

describe('The mascot swims at the tip of the thread', () => {
  test('The mascot is on the thread', async () => {
    await showWhole();
    const hosts = roomHosts();
    // One that goes to the right, then one that goes to the left.
    for (const index of [3, 4]) {
      const room = () => roomOf(hosts[index]!);
      const toTheRight = index === 3;
      expect(room().ends).toBe(toTheRight ? 'right' : 'left');
      const seen: number[] = [];
      await comeTo(tipIn(page.rooms[index]!, across[0]!));
      for (const down of [...across, ...across.toReversed()]) {
        await scrollTo(tipIn(page.rooms[index]!, down));
        const { mascot, drawn: done } = room();
        // It alone, at the end of what is drawn.
        const others = hosts.filter((_, other) => other !== index);
        expect(others.map(roomOf).some(isSeen)).toBe(false);
        expect(isSeen({ mascot })).toBe(down > -SWIMMER.reach && down < height + SWIMMER.reach);
        if (!isSeen({ mascot })) {
          continue;
        }
        const along = Math.min(Math.max(down / height, 0), 1);
        expect(done).toBeCloseTo(along, 5);
        expect(mascot!.translateY).toBeCloseTo(down, 5);
        const x = PHONE.width * (0.15 + 0.7 * crossing(along));
        expect(mascot!.translateX).toBeCloseTo(x, 3);
        // Its images look to the right, and the room turns it with the thread: never by itself.
        expect(mascot).not.toHaveProperty('scaleX');
        const lean = Number.parseFloat(String((mascot as { rotate?: string }).rotate));
        expect(lean).toBeGreaterThan(0);
        expect(lean).toBeLessThanOrEqual(34);
        seen.push(toTheRight ? x : PHONE.width - x);
      }
      // Down it goes from one side to the other, up it comes back the same way.
      const way = seen.slice(0, seen.length / 2);
      expect(seen.slice(seen.length / 2)).toEqual(way.toReversed());
      const sorted = way.toSorted((one, other) => (toTheRight ? one - other : other - one));
      expect(way).toEqual(sorted);
      expect(Math.abs(way.at(-1)! - way[0]!)).toBeGreaterThan(PHONE.width / 2);
    }
  });

  test('it is the diving mascot, whole, in the colours of the theme', async () => {
    const { size, ...body } = bodies.diving;
    const { strips } = stripsOf(body, size, STRIPS);
    for (const scheme of ['light', 'dark'] as const) {
      inTheme(scheme);
      await showWhole();
      const mascot = within(roomHosts()[2]!).getByTestId('thread-mascot', hidden);
      const images = mascot.queryAll(({ props }) => props.source !== undefined);
      const { head, strips: pieces } = mascotPieces.diving[scheme];
      expect(images.map(({ props }) => props.source)).toEqual([head, ...pieces]);

      // Five strips move, and each piece is where it is in the drawing.
      const bent = within(mascot).getAllByTestId('thread-mascot-strip', hidden);
      expect(bent).toHaveLength(5);
      images.slice(1).forEach((image, index) => {
        const [strip, piece] = [styleOf(bent[Math.floor(index / 2)]!), styleOf(image)];
        const { left, width } = strips[index]!.box;
        expect(Number(strip.left) + Number(piece.left)).toBeCloseTo(left, 5);
        expect(piece.width).toBe(width);
      });
      expect(Number(styleOf(mascot).width)).toBe(48);
      expect(Number(styleOf(mascot).height)).toBeCloseTo((48 * size.height) / size.width, 5);
    }
  });

  test('The mascot of the thread waits for the one of the scene', async () => {
    await showWhole();
    const first = () => roomOf(roomHosts()[0]!);
    await comeTo(tipIn(page.rooms[0]!, across[0]!));
    for (const down of [...across, ...across.toReversed()]) {
      await scrollTo(tipIn(page.rooms[0]!, down));
      expect(isSeen(first())).toBe(false);
      expect(isLargeSeen()).toBe(true);
    }
    await scrollTo(tipIn(page.rooms[0]!, 36));
    expect(first().drawn).toBeCloseTo(0.5, 5);
  });

  test('it does not come in the middle of a room, when the bar turns while the tip is there', async () => {
    await showWhole();
    // Lines came above the edition: the tip is there as the last of the waves goes under the bar.
    await layOutPage(FIRST + 110);
    const turns = WATER + 12;
    expect(tipIn(page.rooms[0]!, 0)).toBeLessThan(turns);
    expect(tipIn(page.rooms[0]!, height)).toBeGreaterThan(turns);

    await comeTo(tipIn(page.rooms[0]!, across[0]!));
    for (const down of [...across, ...across.toReversed()]) {
      await scrollTo(tipIn(page.rooms[0]!, down));
      expect(isSeen(roomOf(roomHosts()[0]!))).toBe(false);
    }
    await comeTo(tipIn(page.rooms[1]!, 36));
    expect(isSeen(roomOf(roomHosts()[1]!))).toBe(true);
  });

  test('As a finger scrolls, the mascot is on the thread', async () => {
    await showWhole();
    const hosts = roomHosts();
    // An ordinary swipe takes the page at 740 points a second, a quick one at 1 300.
    for (const speed of [0.74, 1.3]) {
      for (const index of [2, 3, 4]) {
        const top = page.rooms[index]!;
        // Twice: a jump right after another place was told is only measured at the next one.
        await comeTo(tipIn(top, -301));
        await comeTo(tipIn(top, -300));
        const read = () => roomOf(hosts[index]!);
        const seen = await roll(tipIn(top, -300), tipIn(top, height + 60), speed, read);
        const inRoom = seen.filter(({ drawn }) => drawn > 0 && drawn < 1);
        expect(inRoom.length).toBeGreaterThan(2);
        expect(inRoom.map(({ mascot }) => mascot!.opacity)).toEqual(inRoom.map(() => 1));
        expect(inRoom.every(isSeen)).toBe(true);
        // On the line, at the end of what is drawn.
        expect(inRoom.map(({ mascot }) => mascot!.translateY)).toEqual(
          inRoom.map(({ drawn }) => expect.closeTo(drawn * height, 5)),
        );
      }
    }
  });

  test('Thrown, the page has no mascot on its thread', async () => {
    await showWhole();
    const [before, room] = [page.rooms[3]!, page.rooms[4]!];
    const roomsNow = () => ({ before: roomOf(roomHosts()[3]!), room: roomOf(roomHosts()[4]!) });
    const opacities = (seen: ReturnType<typeof roomsNow>[]) =>
      new Set(seen.map((now) => now.room.mascot!.opacity));
    const reading = 0.4;
    /** 1,600 points a second. */
    const thrown = height / 45;

    // As one reads, it is there from one end of the room to the other.
    await comeTo(tipIn(room, -40));
    const read = await roll(tipIn(room, -40), tipIn(room, height + 40), reading, roomsNow);
    expect(opacities(read)).toEqual(new Set([1]));

    // Thrown through the room above, then slower.
    await comeTo(tipIn(before, -700));
    const fast = await roll(tipIn(before, -700), tipIn(room, -140), thrown, roomsNow);
    const inBefore = fast.map((now) => now.before).filter((now) => now.drawn > 0 && now.drawn < 1);
    // So fast, two or three images are all that a room has.
    expect(inBefore.length).toBeGreaterThan(1);
    expect(inBefore.filter(isSeen)).toEqual([]);
    // The thread is drawn as before, at the tip.
    expect(inBefore.map((now) => now.drawn * height)).toEqual(
      inBefore.map((now) => expect.closeTo(now.mascot!.translateY, 5)),
    );
    expect(roomsNow().before.drawn).toBe(1);
    await roll(tipIn(room, -140), tipIn(room, height / 2), reading, roomsNow);
    expect(roomsNow().room.mascot!.opacity).toBe(1);
    expect(isSeen(roomsNow().room)).toBe(true);

    // Thrown, then stopped in the middle of the room: it comes back there, by itself.
    await comeTo(tipIn(room, -700));
    await roll(tipIn(room, -700), tipIn(room, height / 2), thrown, roomsNow);
    expect(roomsNow().room.drawn).toBeCloseTo(0.5, 5);
    expect(isSeen(roomsNow().room)).toBe(false);
    await stopAt(tipIn(room, height / 2));
    await advance(400);
    expect(roomsNow().room.mascot!.opacity).toBe(1);
    expect(isSeen(roomsNow().room)).toBe(true);
  });

  test('A page that grows under its end takes the tip back gently, one that shrinks at once', async () => {
    const items = everyItem();
    const forgotten = items.at(-1)!;
    const app = await showWhole({ content: { items: items.slice(0, -1) } });
    // So high that the tip ends in the middle of the last room once an item forgotten comes under it.
    const low = { 'today-reading': 184 };
    await layOutPage(FIRST, low);
    await comeTo(page.end);
    expect(roomHosts()).toHaveLength(5);
    const last = () => roomOf(roomHosts()[4]!);
    expect(last().drawn).toBe(1);
    expect(isSeen(last())).toBe(false);

    await app.syncs({ items: [forgotten] });
    await placePage(FIRST, low);
    expect(roomHosts()).toHaveLength(6);
    const comes = await film(600, last);
    // The thread goes back by itself, faster than a mascot can be followed: it comes back at its place.
    expect(comes.filter(({ drawn }) => drawn > 0.5 && drawn < 1).length).toBeGreaterThan(1);
    expect(isSeen(last())).toBe(true);
    const pale = 0.2;
    for (const { mascot } of comes.filter((now) => isSeen(now) && now.mascot!.opacity! > pale)) {
      expect(mascot!.translateY).toBeCloseTo(height / 2, 0);
    }

    // At the end of it again, the item leaves: iOS brings the page back to its new end.
    const lower = { 'today-reading': 130 };
    await layOutPage(FIRST, lower);
    await comeTo(page.end);
    await app.syncs({ items: [{ ...forgotten, read_status: 'read' }] });
    await placePage(FIRST, lower);
    await pass(page.end);
    expect(roomHosts()).toHaveLength(5);
    const goes = await film(400, last);
    expect(goes.filter(isSeen)).toEqual([]);
    expect(goes.every(({ drawn: done }) => done === 1)).toBe(true);
  });

  test('however much comes under the end, the thread goes back as gently', async () => {
    await showWhole();
    await comeTo(page.end);
    const content = page.end + visible();
    /** How much is drawn of the rooms, image by image, once the page is so many points longer. */
    const grown = async (more: number) => {
      await tellContent(content + more);
      const images = await film(400, () => rooms().map(({ drawn }) => drawn));
      await tellContent(content);
      return images;
    };

    const gently = await grown(300);
    expect(new Set(gently.map(String)).size).toBeGreaterThan(5);
    expect(await grown(1_500)).toEqual(gently);
  });

  test('a page that grows far under the tip leaves the mascot where it is', async () => {
    await showWhole();
    const room = page.rooms[1]!;
    await comeTo(tipIn(room, height / 2));
    const there = () => roomOf(roomHosts()[1]!).mascot!;
    expect(isSeen({ mascot: there() })).toBe(true);
    const before = there();

    await tellContent(page.end + visible() + 1);
    for (const now of await film(400, there)) {
      expect(now).toEqual(before);
    }
  });

  test('The mascot of the thread rests with the page', async () => {
    await showWhole();
    const middle = tipIn(page.rooms[4]!, height / 2);
    await comeTo(middle - 40);
    await drag(middle - 20);
    const shape = () => shapeOf(roomHosts()[4]!);
    const before = shape();
    await scrollTo(middle);
    await stopAt(middle);
    const rests = shape();
    // Its body went with it.
    expect(rests.strips).not.toEqual(before.strips);

    const seen = await film(2_000, shape);
    expect(seen.every((now) => JSON.stringify(now) === JSON.stringify(rests))).toBe(true);
    // Nor does anything else of the page.
    expect(moving()).toEqual([]);
  });

  test("Aujourd'hui never shows two mascots at once", async () => {
    await showWhole();
    const hosts = roomHosts();
    const steps = Array.from({ length: Math.ceil(page.end / 24) + 1 }, (_, step) =>
      Math.min(step * 24, page.end),
    );
    const mascots: string[] = [];
    for (const distance of [...steps, ...steps.toReversed()]) {
      await pass(distance);
      const seen = [...(isLargeSeen() ? ['scene'] : []), ...hosts.flatMap(inRoom)];
      expect(seen.length).toBeLessThanOrEqual(1);
      mascots.push(seen[0] ?? 'none');
    }

    // The one of the scene, then the small one in each room but the first, then back.
    const met = mascots.filter((one, index) => one !== 'none' && one !== mascots[index - 1]);
    const small = ['1', '2', '3', '4', '5'];
    expect([...new Set(met.slice(0, 6))]).toEqual(['scene', ...small]);
    expect(met.at(-1)).toBe('scene');
  });
});

describe('The scroll moves little', () => {
  test('eight views in the room where the tip is, none between two rooms', async () => {
    await showWhole();
    await scrollTo(tipIn(page.rooms[4]!, -290));
    // The bubbles where the large one went under, and the blocks passed, have come to their end.
    await advance(3_000);
    const written = watchWrites(today().getByTestId('today-screen'));
    const counts = [];
    for (const down of [-200, -100, 10, 20, 40, 60, 90, 200, 300]) {
      // No faster than one reads.
      await advance(200);
      await scrollTo(tipIn(page.rooms[4]!, down));
      counts.push(written().length);
    }

    // The thread is whole before the mascot is under the next block.
    expect(counts).toEqual([0, 0, 8, 8, 8, 8, 8, 6, 0]);
  });
});

/** The large mascot: over the last of the waves, and not under the bar. */
function isLargeSeen(): boolean {
  const { mascot } = sceneSizes(PHONE, false, 'reading');
  const { translateY } = Object.assign({}, ...moved('scene-mascot')!) as { translateY: number };
  /** The top of its head and the hollows of the front wave, down the page. */
  const [head, water] = [WATER - (mascot - TAIL) + translateY, WATER + 12];
  return Math.max(head, distanceNow()) < water;
}
/** How far the page is scrolled, by what follows it as it is until the end of the scene. */
const distanceNow = () =>
  Number(Object.assign({}, ...moved('scene-far')!).translateY as number) / 0.2;

const inRoom = (host: Host, index: number) => (isSeen(roomOf(host)) ? [String(index)] : []);

/** The place of the mascot of a room, and the shape of its body. */
const shapeOf = (host: Host) => ({
  mascot: roomOf(host).mascot,
  strips: within(host)
    .getAllByTestId('thread-mascot-strip', hidden)
    .map(({ props }) => (props.jestAnimatedStyle as { value: object }).value),
});
