import { createContext, useContext } from 'react';
import { View } from 'react-native';

import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { Title } from '@/ui/Title';

import { useTitleOf } from './Anchor';
import { TOP } from './contents';

/**
 * What is laid over the bottom of the fiche, offered to VoiceOver at its title: « Reprendre à N % »,
 * « Sommaire » and « J'ai lu », each only while its button is there. A context: when one goes, the title alone is
 * drawn again, not the fiche.
 */
export const TitleActionsContext = createContext<readonly SpokenAction[]>([]);

/**
 * The title of the item, whole and selectable, and the first heading of its fiche. One view for
 * VoiceOver: React Native (0.88) makes the element of a text itself and gives it no custom action
 * (`RCTParagraphComponentAccessibilityProvider.mm`). It rises with the header, when the fiche arrives.
 */
export function ItemTitle({ title }: { title: string }) {
  const actions = useContext(TitleActionsContext);
  // A heading does not hold in the width at the accessibility text sizes: iOS would cut a long word in two.
  const large = useAccessibilityTextSize();
  return (
    <View
      ref={useTitleOf(TOP)}
      accessible
      accessibilityRole="header"
      accessibilityLabel={title}
      {...menuAccessibility(actions)}
    >
      <Title size={large ? 'subheading' : 'heading'} selectable rises="opening">
        {title}
      </Title>
    </View>
  );
}
