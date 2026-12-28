import { createContext, useContext, useState } from 'react';
import { Pressable as NativePressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { MarginStroke } from '@/ui/art/MarginStroke';
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { entranceOf } from '@/ui/motion/movements';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { useTitleOf } from './Anchor';
import { TOP } from './contents';
import { createLive, useLive, type Live } from './live';
import { titleTexts } from './texts';

/**
 * What is laid over the bottom of the fiche, offered to VoiceOver at its title: « Reprendre à N % »,
 * « Sommaire » and « J'ai lu », each only while its button is there, and « Modifier le titre ». A context: when
 * one goes, the title alone is drawn again, not the fiche.
 */
export const TitleActionsContext = createContext<readonly SpokenAction[]>([]);

/** What a fiche does with its title (RG-163); the same object as long as the fiche is open. */
export type TitleChange = {
  /** The passage that the layer draws in place of the fiche (`useLift`). */
  hidden: Live<string | null>;
  /** How many times the user kept a title here: each draws the stroke in the margin. */
  kept: Live<number>;
  /** A touch on it, or on what says that it is the user's. */
  raise: () => void;
};

export const TitleChangeContext = createContext<TitleChange>({
  hidden: createLive<string | null>(null),
  kept: createLive(0),
  raise: () => undefined,
});

/** A heading does not hold in the width at the accessibility text sizes: iOS would cut a long word in two. */
export const useItemTitleSize = () => (useAccessibilityTextSize() ? 'subheading' : 'heading');

type Props = {
  title: string;
  /** The one Hippo gave, when this one is the user's. */
  given: string | null;
};

/**
 * The title of the item, whole and selectable, and the first heading of its fiche. One view for
 * VoiceOver: React Native (0.88) makes the element of a text itself and gives it no custom action
 * (`RCTParagraphComponentAccessibilityProvider.mm`). It rises with the header, when the fiche arrives. A touch
 * lifts it (`PassageLayer`), which then draws it; a long press is left to iOS, that copies it. One of the user
 * has a stroke in its margin, and says so under it.
 */
export function ItemTitle({ title, given }: Props) {
  const actions = useContext(TitleActionsContext);
  const change = useContext(TitleChangeContext);
  const away = useLive(change.hidden) === TOP;
  const kept = useLive(change.kept);
  return (
    <View>
      <View>
        <View
          ref={useTitleOf(TOP)}
          accessible
          accessibilityRole="header"
          accessibilityLabel={title}
          {...menuAccessibility(actions)}
          style={{ opacity: away ? 0 : 1 }}
        >
          <Pressable
            accessible={false}
            drop={null}
            onPress={change.raise}
            // Without one, letting go after a long press would be a touch too.
            onLongPress={leftToIos}
          >
            <Title size={useItemTitleSize()} selectable rises="opening">
              {title}
            </Title>
          </Pressable>
        </View>
        {given === null ? null : <MarginStroke key={kept} draws={kept > 0} />}
      </View>
      {given === null ? null : <ByYou key={kept} arrives={kept > 0} onPress={change.raise} />}
    </View>
  );
}

const leftToIos = () => undefined;

/** The room « Modifié par toi » takes under the title, in points. */
const LINE = 32;

type GivenProps = {
  /** The title has just been kept. */
  arrives: boolean;
  onPress: () => void;
};

/**
 * « Modifié par toi »: a touch lifts the title, with what Hippo had written and « Remettre » beside it
 * (item-title design D7). Nothing unfolds in the fiche: what is under it would be pushed at once.
 */
function ByYou({ arrives, onPress }: GivenProps) {
  const { sizes } = useTheme();
  const reducedMotion = useReducedMotion();
  // Made once: given again, it would play again.
  const [entering] = useState(() => (arrives ? entranceOf('content', 0, reducedMotion) : null));
  return (
    <Animated.View style={entering}>
      <NativePressable
        accessibilityRole="button"
        accessibilityLabel={titleTexts.byYou}
        accessibilityHint={titleTexts.byYouHint}
        onPress={onPress}
        style={({ pressed }) => [
          styles.mark,
          // A whole target, in the room of a line: what is around it is no closer.
          {
            minHeight: sizes.target,
            marginVertical: (LINE - sizes.target) / 2,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <ThemedText size="caption" weight="semibold" color="accent">
          {titleTexts.byYou}
        </ThemedText>
      </NativePressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
});
