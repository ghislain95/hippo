import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Has VoiceOver read `text` when it appears, and again when it changes: an error under a field (a
 * live region is Android only).
 */
export function useAnnounced(text: string | null): void {
  useEffect(() => {
    if (text !== null) {
      AccessibilityInfo.announceForAccessibility(text);
    }
  }, [text]);
}
