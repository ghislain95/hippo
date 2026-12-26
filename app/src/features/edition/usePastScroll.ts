import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback } from 'react';
import { useDerivedValue } from 'react-native-reanimated';

import { useReveals } from '@/ui/motion/Reveal';
import { useScrollPosition } from '@/ui/motion/scroll';
import { useBetweenBars, type BetweenBars } from '@/ui/motion/useBetweenBars';

/**
 * What follows the scroll of a previous morning (news-cards design D13): the sea at its end. Its blocks are
 * simply there: they enter in Aujourd'hui alone. `screen` goes to `Screen`.
 */
export function usePastScroll() {
  const bar = useHeaderHeight();
  // Not a number until iOS tells the first one: before, the height of the bar is a guess.
  const position = useScrollPosition(Number.NaN);
  const distance = useDerivedValue(() => {
    const told = position.get() + bar;
    return Number.isNaN(told) ? 0 : Math.max(told, 0);
  });
  const reveals = useReveals(distance, false);
  const { measure } = reveals;
  const onLayout = useBetweenBars(
    useCallback((shown: BetweenBars) => measure({ top: 0, ...shown }), [measure]),
  );
  return { reveals, screen: { position, onLayout } };
}
