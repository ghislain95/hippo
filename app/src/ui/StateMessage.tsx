import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { DECORATION } from './art/decoration';
import { Mascot } from './art/Mascot';
import type { Pose } from './art/mascotPoses';
import { WaitWave } from './art/WaitWave';
import { Icon, type IconName } from './Icon';
import { Turned } from './motion/Turned';
import { useAccessibilityTextSize } from './textScale';
import { ThemedText } from './ThemedText';
import { Title } from './Title';
import { useTheme } from './theme/useTheme';

/** The poses it may have over a message, and how high each is drawn (points). */
const MASCOT_HEIGHTS = { awake: 112, asleep: 96, diving: 72 } satisfies Partial<
  Record<Pose, number>
>;

type StatePose = keyof typeof MASCOT_HEIGHTS;

type Props = {
  title: string;
  /** Nothing when the title says it all. */
  text?: string;
  /** Its button, if any. */
  children?: ReactNode;
} & (
  | {
      /** The symbol above the title; the sign of a wait without it. */
      icon?: IconName;
      mascot?: never;
    }
  | {
      /** The mascot instead: in its four places only (`ink-drawings`), never an error nor a wait. */
      mascot: StatePose;
      icon?: never;
    }
);

/**
 * What a whole screen says when it has nothing to show, or cannot show it: an empty list, a first
 * sync, a server that does not answer (capture-and-states design D6). A part of a screen that shows
 * something else has `Notice`. Its drawing, whichever it is, is hidden from VoiceOver. Drawn again with
 * another message, as a wait that ends in an error, it turns to it in its place.
 */
export function StateMessage({ icon, mascot, title, text, children }: Props) {
  const theme = useTheme();
  // A long word (« injoignable ») would otherwise break in the middle, as in `Button`.
  const large = useAccessibilityTextSize();
  return (
    <View
      testID="state-message"
      style={[
        styles.state,
        {
          gap: theme.spacing.sm,
          paddingHorizontal: large ? theme.spacing.sm : theme.spacing.xl,
          paddingVertical: theme.spacing.xxl,
        },
      ]}
    >
      {mascot === undefined ? (
        <View
          {...DECORATION}
          testID="state-drawing"
          style={[
            styles.icon,
            {
              minWidth: theme.sizes.stateIcon,
              minHeight: theme.sizes.stateIcon,
              paddingVertical: theme.spacing.md,
              // The sign of a wait is as wide as the frame, which keeps its width once it is an icon.
              paddingHorizontal: icon === undefined ? 0 : theme.spacing.md,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.surface,
            },
          ]}
        >
          <Turned face={icon ?? 'waits'} style={styles.icon}>
            {icon === undefined ? (
              <WaitWave size="large" colour={theme.colors.textMuted} />
            ) : (
              <Icon name={icon} size="heading" color="text" />
            )}
          </Turned>
        </View>
      ) : (
        <StateMascot pose={mascot} />
      )}
      <Turned face={title} style={styles.words}>
        <Title size={large ? 'body' : 'subheading'} accessibilityRole="header" style={styles.text}>
          {title}
        </Title>
      </Turned>
      {text === undefined ? null : (
        <Turned face={text} style={styles.words}>
          <ThemedText size="callout" color="textMuted" style={styles.text}>
            {text}
          </ThemedText>
        </Turned>
      )}
      {children}
    </View>
  );
}

/** The mascot over a message; none at the accessibility text sizes, where the text takes its room. */
export function StateMascot({ pose }: { pose: StatePose }) {
  return useAccessibilityTextSize() ? null : <Mascot pose={pose} height={MASCOT_HEIGHTS[pose]} />;
}

const styles = StyleSheet.create({
  state: {
    alignItems: 'center',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: {
    alignItems: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
