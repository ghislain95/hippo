// The scene of Aujourd'hui on the app's real routes (today-scene design D1, D4, D5, D12): its look, its
// room, its bar and what VoiceOver reads of it.
import { act, screen } from 'expo-router/testing-library';
import { Dimensions, processColor } from 'react-native';
import * as ReactNative from 'react-native';

import { DAY } from '@/features/edition/__fixtures__/edition';
import {
  aCategory,
  aContentType,
  anEdition,
  anItem,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { at, TITLE } from '@/features/review/__fixtures__/review';
import { phoneInTokyo } from '@/testing/phoneInUtc';
import {
  goBack,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  statusBar,
  styleOf,
  textOf,
  topBar,
  topBarItems,
  topScrollEdge,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import { mascotPoses } from '@/ui/art/mascotPoses';
import tokens from '@/ui/theme/tokens.json';

import { lookOf, ON_WATER, type Moment } from './moments';

/** React Native's own reading of a gradient: one it does not understand is dropped, with no error. */
const { default: readGradient } = jest.requireActual<{
  default: (value: string) => { colorStops: { color: unknown }[] }[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

type Node = NonNullable<typeof screen.root>;

const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];
const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const setWindow = (changes: Partial<typeof window>) =>
  act(async () => Dimensions.set({ window: { ...window, ...changes } }));

let mockScheme: 'light' | 'dark' = 'light';

beforeEach(async () => {
  mockScheme = 'light';
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockScheme);
  await setWindow({ width: 393, height: 852, fontScale: 1 });
});

afterEach(async () => {
  await setWindow({});
  jest.restoreAllMocks();
  await tearDown();
});

const today = () => inTab('today');
const drawn = (testID: string) => today().getByTestId(testID, hidden);
const style = (testID: string) => styleOf(drawn(testID));
const PARIS = '+01:00';

const showAt = (time: string, options: AppOptions = {}) =>
  renderApp({ content: {}, now: `2026-12-07T${time}:00${PARIS}`, ...options });

/** The moment and the theme whose colours the whole scene has. */
function lookShown(): [Moment, 'light' | 'dark'] | null {
  const colours = {
    sky: style('scene-sky').backgroundColor,
    far: style('wave-far-water').tintColor,
    middle: style('wave-middle-water').tintColor,
    near: style('wave-near-water').tintColor,
  };
  for (const moment of ['night', 'dawn', 'morning', 'afternoon', 'evening', 'dusk'] as const) {
    const { sky, sea } = lookOf(moment, mockScheme);
    if (JSON.stringify(colours) === JSON.stringify({ sky: sky.top, ...sea })) {
      return [moment, mockScheme];
    }
  }
  return null;
}

function poseShown(): string | undefined {
  const { source } = drawn('mascot-drawing').props;
  return Object.entries(mascotPoses).find(([, { images }]) =>
    Object.values(images).includes(source),
  )?.[0];
}

/** Six items to review, a proposed category and a proposed type. */
const sixToReview = (): PageContent => ({
  items: Array.from({ length: 6 }, () => anItem({ analyzed_at: at('03:00') })),
  categories: [aCategory(7, 'Kubernetes', { status: 'proposed' })],
  contentTypes: [aContentType('video_guide', 'Guide vidéo', { status: 'proposed' })],
  lastReviewAt: at('02:00'),
});

/** What VoiceOver stops on under a view, in order: its label, or its text. */
function readAloud(node: Node): Node[] {
  if (node.props.accessibilityElementsHidden === true) {
    return [];
  }
  const { accessible } = node.props;
  if (accessible === true || (node.type === 'Text' && accessible !== false)) {
    return [node];
  }
  return node.children.flatMap((child) => (typeof child === 'string' ? [] : readAloud(child)));
}

describe("A scene that follows the hour heads Aujourd'hui", () => {
  test('Night falls while the scene is shown', async () => {
    await showAt('21:29');
    expect([lookShown(), poseShown()]).toEqual([['dusk', 'light'], 'awake']);

    await settle(60_000);

    expect([lookShown(), poseShown()]).toEqual([['night', 'light'], 'asleep']);
  });

  test('The dark theme keeps a dark sky in the morning', async () => {
    await showAt('09:00');
    expect([lookShown(), poseShown()]).toEqual([['morning', 'light'], 'awake']);
    expect(drawn('mascot-drawing').props.source).toBe(mascotPoses.awake.images.light);

    mockScheme = 'dark';
    await showAt('09:00');
    expect([lookShown(), poseShown()]).toEqual([['morning', 'dark'], 'awake']);
    expect(drawn('mascot-drawing').props.source).toBe(mascotPoses.awake.images.dark);
  });

  test('The scene follows the phone, the edition follows Paris', async () => {
    // The clock of the test before would be moved, not the one of this app.
    jest.useRealTimers();
    phoneInTokyo();
    await renderApp({
      content: {},
      editions: [anEdition(DAY)],
      now: '2026-12-17T08:00:00+09:00',
    });

    expect(lookShown()).toEqual(['morning', 'light']);
    expect(today().getByText('Jeudi 17 décembre')).toBeVisible();
    expect(today().getByText("L'édition d'hier")).toBeVisible();
  });

  test('the scene follows a phone that changes its time zone', async () => {
    jest.useRealTimers();
    await showAt('09:00');
    expect(lookShown()).toEqual(['morning', 'light']);

    // Landed in Tokyo, where it is 17:00: a minute later at most.
    phoneInTokyo();
    await settle(60_000);

    expect(lookShown()).toEqual(['afternoon', 'light']);
    expect(poseShown()).toBe('reading');
  });

  test('the sun goes across the sky, up then down', async () => {
    const places: number[][] = [];
    for (const hour of ['06', '09', '12', '15', '18']) {
      await showAt(`${hour}:30`);
      const { left, bottom } = style('scene-sun');
      places.push([left, bottom].map((part) => Number.parseFloat(String(part))));
    }

    const [across, up] = [0, 1].map((axis) => places.map((place) => place[axis]!));
    expect(across).toEqual(across!.toSorted((a, b) => a - b));
    expect(new Set(across).size).toBe(5);
    expect(up!.indexOf(Math.max(...up!))).toBe(2);
    expect(up![0]).toBeGreaterThan(up![4]!);
  });

  test('the mascot has the edge of a night sky in the light theme too', async () => {
    await showAt('23:00');

    expect(drawn('mascot-drawing').props.source).toBe(mascotPoses.asleep.images.dark);
  });

  test('the night sky has a moon and stars, in both themes, and the day a sun', async () => {
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      const stars = async (time: string) => {
        await showAt(time);
        return today().queryAllByTestId('scene-star', hidden).length;
      };

      expect(await stars('23:00')).toBeGreaterThan(5);
      expect(style('scene-sun-disc').backgroundColor).toBe(lookOf('night', scheme).sun);
      expect(await stars('10:00')).toBe(0);
      expect(style('scene-sun-disc').backgroundColor).toBe(lookOf('morning', scheme).sun);
    }
  });
});

describe('What is written on the scene is readable at every hour', () => {
  test('the sky is of one colour behind the date, and goes to its horizon below it', async () => {
    await showAt('20:30', { content: sixToReview() });
    const { top, horizon } = lookOf('dusk', 'light').sky;

    // The drawing begins under the date, and the gradient with it.
    expect(style('scene-sky').backgroundColor).toBe(top);
    expect(style('scene-gradient')).toMatchObject({ position: 'absolute', top: 0 });
    const [gradient, ...others] = readGradient(String(style('scene-gradient').backgroundImage));
    expect(others).toEqual([]);
    expect(gradient?.colorStops.map(({ color }) => color)).toEqual([
      processColor(top),
      processColor(horizon),
    ]);
  });

  test('The status bar and the buttons follow the sky', async () => {
    const icons = () =>
      topBarItems('today').map(({ accessibilityLabel, tintColor }) => [
        accessibilityLabel,
        tintColor,
      ]);

    await showAt('09:00');
    expect(statusBar()).toBe('dark');
    expect(icons()).toEqual([
      ['Capturer', processColor(INK)],
      ['Réglages', processColor(INK)],
    ]);
    expect(topBar('today')).toMatchObject({ userInterfaceStyle: 'light' });

    await showAt('23:00');
    expect(statusBar()).toBe('light');
    expect(icons()).toEqual([
      ['Capturer', processColor(IVORY)],
      ['Réglages', processColor(IVORY)],
    ]);
    // The glass under them too, which iOS would keep white in the light theme.
    expect(topBar('today')).toMatchObject({ userInterfaceStyle: 'dark' });
  });

  test('Another screen takes the status bar back', async () => {
    await showAt('23:00', { content: { items: [anItem({ title: 'Tarte tatin' })] } });
    expect(statusBar()).toBe('light');

    await press(today().getByRole('button', { name: /^Tarte tatin/ }));
    await settle();
    expect(statusBar()).toBe('dark');

    await goBack();
    await settle();
    expect(statusBar()).toBe('light');
  });

  test('the other tab takes it back too, but not a sheet, behind which the sky is still seen', async () => {
    await showAt('23:00');

    await pressTab('library');
    expect(statusBar()).toBe('dark');
    await pressTab('today');
    expect(statusBar()).toBe('light');

    await press(today().getByRole('button', { name: 'Réglages' }));
    await settle();
    expect(statusBar()).toBe('light');
  });

  test('a page over the tabs has the status bar of the theme', async () => {
    await showAt('23:00', { initialUrl: '/nowhere/at/all' });

    expect(statusBar()).toBe('dark');
  });

  test('what is written has the colour of what is under it', async () => {
    for (const [time, onSky] of [
      ['09:00', INK],
      ['23:00', IVORY],
    ] as const) {
      await showAt(time, { content: sixToReview() });

      expect(style('scene-date').color).toBe(onSky);
      for (const text of [TITLE, "J'ai rangé 6 éléments.", '1 catégorie et 1 type proposés']) {
        expect(styleOf(today().getByText(text)).color).toBe(ON_WATER);
      }
      // Ivory at every hour: the ink of the light theme would sink in the water of the night.
      const button = today().getByRole('button', { name: /^Faire la revue/ });
      expect(styleOf(button).backgroundColor).toBe(IVORY);

      // With nothing to do, the date is on the water.
      await showAt(time);
      expect(styleOf(today().getByText('Lundi 7 décembre')).color).toBe(ON_WATER);
    }
  });
});

describe('The sea stays at the top once the scene is passed', () => {
  test('The title is there at the top too', async () => {
    await showAt('09:00', { content: { items: [anItem({ title: 'Tarte tatin' })] } });
    expect(topBar('today')).toMatchObject({
      title: "Aujourd'hui",
      titleColor: 'transparent',
      titleFontFamily: tokens.fonts.title,
      translucent: true,
      largeTitle: false,
    });
    // iOS 26 would lay its own blur between the bar and the sky.
    expect(topScrollEdge('today')).toBe('hidden');

    await press(today().getByRole('button', { name: /^Tarte tatin/ }));
    await settle();

    // Neither a title of its own nor a mute one: iOS writes the title of the screen before.
    expect(topBar('today').backTitle).toBeUndefined();
    expect(topBar('today').backTitleVisible).not.toBe(false);
    expect(topBar('today').backButtonDisplayMode).not.toBe('minimal');
  });
});

describe('The scene leaves room for what follows, at any text size', () => {
  test('The drawing is measured on each iPhone', async () => {
    for (const [width, height, points] of [
      [375, 667, 173],
      [393, 852, 212],
      [440, 956, 212],
    ] as const) {
      await setWindow({ width, height, fontScale: 1 });
      await showAt('09:00');

      expect(style('scene-sky').minHeight).toBe(points);
      expect(style('mascot').height).toBe(points + 56);
    }
  });

  test('The drawing gives its room to the largest texts', async () => {
    await setWindow({ width: 375, height: 667, fontScale: 3.571 });
    await showAt('09:00', { content: sixToReview() });

    // Under the date, which has the whole width: beside the mascot, its words would be broken.
    expect(style('scene-sky').minHeight).toBe(120);
    expect(style('scene-drawing').minHeight).toBe(120);
    expect(style('mascot').height).toBe(176);
    expect(style('scene-date').paddingRight).toBe(tokens.spacing.lg);
    const texts = within(drawn('scene-water')).getAllByText(/./);
    expect(texts.map(textOf)).toEqual(expect.arrayContaining(["J'ai rangé 6 éléments."]));
    for (const text of texts) {
      expect(text.props.numberOfLines).toBeUndefined();
    }
  });

  /** From the top of the drawing, which begins under the date, to the top of the outer ring. */
  function skyOverTheSun(drawing: number): number {
    const path = style('scene-sun-path');
    const height = Math.max(0, drawing - Number(path.top) - Number(path.bottom));
    const up = Number.parseFloat(String(style('scene-sun').bottom)) / 100;
    const rings = today().getAllByTestId(/^scene-sun-(ring|disc)$/, hidden);
    const radius = Math.max(...rings.map((ring) => -Number(styleOf(ring).top)));
    return Number(path.top) + height * (1 - up) - radius;
  }

  test('the sun never goes behind the date, at any hour and any text size', async () => {
    for (const fontScale of [1, 1.353, 1.786, 3.571]) {
      for (const height of [667, 852]) {
        await setWindow({ width: 375, height, fontScale });
        await showAt('00:00', { content: sixToReview() });
        for (let hour = 0; hour < 24; hour += 1) {
          // In one column: the drawing, its sun included, begins where the date ends.
          const sky = drawn('scene-sky');
          expect(styleOf(sky).flexDirection).toBe('column-reverse');
          const ids = sky.children.map((child) =>
            typeof child === 'string' ? child : child.props.testID,
          );
          expect(ids).toEqual(['scene-drawing', 'scene-date']);
          expect(style('scene-date').position).toBeUndefined();
          expect(style('scene-drawing').position).toBeUndefined();
          // As tall as what the date leaves, never less than its least height.
          const { minHeight: air } = style('scene-sky');
          const { minHeight: least } = style('scene-drawing');
          for (const date of [0, 26, 60, 200]) {
            const drawing = Math.max(Number(air) - date, Number(least));
            expect(skyOverTheSun(drawing)).toBeGreaterThanOrEqual(0);
          }
          jest.setSystemTime(Date.now() + 59 * 60_000);
          await settle(60_000);
        }
      }
    }
  });

  test('the mascot is never behind the date: it is beside it, or under it', async () => {
    /** How far the top of the mascot is over the front wave. */
    const top = () => Number(style('mascot').height) + Number(style('scene-mascot').bottom);
    for (const [time, pose] of [
      ['09:00', 'awake'],
      ['15:00', 'reading'],
    ] as const) {
      await showAt(time, { content: sixToReview() });
      expect(poseShown()).toBe(pose);
      const taken = Number(style('scene-mascot').right) + Number(style('mascot').width);
      expect(Number(style('scene-date').paddingRight)).toBeGreaterThanOrEqual(taken);
    }

    // Asleep it is wider: the date has the whole width, above it, and holds there on one line.
    await setWindow({ width: 393, height: 852, fontScale: 1.353 });
    await showAt('23:00', { content: sixToReview() });
    expect(poseShown()).toBe('asleep');
    const { fontSize, paddingRight } = style('scene-date');
    expect(paddingRight).toBe(tokens.spacing.lg);
    const line = 1.2 * 1.353 * Number(fontSize);
    expect(top()).toBeLessThanOrEqual(Number(style('scene-sky').minHeight) - line);

    // At the accessibility sizes too, however many lines it takes.
    for (const time of ['09:00', '23:00']) {
      await setWindow({ width: 375, height: 667, fontScale: 1.786 });
      await showAt(time, { content: sixToReview() });
      expect(style('scene-date').paddingRight).toBe(tokens.spacing.lg);
      expect(top()).toBeLessThanOrEqual(Number(style('scene-drawing').minHeight));
    }
  });

  test('on a wide screen the text stays under the lines of the swell, which are larger', async () => {
    /** Where the lowest line of the swell ends, and where the text begins, from the top of the water. */
    const places = () => {
      const frame = Number(styleOf(drawn('scene-front')).top);
      const { height } = style('wave-near-drift');
      // `app/art/wave.svg`: 60 points high, its last line at 40, 1.5 more in its hollows.
      return [
        frame + (Number(height) * 41.5) / 60,
        Number(style('scene-water').paddingTop),
      ] as const;
    };
    for (const width of [375, 402, 440, 466, 669]) {
      await setWindow({ width, height: 852, fontScale: 1 });
      await showAt('09:00');

      const [line, text] = places();
      expect(text).toBeGreaterThanOrEqual(line);
      expect(text - line).toBeLessThan(2);
    }
  });

  test('the scene goes to the edges, under the bar, and fills what a pull uncovers', async () => {
    await showAt('09:00');

    const { lg } = tokens.spacing;
    expect(style('today-scene')).toMatchObject({ marginTop: -lg, marginHorizontal: -lg });
    expect(style('scene-pull')).toMatchObject({
      position: 'absolute',
      top: -852,
      height: 852,
      backgroundColor: lookOf('morning', 'light').sky.top,
    });
    // Its text stops before the ink line that ends it.
    const line = within(drawn('today-scene')).getByTestId('ink-line', hidden);
    const inkLine = 393 / Number(styleOf(line).aspectRatio);
    expect(Number(style('scene-water').paddingBottom)).toBeGreaterThanOrEqual(inkLine);
  });
});

describe('The scene says the date and one thing to do', () => {
  /** A copy that opens when it is told. */
  const lateCopy = () => {
    let open = () => {};
    const opened = new Promise<void>((resolve) => (open = resolve));
    const openDb: AppOptions['openDb'] = async (db) => {
      await opened;
      return db;
    };
    return { openDb, open: () => act(async () => open()) };
  };
  const waiting = () => today().queryByTestId('scene-waiting', hidden);

  test('The scene does not move as the copy opens', async () => {
    const copy = lateCopy();
    await showAt('09:00', { content: sixToReview(), openDb: copy.openDb });

    expect(readAloud(drawn('today-scene')).map(textOf)).toEqual(['Lundi 7 décembre']);
    expect(style('scene-date').color).toBe(INK);
    // What a sentence and its button take at this text size, unseen, silent and out of reach.
    expect(styleOf(waiting()!).opacity).toBe(0);
    expect(waiting()!.props).toMatchObject({
      accessibilityElementsHidden: true,
      pointerEvents: 'none',
    });
    const blank = { ...hidden, normalizer: (text: string) => text };
    const room = within(waiting()!).getAllByText('\u00a0', blank);
    const sizes = room.map((text) => styleOf(text).fontSize);

    await copy.open();
    await settle();

    expect(waiting()).toBeNull();
    const said = [TITLE, "J'ai rangé 6 éléments.", 'Faire la revue'].map(
      (text) => styleOf(today().getByText(text)).fontSize,
    );
    expect(sizes).toEqual(said);
    expect(today().getByTestId('scene-date')).toHaveTextContent('Lundi 7 décembre');
  });

  test('a copy that is open but has not answered yet keeps that room too', async () => {
    const copy = heldCopy();
    copy.hold();
    await showAt('09:00', { openDb: copy.openDb });
    expect(waiting()).not.toBeNull();

    await act(async () => copy.release());
    await settle();

    // Nothing to do: the date goes down to the water, once.
    expect(waiting()).toBeNull();
    expect(today().queryByTestId('scene-date')).toBeNull();
    expect(today().getByRole('header', { name: 'Lundi 7 décembre' })).toBeVisible();
  });
});

describe('VoiceOver reads the scene in words', () => {
  test('VoiceOver reads the date, the sentence, then the button', async () => {
    await showAt('09:00', { content: sixToReview() });

    const read = readAloud(drawn('today-scene'));

    expect(read.map((node) => node.props.accessibilityLabel ?? textOf(node))).toEqual([
      'Lundi 7 décembre',
      "J'ai rangé 6 éléments.",
      '1 catégorie et 1 type proposés',
      'Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés',
    ]);
    expect(read.map((node) => node.props.accessibilityRole)).toEqual([
      undefined,
      'header',
      undefined,
      'button',
    ]);
  });
});
