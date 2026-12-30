// An image full screen: how it comes, follows the fingers and leaves, with the real engine (fluid-changes).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import {
  createGestureController,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { tellSetting } from '@/testing/settings';
import { movements } from '@/ui/motion/movements';

import { ImageViewer } from './ImageViewer';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const { width, height } = Dimensions.get('window');
const FROM = { x: 0, y: 0, width: width / 2, height: width / 2 };
const onClose = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  onClose.mockClear();
});
afterEach(() => jest.useRealTimers());

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const viewer = (from: typeof FROM | null = FROM, ratio: number | null = 1) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width, height },
      insets: { top: 59, right: 0, bottom: 34, left: 0 },
    }}
  >
    <ImageViewer
      source={{}}
      label="Capture"
      ratio={ratio}
      visible
      from={from}
      placeOf={() => from}
      onLoad={() => undefined}
      onClose={onClose}
    />
  </SafeAreaProvider>
);
/** The size and the place it is laid out at, which iOS decodes it for. */
const laidOut = () =>
  StyleSheet.flatten(screen.getByTestId('item-image-full', hidden).props.style) as {
    width: number;
    height: number;
    left: number;
    top: number;
  };
/** Its scale is told from the size it has when it is whole in the window: here, as wide as it. */
const image = () => {
  const { opacity, transform } = drawnStyle(screen.getByTestId('item-image-full', hidden));
  const drawn = Object.assign({}, ...(transform ?? [])) as {
    translateX: number;
    translateY: number;
    scale: number;
  };
  // To the hundredth: it is the product of two.
  const scale = Math.round(((drawn.scale * laidOut().width) / width) * 100) / 100;
  return { opacity, ...drawn, scale };
};
/** The close button has the opacity of the ground: jest tells a style that is shared of its last view alone. */
const ground = () => Number(drawnStyle(screen.getByTestId('image-close', hidden)).opacity);
const opens = async (from?: typeof FROM | null) => {
  await render(viewer(from));
  await pass(movements.sheet.duration + 50);
};
const WHOLE = { translateX: 0, translateY: 0, scale: 1, opacity: 1 };
const gone = () => pass(movements.leave.duration + 50);

/** A finger that pulls the image down by `down` points, then lets it go at this speed. */
const pull = async (down: number, velocityY = 0) => {
  const finger = createGestureController('image-pan');
  await act(async () => {
    finger.begin();
    finger.activate({
      translationX: 0,
      translationY: 0,
      changeX: 0,
      changeY: 0,
      numberOfPointers: 1,
    });
    finger.update({ translationY: down, changeX: 0, changeY: down, numberOfPointers: 1 });
    jest.advanceTimersByTime(20);
  });
  return () =>
    act(async () => {
      finger.end({ translationY: down, velocityY, numberOfPointers: 1 });
      jest.advanceTimersByTime(0);
    });
};
const doubleTap = async () => {
  await act(async () => {
    const finger = createGestureController('image-double-tap');
    finger.begin({ x: width / 2, y: height / 2 });
    finger.activate({ x: width / 2, y: height / 2 });
    finger.end({ x: width / 2, y: height / 2 });
  });
  await pass(movements.enter.duration + 50);
};

test('it grows from its place on the page, its ground with it, and goes back there', async () => {
  await render(viewer());
  expect(image()).toMatchObject({ scale: 0.5, opacity: 1 });
  expect(image().translateX).toBeCloseTo(-width / 4);
  expect(ground()).toBe(0);
  await pass(movements.sheet.duration + 50);
  expect(image()).toMatchObject(WHOLE);
  expect(ground()).toBe(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Fermer' }));
  // Deaf at once; the page has it back once it is there.
  expect(screen.getByTestId('image-viewer-content').props.pointerEvents).toBe('none');
  expect(onClose).not.toHaveBeenCalled();
  await gone();
  expect(image().scale).toBeCloseTo(0.5);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('without its place on the page, it rises as it fades in', async () => {
  await render(viewer(null));
  expect(image()).toMatchObject({ opacity: 0, scale: 1 });
  expect(image().translateY).toBeGreaterThan(0);
  await pass(movements.sheet.duration + 50);
  expect(image()).toMatchObject(WHOLE);
});

test('A pull down closes the image', async () => {
  await opens();
  const back = await pull(60);
  expect(image().translateY).toBe(60);
  expect(ground()).toBeCloseTo(1 - 60 / (height / 2));
  await back();
  await pass(movements.enter.duration + 50);
  expect(image()).toMatchObject(WHOLE);
  expect(onClose).not.toHaveBeenCalled();

  await (
    await pull(180)
  )();
  await gone();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('A double tap enlarges the image where it is touched', async () => {
  await opens();
  await doubleTap();
  expect(image().scale).toBe(2.5);
  await (
    await pull(180)
  )();
  await gone();
  expect(onClose).not.toHaveBeenCalled();
  await doubleTap();
  expect(image()).toMatchObject(WHOLE);
});

test('taken while it goes back to its whole size, then let go, it is at its place', async () => {
  await opens();
  await doubleTap();
  await (
    await pull(180)
  )();
  await gone();
  await act(async () => {
    const finger = createGestureController('image-double-tap');
    finger.begin({ x: width / 2, y: height / 2 });
    finger.activate({ x: width / 2, y: height / 2 });
    finger.end({ x: width / 2, y: height / 2 });
  });
  await pass(60);
  const finger = createGestureController('image-pan');
  await act(async () => {
    finger.begin();
    finger.activate({ changeX: 0, changeY: 0, numberOfPointers: 1 });
  });
  expect(image().translateY).not.toBe(0);
  // Held until it has its whole size again, then let go.
  await pass(movements.enter.duration + 50);
  await act(async () => finger.end({ velocityY: 0, numberOfPointers: 1 }));
  await pass(movements.enter.duration + 50);

  expect(image()).toMatchObject(WHOLE);
});

test('a double tap that slips a little enlarges the image all the same', async () => {
  await opens();
  const letGo = await pull(15);
  await act(async () => {
    const finger = createGestureController('image-double-tap');
    finger.begin({ x: width / 2, y: height / 2 });
    finger.activate({ x: width / 2, y: height / 2 });
    finger.end({ x: width / 2, y: height / 2 });
  });
  await letGo();
  await pass(movements.enter.duration + 50);

  expect(image()).toMatchObject({ scale: 2.5, translateX: 0, translateY: 0 });
});

test('two pulls, one right after the other, are not a double tap', async () => {
  await opens();
  // iOS alone counts the taps: with no distance told, a finger that goes far is one.
  const tap = getByGestureTestId('image-double-tap') as { config?: { maxDist?: number } };
  expect(tap.config?.maxDist).toBe(30);
});

test('the gesture of VoiceOver that leaves a screen closes it', async () => {
  await opens();
  await fireEvent(screen.getByTestId('image-viewer-content'), 'accessibilityEscape');
  await gone();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('the image fades with reduced motion', async () => {
  await render(viewer());
  await act(async () => tellSetting('reduceMotionChanged', true));
  await pass(20);
  expect(image()).toMatchObject({ translateX: 0, translateY: 0, scale: 1 });
  await pass(movements.sheet.duration);
  await fireEvent.press(screen.getByRole('button', { name: 'Fermer' }));
  await pass(movements.fade.duration / 2);
  expect(image()).toMatchObject({ translateX: 0, scale: 1 });
  expect(image().opacity).toBeLessThan(1);
  await gone();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('it is laid out larger than it is drawn, for iOS to decode what a zoom shows', async () => {
  await opens();
  const { width: laid, height: high, left, top } = laidOut();
  expect(laid).toBeGreaterThan(2 * width);
  expect(high).toBeCloseTo(laid);
  // Around the middle of the window, that it grows from.
  expect(left + laid / 2).toBeCloseTo(width / 2);
  expect(top + high / 2).toBeCloseTo(height / 2);
  expect(image().scale).toBe(1);
});

test('without its ratio, it holds in the whole window', async () => {
  await render(viewer(null, null));
  expect(laidOut().width / laidOut().height).toBeCloseTo(width / height);
  expect(screen.getByTestId('item-image-full', hidden).props.resizeMode).toBe('contain');
});

test('VoiceOver does not read the fiche behind it', async () => {
  await opens();
  expect(screen.getByTestId('image-viewer-content').props.accessibilityViewIsModal).toBe(true);
});
