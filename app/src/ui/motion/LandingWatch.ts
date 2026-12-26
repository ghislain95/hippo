import { useRoute } from 'expo-router';
import { useEffect, type RefObject } from 'react';
import type { ViewInstance } from 'react-native';

import { useStackNavigation } from '@/ui/stackNavigation';
import { focusLater } from '@/ui/useFocusWhen';

import { useTransitionValues } from './useTransitionValues';

/** From here, the screen is in its place: iOS tells the last thousandth much later. */
const LANDED = 0.999;
/**
 * Let go by a finger, the progress runs to its end at once, while the screen still flies to its card for
 * `flight` ms: so it is when it was under `far` less than `within` ms before. Closed by its button, it
 * takes longer (measured on iOS 27.2, cards-that-open design, Q6).
 */
const LET_GO = { far: 0.9, within: 120, flight: 240 };
/** The page is on top, and iOS tells nothing: past this (ms), nothing will come back into the card. */
const LONGEST_MS = 1_500;

type Props = {
  /** For VoiceOver, which is on it again. */
  card: RefObject<ViewInstance | null>;
  onLanded: () => void;
  /** Nothing more is to come: to take away. */
  onOver: () => void;
};

/**
 * Tells that the screen a card just opened is back in it (cards-that-open design D5): mounted from the
 * touch until then, a new one for each touch. The page is found again in many other ways, from under what
 * covered it whole, a screen further, or another tab: only the screen that opened first over it, still the
 * one on top when it goes, comes back into the card. A leaf (`useTransitionValues`).
 */
export function LandingWatch({ card, onLanded, onOver }: Props): null {
  const navigation = useStackNavigation();
  const { key } = useRoute();
  const progress = useTransitionValues()?.progress;

  useEffect(() => {
    /** The screen the card opened; the one on top of the page, now or until it left. */
    let opened: string | undefined;
    let onTop: string | undefined;
    /** That screen is coming back, and its progress has started from the bottom. */
    let comes = false;
    let low = false;
    let landed = false;
    /** When it was last far from its place. */
    let lastFar = 0;
    let flight: ReturnType<typeof setTimeout> | undefined;
    let longest: ReturnType<typeof setTimeout> | undefined;

    const look = () => {
      const { routes, index } = navigation.getState();
      const shown = routes[index]?.key;
      clearTimeout(longest);
      if (shown === key) {
        if (!navigation.isFocused()) {
          // Taken away while another tab is shown: nobody sees it go.
          onTop = undefined;
        }
        longest = setTimeout(onOver, LONGEST_MS);
      } else {
        opened ??= shown;
        onTop = shown;
      }
      return opened !== undefined && onTop === opened;
    };
    const land = () => {
      clearTimeout(flight);
      if (!landed) {
        landed = true;
        onLanded();
      }
    };

    look();
    const stops = [
      navigation.addListener('state', () => {
        if (!look()) {
          comes = false;
          clearTimeout(flight);
        }
      }),
      navigation.addListener('transitionStart', ({ data }) => {
        clearTimeout(flight);
        comes = !data.closing && look();
        low = false;
      }),
      navigation.addListener('transitionEnd', ({ data }) => {
        // Told late, it may find the screen of the next card over the page: nothing comes then.
        if (!data.closing && comes) {
          land();
          focusLater(() => card.current);
          onOver();
        }
      }),
    ];
    const told = progress?.addListener(({ value }) => {
      const now = Date.now();
      if (value < LET_GO.far) {
        lastFar = now;
      }
      if (value < 0.5) {
        low = true;
      } else if (comes && low && value >= LANDED) {
        low = false;
        if (now - lastFar < LET_GO.within) {
          flight = setTimeout(land, LET_GO.flight);
        } else {
          land();
        }
      }
    });
    return () => {
      clearTimeout(flight);
      clearTimeout(longest);
      stops.forEach((stop) => stop());
      if (told !== undefined) {
        progress?.removeListener(told);
      }
    };
  }, [card, key, navigation, onLanded, onOver, progress]);
  return null;
}
