import { createContext, useContext } from 'react';
import { View } from 'react-native';

import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { ThemedText } from '@/ui/ThemedText';

import { useTitleOf } from './Anchor';
import { TOP } from './contents';

/**
 * What is laid over the bottom of the fiche, offered to VoiceOver at its title: « Reprendre à N % »
 * and « Sommaire », each only while its button is there. A context: when one goes, the title alone is
 * drawn again, not the fiche.
 */
export const TitleActionsContext = createContext<readonly SpokenAction[]>([]);

/**
 * The title of the item, whole and selectable, and the first heading of its fiche. One view for
 * VoiceOver: React Native (0.88) makes the element of a text itself and gives it no custom action
 * (`RCTParagraphComponentAccessibilityProvider.mm`).
 */
export function ItemTitle({ title }: { title: string }) {
  const actions = useContext(TitleActionsContext);
  return (
    <View
      ref={useTitleOf(TOP)}
      accessible
      accessibilityRole="header"
      accessibilityLabel={title}
      {...menuAccessibility(actions)}
    >
      <ThemedText size="heading" weight="bold" selectable>
        {title}
      </ThemedText>
    </View>
  );
}
