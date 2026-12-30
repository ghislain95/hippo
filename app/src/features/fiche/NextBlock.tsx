import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { nextFiche, type LibraryEntry } from '@/features/offline/queries';
import { isRead } from '@/features/offline/reading';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Reveal } from '@/ui/motion/Reveal';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SectionTitle } from './templates/SectionTitle';
import { endTexts, menuTexts, nextLabel, nextText } from './texts';

/** What the block does; all but `finish` are those of the fiche's menu. */
export type EndActions = {
  /** Pins, or unpins. */
  pin: () => void;
  annotate: () => void;
  /** Makes it « À lire » again, which stops the recording of its place; or read. */
  read: () => void;
  /** « J'ai lu », which the bar of the fiche has at the standard text sizes. */
  finish: () => void;
};

type Props = {
  item: Pick<components['schemas']['Item'], 'id' | 'is_pinned' | 'read_status'>;
  actions: EndActions;
};

type Choice = {
  word: string;
  icon: IconName;
  /** Whether it is done, and a press undoes it; undefined for what opens a sheet. */
  done?: boolean;
  onPress: () => void;
};

/**
 * « Et maintenant ? » after all there is to read of a fiche (fiche-end design D3, RG-162): pin, annotate,
 * keep to read, side by side, then the next fiche to read. On plain surfaces: glass is for what floats.
 * At the accessibility text sizes all is in one column, « J'ai lu » first, which no bar bears there. Not
 * a part of the « Sommaire »: no `Anchor`.
 */
export function NextBlock({ item, actions }: Props) {
  const { spacing } = useTheme();
  const large = useAccessibilityTextSize();
  const kept = !isRead(item);
  const choices: Choice[] = [
    {
      word: menuTexts.pin,
      icon: item.is_pinned ? 'pin.fill' : 'pin',
      done: item.is_pinned,
      onPress: actions.pin,
    },
    { word: menuTexts.annotate, icon: 'square.and.pencil', onPress: actions.annotate },
    {
      word: endTexts.keep,
      icon: kept ? 'book.fill' : 'book',
      done: kept,
      onPress: actions.read,
    },
  ];
  return (
    <Reveal testID="next-block" style={{ gap: large ? spacing.sm : spacing.md }}>
      <SectionTitle title={endTexts.heading} />
      {large ? (
        <>
          <Button label={endTexts.read} icon="checkmark" onPress={actions.finish} />
          {choices.map(({ word, icon, done, onPress }) => (
            <Button
              key={word}
              label={word}
              icon={icon}
              kind="secondary"
              selected={done}
              onPress={onPress}
            />
          ))}
        </>
      ) : (
        <View style={[styles.row, { gap: spacing.sm }]}>
          {choices.map((choice) => (
            <ChoiceButton key={choice.word} {...choice} />
          ))}
        </View>
      )}
      <NextFiche after={item.id} />
    </Reveal>
  );
}

/** One of the three, its icon over its word: done, on the accent, its icon filled. It turns to that look. */
function ChoiceButton({ word, icon, done = false, onPress }: Choice) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={word}
      accessibilityState={{ selected: done }}
      onPress={onPress}
      drop={done ? colors.background : colors.text}
      style={[
        styles.choice,
        { borderRadius: radius.card, backgroundColor: done ? colors.accent : colors.soft },
      ]}
    >
      <Turned face={done} solid>
        <Face word={word} icon={icon} done={done} />
      </Turned>
    </Pressable>
  );
}

/** On a ground of its own: the look that leaves hides the one that comes, and fades over it. */
function Face({ word, icon, done }: Pick<Choice, 'word' | 'icon'> & { done: boolean }) {
  const { colors, radius, spacing } = useTheme();
  const colour = done ? colors.background : colors.text;
  return (
    <View
      testID="choice-face"
      style={[
        styles.face,
        {
          gap: spacing.xs,
          paddingHorizontal: spacing.xs,
          paddingVertical: spacing.lg,
          borderRadius: radius.card,
          backgroundColor: done ? colors.accent : colors.soft,
        },
      ]}
    >
      <Icon name={icon} size="subheading" tintColor={colour} />
      <ThemedText size="callout" weight="semibold" style={[styles.word, { color: colour }]}>
        {word}
      </ThemedText>
    </View>
  );
}

/** The first of « À lire » that is not the fiche shown (design D4); nothing without any. */
function NextFiche({ after }: { after: string }) {
  const { value } = useCopyQuery(['nextFiche', after], (db) => nextFiche(db, after));
  return value ? <NextRow summary={value.summary} /> : null;
}

/** It takes the place of the fiche shown: going back leads to where the reading started. */
function NextRow({ summary }: Pick<LibraryEntry, 'summary'>) {
  const { colors, radius, spacing } = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  const gone = useRef(false);
  const { id, title, reading_minutes: minutes } = summary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nextLabel(title, minutes)}
      onPress={() => {
        // A second press would replace the one that comes.
        if (!gone.current) {
          gone.current = true;
          router.replace({ pathname: '/item/[id]', params: { id } });
        }
      }}
      raised="row"
      style={[
        styles.row,
        styles.next,
        {
          gap: spacing.md,
          marginTop: spacing.xs,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderRadius: radius.card,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <View style={[styles.texts, { gap: spacing.xxs }]}>
        <ThemedText size="caption" color="textMuted">
          {nextText(minutes)}
        </ThemedText>
        <ThemedText weight="semibold">{title}</ThemedText>
      </View>
      {large ? null : <Icon name="chevron.right" size="callout" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  // From the top: the icons are on one line, whatever the lines of their words.
  choice: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  face: {
    alignItems: 'center',
  },
  word: {
    textAlign: 'center',
  },
  next: {
    alignItems: 'center',
  },
  texts: {
    flex: 1,
  },
});
