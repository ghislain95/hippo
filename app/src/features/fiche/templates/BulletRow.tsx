import type { ReactNode } from 'react';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';

import { MarkedRow } from './MarkedRow';

/** A row of a bulleted list: its bullet, hidden from VoiceOver, then its text. `bare`: more of the row above it. */
export function BulletRow({ bare = false, children }: { bare?: boolean; children: ReactNode }) {
  if (useAccessibilityTextSize() && bare) {
    return children;
  }
  return (
    <MarkedRow
      gap="sm"
      mark={
        <ThemedText
          color="textMuted"
          importantForAccessibility="no"
          accessibilityElementsHidden
          style={bare ? { opacity: 0 } : null}
        >
          •
        </ThemedText>
      }
    >
      {children}
    </MarkedRow>
  );
}
