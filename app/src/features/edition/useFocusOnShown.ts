import { useEffect, useState, type RefObject } from 'react';
import type { ViewInstance } from 'react-native';

import { useFocusWhen } from '@/ui/useFocusWhen';

/**
 * VoiceOver's focus for what has just taken the place of the control pressed (`focused` when it is
 * first drawn). `onShown`, the same function at each render, ends that gesture: what a later sync
 * brings or removes must not take the focus.
 */
export function useFocusOnShown(
  focused: boolean,
  onShown: () => void,
): RefObject<ViewInstance | null> {
  // Kept from the first drawing: `focused` is false again before the focus is sent.
  const [taking] = useState(focused);
  useEffect(() => onShown(), [onShown]);
  return useFocusWhen(taking);
}
