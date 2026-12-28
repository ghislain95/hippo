// How a title that rises (`rises` of `ui/Title`) stands, and the stroke of ink under it, read in jest. Only
// in a file that runs the real engine of Reanimated: `jest.unmock('react-native-reanimated')`. Imported by
// tests only.
import type { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { STROKE } from '@/ui/motion/stroke';

import { drawnStyle, givenAnimation } from './motion';

type Host = ReturnType<typeof screen.getByTestId>;

/** The views around the text of a title that rises: its frame, which cuts it, and those that move it. */
export function aroundTitle(text: Host): Host[] {
  const around: Host[] = [];
  for (let view = text.parent; view !== null; view = view.parent) {
    around.push(view);
    if (view.props.testID === 'title-frame') {
      return around;
    }
    // Two views move it at most.
    if (around.length > 2) {
      break;
    }
  }
  return [];
}

/**
 * How far below its place its part holds a title now, in parts of its height: 1, wholly behind its line;
 * 0, at its place. Null without a frame, and in no part: it is simply there.
 */
export function titleBelow(text: Host): number | null {
  const mover = aroundTitle(text).find((view) => view.props.testID === 'title-part');
  if (mover === undefined) {
    return null;
  }
  const [step] = drawnStyle(mover).transform as unknown as [{ translateY: string }];
  return Number.parseFloat(step.translateY) / 100;
}

/** The movement a title was given for its opening, which jest does not play; null without any. */
export function titleOpening(text: Host) {
  const mover = aroundTitle(text).find((view) => view.props.testID === 'title-opening');
  return mover === undefined ? null : givenAnimation(mover);
}

/** What a stroke of ink (`ui/art/InkStroke`) last had over it, to tell whether something was written since. */
export const strokeWrites = (stroke: Host) =>
  movedIn(stroke).map((view) => view.props.jestAnimatedStyle?.value);

const movedIn = (stroke: Host) =>
  stroke.queryAll((view) => /^stroke-(frame|content)$/.test(String(view.props.testID)));

/** The same of its dot alone. */
export const dotWrites = (stroke: Host) => dotOf(stroke).props.jestAnimatedStyle?.value;

function dotOf(stroke: Host): Host {
  const dots = stroke.queryAll((view) => view.props.testID === 'stroke-dot');
  expect(dots).toHaveLength(1);
  return dots[0]!;
}

/** How much of the dot of a stroke is there now, 1 when it is whole; `null` when nothing can move it. */
export function dotDrawn(stroke: Host): number | null {
  const [step] = (drawnStyle(dotOf(stroke)).transform ?? []) as unknown as { scale: number }[];
  return step?.scale ?? null;
}

/** How much of its wave is drawn now, from its left end; `null` when it is whole and nothing can move it. */
export function strokeDrawn(stroke: Host): number | null {
  expect(stroke.queryAll((view) => view.props.testID === 'stroke-image')).toHaveLength(1);
  const moved = movedIn(stroke);
  if (moved.length === 0) {
    return null;
  }
  const [frame, content] = moved.map(
    (view) => (drawnStyle(view).transform as unknown as [{ translateX: number }])[0].translateX,
  ) as [number, number];
  // The frame cuts the drawing, which stays where it is.
  expect(StyleSheet.flatten(moved[0]!.props.style).overflow).toBe('hidden');
  expect(frame + content).toBeCloseTo(0, 10);
  return 1 + frame / STROKE.width;
}
