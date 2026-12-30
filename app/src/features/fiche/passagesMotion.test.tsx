// The passages of a fiche that lift, are written, and leave (fiche-passages design D10), on the app's real
// routes and the real engine of Reanimated. What they write is in `passages.test.tsx`.
import { Dimensions, StyleSheet, View } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is loaded
// after it.
import '@/features/fiche/editing/PassageLayer';
import '@/features/fiche/templates/PassageEntry';
import '@/ui/art/MarginStroke';
import '@/ui/art/MascotPeek';
import '@/ui/motion/Entrance';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import { IPHONE } from '@/features/fiche/__fixtures__/ending';
import { ANALYZED_AT, recipeExample, tipExample } from '@/features/fiche/__fixtures__/fiche';
import {
  addAfter,
  fieldOf,
  focusedFields,
  forgetFocusedFields,
  marks,
  openPassages,
  passage,
  removedLines,
  template,
  touch,
  typeIn,
} from '@/features/fiche/__fixtures__/passageChange';
import { button, layer, settleLayer } from '@/features/fiche/__fixtures__/titleChange';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  chooseFromMenu,
  layOutFiche,
  moveKeyboard,
  press,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { resetSettings, tellSetting } from '@/testing/settings';
import { movements, PEEK } from '@/ui/motion/movements';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const STEPS = tipExample().steps;

type Box = { x: number; y: number; width: number; height: number };
const PLACE: Box = { x: 58, y: 320, width: 319, height: 44 };
/** Where iOS has the passages of the fiche, in their order; every other view is at the corner of the screen. */
function placePassages(at: (index: number) => Partial<Box> = () => ({})): void {
  jest
    .spyOn(
      (View as unknown as { prototype: { getBoundingClientRect: () => Box } }).prototype,
      'getBoundingClientRect',
    )
    .mockImplementation(function (this: { props?: Record<string, unknown> }) {
      // What VoiceOver changes is a passage: the title aside, and an ingredient, whose words alone lift.
      const actions = this.props?.accessibilityActions as { name: string }[] | undefined;
      if (this.props?.accessibilityRole === 'header' || !lifts(this.props?.style, actions)) {
        return { x: 0, y: 0, width: 0, height: 0 };
      }
      const index = seen.get(this) ?? seen.size;
      seen.set(this, index);
      return { ...PLACE, ...at(index) };
    });
}
/** The view of a passage has its opacity, for the layer to take its place. */
const lifts = (style: unknown, actions: { name: string }[] | undefined) =>
  actions?.some(({ name }) => name === 'remove') === true ||
  (actions === undefined &&
    Object.keys(StyleSheet.flatten(style as object) ?? {}).join() === 'opacity');
const seen = new Map<object, number>();

const card = () => screen.getByTestId('lifted-passage', hidden);
function cardNow(): { y: number; scale: number; opacity: number; shadow: number; veil: number } {
  const { transform, opacity } = drawnStyle(card());
  const [{ translateY }, { scale }] = transform as unknown as [
    { translateY: number },
    { scale: number },
  ];
  return {
    y: Number(styleOf(card()).top) + Number(styleOf(card()).paddingVertical) + translateY,
    scale,
    opacity: Number(opacity ?? 1),
    shadow: Number(drawnStyle(screen.getByTestId('lifted-passage-ground', hidden)).opacity),
    veil: Number(drawnStyle(screen.getByTestId('passage-veil', hidden)).opacity),
  };
}
const LARGER = 1 + 4 / (PLACE.width + 16);
const FRAMES = 40;
const strokes = () => template().queryAllByTestId('margin-stroke-frame', hidden);
const drawnPart = () => {
  const [step] = drawnStyle(strokes()[0]!).transform as unknown as [{ translateY: string }];
  return 1 + parseFloat(step.translateY) / 100;
};
/** iOS lays the card out again, higher or not. */
const layOutCard = (height: number) =>
  fireEvent(card(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 335, height } } });

async function open(...asked: Parameters<typeof openPassages>) {
  const app = await openPassages(...asked);
  await layOutFiche({ templateBottom: 3_000, titleBottom: 361, ...IPHONE });
  return app;
}
const window = Dimensions.get('window');

beforeEach(async () => {
  forgetFocusedFields();
  resetSettings();
  seen.clear();
  await setFontScale(1);
  await act(async () =>
    Dimensions.set({ window: { ...window, height: IPHONE.height, fontScale: 1 } }),
  );
  placePassages();
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('A passage lifts as the title does', () => {
  test('from its very place, by its size and its shadow alone, and back to it', async () => {
    await open(tipExample());
    await fireEvent.press(template().getByText(STEPS[0]!));
    expect(cardNow()).toEqual({ y: PLACE.y, scale: 1, opacity: 1, shadow: 0, veil: 0 });
    expect(styleOf(card())).toMatchObject({ left: PLACE.x - 8, width: PLACE.width + 16 });
    expect(styleOf(passage(STEPS[0]!)).opacity).toBe(0);

    await advance(movements.enter.duration + FRAMES);
    expect(cardNow()).toEqual({ y: PLACE.y, scale: LARGER, opacity: 1, shadow: 1, veil: 0.68 });

    placePassages(() => ({ y: 290 }));
    await fireEvent.press(button('Fermer'));
    await advance(FRAMES + movements.enter.duration);
    expect(cardNow()).toMatchObject({ y: 290, scale: 1, shadow: 0, veil: 0 });
    await settleLayer();
    expect(layer()).toBeNull();
    expect(styleOf(passage(STEPS[0]!)).opacity).toBe(1);
  });

  test('The menu lifts the first passage on the screen', async () => {
    await open(tipExample());
    // The two first ones are above the bar of iOS.
    placePassages((index) => ({ y: -200 + index * 180 }));
    await chooseFromMenu('Modifier un passage');
    await settle();
    // -200 and -20 are over it, 160 is the first under it.
    expect(cardNow().y).toBe(160);
    expect(within(layer()!).getByRole('button', { name: 'Modifier' })).toBeVisible();
  });
});

describe('The two fields of an ingredient', () => {
  const start = async () => {
    await open(recipeExample());
    await touch('200 g spaghetti');
    await settle();
    await press(button('Modifier'));
  };
  const formGround = () => screen.getByTestId('lifted-passage-form-ground', hidden);

  test('come on a ground that fades in, and that fades out as it was high', async () => {
    await start();
    await layOutCard(110);
    const coming = formGround().queryAll(({ props }) => props.style !== undefined)[0];
    expect(givenAnimation(coming!)).toMatchObject({
      animationName: { from: { opacity: 0 } },
      animationDuration: movements.fade.duration,
    });
    expect(styleOf(formGround()).opacity).toBe(1);

    await press(button('Annuler'));
    expect(styleOf(formGround())).toMatchObject({ height: 110, opacity: 0 });
    await settleLayer();
    expect(layer()).toBeNull();
  });

  test('do not move the card at once where it has no room', async () => {
    placePassages(() => ({ y: 640 }));
    await start();
    await moveKeyboard(336);
    await settle();
    const before = cardNow().y;
    await layOutCard(140);
    expect(cardNow().y).toBe(before);
    await advance(movements.enter.duration / 2);
    const half = cardNow().y;
    expect(half).toBeLessThan(before);
    await advance(movements.enter.duration);
    expect(cardNow().y).toBeLessThan(half);
  });
});

describe('The keyboard comes once all is still', () => {
  const form = () => Number(drawnStyle(screen.getByTestId('passage-form', hidden)).opacity);
  const words = () => screen.queryByTestId('passage-form-words', hidden);
  const { duration } = movements.press;

  test('the words are there until the form is, then leave as the first field takes it', async () => {
    await open(recipeExample());
    await touch('200 g spaghetti');
    await settle();
    await fireEvent.press(button('Modifier'));
    expect(within(words()!).getByText('200 g spaghetti', hidden)).toBeTruthy();
    expect(words()!.props.accessibilityElementsHidden).toBe(true);
    expect([form(), drawnStyle(words()!).opacity]).toEqual([0, 1]);

    await advance(duration / 2);
    // The two together are never nothing.
    expect(form()).toBeGreaterThan(0);
    expect(form() + Number(drawnStyle(words()!).opacity)).toBeCloseTo(1, 5);
    expect(focusedFields()).toEqual([]);

    await advance(duration / 2 + FRAMES);
    expect(form()).toBe(1);
    expect(words()).toBeNull();
    // Nor is there anything left of the actions, that a held screen would show.
    expect(screen.queryByTestId('passage-actions', hidden)).toBeNull();
    expect(focusedFields()).toEqual(['Quantité']);
    await settle(400);
    expect(focusedFields()).toEqual(['Quantité']);
  });

  test.each([
    ['a text', 'Modifier', 'Passage'],
    ['an annotation', 'Annoter', 'Annotation'],
    ['an addition', 'Ajouter', 'Passage'],
  ])('for %s too, in 150 ms at most', async (_, action, label) => {
    expect(duration).toBeLessThanOrEqual(150);
    await open(tipExample());
    await touch(STEPS[0]!);
    await settle();
    await fireEvent.press(button(action));
    await advance(duration / 2);
    expect(focusedFields()).toEqual([]);
    expect(fieldOf(label)!.props.autoFocus).toBeUndefined();
    await advance(duration / 2 + FRAMES);
    expect(focusedFields()).toEqual([label]);
  });

  test('for an ingredient that is added, on a card that has come', async () => {
    await open(recipeExample());
    await touch('200 g spaghetti');
    await settle();
    await fireEvent.press(button('Ajouter'));
    await advance(duration + FRAMES);
    expect(focusedFields()).toEqual(['Quantité']);
    // Nearly all there when the keyboard is asked for: a held screen shows no ghost.
    expect(
      Number(drawnStyle(screen.getAllByTestId('lifted-passage', hidden)[0]!).opacity),
    ).toBeGreaterThan(0.95);
    await settle(400);
    expect(drawnStyle(card()).opacity).toBe(1);
    expect(form()).toBe(1);
  });

  test('a layer closed before then opens none', async () => {
    await open(tipExample());
    await touch(STEPS[0]!);
    await settle();
    await fireEvent.press(button('Modifier'));
    await advance(duration / 2);
    await fireEvent.press(button('Annuler'));
    await settleLayer();
    expect(layer()).toBeNull();
    expect(focusedFields()).toEqual([]);
  });

  test('with reduced motion, after the next frame', async () => {
    await open(recipeExample());
    await act(async () => tellSetting('reduceMotionChanged', true));
    await touch('200 g spaghetti');
    await settle();
    await fireEvent.press(button('Modifier'));
    expect(focusedFields()).toEqual([]);
    await advance(FRAMES);
    expect(form()).toBe(1);
    expect(words()).toBeNull();
    expect(focusedFields()).toEqual(['Quantité']);
  });
});

describe('A card opened from a passage that is lifted', () => {
  test('comes under it on the same veil, and lands on the text of the annotation', async () => {
    await open(tipExample());
    await touch(STEPS[0]!);
    await settle();
    await fireEvent.press(button('Annoter'));
    const [comes, leaves] = screen.getAllByTestId('lifted-passage', hidden);
    const veils = () =>
      screen.getAllByTestId('passage-veil', hidden).map((veil) => drawnStyle(veil).opacity);
    // One veil, never paler nor darker.
    expect(veils()).toEqual([0.68]);
    expect(Number(styleOf(comes!).top)).toBeGreaterThan(PLACE.y + PLACE.height);
    expect(Number(drawnStyle(comes!).opacity)).toBe(0);
    expect(Number(drawnStyle(leaves!).opacity)).toBe(1);
    expect(styleOf(passage(STEPS[0]!)).opacity).toBe(1);

    await advance(FRAMES + movements.enter.duration);
    expect(veils()[0]).toBe(0.68);
    await settle(movements.leave.duration + FRAMES);
    expect(screen.getAllByTestId('lifted-passage', hidden)).toHaveLength(1);
    expect(Number(drawnStyle(card()).opacity)).toBe(1);

    await typeIn('Trop chaud.', 'Annotation');
    await fireEvent(button("C'est bon"), 'layout', {
      nativeEvent: { layout: { x: 180, y: 5, width: 175, height: 48 } },
    });
    await settle(1_100);
    const mascotAbove = () =>
      PEEK.frame -
      Number(drawnStyle(screen.getByTestId('mascot-peeking', hidden)).transform![0]!.translateY);
    expect(mascotAbove()).toBeCloseTo(PEEK.eyes, 0);
    await fireEvent.press(button("C'est bon"));
    await settle(FRAMES);
    const wave = () => within(screen.getByTestId('passage-note-line', hidden));
    const unrolled = () => styleOf(wave().getByTestId('unrolled', hidden)).transform;
    // Drawn once its card has landed.
    expect(unrolled()).toEqual([{ translateX: '-100%' }]);
    await advance(120);
    // It jumps for an annotation as for a title.
    expect(mascotAbove()).toBeGreaterThan(PEEK.whole);
    await settleLayer();
    expect(layer()).toBeNull();
    expect(unrolled()).toEqual([{ translateX: '0%' }]);
  });

  test('given up, it fades where it is', async () => {
    await open(tipExample());
    await touch(STEPS[0]!);
    await settle();
    await press(button('Ajouter'));
    await settle(400);
    await fireEvent.press(button('Annuler'));
    await advance(FRAMES + movements.enter.duration / 3);
    const now = cardNow();
    expect(now.scale).toBe(LARGER);
    expect(now.opacity).toBeGreaterThan(0);
    expect(now.opacity).toBeLessThan(1);
    await settleLayer();
    expect(layer()).toBeNull();
  });
});

describe('What comes back in a list', () => {
  /** The step a view draws, as it is written. */
  const stepIn = (children: unknown): string | undefined =>
    Array.isArray(children)
      ? children.map(stepIn).find((text) => text !== undefined)
      : (children as { props?: { text?: string } } | null)?.props?.text;
  /** Where iOS has the steps, the ones under the first being pushed by what is in its place. */
  const placeSteps = (first: () => number) =>
    jest
      .spyOn(
        (View as unknown as { prototype: { getBoundingClientRect: () => Box } }).prototype,
        'getBoundingClientRect',
      )
      .mockImplementation(function (this: { props?: Record<string, unknown> }) {
        const rank = STEPS.indexOf(stepIn(this.props?.children) ?? '');
        return { ...PLACE, y: rank < 1 ? 100 : 100 + first() + (rank - 1) * 52 };
      });
  const line = (step: string) => {
    let view = passage(step.replaceAll('**', '')).parent;
    while (view !== null && view.props.testID !== 'passage-line') {
      view = view.parent;
    }
    return view!;
  };

  test('makes the lines under it go to their new place, and nothing else', async () => {
    await open(tipExample());
    await touch(STEPS[0]!);
    await press(button('Retirer'));
    await settleLayer();

    placeSteps(() => (removedLines().length > 0 ? 44 : 87));
    await press(within(removedLines()[0]!).getByRole('button', { name: 'Remettre' }));
    expect(removedLines()).toEqual([]);
    for (const step of STEPS.slice(1)) {
      expect(givenAnimation(line(step))).toMatchObject({
        animationName: {
          from: { transform: [{ translateY: -43 }] },
          to: { transform: [{ translateY: 0 }] },
        },
        animationDuration: movements.makeWay.duration,
      });
    }
    expect(givenAnimation(line(STEPS[0]!))).toBeNull();
  });

  test('at once with reduced motion', async () => {
    await open(tipExample());
    await act(async () => tellSetting('reduceMotionChanged', true));
    await touch(STEPS[0]!);
    await press(button('Retirer'));
    await settleLayer();
    placeSteps(() => (removedLines().length > 0 ? 44 : 87));
    await press(within(removedLines()[0]!).getByRole('button', { name: 'Remettre' }));
    expect(givenAnimation(line(STEPS[1]!))).toBeNull();
  });
});

describe('What can be done with a lifted passage', () => {
  test('does not come out again when Reduce Motion is turned off', async () => {
    await open(tipExample());
    await touch(STEPS[0]!);
    await settle();
    const actions = () => screen.getByTestId('passage-actions', hidden);
    expect(givenAnimation(actions())).not.toBeNull();
    await act(async () => tellSetting('reduceMotionChanged', true));
    expect(givenAnimation(actions())).toBeNull();
    await act(async () => tellSetting('reduceMotionChanged', false));
    expect(givenAnimation(actions())).toBeNull();
  });
});

describe('A passage removed', () => {
  test('fades where it is, as the line that puts it back comes in', async () => {
    await open(tipExample());
    await touch(STEPS[1]!.replaceAll('**', ''));
    await settle();
    await press(button('Retirer'));
    expect(removedLines()).toHaveLength(1);
    expect(givenAnimation(removedLines()[0]!.parent!)).toMatchObject({
      animationName: { from: { opacity: 0 } },
      animationDuration: movements.enter.duration,
    });
    await advance(FRAMES + movements.enter.duration / 3);
    const now = cardNow();
    expect(now).toMatchObject({ y: PLACE.y, scale: LARGER });
    expect(now.opacity).toBeGreaterThan(0);
    expect(now.opacity).toBeLessThan(1);
    expect(layer()!.props.pointerEvents).toBe('none');
    await settleLayer();
    expect(layer()).toBeNull();

    await press(within(removedLines()[0]!).getByRole('button', { name: 'Remettre' }));
    const back = passage(STEPS[1]!.replaceAll('**', ''));
    let entered = back.parent;
    while (entered !== null && givenAnimation(entered) === null) {
      entered = entered.parent;
    }
    expect(givenAnimation(entered!)).toMatchObject({
      animationName: { from: { opacity: 0 } },
      animationDuration: movements.enter.duration,
    });
  });

  describe('leaves its room to what is under it', () => {
    /** Each line is 80 points high, 88 after the one before. */
    const placeLines = () =>
      jest
        .spyOn(
          (View as unknown as { prototype: { getBoundingClientRect: () => Box } }).prototype,
          'getBoundingClientRect',
        )
        .mockImplementation(function (this: { props?: Record<string, unknown> }) {
          const all = template().queryAllByTestId('passage-line', hidden);
          const rank = all.findIndex(({ props }) => props.children === this.props?.children);
          return { ...PLACE, y: 100 + 88 * Math.max(rank, 0), height: 80 };
        });
    const freed = () => template().queryByTestId('passage-freed', hidden);

    test('that folds, whole at its first image', async () => {
      await open(tipExample());
      await touch(STEPS[0]!);
      placeLines();
      await press(button('Retirer'));
      expect(removedLines()).toHaveLength(1);
      expect(freed()).not.toBeNull();
      expect(freed()!.props.accessibilityElementsHidden).toBe(true);
      await settle(movements.unfold.duration + 100);
      expect(freed()).toBeNull();
      expect(removedLines()).toHaveLength(1);
    });

    test('a line that the user added too, under the one before it', async () => {
      await open(tipExample());
      await addAfter(STEPS[0]!, 'Rincer.');
      await settleLayer();
      await touch('Rincer.');
      placeLines();
      await press(button('Retirer'));
      expect(template().queryByText('Rincer.', hidden)).toBeNull();
      expect(freed()).not.toBeNull();
      await settle(movements.fold.duration + 100);
      expect(freed()).toBeNull();
    });

    test('at once with reduced motion', async () => {
      await open(tipExample());
      await act(async () => tellSetting('reduceMotionChanged', true));
      await touch(STEPS[0]!);
      placeLines();
      await press(button('Retirer'));
      expect(removedLines()).toHaveLength(1);
      expect(freed()).toBeNull();
    });
  });

  test('of another day is simply there, as a stroke is', async () => {
    const item = { analyzed_at: ANALYZED_AT };
    const step = (index: number) => ({ path: `steps/${index}`, text: STEPS[index]! });
    await open(tipExample(), {
      passages: [
        aPassage(item, step(0), null, { change: 'removed' }),
        aPassage(item, step(2), 'Rincer.'),
      ],
    });
    expect(givenAnimation(removedLines()[0]!.parent!)).toBeNull();
    expect(drawnPart()).toBe(1);
  });
});

describe('The stroke in the margin', () => {
  test('is drawn once the passage has landed, once', async () => {
    await open(tipExample());
    await touch(STEPS[0]!);
    await press(button('Modifier'));
    await typeIn('Tiédir.');
    await press(button("C'est bon"));
    expect(strokes()).toHaveLength(1);
    await advance(100);
    expect(drawnPart()).toBe(0);
    await advance(movements.enter.duration + movements.inked.duration + FRAMES);
    expect(drawnPart()).toBe(1);
    await settleLayer();
    expect(marks()).toHaveLength(1);

    // Another one leaves it as it is.
    await touch(STEPS[2]!);
    await press(button('Fermer'));
    await settleLayer();
    expect(drawnPart()).toBe(1);
  });
});

test('Reduced motion moves nothing', async () => {
  await open(recipeExample());
  await act(async () => tellSetting('reduceMotionChanged', true));
  await fireEvent.press(template().getByText('200 g spaghetti'));
  expect(cardNow()).toMatchObject({ y: PLACE.y, scale: LARGER, veil: 0 });
  await advance(movements.fade.duration + FRAMES);
  expect(cardNow().veil).toBe(0.68);
  await press(button('Modifier'));
  await layOutCard(120);
  await typeIn('250 g', 'Quantité');
  await press(button("C'est bon"));
  expect(drawnPart()).toBe(1);
  await settleLayer();
  expect(layer()).toBeNull();

  await touch('250 g spaghetti');
  await press(button('Retirer'));
  // Only what fades does.
  expect(givenAnimation(removedLines()[0]!.parent!)).toMatchObject({
    animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
    animationDuration: movements.fade.duration,
  });
  expect(JSON.stringify(givenAnimation(removedLines()[0]!.parent!))).not.toContain('transform');
  await settleLayer();
  expect(layer()).toBeNull();
  expect(textOf(template().getAllByRole('checkbox')[0]!)).toMatch(/citron/);
});
