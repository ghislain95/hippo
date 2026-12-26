import type { ComponentProps, Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import type { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';

type Props = {
  text: string;
  size: ComponentProps<typeof Title>['size'];
  style?: ComponentProps<typeof ThemedText>['style'];
  /** What VoiceOver does from it: the ways to the neighbours. */
  actions: readonly SpokenAction[];
  /** VoiceOver goes to it once its card has come in front. */
  ref?: Ref<ViewInstance>;
};

/**
 * The title of a card of the edition, a header (news-cards design D14). A view: React Native (0.88)
 * gives a text no custom action (`ItemTitle`).
 */
export function CardTitle({ text, size, style, actions, ref }: Props) {
  return (
    <View
      ref={ref}
      accessible
      accessibilityRole="header"
      accessibilityLabel={text}
      {...menuAccessibility(actions)}
    >
      <Title size={size} style={style}>
        {text}
      </Title>
    </View>
  );
}
