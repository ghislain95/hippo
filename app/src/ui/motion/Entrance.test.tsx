// The entrance that plays once (motion-foundation design D4), on the real engine of Reanimated.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { drawnStyle } from '@/testing/motion';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { Entrance } from './Entrance';
import { EntranceScope } from './EntranceScope';

jest.unmock('react-native-reanimated');

const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const line = (name: string) => drawnStyle(screen.getByTestId(name));

/** Lines entering in their order, as a list draws them. */
function Lines({ names }: { names: string[] }) {
  return (
    <EntranceScope>
      {names.map((name, order) => (
        <Entrance key={name} order={order} testID={name}>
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

const HIDDEN = { opacity: 0, transform: [{ translateY: 8 }] };
const SHOWN = { opacity: 1, transform: [{ translateY: 0 }] };

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => jest.useRealTimers());

describe('Content enters once', () => {
  test('The first lines enter one after the other', async () => {
    await render(<Lines names={['a', 'b', 'c']} />);
    expect(line('a')).toEqual(HIDDEN);
    expect(line('c')).toEqual(HIDDEN);

    // `c` waits 80 ms: it has only started when `a` is almost there.
    await advance(110);
    const [a = 0, b = 0, c = 0] = ['a', 'b', 'c'].map((name) => line(name).opacity);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);

    await advance(300);
    for (const name of ['a', 'b', 'c']) {
      expect(line(name)).toEqual(SHOWN);
    }
  });

  test('The last lines never wait more than 200 ms', async () => {
    await render(<Lines names={Array.from({ length: 30 }, (_, i) => `l${i}`)} />);

    await advance(200 + 240 + 32);

    expect(line('l29')).toEqual(SHOWN);
  });

  test('A line that comes back does not enter again', async () => {
    const view = await render(<Lines names={['a', 'b']} />);
    await advance(400);

    // Scrolled away, then back: the list draws it anew.
    await view.rerender(<Lines names={['b']} />);
    await view.rerender(<Lines names={['a', 'b']} />);

    expect(line('a')).toEqual({});
  });

  test('A line that comes later is shown at once', async () => {
    const view = await render(<Lines names={['a']} />);

    await view.rerender(<Lines names={['a', 'late']} />);

    expect(line('late')).toEqual({});
  });
});

describe('Nothing moves with reduced motion', () => {
  test('Content fades in without moving with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const view = await render(<Loaded names={null} />);
    await view.rerender(<Loaded names={['a', 'b']} />);
    expect(line('b')).toEqual({ opacity: 0, transform: [{ translateY: 0 }] });

    // No turn to wait for, and nowhere to come from.
    await advance(60);
    expect(line('b').opacity).toBeGreaterThan(0);
    expect(line('b').transform).toEqual([{ translateY: 0 }]);

    await advance(160);
    expect(line('b')).toEqual(SHOWN);
  });
});

describe('A movement never holds an action nor an information', () => {
  test('What enters is there before it has finished entering', async () => {
    await render(<Lines names={['a', 'b']} />);

    // Before any timer runs, the text is mounted. What VoiceOver reads is checked on a device.
    expect(screen.getByText('a')).toBeOnTheScreen();
    expect(screen.getByText('b')).toBeOnTheScreen();
  });
});

test('without a scope, nothing plays', async () => {
  await render(
    <Entrance testID="alone">
      <Text>Seule</Text>
    </Entrance>,
  );

  expect(line('alone')).toEqual({});
});
