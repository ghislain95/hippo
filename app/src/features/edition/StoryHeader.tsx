import type { Ref } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { followMark } from '@/features/follow/view';
import { useFollows } from '@/features/offline/useFollows';
import { DECORATION } from '@/ui/art/decoration';
import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { InkPattern } from '@/ui/art/InkPattern';
import { Icon } from '@/ui/Icon';
import { Fold } from '@/ui/motion/Fold';
import type { SpokenAction } from '@/ui/menuAccessibility';
import { useParallax, type ScrollDistance } from '@/ui/motion/scroll';
import { useCardGlide } from '@/ui/motion/useCardPlace';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CURVES_RATIO, headOf, ON_HEAD } from './cardLook';
import { CardTitle } from './CardTitle';
import { sectionOf, storyKey } from './navigation';
import type { Edition, EditionStory } from './stories';
import { overlineOf, storyTexts } from './texts';

/** How much slower than the text the curves leave, as the cover of a fiche. */
const SLOWER_BY = 0.25;

type Props = {
  story: EditionStory;
  edition: Edition;
  /** « Pas pour moi » was done to it, here or on the other iPhone: it says so first. */
  dismissed: boolean;
  /** How far its card is from being in front (`useCardPlace`), and how far it is scrolled. */
  away: ScrollDistance;
  position: ScrollDistance;
  /** What VoiceOver does from the title: the ways to the neighbours. */
  actions: readonly SpokenAction[];
  /** The title, which VoiceOver goes to once its card has come in front. */
  ref?: Ref<ViewInstance>;
};

/**
 * The head of the card of an event (RG-117, RG-118, RG-122, RG-133, news-cards design D4, D11, D14), in
 * the colour of its section: its curves, its overline, as its line has it, then its whole title, a header.
 * The curves are of the ivory of the texts, and none is under them. A word of the overline says what its
 * colour says on the line. At the accessibility text sizes, its texts alone, the title a size down:
 * iOS cuts in two a word wider than its line.
 */
export function StoryHeader({ story, edition, dismissed, away, position, actions, ref }: Props) {
  const { spacing } = useTheme();
  const window = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const { value: follows } = useFollows();
  const section = sectionOf(edition, story);
  const step = section.step ? followMark(edition, story, follows ?? null) : null;
  const overline = [
    ...(dismissed ? [storyTexts.dismissed] : []),
    ...overlineOf(story, { tech: section.tech, first: section.first }, step).map(
      ({ text }) => text,
    ),
  ];
  const ground = headOf(section);
  return (
    <View
      testID="story-head"
      style={{
        backgroundColor: ground,
        paddingBottom: (window.width * INK_LINE.height) / INK_LINE.width,
      }}
    >
      {/* What a pull uncovers. */}
      <View
        {...DECORATION}
        testID="story-pull"
        style={[
          styles.pull,
          { top: -window.height, height: window.height, backgroundColor: ground },
        ]}
      />
      {large ? null : <Curves id={storyKey(edition, story)} away={away} position={position} />}
      <View
        style={{
          gap: spacing.xs,
          paddingHorizontal: spacing.lg,
          paddingTop: large ? spacing.lg : 0,
        }}
      >
        <Fold open={overline.length > 0} gap={spacing.xs}>
          <View style={[styles.overline, { gap: spacing.xs }]}>
            {dismissed ? <Icon name="eye.slash" size="caption" tintColor={ON_HEAD} /> : null}
            <ThemedText
              testID="story-overline"
              size="caption"
              weight="semibold"
              style={[styles.written, styles.overlineText]}
            >
              {overline.join(' · ')}
            </ThemedText>
          </View>
        </Fold>
        <CardTitle
          ref={ref}
          text={story.title}
          size={large ? 'subheading' : 'heading'}
          style={styles.written}
          actions={actions}
        />
      </View>
      <InkLine below="surface" />
    </View>
  );
}

type CurvesProps = Pick<Props, 'away' | 'position'> & { id: string };

/** Those of the band of its line when it leads: from edge to edge, cut above the texts. */
function Curves({ id, away, position }: CurvesProps) {
  const glide = useCardGlide(away);
  return (
    <View {...DECORATION} testID="story-curves" style={styles.curves}>
      <Animated.View
        testID="story-curves-slower"
        style={[StyleSheet.absoluteFill, useParallax(position, SLOWER_BY)]}
      >
        <InkPattern id={id} on={ON_HEAD} scale={1} glide={glide} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  curves: {
    aspectRatio: CURVES_RATIO,
    overflow: 'hidden',
  },
  overline: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  overlineText: {
    flexShrink: 1,
  },
  pull: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
  written: {
    color: ON_HEAD,
  },
});
