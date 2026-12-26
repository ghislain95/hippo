// The drop of ink that spreads from the finger (touch-and-depth design D1), on the real engine of
// Reanimated. jest plays no CSS animation: what is checked is the one it is given.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { cubicBezier, Easing } from 'react-native-reanimated';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
import { holdPress, liftPress, takeByScroll, touchDown, viewAt, wait } from '@/testing/press';
import { Button } from '@/ui/Button';
import tokens from '@/ui/theme/tokens.json';
import { themeFor } from '@/ui/theme/theme';

import { movements } from './movements';
import { Pressable } from './Pressable';

jest.unmock('react-native-reanimated');

const theme = themeFor('light');
const hidden = { includeHiddenElements: true };
type Host = ReturnType<typeof screen.getByRole>;

const button = (name: string) => screen.getByRole('button', { name });
const drops = () => screen.queryAllByTestId('ink-drop', hidden);
const styleOf = (host: Host) => StyleSheet.flatten(host.props.style) as Record<string, number>;

/** The circle of the only drop: its middle in the control, how far it goes, its colour. */
function circle() {
  const { left, top, width, height, borderRadius, backgroundColor } = styleOf(
    screen.getByTestId('ink-drop-circle', hidden),
  );
  expect([height, borderRadius]).toEqual([width, width! / 2]);
  return {
    x: left! + width! / 2,
    y: top! + width! / 2,
    radius: width! / 2,
    colour: backgroundColor,
  };
}

/** What the drop is at each of its stops. */
const stops = () =>
  givenAnimation(screen.getByTestId('ink-drop-circle', hidden))!.animationName as Record<
    string,
    { opacity: number; transform: [{ scale: number }] }
  >;

type CardProps = { name?: string; onPress?: () => void };

const card = { gap: 8, borderRadius: 16, backgroundColor: 'white' };
const Card = ({ name = 'Le pain au levain', onPress }: CardProps) => (
  <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={card}>
    <Text>{name}</Text>
    <Text>Recette</Text>
  </Pressable>
);

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** The places asked of React Native, once a finger has been put down (`press.ts`). */
const measures = () =>
  jest.mocked(
    (View as unknown as { prototype: { getBoundingClientRect: () => DOMRect } }).prototype
      .getBoundingClientRect,
  );

/** iOS reduces motion while the app runs. */
const reduceMotion = () =>
  act(async () =>
    jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
      if (type === 'reduceMotionChanged') {
        (listener as (reduced: boolean) => void)(true);
      }
    }),
  );

describe('What opens something answers with a drop of ink', () => {
  test('A drop spreads from the finger', async () => {
    await render(
      <>
        <Card />
        <Button label="Lire" onPress={() => undefined} />
      </>,
    );

    // On the title of the card, 12 points inside it, near its upper left corner.
    await holdPress(button('Le pain au levain'), {
      control: { x: 16, y: 300, width: 370, height: 120 },
      target: viewAt({ x: 28, y: 312, width: 200, height: 24 }),
      at: { x: 8, y: 3 },
    });
    expect(circle()).toEqual({
      x: 20,
      y: 15,
      radius: Math.hypot(350, 105),
      colour: tokens.colors.light.text,
    });
    // Dark where the finger is, light once spread, then gone.
    expect(stops()).toEqual({
      from: {
        opacity: 0.28,
        transform: [{ scale: 0.05 }],
        animationTimingFunction: 'linear',
      },
      '25%': { opacity: 0.12, transform: [{ scale: 1 }] },
      to: { opacity: 0, transform: [{ scale: 1 }] },
    });
    expect(styleOf(button('Le pain au levain')).transform).toEqual([{ scale: 0.97 }]);
    await liftPress(button('Le pain au levain'));
    await wait(500);

    // On the button itself, near its lower right corner: in the colour written on it.
    await holdPress(button('Lire'), {
      control: { x: 16, y: 500, width: 370, height: 48 },
      at: { x: 360, y: 40 },
    });
    expect(circle()).toEqual({
      x: 360,
      y: 40,
      radius: Math.hypot(360, 40),
      colour: theme.onAction,
    });
    expect(styleOf(button('Lire')).transform).toEqual([{ scale: 0.97 }]);
  });

  test('it lasts less than half a second, each part soft at its end', async () => {
    await render(<Card />);
    await holdPress(button('Le pain au levain'));

    const given = givenAnimation(screen.getByTestId('ink-drop-circle', hidden))!;
    expect(given).toMatchObject({ animationDuration: 480, animationFillMode: 'both' });
    expect(movements.drop.duration).toBeLessThan(500);
    expect(given.animationTimingFunction).toEqual(cubicBezier(...movements.press.curve));
  });

  test('A drop is dark for a moment only', async () => {
    await render(<Card />);
    await holdPress(button('Le pain au levain'));

    const { animationDuration, animationName } = givenAnimation(
      screen.getByTestId('ink-drop-circle', hidden),
    )!;
    const [[, start], [bend, spread], [, end]] = Object.entries(animationName!) as [
      [string, ReturnType<typeof stops>[string]],
      [string, ReturnType<typeof stops>[string]],
      [string, ReturnType<typeof stops>[string]],
    ];
    // Its whole circle, at an even pace: Reanimated plays a curve at each step, and a soft end there
    // would keep it dark.
    const whole = (parseFloat(bend) / 100) * Number(animationDuration);
    expect(whole).toBe(120);
    expect(start).toMatchObject({ animationTimingFunction: 'linear' });
    expect(spread.transform).toEqual([{ scale: 1 }]);
    // Then it only fades, fast at first.
    expect(end.transform).toEqual(spread.transform);
    const softly = Easing.bezier(...movements.drop.curve).factory();
    const left = 1 - softly(100 / (Number(animationDuration) - whole));
    expect(left).toBeLessThan(0.25);
  });

  test('nothing of it is seen before the engine plays it', async () => {
    await render(<Card />);
    await holdPress(button('Le pain au levain'));

    // Its own style, which iOS draws until then: its circle is there at its full size.
    const drop = screen.getByTestId('ink-drop-circle', hidden);
    expect(styleOf(drop).opacity).toBe(0);
    // Played at once, over that style, from its darkest.
    expect(givenAnimation(drop)!.animationDelay ?? 0).toBe(0);
    expect(stops().from!.opacity).toBe(0.28);
  });

  test('Without a place, the drop starts from the middle', async () => {
    await render(<Card />);
    await holdPress(button('Le pain au levain'), {
      control: { x: 16, y: 300, width: 300, height: 80 },
      target: null,
    });

    expect(circle()).toMatchObject({ x: 150, y: 40, radius: Math.hypot(150, 40) });
  });

  test('on a text inside another, which has no place, the finger counts from the one around it', async () => {
    await render(<Card />);
    const paragraph = viewAt({ x: 28, y: 312, width: 200, height: 24 });
    await holdPress(button('Le pain au levain'), {
      control: { x: 16, y: 300, width: 300, height: 80 },
      target: viewAt({ x: 0, y: 0, width: 0, height: 0 }, paragraph),
      at: { x: 100, y: 10 },
    });

    expect(circle()).toMatchObject({ x: 112, y: 22 });
  });

  test('A drop stays in what is touched', async () => {
    const [top, bottom] = [
      { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
      { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
    ];
    const corners = { card: { borderRadius: 16 }, first: top, last: bottom };
    await render(
      <>
        {Object.entries(corners).map(([name, round]) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={name}
            // As the callers give it: a list, told whether it is pressed.
            style={({ pressed }) => [{ gap: 8 }, { ...round, opacity: pressed ? 0.9 : 1 }]}
          >
            <Text>{name}</Text>
            <Text>Recette</Text>
          </Pressable>
        ))}
      </>,
    );

    for (const [name, round] of Object.entries(corners)) {
      const before = [...button(name).children];
      await holdPress(button(name));

      const [drop] = drops();
      const { position, top, right, bottom, left, overflow, ...others } = styleOf(drop!);
      expect({ position, top, right, bottom, left, overflow }).toEqual({
        ...{ position: 'absolute', overflow: 'hidden' },
        ...{ top: 0, right: 0, bottom: 0, left: 0 },
      });
      expect(others).toEqual(round);
      // Over what the control holds, which stays as it was: out of the flow, it takes no gap.
      expect(button(name).children).toEqual([...before, drop]);
      await liftPress(button(name));
      await wait(500);
    }
  });

  test('A scroll that starts on a control leaves no drop', async () => {
    await render(<Card />);

    await touchDown(button('Le pain au levain'));
    await wait(110);
    expect(drops()).toEqual([]);
    await takeByScroll(button('Le pain au levain'));
    for (let passed = 0; passed < 600; passed += 20) {
      await wait(20);
      expect(drops()).toEqual([]);
    }
  });

  test('it goes away by itself, under a finger that stays too', async () => {
    await render(
      <>
        <Card name="Un" />
        <Card name="Deux" />
      </>,
    );
    expect(drops()).toEqual([]);

    await holdPress(button('Un'));
    expect(drops()).toHaveLength(1);
    expect(drops()[0]!.parent).toBe(button('Un'));
    await wait(480);
    expect(drops()).toEqual([]);

    await liftPress(button('Un'));
    await wait(500);
    expect(drops()).toEqual([]);
  });

  test('A second touch takes the place of the first drop', async () => {
    const open = jest.fn();
    await render(<Card onPress={open} />);
    const tap = async (at: { x: number; y: number }) => {
      await touchDown(button('Le pain au levain'), { at });
      await wait(60);
      await liftPress(button('Le pain au levain'));
    };

    await tap({ x: 20, y: 10 });
    const [first] = drops();
    expect(circle()).toMatchObject({ x: 20, y: 10 });
    await wait(120);
    await tap({ x: 200, y: 60 });

    expect(circle()).toMatchObject({ x: 200, y: 60 });
    expect(drops()).toHaveLength(1);
    // Another view: Reanimated plays it from its start.
    expect(drops()[0]).not.toBe(first);
    expect(open).toHaveBeenCalledTimes(2);

    // Its own time: the first one, taken away before its end, takes nothing away with it.
    await wait(400);
    expect(drops()).toHaveLength(1);
    await wait(100);
    expect(drops()).toEqual([]);
  });

  test('VoiceOver does not meet the drop', async () => {
    await render(
      <View>
        <Card />
      </View>,
    );
    const read = () => [
      ...screen.getAllByRole('button').map(({ props }) => props.accessibilityLabel),
      ...screen.getAllByText(/./).map(({ children }) => children),
    ];
    const before = read();

    await holdPress(button('Le pain au levain'));

    expect(read()).toEqual(before);
    expect(screen.queryByTestId('ink-drop')).toBeNull();
    expect(drops()[0]!.props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
      pointerEvents: 'none',
    });
  });
});

test('with reduced motion there is no drop, nor any left once iOS reduces it', async () => {
  await render(<Card />);
  await holdPress(button('Le pain au levain'));
  expect(drops()).toHaveLength(1);

  await reduceMotion();
  expect(drops()).toEqual([]);
  await liftPress(button('Le pain au levain'));
  await wait(500);

  // Nor is anything measured for it.
  measures().mockClear();
  await holdPress(button('Le pain au levain'));
  expect(drops()).toEqual([]);
  expect(measures()).not.toHaveBeenCalled();
});
