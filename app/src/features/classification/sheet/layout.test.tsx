// How « Ranger » is laid out (filing-sheet design D6): its kinds and its field over the list, its
// button at the bottom, all of it in what scrolls at the accessibility sizes. On the real engine of
// Reanimated, for what moves.
import {
  AccessibilityInfo,
  Animated,
  DeviceEventEmitter,
  ScrollView,
  TextInput,
  View,
  type ViewProps,
} from 'react-native';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it.
import '@/ui/motion/Entrance';
import '@/ui/motion/Rise';

import { act, fireEvent, screen } from 'expo-router/testing-library';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  moveKeyboard,
  press,
  scrollCommands,
  setHeaderHeight,
  setSafeArea,
  settle,
  styleOf,
  within,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import * as card from '../__fixtures__/categoryCard';
import { patches } from '../__fixtures__/followedItem';
import {
  anItemIn,
  button,
  category,
  check,
  CUISINE,
  DEEP,
  DEV,
  field,
  filed,
  isShown,
  kind,
  labels,
  list,
  move,
  openKind,
  save,
  showSheet,
  takeOut,
  typeText,
  unfold,
} from './__fixtures__/filingSheet';

jest.unmock('react-native-reanimated');

const { spacing, sizes } = tokens;
const THIRTY = Array.from({ length: 30 }, (_, index) =>
  aCategory(index + 1, `Rayon ${String(index + 1).padStart(2, '0')}`),
);

const scroll = () => screen.getByTestId('filing-sheet');
const room = () => {
  const { paddingTop, paddingBottom } = styleOf(screen.getByTestId('filing-content'));
  return { top: Number(paddingTop), bottom: Number(paddingBottom) };
};
/** The keyboard is there, as iOS tells it once it is. */
const showKeyboard = () =>
  act(async () => {
    DeviceEventEmitter.emit('keyboardDidShow', {
      endCoordinates: { screenX: 0, screenY: 538, width: 402, height: 336 },
    });
  });
const layOut = (testID: string, height: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 402, height } },
  });

beforeEach(async () => {
  resetReducedMotion();
  await setFontScale(1);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('The sheet is usable with the keyboard', () => {
  test('Nothing is hidden by the keyboard nor by the button', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await setSafeArea({ bottom: 34, height: 874 });
    await setHeaderHeight(70);
    await layOut('filing-head', 70 + 140);
    await layOut('filing-bar', 56);

    // The kinds and the field are over the list, after it, and the list starts under them.
    expect(screen.getByTestId('filing-head').parent).toBe(scroll().parent);
    for (const over of [
      kind('Catégorie'),
      button('Retirer Rayon 01'),
      field(),
      button('Ranger dans Rayon 01'),
    ]) {
      expect(list().queryByLabelText(String(over.props.accessibilityLabel))).toBeNull();
    }
    // Well below its fade: at rest, the first line is as readable as the others.
    const fade = screen.getByTestId('filing-head-fade', { includeHiddenElements: true });
    expect(room().top).toBe(140 + Number(styleOf(fade).height) + spacing.lg);
    // As high as the button, above the home indicator, which iOS keeps by itself.
    expect(room().bottom).toBe(56 + spacing.lg);
    // What scrolls is shown between the two.
    expect(scroll().props.scrollIndicatorInsets).toEqual({ top: 140 + spacing.md, bottom: 56 });

    await moveKeyboard(336);
    expect(room().bottom).toBe(336 + spacing.lg);
    await moveKeyboard(0);
    expect(room().bottom).toBe(56 + spacing.lg);
  });

  test('before it is laid out, the list has nearly its place', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });

    // The kinds, a line of chips, the field.
    expect(room().top).toBeGreaterThan(110 + 62);
    expect(room().top).toBeLessThan(160 + 62);
  });

  test('it has one height: a keyboard over half a sheet leaves no list', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });

    const shown = screen.root?.queryAll((node) => node.type === 'RNSModalScreen') ?? [];
    expect(shown.map((sheet) => sheet.props.sheetAllowedDetents)).toEqual([[1]]);
  });

  test('the fade is right under the head, and lets the touches through to the list', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });

    const fade = screen.getByTestId('filing-head-fade', { includeHiddenElements: true });
    expect(fade.props.pointerEvents).toBe('none');
    // Right under the head: `100%` of React Native is that of its parent without its padding, and the
    // fade would be drawn over the kinds.
    expect(styleOf(fade).top).toBe('100%');
    const around = Object.keys(styleOf(fade.parent!));
    expect(around.filter((name) => name.startsWith('padding'))).toEqual([]);
  });

  test('a scroll closes the keyboard, a touch on a row does not wait for it', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });

    expect(scroll().props).toMatchObject({
      contentInsetAdjustmentBehavior: 'automatic',
      keyboardDismissMode: 'interactive',
      keyboardShouldPersistTaps: 'handled',
      // Its top is under the bar, above zero.
      scrollToOverflowEnabled: true,
    });
    expect(scroll().props.automaticallyAdjustKeyboardInsets).toBeFalsy();
  });

  test('every target is 44 points', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });

    for (const control of [
      kind('Catégorie'),
      kind('Type'),
      kind('Tags'),
      button('Nouvelle catégorie'),
    ]) {
      expect(Number(styleOf(control).minHeight)).toBeGreaterThanOrEqual(sizes.target);
    }
    expect(Number(styleOf(field()).minHeight)).toBeGreaterThanOrEqual(sizes.target);
  });

  test('a kind holds its value on one line', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });

    expect(within(kind('Catégorie')).getByText('Rayon 01').props.numberOfLines).toBe(1);
  });
});

describe('A category chosen in what the field finds is shown in its place', () => {
  /** A sheet 874 points high: 70 of bar, 140 of head, 56 at the bottom under the button. */
  const layOutSheet = async () => {
    await setSafeArea({ bottom: 34, height: 874 });
    await setHeaderHeight(70);
    await layOut('filing-head', 70 + 140);
    await layOut('filing-bar', 56);
    await layOut('filing-sheet', 874);
  };
  /** Says where the rows are, 48 points each, in a list 3000 high scrolled by `scrolled`. */
  const placeRows = (tops: Record<string, number>, scrolled: number) =>
    jest
      .spyOn(
        (View as unknown as { prototype: { getBoundingClientRect: () => object } }).prototype,
        'getBoundingClientRect',
      )
      .mockImplementation(function (this: { props: ViewProps }) {
        const { testID, accessibilityLabel = '' } = this.props;
        const top = testID === 'category' ? tops[accessibilityLabel.split(', ')[0]!] : undefined;
        const isContent = testID === 'filing-content';
        return {
          x: 0,
          y: (top ?? 0) - scrolled,
          width: 402,
          height: isContent ? 3_000 : top === undefined ? 0 : 48,
        };
      });

  test('a third of the way down what is seen, wherever the list was', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await layOutSheet();
    await typeText('rayon 20');
    placeRows({ 'Rayon 20': 1_500 }, 400);
    scrollCommands();

    await move('Rayon 20');

    // Seen from 222, under the head and its fade, to 768, over the button and the home indicator.
    expect(scrollCommands()).toEqual([{ y: 1_500 - 222 - (768 - 222) / 3, animated: false }]);
  });

  test('a row half behind the button is not in sight', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await layOutSheet();
    await typeText('rayon 13');
    // At the top of the list, it goes from 750 to 798, and the button starts at 784.
    placeRows({ 'Rayon 13': 680 }, 0);
    scrollCommands();

    await move('Rayon 13');

    expect(scrollCommands()).toEqual([{ y: 680 - 222 - (768 - 222) / 3, animated: false }]);
  });

  test('the last one stops above the button too', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await layOutSheet();
    await typeText('rayon 30');
    // The content ends at 3000, its last margin (56 + 16) included.
    placeRows({ 'Rayon 30': 3_000 - 72 - 48 }, 0);
    scrollCommands();

    await move('Rayon 30');

    // At the end iOS allows, the home indicator included: its bottom is at 768, above the button.
    expect(scrollCommands()).toEqual([{ y: 3_000 + 34 - 874, animated: false }]);
  });

  test('once the keyboard has left, with the room it had under the list', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await layOutSheet();
    await moveKeyboard(336);
    await typeText('rayon 20');
    scrollCommands();

    await move('Rayon 20');
    expect(scrollCommands()).toEqual([]);

    await moveKeyboard(0);
    expect(scrollCommands()).toHaveLength(1);
  });
});

describe('The chips take their room over the list', () => {
  const HEAD = 70 + 200;
  const LINE = 52;
  /** The sheet laid out, its list scrolled to `y`. */
  const scrolledTo = async (y: number) => {
    await setHeaderHeight(70);
    await layOut('filing-head', HEAD);
    await fireEvent.scroll(scroll(), { nativeEvent: { contentOffset: { x: 0, y } } });
    scrollCommands();
  };

  test('A row touched does not move when the chips take a line', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await scrolledTo(300);
    const before = room().top;

    await check('Rayon 05', 'Rayon 06');
    await layOut('filing-head', HEAD + LINE);
    expect(room().top).toBe(before + LINE);
    expect(scrollCommands()).toEqual([{ y: 300 + LINE, animated: false }]);

    // Nor when they give it back.
    await check('Rayon 05', 'Rayon 06');
    await layOut('filing-head', HEAD);
    expect(scrollCommands()).toEqual([{ y: 300, animated: false }]);
  });

  test('never above its top', async () => {
    await showSheet(anItemIn(1, [5, 6]), { categories: THIRTY });
    await scrolledTo(-70);

    await takeOut('Rayon 05');
    await layOut('filing-head', HEAD - LINE);

    expect(scrollCommands()).toEqual([{ y: -70, animated: false }]);
  });

  test('what is found starts under the head, whatever room the chips leave', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await scrolledTo(300);

    await typeText('rayon');
    expect(scrollCommands()).toEqual([{ y: -70, animated: false }]);
    await layOut('filing-head', HEAD - LINE);
    await typeText('');
    await layOut('filing-head', HEAD);

    expect(scrollCommands()).toEqual([{ y: -70, animated: false }]);
  });

  test('one found is shown under the chips, back with it', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await scrolledTo(0);
    await typeText('rayon 20');
    await layOut('filing-head', HEAD - LINE);
    scrollCommands();

    await move('Rayon 20');
    scrollCommands();
    await layOut('filing-head', HEAD);

    // Placed again, now that the head has its height.
    expect(scrollCommands()).toHaveLength(1);
    await check('Rayon 05');
    await layOut('filing-head', HEAD + LINE);
    expect(scrollCommands()).toMatchObject([{ animated: false }]);
  });

  test('before they are laid out, the list has nearly its place', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    const withChips = room().top;

    await openKind('Tags');

    expect(withChips - room().top).toBe(sizes.chip + spacing.md);
  });

  test('a chip is low, and its cross still 44 points, over its name alone', async () => {
    await showSheet(anItemIn(1, [5]), { categories: THIRTY });

    const [chip] = screen.getAllByTestId('filing-chip');
    expect(styleOf(chip!).minHeight).toBe(34);
    expect(styleOf(chip!).overflow).toBeUndefined();
    const cross = styleOf(button('Retirer Rayon 01'));
    expect(cross).toMatchObject({ width: sizes.target, height: sizes.target });
    // It takes no height of its own, and what it takes from the name is out of its frame.
    expect(Number(cross.marginVertical) * 2 + sizes.target).toBe(sizes.chip);
    expect(Number(cross.marginLeft)).toBeLessThan(0);
    // The crosses of two lines never meet: a line every 44 points.
    const { rowGap } = styleOf(screen.getByTestId('filing-chips'));
    expect(Number(rowGap) + sizes.chip).toBe(sizes.target);
    expect(within(chip!).getByText('principale')).toBeVisible();
  });

  test('the keyboard of a card over the sheet moves nothing in it', async () => {
    await showSheet(anItemIn(1), { categories: THIRTY });
    await press(button('Nouvelle catégorie'));
    await settle();
    const field = { measureInWindow: () => undefined };
    jest
      .spyOn(TextInput.State, 'currentlyFocusedInput')
      .mockReturnValue(
        field as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>,
      );
    // What a field is brought in sight in: React Native's jest setup answers for every list.
    const { getNativeScrollRef: asked } = (
      ScrollView as unknown as { prototype: { getNativeScrollRef: jest.Mock } }
    ).prototype;
    asked.mockClear();

    await showKeyboard();
    expect(asked).not.toHaveBeenCalled();

    // Its own field, it does.
    await press(button('Annuler'));
    await settle();
    asked.mockClear();
    await showKeyboard();
    expect(asked).toHaveBeenCalled();
    // The module of React Native keeps it from one test to the next.
    await act(async () => {
      DeviceEventEmitter.emit('keyboardDidHide', {});
    });
  });
});

describe('At the accessibility sizes', () => {
  test('At the largest text sizes everything scrolls', async () => {
    await setFontScale(3.571);
    const app = await showSheet(anItemIn(DEV), { categories: DEEP });

    expect(screen.queryByTestId('filing-bar')).toBeNull();
    expect(screen.queryByTestId('page-fade')).toBeNull();
    const kinds = ['Catégorie', 'Type', 'Tags'].map((label) =>
      list().getByRole('button', { name: new RegExp(`^${label}, `) }),
    );
    expect(styleOf(kinds[0]!.parent!).flexDirection).toBe('column');
    expect(list().getByLabelText('Chercher ou créer')).toBeVisible();
    // « Nouvelle » is under the field, on its own line.
    const more = list().getByRole('button', { name: 'Nouvelle catégorie' });
    expect(styleOf(more.parent!).flexDirection).toBe('column');
    expect(within(more.parent!).getByLabelText('Chercher ou créer')).toBeVisible();
    // The chips are under the kinds, one of them alone.
    expect(within(list().getByTestId('filing-chips')).getByText('Dev')).toBeVisible();
    expect(room()).toEqual({ top: spacing.sm, bottom: spacing.lg });

    await move('Cuisine');
    for (const text of allTexts(scroll())) {
      expect(text.props.numberOfLines).toBeUndefined();
    }
    await save('Ranger');

    expect(patches(app)).toEqual([filed(CUISINE)]);
  });

  test('typing leaves the field where it is, right above what it finds', async () => {
    await setFontScale(3);
    await showSheet(anItemIn(DEV), { categories: DEEP });
    scrollCommands();

    await typeText('cui');

    expect(labels()).toEqual(['Cuisine, 0 élément']);
    expect(scrollCommands()).toEqual([]);
  });

  test('the text size changed while it is open keeps the draft and what is typed', async () => {
    await showSheet(anItemIn(DEV), { categories: DEEP });
    await move('Cuisine');
    await typeText('mais');

    await setFontScale(3);

    expect(field().props.value).toBe('mais');
    expect(labels()).toEqual(['Maison, 0 élément']);
    expect(kind('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine');
  });
});

describe('What moves', () => {
  test('the choices of a kind rise into place when it is opened, not with the sheet', async () => {
    await showSheet(anItemIn(DEV), { categories: DEEP });
    expect(givenAnimation(screen.getByTestId('filing-choices'))).toBeNull();

    await openKind('Type');

    expect(givenAnimation(screen.getByTestId('filing-choices'))).not.toBeNull();
  });

  test('With reduced motion the sheet does not move', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await showSheet(anItemIn(CUISINE), { categories: DEEP });
    const timing = jest.spyOn(Animated, 'timing');

    await unfold('Tech');
    expect(isShown('Dev')).toBe(true);
    expect(category('Tech').props.accessibilityState).toMatchObject({ expanded: true });
    expect(timing).not.toHaveBeenCalled();
    expect(givenAnimation(screen.getByTestId('filing-bar'))).toBeNull();

    await press(kind('Type'));
    // It fades at most.
    const opened = givenAnimation(screen.getByTestId('filing-choices'));
    expect(JSON.stringify(opened)).not.toContain('transform');
    await press(kind('Catégorie'));
    await check('Maison');
    expect(button('Ranger dans Cuisine et Maison')).toBeVisible();

    // And a category created.
    app.writes.answer(writeAnswers.created(aCategory(40, 'Jardinage', { parent_id: CUISINE })));
    await press(button('Nouvelle catégorie'));
    await settle();
    await card.type('Nom', 'Jardinage');
    await card.pressAction();
    expect(category('Jardinage').props.accessibilityState.checked).toBe(true);
    expect(timing).not.toHaveBeenCalled();
    expect(givenAnimation(screen.getByTestId('filing-bar'))).toBeNull();
    expect(screen.queryByTestId('category-flight', { includeHiddenElements: true })).toBeNull();
  });
});
