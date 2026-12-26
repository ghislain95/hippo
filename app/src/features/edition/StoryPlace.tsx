import { Stack } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';

import { headerPlace } from '@/ui/headerIcon';
import type { SpokenAction } from '@/ui/menuAccessibility';
import { useTheme } from '@/ui/theme/useTheme';

import { END_LABEL, placeLabel, placeText, storyTexts } from './texts';

/** One card further, or one back. */
export type OnStep = (by: 1 | -1) => void;

/**
 * What does the same as a swipe, from this card: « Suivante », « Fin » on the last event, then
 * « Précédente » (RG-122). `count` events, then the last card.
 */
export const waysFrom = (card: number, count: number, onStep: OnStep): SpokenAction[] => [
  ...(card < count
    ? [
        {
          key: 'next',
          title: card === count - 1 ? storyTexts.end : storyTexts.next,
          onPress: () => onStep(1),
        },
      ]
    : []),
  ...(card > 0 ? [{ key: 'previous', title: storyTexts.previous, onPress: () => onStep(-1) }] : []),
];

type Props = {
  /** The card the others stopped at, from 0; `count` for the last card. */
  card: number;
  /** The events. */
  count: number;
  onStep: OnStep;
};

/**
 * The place of a card among the others, « 3 sur 9 », « Fin » on the last card, alone at the right of the
 * native bar: touched, it opens the way of who does not swipe (news-cards design D6). Given again when
 * the cards stop, not while a finger moves them: the options of a screen draw its bar again.
 */
export function StoryPlace({ card, count, onStep }: Props) {
  const theme = useTheme();
  // The latest: the bar keeps what it was given at the last stop.
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  }, [onStep]);
  const options = useMemo(
    () => ({
      unstable_headerRightItems: () => [
        headerPlace(theme, {
          text: card === count ? storyTexts.end : placeText(card + 1, count),
          label: card === count ? END_LABEL : placeLabel(card + 1, count),
          actions: waysFrom(card, count, (by) => step.current(by)),
        }),
      ],
    }),
    [card, count, theme],
  );
  return <Stack.Screen options={options} />;
}
