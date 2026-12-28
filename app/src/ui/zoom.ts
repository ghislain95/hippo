import {
  usePreventZoomTransitionDismissal,
  useRouter,
  type Href,
  type LinkProps,
} from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useLanding } from './motion/Landing';
import { useStackNavigation, type StackNavigation } from './stackNavigation';
import { useReducedMotion } from './useReducedMotion';

export type Opening = {
  /** An object: a parameter is added to its own (`useZoom`). */
  href: Extract<Href, object>;
  /** Runs just before the screen opens, whichever way it does. */
  ready?: () => void;
  /** Runs then too, but only when the screen grows from the card: never for a push. */
  onGrow?: () => void;
  /**
   * False while the screen it opened shows something else than the card does: the link stays, and that
   * screen goes back into no card (news-cards design D10). True by default.
   */
  aims?: boolean;
};

/**
 * How a card opens its screen (cards-that-open design D2): by growing from its place, the native zoom
 * of iOS 18, or by an ordinary push before it and with reduced motion. For what draws the link,
 * `ZoomLink` and `ContextMenu`. The screen that grows is told so (`opened: 'zoom'`): pulled down, it
 * closes. `grows` always false makes every opening a push again.
 *
 * iOS tells late that a screen which grew is closed: the card is back under the finger, and the link
 * would open over a state where that screen is still there, and be lost (design D7). Such a touch is
 * kept until then; one made while a screen opens does nothing.
 *
 * In a `Landing`, the card settles once that screen is back in it: told here what grew, and when what it
 * grew from has gone, which iOS then closes to the middle.
 */
export function useZoom({ href, ready, onGrow, aims = true }: Opening) {
  const reducedMotion = useReducedMotion();
  // Asked of expo-router before iOS 18, the zoom would be a push without its gesture from the left edge.
  const tooOld = Number.parseInt(String(Platform.Version), 10) < 18;
  const grows = aims && !reducedMotion && !tooOld;
  const router = useRouter();
  const navigation = useStackNavigation();
  const landing = useLanding();
  useEffect(() => (grows ? () => landing?.sourceGone() : undefined), [grows, landing]);
  /** Whether the page of the card is coming back: the last that iOS told of it. */
  const comesBack = useRef(false);
  useEffect(() => {
    const stops = [
      navigation.addListener('transitionStart', ({ data }) => {
        comesBack.current = !data.closing;
      }),
      navigation.addListener('blur', () => {
        comesBack.current = false;
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [navigation]);

  const onPress: NonNullable<LinkProps['onPress']> = (event) => {
    if (navigation.isFocused()) {
      ready?.();
      if (grows) {
        landing?.opens();
        onGrow?.();
      }
      return;
    }
    event.preventDefault();
    if (comesBack.current) {
      keepTouch(navigation, () => {
        ready?.();
        // A push: only the press of a link can grow.
        router.navigate(href);
      });
    }
  };
  return {
    grows,
    href: grows ? ({ ...href, params: { ...href.params, opened: 'zoom' } } as typeof href) : href,
    onPress,
  };
}

/** iOS tells the end of a return half a second late: past this (ms), the touch was for a page long gone. */
const KEPT_MS = 1_500;

const nothing = () => undefined;
/** Forgets the touch kept: one for the whole app, the last. */
let forgetTouch: () => void = nothing;

/**
 * Opens once the page has the focus again; never, if that is not soon (this return was called off, or
 * something else opened first), if another one starts, or if another tab or a sheet is shown first.
 */
function keepTouch(navigation: StackNavigation, open: () => void): void {
  forgetTouch();
  const stops = [
    navigation.addListener('focus', () => {
      forgetTouch();
      open();
    }),
    navigation.addListener('transitionStart', () => forgetTouch()),
  ];
  for (let around = navigation.getParent(); around !== undefined; around = around.getParent()) {
    stops.push(around.addListener('blur', () => forgetTouch()));
  }
  const late = setTimeout(() => forgetTouch(), KEPT_MS);
  forgetTouch = () => {
    clearTimeout(late);
    stops.forEach((stop) => stop());
    forgetTouch = nothing;
  };
}

/** In points from the left of the screen. */
const FROM_EDGE = { unstable_dismissalBoundsRect: { maxX: 32 } };

/**
 * On a page that a pull syncs (design D4): once it grew from its tile, a finger closes it from the left
 * edge only, and a pull is left to the list. Nothing after a push. A frame late: expo-router 58.1.2
 * loses what is asked at the first drawing, before it knows that the screen grew. A leaf, after the
 * list: its context is another object at each drawing, and a screen that also gives options to its native
 * bar would draw itself without end. `asked` false: a finger closes it from anywhere, as any screen that
 * grew.
 */
export function ClosesFromEdge({ asked = true }: { asked?: boolean }): null {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  usePreventZoomTransitionDismissal(drawn && asked ? FROM_EDGE : undefined);
  return null;
}
