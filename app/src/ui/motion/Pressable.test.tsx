// The press that gives way (motion-foundation design D3). Under the mock of Reanimated, a style
// keeps the CSS transition it hands to it.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';

import { holdPress, liftPress, takeByScroll, touchDown, wait } from '@/testing/press';
import { Button } from '@/ui/Button';
import { themeFor } from '@/ui/theme/theme';

import { Pressable } from './Pressable';

const { colors } = themeFor('light');

const styleOf = (name: string) =>
  StyleSheet.flatten(screen.getByRole('button', { name }).props.style) as Record<string, unknown>;

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(() => jest.useRealTimers());

describe('What is pressed gives way under the finger', () => {
  test('A button gives way under the finger', async () => {
    await render(<Button label="Lire" onPress={() => undefined} />);
    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);

    await holdPress(screen.getByRole('button'));
    expect(styleOf('Lire')).toMatchObject({
      transform: [{ scale: 0.97 }],
      transitionProperty: 'transform',
      transitionDuration: 140,
    });

    await liftPress(screen.getByRole('button'));
    await wait(200);
    expect(styleOf('Lire')).toMatchObject({ transform: [{ scale: 1 }], transitionDuration: 140 });
  });

  test('A scroll that starts on a control does not make it give way', async () => {
    const action = jest.fn();
    const drawn: boolean[] = [];
    await render(
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ouvrir"
        onPress={action}
        style={({ pressed }) => {
          drawn.push(pressed);
          return { opacity: pressed ? 0.6 : 1 };
        }}
      />,
    );

    await touchDown(screen.getByRole('button'));
    await wait(110);
    await takeByScroll(screen.getByRole('button'));
    await wait(1000);

    // Not even for one drawing: neither its size nor its colour.
    expect(drawn).not.toContain(true);
    expect(styleOf('Ouvrir')).toMatchObject({ transform: [{ scale: 1 }], opacity: 1 });
    expect(action).not.toHaveBeenCalled();
  });

  test('A quick tap is still seen', async () => {
    await render(<Button label="Lire" onPress={() => undefined} />);

    await touchDown(screen.getByRole('button'));
    await wait(20);
    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);
    await liftPress(screen.getByRole('button'));
    expect(styleOf('Lire').transform).toEqual([{ scale: 0.97 }]);

    await wait(120);
    expect(styleOf('Lire').transform).toEqual([{ scale: 0.97 }]);
    await wait(20);
    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);
  });

  test('The press shows 130 ms after the touch', async () => {
    await render(<Button label="Lire" onPress={() => undefined} />);

    await touchDown(screen.getByRole('button'));
    await wait(129);
    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);
    await wait(1);
    expect(styleOf('Lire').transform).toEqual([{ scale: 0.97 }]);
  });

  test('A scroll right after a quick tap leaves nothing pressed', async () => {
    const told: string[] = [];
    await render(
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ouvrir"
        onPressIn={() => told.push('in')}
        onPressOut={() => told.push('out')}
      />,
    );

    await touchDown(screen.getByRole('button'));
    await wait(70);
    await liftPress(screen.getByRole('button'));
    expect(styleOf('Ouvrir').transform).toEqual([{ scale: 0.97 }]);
    await wait(60);
    await touchDown(screen.getByRole('button'));
    expect(styleOf('Ouvrir').transform).toEqual([{ scale: 1 }]);
    await wait(110);
    await takeByScroll(screen.getByRole('button'));
    await wait(1000);

    expect(styleOf('Ouvrir').transform).toEqual([{ scale: 1 }]);
    // Told to the caller too, which may keep a pressed colour of its own.
    expect(told).toEqual(['in', 'out']);
  });

  test('a second finger on a held control leaves it pressed', async () => {
    await render(<Button label="Lire" onPress={() => undefined} />);

    await holdPress(screen.getByRole('button'));
    await fireEvent(screen.getByRole('button'), 'touchStart', {
      nativeEvent: { touches: [{}, {}] },
    });

    expect(styleOf('Lire').transform).toEqual([{ scale: 0.97 }]);
  });

  test('A disabled button does not move', async () => {
    await render(<Button label="Lire" onPress={() => undefined} disabled />);

    await holdPress(screen.getByRole('button'));

    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);
  });
});

describe('Nothing moves with reduced motion', () => {
  test('A pressed control keeps its size with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<Button label="Plus tard" kind="secondary" onPress={() => undefined} />);

    await holdPress(screen.getByRole('button'));

    expect(styleOf('Plus tard').transform).toBeUndefined();
    expect(styleOf('Plus tard').backgroundColor).toBe(colors.border);
  });

  test('The setting is followed while the app runs', async () => {
    let tell: (reduced: boolean) => void = () => undefined;
    jest.mocked(AccessibilityInfo.addEventListener).mockImplementationOnce(((
      _event: string,
      listener: typeof tell,
    ) => {
      tell = listener;
      return { remove: () => undefined };
    }) as never);
    await render(<Button label="Lire" onPress={() => undefined} />);
    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);

    await act(async () => tell(true));
    expect(styleOf('Lire').transform).toBeUndefined();

    await act(async () => tell(false));
    expect(styleOf('Lire').transform).toEqual([{ scale: 1 }]);
  });
});

describe('A movement never holds an action nor an information', () => {
  test('An action does not wait for the movement', async () => {
    const pressed = jest.fn();
    await render(<Button label="Lire" onPress={pressed} />);

    await holdPress(screen.getByRole('button'));
    await liftPress(screen.getByRole('button'));

    // Before any timer runs.
    expect(pressed).toHaveBeenCalledTimes(1);
  });
});

test('the caller keeps its style, its children and its handlers, told whether it is pressed', async () => {
  const seen: string[] = [];
  await render(
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ouvrir"
      onPressIn={() => seen.push('in')}
      onPressOut={() => seen.push('out')}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {({ pressed }) => <Text>{pressed ? 'enfoncé' : 'au repos'}</Text>}
    </Pressable>,
  );
  expect(styleOf('Ouvrir').opacity).toBe(1);
  expect(screen.getByText('au repos')).toBeVisible();

  await holdPress(screen.getByRole('button'));
  expect(styleOf('Ouvrir').opacity).toBe(0.6);
  expect(screen.getByText('enfoncé')).toBeVisible();

  await liftPress(screen.getByRole('button'));
  await wait(200);
  expect(styleOf('Ouvrir').opacity).toBe(1);
  expect(seen).toEqual(['in', 'out']);
});

test('a long press takes the 500 ms of React Native, the wait of the press included', async () => {
  const held = jest.fn();
  await render(<Pressable accessibilityRole="button" onLongPress={held} />);

  await touchDown(screen.getByRole('button'));
  await wait(499);
  expect(held).not.toHaveBeenCalled();

  await wait(1);
  expect(held).toHaveBeenCalledTimes(1);
});
