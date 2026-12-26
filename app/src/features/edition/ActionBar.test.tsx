// The four actions of the event in front (story-screen, floating-bars, news-cards design D7), alone: the
// screen gives them the event and what does them. Its movement: `ActionBar.engine.test.tsx`.
import { act, render, screen, within } from '@testing-library/react-native';
import { impactAsync } from 'expo-haptics';
import { AccessibilityInfo, StyleSheet, useColorScheme } from 'react-native';

import { GLASS } from '@/testing/glass';
import { resetReducedMotion } from '@/testing/motion';
import { holdPress, liftPress, wait } from '@/testing/press';
import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';
import tokens from '@/ui/theme/tokens.json';

import {
  aRun,
  Bar,
  button,
  FOLLOWED,
  keptAs,
  keptItem,
  setFontScale,
  styleOf,
  touch,
  words,
  type BarOptions,
} from './__fixtures__/actionBar';

jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof import('expo-haptics')>('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));

let mockGlass = true;
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<typeof import('expo-glass-effect')>('expo-glass-effect'),
  isGlassEffectAPIAvailable: () => mockGlass,
}));

beforeEach(async () => {
  jest.useFakeTimers();
  jest.mocked(impactAsync).mockClear();
  jest.mocked(useColorScheme).mockReturnValue('light');
  mockGlass = true;
  resetReducedMotion();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.useRealTimers();
});

async function show(options: Partial<BarOptions> = {}) {
  const run = options.run ?? aRun();
  await render(<Bar {...options} run={run} />);
  await act(async () => undefined);
  return run;
}

const asked = (run: BarOptions['run']) => run.mock.calls.map(([{ key }]) => key);
const selected = () =>
  screen.getAllByRole('button').map((one) => one.props.accessibilityState?.selected);
const muted = (name: string) => {
  const { color } = StyleSheet.flatten(within(button(name)).getByText(/./).props.style);
  return color === themeFor('light').colors.textMuted;
};
const vibrations = () => jest.mocked(impactAsync).mock.calls.length;

const REFUSED = { follow: { kind: 'refused' } } as const;
const CAPTURED = { kept: keptAs({ ...keptItem, fromEdition: false, undoable: false }) };

describe('The four actions, each at its place', () => {
  test('Each action shows that it is done, and the same touch undoes it', async () => {
    const run = await show();
    expect(words()).toEqual(['Garder', 'Suivre', 'Pas pour moi', 'Non lue']);
    expect(selected()).toEqual([false, false, false, false]);

    for (const name of [
      'Garder, Arvenel',
      'Suivre, Arvenel',
      'Pas pour moi, Arvenel',
      /^Non lue/,
    ]) {
      await touch(name);
      await wait(400);
    }
    expect(words()).toEqual(['Gardée', 'Suivie', 'Écartée', 'Non lue']);
    expect(selected()).toEqual([true, true, true, true]);

    for (const name of ['Gardée, Arvenel', 'Suivie, Arvenel', 'Écartée, Arvenel', /^Non lue/]) {
      await touch(name);
      await wait(400);
    }
    expect(words()).toEqual(['Garder', 'Suivre', 'Pas pour moi', 'Non lue']);
    expect(selected()).toEqual([false, false, false, false]);
    expect(asked(run)).toEqual([
      ...['keep', 'follow', 'dismiss', 'unread'],
      ...['unkeep', 'unfollow', 'putBack', 'read'],
    ]);
    // « Non lue » is said by its state alone.
    expect(run.mock.calls.map(([, options]) => options?.quiet)).toEqual([
      ...[false, false, false, true],
      ...[false, false, false, true],
    ]);
  });

  test('An older server gives fewer actions', async () => {
    await show({ state: { markable: false } });
    expect(words()).toEqual(['Garder', 'Suivre']);
  });

  test('An action says what it is, what it does and why it cannot', async () => {
    await show({ state: { ...REFUSED, kept: keptAs(keptItem) } });

    expect(button('Gardée, Arvenel').props).toMatchObject({
      accessibilityHint: 'Ne plus garder',
      accessibilityState: { selected: true },
    });
    const follow = button('Suivre, Arvenel').props;
    expect(follow.accessibilityHint.replaceAll('\u00a0', ' ')).toBe(
      "Pas de suivi possible : ses médias refusent l'IA.",
    );
    expect(follow.accessibilityState).toMatchObject({ selected: false });
  });
});

describe('What a touch does', () => {
  test('An action done is felt once, after it was done', async () => {
    let done: (value: boolean) => void = () => undefined;
    await show({ run: aRun(() => new Promise((resolve) => (done = resolve))) });
    await touch('Garder, Arvenel');
    expect(vibrations()).toBe(0);

    await act(async () => done(true));
    expect(vibrations()).toBe(1);
  });

  test('An action that cannot be done says why, without a vibration', async () => {
    const run = await show({ state: { ...REFUSED, ...CAPTURED } });
    expect([muted('Garder, Arvenel'), muted('Suivre, Arvenel')]).toEqual([true, true]);
    expect(muted('Pas pour moi, Arvenel')).toBe(false);

    await touch('Garder, Arvenel');
    await touch('Suivre, Arvenel');

    // `useStoryActions` says the reason of an action that has one, and does nothing.
    expect(run.mock.calls.map(([{ key, reason }]) => [key, reason !== null])).toEqual([
      ['keep', true],
      ['follow', true],
    ]);
    expect(words()[0]).toBe('Garder');
    expect(vibrations()).toBe(0);
  });

  test('one that was not done, the queue unwritable, is not felt', async () => {
    await show({ run: aRun(async () => false) });
    await touch('Garder, Arvenel');
    expect([words()[0], vibrations()]).toEqual(['Garder', 0]);
  });

  test('The second of a double touch does nothing', async () => {
    const run = await show();
    await touch('Garder, Arvenel');
    await wait(399);
    await touch('Gardée, Arvenel');
    await touch('Suivre, Arvenel');
    expect(asked(run)).toEqual(['keep']);

    await wait(1);
    await touch('Gardée, Arvenel');
    expect(asked(run)).toEqual(['keep', 'unkeep']);
  });

  test('nor one that follows an action done late', async () => {
    let done: (value: boolean) => void = () => undefined;
    const run = aRun(({ key }) =>
      key === 'keep' ? new Promise((resolve) => (done = resolve)) : Promise.resolve(true),
    );
    await show({ run });
    await touch('Garder, Arvenel');
    await wait(1_000);
    await act(async () => done(true));
    await wait(399);
    await touch('Gardée, Arvenel');
    expect(asked(run)).toEqual(['keep']);

    await wait(1);
    await touch('Gardée, Arvenel');
    expect(asked(run)).toEqual(['keep', 'unkeep']);
  });

  test('done once another event is in front, an action is not felt and holds nothing', async () => {
    let done: (value: boolean) => void = () => undefined;
    const run = aRun(({ key }) =>
      key === 'keep' ? new Promise((resolve) => (done = resolve)) : Promise.resolve(true),
    );
    const { rerender } = await render(<Bar run={run} storyKey="a" />);
    await touch('Garder, Arvenel');
    await wait(1_000);
    await rerender(<Bar run={run} storyKey="b" />);
    await act(async () => done(true));
    expect(vibrations()).toBe(0);

    await touch('Suivre, Arvenel');
    expect(asked(run)).toEqual(['keep', 'follow']);
  });

  test('nor is one felt once the bar has left', async () => {
    let done: (value: boolean) => void = () => undefined;
    const run = aRun(() => new Promise((resolve) => (done = resolve)));
    const { unmount } = await render(<Bar run={run} />);
    await touch('Garder, Arvenel');
    await unmount();
    await act(async () => done(true));
    expect(vibrations()).toBe(0);
  });

  test('nor one while the next card comes', async () => {
    const run = aRun();
    const { rerender } = await render(<Bar run={run} waits />);
    await touch('Pas pour moi, Arvenel');
    expect(asked(run)).toEqual([]);

    await rerender(<Bar run={run} />);
    await touch('Pas pour moi, Arvenel');
    expect(asked(run)).toEqual(['dismiss']);
  });

  test('« Ne plus garder » that waits for an answer leaves the others free', async () => {
    const run = aRun(({ key }) =>
      key === 'unkeep' ? new Promise(() => undefined) : Promise.resolve(true),
    );
    await show({ run, state: { kept: keptAs(keptItem) } });
    await touch('Gardée, Arvenel');
    await wait(400);
    await touch('Suivre, Arvenel');
    expect(asked(run)).toEqual(['unkeep', 'follow']);
  });

  test('An action done is felt once, touched again while it is on its way', async () => {
    let done: (value: boolean) => void = () => undefined;
    const run = aRun(({ key }) =>
      key === 'unkeep' ? new Promise((resolve) => (done = resolve)) : Promise.resolve(true),
    );
    await show({ run, state: { kept: keptAs(keptItem) } });
    for (let i = 0; i < 3; i += 1) {
      await touch('Gardée, Arvenel');
      await wait(400);
    }
    expect(asked(run)).toEqual(['unkeep']);

    await act(async () => done(true));
    expect(vibrations()).toBe(1);
    await wait(400);
    await touch('Garder, Arvenel');
    expect(asked(run)).toEqual(['unkeep', 'keep']);
  });

  test('on its way for one event, an action answers for another', async () => {
    const run = aRun(({ key }) =>
      key === 'unkeep' ? new Promise(() => undefined) : Promise.resolve(true),
    );
    const state = { kept: keptAs(keptItem) };
    const { rerender } = await render(<Bar run={run} state={state} storyKey="a" />);
    await touch('Gardée, Arvenel');
    await wait(400);
    await rerender(<Bar run={run} state={state} storyKey="b" />);
    await touch('Gardée, Arvenel');
    expect(asked(run)).toEqual(['unkeep', 'unkeep']);
  });

  test('A press is seen with reduced motion, on the action alone and never on the glass', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show();
    const seen = () =>
      screen.getAllByTestId('bar-action-content').map((content) => styleOf(content).opacity);
    expect(seen()).toEqual([1, 1, 1, 1]);

    await holdPress(button('Suivre, Arvenel'));
    expect(seen()).toEqual([1, 0.6, 1, 1]);
    expect(styleOf(screen.getByTestId('glass')).opacity).toBeUndefined();
    expect(styleOf(button('Suivre, Arvenel')).opacity).toBeUndefined();

    await liftPress(button('Suivre, Arvenel'));
    await wait(200);
    expect(seen()).toEqual([1, 1, 1, 1]);
  });
});

describe('How they are laid', () => {
  const DONE = { kept: keptAs(keptItem), follow: FOLLOWED };

  test.each([
    ['the default text size, nothing done', 1, {}],
    ['the default text size, done', 1, DONE],
    ['the largest standard one, nothing done', 1.353, {}],
    ['the largest standard one, done', 1.353, DONE],
  ])('The four actions hold at every standard text size: %s', async (_case, scale, state) => {
    await setFontScale(scale);
    await show({ state });

    const all = within(screen.getByTestId('action-bar')).getAllByRole('button');
    expect(all).toHaveLength(4);
    for (const one of all) {
      expect(styleOf(one)).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: 0 });
      expect(Number(styleOf(one).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(within(one).getByText(/./).props.numberOfLines).toBeUndefined();
    }
  });

  test.each([
    ['the glass of iOS', true, 'light'],
    ['the glass of iOS', true, 'dark'],
    ['a surface with an edge', false, 'light'],
    ['a surface with an edge', false, 'dark'],
  ] as const)(
    'The actions of an event share one glass: %s, %s, %s',
    async (_name, glass, scheme) => {
      mockGlass = glass;
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      // One done, one that cannot be, two to do.
      await show({ state: { ...REFUSED, kept: keptAs(keptItem) } });
      const { colors } = themeFor(scheme);

      const grounds = screen.getAllByTestId('glass');
      expect(grounds).toHaveLength(1);
      expect(within(grounds[0]!).getAllByRole('button')).toHaveLength(4);
      expect(styleOf(grounds[0]!).backgroundColor).toBe(glass ? undefined : colors.surface);
      expect(styleOf(grounds[0]!).borderWidth).toBe(glass ? undefined : StyleSheet.hairlineWidth);
      const under = glass ? GLASS[scheme] : colors.surface;
      const read = screen.getAllByRole('button').map((one) => {
        expect(styleOf(one).backgroundColor).toBeUndefined();
        const { color } = StyleSheet.flatten(within(one).getByText(/./).props.style);
        return { color, on: contrast(String(color), under) };
      });
      expect(read.map(({ color }) => color)).toEqual([
        colors.success,
        colors.textMuted,
        colors.text,
        colors.text,
      ]);
      const [done, cannot, ...toDo] = read.map(({ on }) => on);
      // What can be touched is read; what cannot is paler, and still read.
      expect(Math.min(done!, ...toDo)).toBeGreaterThanOrEqual(4.5);
      expect(cannot).toBeGreaterThanOrEqual(4);
    },
  );

  test('At the largest texts the actions end the card, without a bar', async () => {
    await setFontScale(1.786);
    const run = await show({ state: REFUSED });
    expect(screen.queryByTestId('action-bar')).toBeNull();
    expect(screen.queryByTestId('glass')).toBeNull();
    expect(words()).toEqual(['Garder', 'Suivre', 'Pas pour moi', 'Non lue']);
    expect(muted('Suivre, Arvenel')).toBe(true);
    for (const one of screen.getAllByRole('button')) {
      expect(Number(styleOf(one).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }

    await touch('Garder, Arvenel');
    await touch('Gardée, Arvenel');

    expect(asked(run)).toEqual(['keep']);
    expect(vibrations()).toBe(1);
    expect(button('Gardée, Arvenel').props).toMatchObject({
      accessibilityHint: 'Ne plus garder',
      accessibilityState: { selected: true },
    });
  });
});

describe('A message stands above the bar', () => {
  const room = () =>
    Number(styleOf(screen.getByTestId('toast-room', { includeHiddenElements: true })).height);

  test.each([
    ['while it is there', {}, 1, 80],
    ['not once it went down', { gone: true }, 1, 0],
    ['nor behind another screen', { seen: false }, 1, 0],
    ['nor where the actions end the card', {}, 2, 0],
  ])('%s', async (_case, options, scale, height) => {
    await setFontScale(scale);
    await render(<Bar run={aRun()} {...options} saying />);
    await act(async () => undefined);
    expect(room()).toBe(height);
  });

  test('gone, it is neither touched nor read', async () => {
    await show({ gone: true });
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(
      screen.getByTestId('action-bar-way', { includeHiddenElements: true }).props.pointerEvents,
    ).toBe('none');
  });
});
