// How far the parts of a list go when it is stretched (living-library design D2). On the shelves, with the
// routes of the app: `features/library/shelves/elastic.test.tsx`.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';

import { ElasticPart, ElasticScope, slackOf } from './elastic';

jest.unmock('react-native-reanimated');

const PLACES = Array.from({ length: 29 }, (_, step) => -0.2 + step * 0.05);

describe('The shelves are stretched by a fast scroll', () => {
  test.each([1, 0.4, -0.4, -1])(
    'pulled by %d, a part is never less far down than the one above it',
    (pull) => {
      const ways = PLACES.map((place) => slackOf(pull, place));
      ways.slice(1).forEach((way, index) => expect(way).toBeGreaterThanOrEqual(ways[index]!));
      expect(Math.max(...ways.map(Math.abs))).toBeCloseTo(34 * Math.abs(pull));
    },
  );

  test('thrown down, the bottom goes down; thrown up, the top goes up', () => {
    expect([0, 0.5, 1].map((place) => slackOf(1, place) + 0)).toEqual([0, 17, 34]);
    expect([0, 0.5, 1].map((place) => slackOf(-1, place) + 0)).toEqual([-34, -17, 0]);
  });

  test('nothing pulls, nothing moves', () => {
    PLACES.forEach((place) => expect(slackOf(0, place) + 0).toBe(0));
  });

  // iOS may first bring the list back to its new end, shorter, before it is sent to its top.
  test.each([
    ['at once', [0, 0, 0]],
    ['by its new end', [700, 0, 0]],
    ['by a near end', [1_700, 1_400, 0]],
  ])('a list sent to its top %s as it stops being still has no speed', async (_, places) => {
    jest.useFakeTimers();
    resetReducedMotion();
    const [distance, above] = [makeMutable(2_000), makeMutable(0)];
    const Parts = ({ still }: { still: boolean }) => (
      <ElasticScope distance={distance} still={still}>
        <ElasticPart testID="part" above={above} />
      </ElasticScope>
    );
    const frame = (y: number) =>
      act(async () => {
        distance.set(y);
        jest.advanceTimersByTime(16);
      });
    const move = () => drawnStyle(screen.getByTestId('part')).transform;
    await render(<Parts still />);
    await fireEvent(screen.getByTestId('part'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 370, height: 100 } },
    });
    await frame(1_990);

    await screen.rerender(<Parts still={false} />);
    await frame(1_990);
    for (const y of places) {
      await frame(y);
      expect(move()).toEqual([{ translateY: 0 }]);
    }

    // It listens again: thrown from there, it is stretched.
    for (const y of [60, 30, 0]) {
      await frame(y);
    }
    expect((move() as [{ translateY: number }])[0].translateY).toBeLessThan(-1);
    jest.useRealTimers();
  });
});
