// A paragraph takes its ink the first time it is reached (living-fiche design D1, D2), on the real engine
// of Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRef } from 'react';
import { Dimensions, Text, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { resetSettings, tellSetting } from '@/testing/settings';

import type * as InkModule from './ink';
import { PALE, WHOLE_FROM } from './ink';
import { Inked, InkedColumn, InkedReveal, InkScope } from './Inked';
import { RevealScope, useReveals, type Reveals, type VisibleArea } from './Reveal';
import { useFollowedScroll } from './scroll';

jest.unmock('react-native-reanimated');

/** Called with where each paragraph is, as it is worked out. */
const mockWorkedOut = jest.fn<void, [into: number]>();
jest.mock('./ink', () => {
  const actual = jest.requireActual<typeof InkModule>('./ink');
  return {
    ...actual,
    inkOf: (entered: number, into: number, room: number) => {
      mockWorkedOut(into);
      return actual.inkOf(entered, into, room);
    },
  };
});

const AREA: VisibleArea = { top: 0, height: 800, under: 90 };
/** Under a native bar 100 points high. */
const REST = -100;
/** From where the top of a paragraph is above the lower edge by as much, it is whole. */
const ROOM = WHOLE_FROM * Dimensions.get('window').height;

let reveals: Reveals;
let scroll: ReturnType<typeof followNativeScroll>;

type SceneProps = {
  /** The paragraphs of each section, by its name. */
  sections: Record<string, readonly string[]>;
  plays?: boolean;
  /** The paragraphs of a section are in a list, in a box. */
  boxed?: boolean;
};

function Scene({ sections, plays = true, boxed = false }: SceneProps) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position } = useFollowedScroll(own, REST);
  const scope = useReveals(position);
  return (
    <RevealScope value={plays ? scope : null}>
      <InkScope position={plays ? position : null}>
        <Animated.ScrollView
          ref={ref}
          testID="screen"
          onLayout={() => {
            reveals = scope;
            scope.measure(AREA);
          }}
        >
          {Object.entries(sections).map(([section, names]) => {
            const paragraphs = names.map((name) => (
              <Inked key={name}>
                <Text>{name}</Text>
              </Inked>
            ));
            return (
              <InkedReveal key={section} testID={section}>
                <Text>{`Titre ${section}`}</Text>
                {boxed ? (
                  <InkedColumn testID={`${section}-box`}>
                    <InkedColumn testID={`${section}-list`}>{paragraphs}</InkedColumn>
                  </InkedColumn>
                ) : (
                  paragraphs
                )}
              </InkedReveal>
            );
          })}
        </Animated.ScrollView>
      </InkScope>
    </RevealScope>
  );
}

/** The view around a paragraph that takes its ink; null in a page that has all of it. */
const around = (name: string) => {
  for (let view = screen.getByText(name).parent; view !== null; view = view.parent) {
    if (view.props.testID === 'inked') {
      return view;
    }
  }
  return null;
};
const inkOf = (name: string) => drawnStyle(around(name)!).opacity;
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

const tell = (view: Parameters<typeof fireEvent>[0], y: number, height: number) =>
  fireEvent(view, 'layout', { nativeEvent: { layout: { x: 0, y, width: 400, height } } });
const layOut = async (testID: string, y: number, height: number) => {
  await tell(screen.getByTestId(testID), y, height);
  await advance(20);
};
const layOutParagraph = async (name: string, y: number, height = 80) => {
  await tell(around(name)!, y, height);
  await advance(20);
};

/** A page of one section, from 700 to 1 500: its paragraphs start 50 points down and are 100 apart. */
async function open(names = ['un', 'deux', 'trois', 'quatre'], props: Partial<SceneProps> = {}) {
  const view = await render(<Scene sections={{ section: names }} {...props} />);
  await fireEvent(screen.getByTestId('screen'), 'layout', {});
  await layOut('section', 700, 800);
  if (props.plays !== false) {
    for (const [rank, name] of names.entries()) {
      await layOutParagraph(name, 50 + 100 * rank);
    }
  }
  return view;
}

/** A finger takes the screen `y` points further than its top, then goes on. */
async function drag(...ys: number[]) {
  await act(async () => reveals.touch());
  for (const y of ys) {
    await scroll(REST + y);
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  resetSettings();
  scroll = followNativeScroll();
  mockWorkedOut.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('A paragraph of a fiche takes its ink the first time it is reached', () => {
  test('A paragraph takes its ink when it is reached', async () => {
    await open();
    // Its top is 950 points down: 150 of scroll bring it to the edge.
    expect(inkOf('trois')).toBeCloseTo(PALE);
    await drag(140, 148);
    expect(inkOf('trois')).toBeCloseTo(PALE);

    await scroll(REST + 152);
    await advance(100);
    const early = inkOf('trois')!;
    expect(early).toBeGreaterThan(PALE + 0.1);
    expect(early).toBeLessThan(0.7);
    await advance(380);
    expect(inkOf('trois')).toBeLessThan(1);
    // 520 ms in all, the finger at rest.
    await advance(60);
    expect(inkOf('trois')).toBe(1);

    expect(inkOf('quatre')).toBeCloseTo(PALE);
    // By its ink alone: nothing moves under the eyes.
    expect(drawnStyle(around('trois')!)).toEqual({ opacity: 1 });
  });

  test('A fast scroll leaves no paragraph pale', async () => {
    await open();
    await drag(149);

    // Half of the way in 20 ms, then the whole of it.
    await scroll(REST + 150 + ROOM / 2, 20);
    expect(inkOf('trois')).toBeGreaterThanOrEqual(0.579);
    await scroll(REST + 150 + ROOM, 20);
    expect(inkOf('trois')).toBe(1);
  });

  test('Scrolling back takes no ink away', async () => {
    await open();
    await drag(140, 150 + ROOM / 2);
    let ink = inkOf('trois')!;
    expect(ink).toBeLessThan(1);

    for (const y of [150 + ROOM / 4, 151, 100, 0]) {
      await scroll(REST + y);
      expect(inkOf('trois')).toBeGreaterThanOrEqual(ink);
      ink = inkOf('trois')!;
    }
    await advance(1_000);
    expect(inkOf('trois')).toBe(1);

    await scroll(REST + 152);
    expect(inkOf('trois')).toBe(1);
  });

  test('What was visible at the opening has its ink', async () => {
    await open();

    // Tops at 750, 850, 950 and 1 050; 800 points show, and 90 more behind the bar.
    expect(['un', 'deux'].map(inkOf)).toEqual([1, 1]);
    for (const name of ['trois', 'quatre']) {
      expect(inkOf(name)).toBeCloseTo(PALE);
    }
  });

  test('A paragraph taller than the screen has its ink', async () => {
    const view = await render(<Scene sections={{ section: ['un', 'long'] }} />);
    await fireEvent(screen.getByTestId('screen'), 'layout', {});
    await layOut('section', 700, 2_300);
    await layOutParagraph('un', 50);
    await layOutParagraph('long', 250, 2_000);
    expect(inkOf('long')).toBe(1);

    await drag(140, 160);
    expect(inkOf('long')).toBe(1);
    await view.unmount();
  });

  test('With reduced motion or VoiceOver every paragraph has its ink', async () => {
    for (const setting of ['reduceMotionChanged', 'screenReaderChanged'] as const) {
      const view = await open();
      expect(inkOf('trois')).toBeCloseTo(PALE);
      await act(async () => tellSetting(setting, true));
      await advance(1);
      expect(['un', 'deux', 'trois', 'quatre'].map(inkOf)).toEqual([1, 1, 1, 1]);

      await drag(140, 160);
      expect(inkOf('trois')).toBe(1);
      await view.unmount();
      await act(async () => tellSetting(setting, false));
    }
  });

  test('A scroll that only JavaScript is told of leaves no paragraph pale', async () => {
    await open();
    await act(async () => reveals.touch());

    await act(async () => reveals.stopped(200));
    await advance(1);

    // Tops at 950 and 1 050: the first alone was passed.
    expect(inkOf('trois')).toBe(1);
    expect(inkOf('quatre')).toBeCloseTo(PALE);
  });

  test('a scroll made by the app leaves none pale', async () => {
    await open();

    await act(async () => reveals.settle());
    await advance(1);

    expect(['trois', 'quatre'].map(inkOf)).toEqual([1, 1]);
  });

  test('Only what is on the screen is worked out', async () => {
    const forty = Array.from({ length: 40 }, (_, rank) => rank);
    const sections = Object.fromEntries(
      forty.map((rank) => [`s${rank}`, [0, 1, 2, 3, 4].map((at) => `${rank}.${at}`)]),
    );
    await render(<Scene sections={sections} />);
    await fireEvent(screen.getByTestId('screen'), 'layout', {});
    for (const rank of forty) {
      await tell(screen.getByTestId(`s${rank}`), 600 * rank, 600);
      for (const [at, name] of sections[`s${rank}`]!.entries()) {
        await tell(around(name)!, 50 + 110 * at, 100);
      }
    }
    await advance(1_000);
    await drag(3_000);
    await advance(1_000);

    // 300 points, 10 a frame, across two sections of five paragraphs: each at two places a frame at
    // most, the one it was at while it takes its ink and the new one.
    for (let y = 3_010; y <= 3_300; y += 10) {
      mockWorkedOut.mockClear();
      await scroll(REST + y);
      const places = new Set(mockWorkedOut.mock.calls.map(([into]) => into));
      expect(places.size).toBeGreaterThan(0);
      expect(places.size).toBeLessThanOrEqual(2 * 5 * 2);
    }

    await advance(1_000);
    mockWorkedOut.mockClear();
    for (let y = 3_300; y >= 0; y -= 100) {
      await scroll(REST + y);
    }
    for (let y = 0; y <= 3_300; y += 100) {
      await scroll(REST + y);
    }
    expect(mockWorkedOut).not.toHaveBeenCalled();
  });
});

describe('Where a paragraph is', () => {
  test('it is counted from the page, whatever the lists and the boxes it is in', async () => {
    await render(<Scene sections={{ section: ['un', 'deux'] }} boxed />);
    await fireEvent(screen.getByTestId('screen'), 'layout', {});
    // From the inside out, as iOS may tell them.
    await layOutParagraph('un', 0);
    await layOutParagraph('deux', 100);
    await layOut('section-list', 30, 200);
    await layOut('section-box', 50, 260);
    expect(['un', 'deux'].map(inkOf)).toEqual([1, 1]);
    await layOut('section', 900, 310);
    expect(inkOf('un')).toBeCloseTo(PALE);

    // Tops at 980 and 1 080.
    await drag(170, 179);
    expect(inkOf('un')).toBeCloseTo(PALE);
    await scroll(REST + 182);
    await advance(600);
    expect(inkOf('un')).toBe(1);
    expect(inkOf('deux')).toBeCloseTo(PALE);
  });

  test('a list laid out after its section and its paragraphs takes them with it', async () => {
    await render(<Scene sections={{ section: ['un'] }} boxed />);
    await fireEvent(screen.getByTestId('screen'), 'layout', {});
    await layOut('section', 900, 310);
    await layOutParagraph('un', 0);
    await layOut('section-box', 50, 260);
    expect(inkOf('un')).toBe(1);

    await layOut('section-list', 30, 200);
    expect(inkOf('un')).toBeCloseTo(PALE);
  });

  test('one laid out where the scroll already is has its ink at once', async () => {
    await render(<Scene sections={{ section: ['un'] }} />);
    await fireEvent(screen.getByTestId('screen'), 'layout', {});
    await layOut('section', 900, 310);
    // Scrolled, and nobody told of a finger.
    await scroll(REST + 200);

    await tell(around('un')!, 50, 80);
    await advance(1);
    expect(inkOf('un')).toBe(1);
  });

  test('a section that moves takes its paragraphs with it', async () => {
    await open();
    // What is above it unfolds by 300 points, before any scroll.
    await layOut('section', 1_000, 800);

    // Where « trois » was is passed, and the section reached: its top is now at 1 250.
    await drag(290, 300);
    await advance(600);
    expect(inkOf('trois')).toBeCloseTo(PALE);
    await scroll(REST + 455);
    await advance(600);
    expect(inkOf('trois')).toBe(1);
  });

  test('a paragraph not laid out, or that comes once the user scrolls, has its ink', async () => {
    const view = await open();
    await view.rerender(
      <Scene sections={{ section: ['un', 'deux', 'trois', 'quatre', 'cinq'] }} />,
    );
    await advance(300);
    expect(inkOf('cinq')).toBe(1);

    await drag(10);
    await layOutParagraph('cinq', 450);
    expect(inkOf('cinq')).toBe(1);
  });

  test('nothing is around the paragraphs of a page that has all its ink', async () => {
    await open(undefined, { plays: false });

    expect(around('trois')).toBeNull();
    expect(screen.queryAllByTestId('inked')).toEqual([]);
    expect(mockWorkedOut).not.toHaveBeenCalled();
  });
});
