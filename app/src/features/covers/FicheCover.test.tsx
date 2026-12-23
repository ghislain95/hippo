// The cover at the top of a fiche, which follows the scroll (RG-76, RG-147, fiche-redesign design D6),
// on the real engine of Reanimated. In the fiche itself: `features/fiche/motion.test.tsx`.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useRef } from 'react';
import { AccessibilityInfo, Dimensions, Text, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { aCover } from '@/features/offline/__fixtures__/builders';
import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { useFollowedScroll } from '@/ui/motion/scroll';
import tokens from '@/ui/theme/tokens.json';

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

function Fiche({ stretches = true }: { stretches?: boolean }) {
  const own = useRef<ScrollViewInstance | null>(null);
  const { ref, position, take } = useFollowedScroll(own, -BAR);
  return (
    <Animated.ScrollView ref={ref} testID="fiche" onScrollBeginDrag={take}>
      <FicheCover cover={COVER} kind="link" position={position} bleed={16} stretches={stretches} />
      <Text testID="header">Conférence Go</Text>
    </Animated.ScrollView>
  );
}

const drawn = (testID: string) =>
  drawnStyle(screen.getByTestId(testID, { includeHiddenElements: true }));
/** What of the frame decides of the place of what is below it. */
const laidOut = () => {
  const { transform: _transform, ...layout } = drawn('cover');
  return layout;
};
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

    expect(drawn('cover')).not.toHaveProperty('backgroundColor');
    expect(drawn('cover-picture')).toHaveProperty('backgroundColor', tokens.colors.light.surface);
  });

  test('The cover grows when the fiche is pulled', async () => {
    await render(<Fiche />);
    const layout = laidOut();
    expect(layout).toMatchObject({ aspectRatio: WIDTH / 200, transformOrigin: 'bottom' });

    await goTo(-50);

    // 250 points high from the same lower edge, its picture whole in it.
    expect(drawn('cover').transform).toEqual(scaled(250 / 200));
    expect(drawn('cover-picture').transform).toEqual(movedBy(0));
    // By a transform alone: the header keeps its place in the content.
    expect(laidOut()).toEqual(layout);

    await goTo(0);
    expect(drawn('cover').transform).toEqual(scaled(1));
  });

  test('The cover leaves slower than the text', async () => {
    await render(<Fiche />);
    const layout = laidOut();

    await goTo(100);

    // 25 points down in its frame, which leaves with the text: 75 on the screen, the header 100.
    expect(drawn('cover-picture').transform).toEqual(movedBy(25));
    expect(drawn('cover')).toMatchObject({ overflow: 'hidden', transform: scaled(1) });
    expect(laidOut()).toEqual(layout);
  });

  test('The cover stays still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<Fiche />);

    for (const y of [-50, 100]) {
      await goTo(y);
      expect(drawn('cover').transform).toEqual(scaled(1));
      expect(drawn('cover-picture').transform).toEqual(movedBy(0));
    }
  });

  test('a cover that does not stretch still leaves slower than the text', async () => {
    await render(<Fiche stretches={false} />);

    await goTo(-50);
    expect(drawn('cover').transform).toBeUndefined();

    await goTo(100);
    expect(drawn('cover-picture').transform).toEqual(movedBy(25));
  });
});
