import type { ReactNode } from 'react';

import { ThemedText } from '@/ui/ThemedText';

import { MarkedRow } from './MarkedRow';

/** A row of a bulleted list: its bullet, hidden from VoiceOver, then its text. */
export function BulletRow({ children }: { children: ReactNode }) {
  return (
    <MarkedRow
      gap="sm"
      mark={
        <ThemedText color="textMuted" importantForAccessibility="no" accessibilityElementsHidden>
          •
        </ThemedText>
      }
    >
      {children}
    </MarkedRow>
  );
}
