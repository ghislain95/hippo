// The cover at the top of a fiche, which follows the scroll (RG-76, RG-147, fiche-redesign design D6),
// on the real engine of Reanimated. In the fiche itself: `features/fiche/motion.test.tsx`.
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useRef } from 'react';
import { AccessibilityInfo, Dimensions, Text, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { aCover } from '@/features/offline/__fixtures__/builders';
import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { LARGEST, patternOf } from '@/ui/art/patternOf';
import { useFollowedScroll } from '@/ui/motion/scroll';

import type { Cover } from './coverOf';
import { FicheCover } from './FicheCover';

jest.unmock('react-native-reanimated');
// Whether the image came is proven in `covers.test.tsx`, on the app's routes: it reads the sync there.
jest.mock('@/features/offline/useFailedImage', () => ({
  useFailedImage: () => [false, () => undefined],
}));

const BAR = 116;
const WIDTH = Dimensions.get('window').width;
/** Drawn 200 points high, as wide as the screen. */
const COVER = { ...aCover('C1'), width: WIDTH * 2, height: 400 };

function Fiche({ stretches = true, cover = COVER }: { stretches?: boolean; cover?: Cover | null }) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position, take } = useFollowedScroll(own, -BAR);
  return (
    <Animated.ScrollView ref={ref} testID="fiche" onScrollBeginDrag={take}>
      <FicheCover
        id="01JB8Z6Q4M1X2Y3Z4A00000001"
        cover={cover}
        kind="link"
        colour="#3F71D3"
        position={position}
        bleed={16}
        stretches={stretches}
      />
      <Text testID="header">Conférence Go</Text>
    </Animated.ScrollView>
  );
}

const drawn = (testID: string) =>
  drawnStyle(screen.getByTestId(testID, { includeHiddenElements: true }));
/** What decides of the place of what is below it: its whole style, no transform among it. */
const laidOut = () => drawn('cover');
const scaled = (scale: number) => [{ scale }];
const movedBy = (translateY: number) => [{ translateY }];

let scroll: ReturnType<typeof followNativeScroll>;
/** A finger scrolls the fiche to `y` points past its top; it pulls it below it when negative. */
async function goTo(y: number): Promise<void> {
  await fireEvent(screen.getByTestId('fiche'), 'scrollBeginDrag');
  await scroll(-BAR + y);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  scroll = followNativeScroll();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('The cover of a fiche fills the width and follows the scroll', () => {
  test('The colour behind the picture leaves with it: no band shows above it, under the bar', async () => {
    await render(<Fiche />);

    for (const still of ['cover', 'cover-frame']) {
      expect(drawn(still)).not.toHaveProperty('backgroundColor');
    }
    const picture = within(screen.getByTestId('cover-picture', { includeHiddenElements: true }));
    const pattern = picture.getByTestId('ink-pattern', { includeHiddenElements: true });
    expect(drawnStyle(pattern.parent!)).toHaveProperty('backgroundColor', '#34587C');
  });

  test('The cover grows when the fiche is pulled', async () => {
    await render(<Fiche />);
    const layout = laidOut();
    expect(layout).toMatchObject({ height: 200 });
    expect(drawn('cover-frame')).toHaveProperty('transformOrigin', 'bottom');

    await goTo(-50);

    // 250 points high from the same lower edge, its picture whole in it.
    expect(drawn('cover-frame').transform).toEqual(scaled(250 / 200));
    expect(drawn('cover-picture').transform).toEqual(movedBy(0));
    // By a transform alone: the header keeps its place in the content.
    expect(laidOut()).toEqual(layout);

    await goTo(0);
    expect(drawn('cover-frame').transform).toEqual(scaled(1));
  });

  test('The cover leaves slower than the text', async () => {
    await render(<Fiche />);
    const layout = laidOut();

    await goTo(100);

    // 25 points down in its frame, which leaves with the text: 75 on the screen, the header 100.
    expect(drawn('cover-picture').transform).toEqual(movedBy(25));
    expect(drawn('cover-frame')).toMatchObject({ overflow: 'hidden', transform: scaled(1) });
    expect(laidOut()).toEqual(layout);
  });

  test('The cover darkens as it leaves', async () => {
    await render(<Fiche />);
    const shade = () => drawn('cover-shade').opacity;
    expect(shade()).toBe(0);
    await goTo(-50);
    expect(shade()).toBe(0);

    // 200 points high: half of it has left, then all of it, then more.
    await goTo(100);
    expect(shade()).toBeCloseTo(0.14);
    await goTo(200);
    expect(shade()).toBeCloseTo(0.28);
    await goTo(900);
    expect(shade()).toBeCloseTo(0.28);

    await goTo(0);
    expect(shade()).toBe(0);
  });

  test('The curves leave slower than their colour', async () => {
    await render(<Fiche cover={null} />);
    const height = WIDTH / 2.5;
    const layout = laidOut();

    for (const y of [height, 3 * height]) {
      await goTo(y);
      // In the picture, which went down by a quarter: 0.42 of the scroll in all, then no further.
      const [{ translateY: glide }] = drawn('ink-pattern-glide').transform as [
        { translateY: number },
      ];
      expect(glide).toBeCloseTo(0.17 * height);
      // The drawing goes past the band above it by more than that, for every item.
      const unit = Math.max(1, WIDTH / LARGEST.width);
      for (let id = 0; id < 300; id += 1) {
        expect(patternOf(`item-${id}`).centre.y * unit - height / 2).toBeGreaterThan(glide);
      }
    }
    expect(laidOut()).toEqual(layout);
  });

  test('the curves behind a cover do not move: nobody sees them', async () => {
    await render(<Fiche />);

    expect(screen.queryByTestId('ink-pattern-glide', { includeHiddenElements: true })).toBeNull();
  });

  test('The cover stays still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<Fiche />);

    for (const y of [-50, 100]) {
      await goTo(y);
      expect(drawn('cover-frame').transform).toEqual(scaled(1));
      expect(drawn('cover-picture').transform).toEqual(movedBy(0));
      expect(drawn('cover-shade').opacity).toBe(0);
    }
  });

  test('the pattern of an item without cover follows the scroll as a cover does', async () => {
    await render(<Fiche cover={null} />);
    const height = WIDTH / 2.5;
    expect(laidOut()).toMatchObject({ height });

    await goTo(-50);
    expect(drawn('cover-frame').transform).toEqual(scaled(1 + 50 / height));

    await goTo(100);
    expect(drawn('cover-picture').transform).toEqual(movedBy(25));
  });

  test('the ink line stays on the edge of the page, whatever the picture does', async () => {
    await render(<Fiche />);
    const line = drawn('ink-line');

    for (const y of [-50, 100]) {
      await goTo(y);
      expect(drawn('ink-line')).toEqual(line);
      // Not in what grows and cuts.
      const cut = within(screen.getByTestId('cover-frame', { includeHiddenElements: true }));
      expect(cut.queryByTestId('ink-line', { includeHiddenElements: true })).toBeNull();
    }
  });

  test('a cover that does not stretch still leaves slower than the text', async () => {
    await render(<Fiche stretches={false} />);

    await goTo(-50);
    expect(drawn('cover-frame').transform).toBeUndefined();

    await goTo(100);
    expect(drawn('cover-picture').transform).toEqual(movedBy(25));
  });
});
