// The entrance that plays once (motion-foundation design D4, fiche-redesign design D6). Reanimated
// alone plays it, which jest does not run: what is checked is the movement Reanimated is given, from
// its first frame to its last, and what is left on the screen without it.
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { styleOf } from '@/testing/renderApp';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { Entrance } from './Entrance';
import { EntranceScope } from './EntranceScope';
import type { EntranceName } from './movements';

/** What an element has once there: all it has when nothing plays. */
const OWN = { gap: 4 };
const line = (name: string) => styleOf(screen.getByTestId(name));

type LinesProps = { names: string[]; plays?: boolean; entrance?: EntranceName; wait?: number };

/** Lines entering in their order, as a list draws them. */
function Lines({ names, ...scope }: LinesProps) {
  return (
    <EntranceScope {...scope}>
      {names.map((name, order) => (
        <Entrance key={name} order={order} testID={name} style={OWN}>
          <Text>{name}</Text>
        </Entrance>
      ))}
    </EntranceScope>
  );
}

/** A screen that read the setting of iOS before its lines come. */
function Loaded({ names }: { names: string[] | null }) {
  useReducedMotion();
  return names === null ? null : <Lines names={names} />;
}

/** From `rise` points below its place, unseen, to its place, seen. */
const rising = (rise: number) => ({
  from: { opacity: 0, transform: [{ translateY: rise }] },
  to: { opacity: 1, transform: [{ translateY: 0 }] },
});

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

describe('Content enters once', () => {
  test('The first lines enter one after the other', async () => {
    await render(<Lines names={['a', 'b', 'c']} />);

    // The same movement for the three, each a little later: the first is ahead all along.
    for (const [name, wait] of [
      ['a', 0],
      ['b', 40],
      ['c', 80],
    ] as const) {
      expect(line(name)).toEqual({
        ...OWN,
        animationName: rising(8),
        animationDuration: 240,
        animationTimingFunction: line('a').animationTimingFunction,
        animationDelay: wait,
        // Unseen while it waits for its turn, and nothing of the movement left once there.
        animationFillMode: 'backwards',
      });
    }
    expect(line('a').animationTimingFunction).toBeDefined();
  });

  test('brought by something, they all wait for it, one after the other', async () => {
    await render(<Lines names={['a', 'b']} wait={700} />);

    expect(['a', 'b'].map((name) => line(name).animationDelay)).toEqual([700, 740]);
  });

  test('The last lines never wait more than 200 ms', async () => {
    await render(<Lines names={Array.from({ length: 30 }, (_, i) => `l${i}`)} />);

    expect(line('l29')).toMatchObject({ animationDelay: 200, animationDuration: 240 });
  });

  test('A line that comes back does not enter again', async () => {
    const view = await render(<Lines names={['a', 'b']} />);
    expect(line('a')).toHaveProperty('animationName');

    // Scrolled away, then back: the list draws it anew.
    await view.rerender(<Lines names={['b']} />);
    await view.rerender(<Lines names={['a', 'b']} />);

    expect(line('a')).toEqual(OWN);
  });

  test('A line that comes later is shown at once', async () => {
    const view = await render(<Lines names={['a']} />);

    await view.rerender(<Lines names={['a', 'late']} />);

    expect(line('late')).toEqual(OWN);
  });

  test('drawn again while it is there, it does not enter again', async () => {
    const view = await render(<Lines names={['a']} />);
    const { animationName } = line('a');

    await view.rerender(<Lines names={['a']} />);

    // The very same: Reanimated plays another one from its start.
    expect(line('a').animationName).toBe(animationName);
  });

  test('A text opened for the first time comes from further, and more slowly', async () => {
    await render(<Lines names={['a', 'b', 'c']} entrance="firstReading" />);

    for (const [name, wait] of [
      ['a', 0],
      ['b', 60],
      ['c', 120],
    ] as const) {
      expect(line(name)).toMatchObject({
        animationName: rising(24),
        animationDuration: 400,
        animationDelay: wait,
      });
    }
  });
});

describe('Nothing moves with reduced motion', () => {
  test('Content fades in without moving with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const view = await render(<Loaded names={null} />);
    await view.rerender(<Loaded names={['a', 'b']} />);

    // No turn to wait for, and nowhere to come from.
    expect(line('b')).toMatchObject({
      ...OWN,
      animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
      animationDuration: 160,
      animationDelay: 0,
    });
    expect(line('b')).not.toHaveProperty('transform');
  });
});

describe('A movement never holds an action nor an information', () => {
  test('What enters is there before it has finished entering', async () => {
    await render(<Lines names={['a', 'b']} />);

    // Nothing of its own style hides nor moves it: a movement that does not start leaves it there.
    for (const name of ['a', 'b']) {
      expect(screen.getByText(name)).toBeVisible();
      expect(line(name)).not.toHaveProperty('opacity');
      expect(line(name)).not.toHaveProperty('transform');
    }
  });
});

test('nothing plays under a scope that does not, nor without one', async () => {
  await render(
    <>
      <Lines names={['still']} plays={false} />
      <Entrance testID="alone" style={OWN}>
        <Text>Seule</Text>
      </Entrance>
    </>,
  );

  expect(line('still')).toEqual(OWN);
  expect(line('alone')).toEqual(OWN);
});
