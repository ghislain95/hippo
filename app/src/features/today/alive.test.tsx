// What lives on Aujourd'hui is all there at once (today-pile): each part has its own tests, this one holds
// them together, on the app's real routes and on the real engine of Reanimated.
import {
  ALL,
  advance,
  aroundEachTest,
  drawn,
  film,
  hidden,
  moving,
  shown,
  today,
} from './scene/__fixtures__/scene';
import { comeTo, isSeen, page, rooms, showWhole, tipIn } from './__fixtures__/thread';

import { within } from 'expo-router/testing-library';
import { drawnStyle } from '@/testing/motion';
import { liftPress, touchDown } from '@/testing/press';
import { levelOf, raisedIn } from '@/testing/relief';
import { THREAD } from '@/ui/motion/thread';

import { frontTitle } from './__fixtures__/reading';

jest.unmock('react-native-reanimated');

aroundEachTest();

test("Nothing that lived has left Aujourd'hui", async () => {
  await showWhole({ now: '2026-12-16T09:00:00+01:00' });

  // The sea and its light, and the mascot, that undulates.
  expect(moving()).toEqual(ALL);
  // It answers the finger, and leaves bubbles.
  await touchDown(drawn('scene-press'));
  await liftPress(drawn('scene-press'));
  const bubbles = () =>
    today()
      .getAllByTestId('bubbles-group', hidden)
      .filter((view) => drawnStyle(view).opacity! > 0).length;
  expect(Math.max(...(await film(1_000, bubbles)))).toBeGreaterThan(0);
  await advance(2_200);

  // « Reprendre la lecture », the pile and the item that comes back up, not entered yet, and raised.
  for (const [block, title] of [
    ['today-resume', /^Reprendre la lecture, Spring Boot 4/],
    ['today-reading', /^Élément du 12-14/],
    ['today-forgotten', /^Remonté à la surface, Élément du 10-06|^Élément du 10-06/],
  ] as const) {
    const inBlock = within(drawn(block));
    expect(inBlock.getAllByLabelText(title, hidden).length).toBeGreaterThan(0);
    expect(raisedIn(drawn(block)).map((host) => levelOf(host))).toContain('card');
  }
  expect(frontTitle()).toBe('Élément du 12-14');
  expect([shown('today-resume'), shown('today-forgotten')]).toEqual([0, 0]);
  // A stroke under each title.
  for (const block of ['edition-head', 'reading-head', 'today-forgotten']) {
    expect(within(drawn(block)).getByTestId('ink-stroke', hidden)).toBeOnTheScreen();
  }

  // The thread, a room between two blocks, and the small mascot at its tip.
  expect(rooms()).toHaveLength(6);
  await comeTo(tipIn(page.rooms[3]!, THREAD.height / 2));
  expect(rooms().filter(isSeen)).toHaveLength(1);
  expect(rooms()[3]!.drawn).toBeCloseTo(0.5);

  // The blocks enter as the scroll reaches them.
  await comeTo(page.end);
  expect([shown('today-resume'), shown('today-forgotten')]).toEqual([1, 1]);
});
