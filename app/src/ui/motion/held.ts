import { createContext, use } from 'react';
import { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

type Point = { x: number; y: number };

/** What a finger does to the card it holds, followed on the UI thread (living-review design D1). */
export type Hold = {
  /** 1 while it holds the card, 0 when it does not, and between. */
  held: SharedValue<number>;
  /** Where it was laid, from the middle of the card: 0.5 at an edge. */
  from: SharedValue<Point>;
  /** How far the card is from its place, across, in points. */
  x: SharedValue<number>;
  /** How far the finger went up or down since, in points: the card itself does not. */
  y: SharedValue<number>;
};

const HoldContext = createContext<Hold | null>(null);

/** Given by what a finger holds to what is drawn in it. */
export const HoldScope = HoldContext.Provider;

/** Null for what no finger holds: a row, a fiche. */
export const useHold = (): Hold | null => use(HoldContext);

/** How far the light goes from the middle of its frame, for a finger that crosses the card, in points. */
const LIGHT = { x: 230, y: 200 };
/** What counts as the whole card for a finger that goes on, in points. */
const CROSSED = 500;

/** Where the light over what is held is, and how much it is seen: under the finger, then with it. */
export function useHeldLight({ held, from, x, y }: Hold) {
  return useAnimatedStyle(() => ({
    opacity: held.get(),
    transform: [
      { translateX: (from.get().x + x.get() / CROSSED) * LIGHT.x },
      { translateY: (from.get().y + y.get() / CROSSED) * LIGHT.y },
    ],
  }));
}

/** How much of the way of the card its curves slide back, and how far at most, in points. */
export const GLIDE = { share: 0.12, most: 24 };

/** Where the curves of what is held are in their frame: behind it, as something further away. */
export function useHeldGlide({ x }: Hold) {
  return useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.max(-GLIDE.most, Math.min(GLIDE.most, -GLIDE.share * x.get())) },
    ],
  }));
}
