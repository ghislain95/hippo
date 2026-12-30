// How the bottle of a Sunday moves on the sea of Aujourd'hui (RG-167, sea-fantasies design D2). What it
// holds is in `../bottle.test.tsx`.
import { AccessibilityInfo } from 'react-native';

import {
  ALL,
  END,
  advance,
  aroundEachTest,
  drawn,
  hidden,
  layOutScene,
  moved,
  moving,
  scrollTo,
  today,
} from './__fixtures__/scene';

import { onItsSunday, readLongAgo } from '../__fixtures__/bottle';
import { givenAnimation, swingAt } from '@/testing/motion';
import { press, renderApp, styleOf } from '@/testing/renderApp';

aroundEachTest();

const FLOATS = 'scene-bottle-float';
const bottle = () => today().getByRole('button', { name: 'Une bouteille à la mer' });

async function showBottle(): Promise<void> {
  const item = readLongAgo();
  await renderApp({ content: { items: [item] }, now: onItsSunday(item) });
  await layOutScene();
}

describe('A bottle floats on the sea', () => {
  test('The bottle floats and rests with the scene', async () => {
    await showBottle();
    // One view more for the iPhone to move, with the others of the scene.
    expect(moving().toSorted()).toEqual([...ALL, FLOATS].toSorted());
    const floats = givenAnimation(drawn(FLOATS))!;
    const { from, to } = floats.animationName as Record<
      'from' | 'to',
      { transform: [{ translateY: number }, { rotate: string }] }
    >;
    const [low, high] = [from, to].map(({ transform: [{ translateY }, { rotate }] }) => ({
      down: translateY,
      lean: Number.parseFloat(rotate),
    })) as [{ down: number; lean: number }, { down: number; lean: number }];
    expect([low.down, high.down].toSorted()).toEqual([-3, 3]);
    expect(low.lean).not.toBe(high.lean);

    // It starts at its place, is back there by itself, and nothing jumps as it is taken away.
    const place = [{ translateY: 0 }, { rotate: '14deg' }];
    expect([(low.down + high.down) / 2, (low.lean + high.lean) / 2]).toEqual([0, 14]);
    expect([swingAt(floats, 0), swingAt(floats, 59_000)]).toEqual([0.5, 0.5]);
    await advance(60_000);
    expect(moving()).toEqual([]);
    expect(givenAnimation(drawn(FLOATS))).toBeNull();
    expect(styleOf(drawn(FLOATS)).transform).toEqual(place);
  });

  test('it leaves with the scroll as the middle wave, and rests once the bar is on the water', async () => {
    await showBottle();
    for (const distance of [0, 100, 200]) {
      await scrollTo(distance);
      expect(moved('scene-bottle')).toEqual([{ translateY: distance / 10 }]);
      expect(moved('scene-bottle')).toEqual(moved('scene-middle'));
    }

    await scrollTo(END);
    expect(moving()).toEqual([]);
  });

  test('With reduced motion the bottle is still', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showBottle();
    expect(givenAnimation(drawn(FLOATS))).toBeNull();
    await scrollTo(100);
    expect(moved('scene-bottle')).toEqual([{ translateY: 0 }]);
    await scrollTo(0);

    await press(bottle());

    // There at once: a plain view, as high as what it holds, and no drop of ink.
    expect(today().getByTestId('bottle-card')).toBeVisible();
    const fold = drawn('today-bottle');
    expect(styleOf(fold).overflow).toBe('visible');
    expect(today().queryByTestId('ink-drop', hidden)).toBeNull();
    expect(givenAnimation(drawn(FLOATS))).toBeNull();
  });
});
