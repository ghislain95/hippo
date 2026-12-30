import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { tell } from '@/features/classification/dialogs';
import { ArticleLink } from '@/features/edition/ArticleLink';
import { Disagreement } from '@/features/edition/Disagreement';
import { SourceLinks } from '@/features/edition/SourceLinks';
import { articlesOf, sentencesOf } from '@/features/edition/stories';
import { CopyGate } from '@/features/offline/CopyGate';
import {
  activeCount,
  FOLLOW_LIMIT,
  type FollowStep,
  type ShownFollow,
} from '@/features/offline/follows';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useFollowActions, useFollows } from '@/features/offline/useFollows';
import { Button } from '@/ui/Button';
import { formatDateAlone } from '@/ui/dates';
import { Fold } from '@/ui/motion/Fold';
import { Turned } from '@/ui/motion/Turned';
import { Screen } from '@/ui/Screen';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { followTexts, listTexts } from './texts';
import { threadStatus } from './view';

/**
 * The thread of a followed event (RG-128, news-follow design D14): its steps, the latest first,
 * each with its day, its title, its facts and its disagreements with their media, or its articles;
 * then « Ne plus suivre » or « Suivre de nouveau ». Read in the copy, without network; `id` comes
 * from the route and may be anything.
 */
export function ThreadScreen({ id }: { id: string }) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { value, unavailable, answered } = useFollows();
  const gate = useCopyGate(unavailable);
  const follow = value?.find((shown) => shown.id === id) ?? null;
  const [failed, setFailed] = useState(false);
  useAnnounced(failed ? listTexts.linkFailed : null);

  const open = (url: string) => {
    setFailed(false);
    // The error is not kept: it can hold the address (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };

  return (
    <Screen testID="thread-screen">
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : !answered ? null : follow === null ? (
        <StateMessage icon={stateIcons.gone} title={listTexts.gone} />
      ) : (
        <View style={{ gap: theme.spacing.lg }}>
          <View style={{ gap: theme.spacing.xs }}>
            <Title size={large ? 'subheading' : 'heading'} accessibilityRole="header">
              {follow.title}
            </Title>
            <Turned face={follow.stoppedAt !== null}>
              <ThemedText size="callout" color="textMuted">
                {threadStatus(follow)}
              </ThemedText>
            </Turned>
          </View>
          {follow.thread.length === 0 ? null : (
            <View
              style={[
                styles.group,
                {
                  paddingTop: theme.spacing.lg,
                  paddingHorizontal: theme.spacing.lg,
                  borderRadius: theme.radius.card,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surface,
                },
              ]}
            >
              {follow.thread.map((step, index) => (
                <ThreadStep
                  key={step.date}
                  step={step}
                  latest={index === 0}
                  last={index === follow.thread.length - 1}
                  onOpen={open}
                />
              ))}
            </View>
          )}
          <Fold open={failed} gap={theme.spacing.lg}>
            <ThemedText size="caption" color="danger" accessibilityRole="alert">
              {listTexts.linkFailed}
            </ThemedText>
          </Fold>
          {follow.thread.some(({ sentences }) => sentences.length > 0) ? (
            <ThemedText size="caption" color="textMuted">
              {listTexts.byAi}
            </ThemedText>
          ) : null}
          <Gesture follow={follow} full={activeCount(value ?? []) >= FOLLOW_LIMIT} />
        </View>
      )}
    </Screen>
  );
}

/** A step of the thread, on its line: the dot of the latest one in the accent. */
function ThreadStep({
  step,
  latest,
  last,
  onOpen,
}: {
  step: FollowStep;
  latest: boolean;
  last: boolean;
  onOpen: (url: string) => void;
}) {
  const theme = useTheme();
  const sentences = sentencesOf(step);
  const dot = theme.spacing.md;
  return (
    <View
      testID="thread-step"
      style={[styles.step, { gap: theme.spacing.md, paddingBottom: theme.spacing.xl }]}
    >
      <View style={{ width: dot }} accessibilityElementsHidden importantForAccessibility="no">
        <View
          style={{
            width: dot,
            height: dot,
            marginTop: theme.spacing.xs,
            borderRadius: theme.radius.pill,
            backgroundColor: latest ? theme.colors.accent : theme.colors.border,
          }}
        />
        {last ? null : (
          <View
            style={[
              styles.line,
              {
                width: theme.sizes.edge / 2,
                marginTop: theme.spacing.xs,
                marginBottom: -theme.spacing.xl,
                backgroundColor: theme.colors.border,
              },
            ]}
          />
        )}
      </View>
      <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
        <ThemedText size="caption" weight="semibold" color="textMuted">
          {formatDateAlone(step.date) ?? step.date}
        </ThemedText>
        <ThemedText weight="semibold" accessibilityRole="header">
          {step.title}
        </ThemedText>
        {sentences.length === 0
          ? articlesOf(step).map((named) => (
              <ArticleLink key={named.name} named={named} withTitle onOpen={onOpen} />
            ))
          : sentences
              .filter(({ kind }) => kind === 'fact')
              .map(({ text, articles }, index) => (
                <View key={index}>
                  <ThemedText size="callout">{text}</ThemedText>
                  <SourceLinks articles={articles} onOpen={onOpen} />
                </View>
              ))}
        <Disagreement
          sentences={sentences.filter(({ kind }) => kind === 'disagreement')}
          sources={({ articles }) => <SourceLinks articles={articles} onOpen={onOpen} />}
        />
      </View>
    </View>
  );
}

/**
 * « Ne plus suivre », or « Suivre de nouveau » within the limit of ten, and what it means. Once the
 * thread shows the gesture, VoiceOver says its new state: the button keeps the focus, its text
 * changed under it.
 */
function Gesture({ follow, full }: { follow: ShownFollow; full: boolean }) {
  const theme = useTheme();
  const actions = useFollowActions();
  const [met, setMet] = useState(false);
  const stopped = follow.stoppedAt !== null;
  // A follow stopped meanwhile leaves room again.
  const limited = met && stopped && full;
  // Whether the last gesture asked it stopped; null before any.
  const [asked, setAsked] = useState<boolean | null>(null);
  // A role « alert » says nothing on iOS.
  useAnnounced(limited ? followTexts.limit : asked === stopped ? threadStatus(follow) : null);
  // Not a state: a second press may come before the next drawing.
  const pressing = useRef(false);

  const press = async () => {
    if (stopped && full) {
      setMet(true);
      return;
    }
    if (pressing.current) {
      return;
    }
    pressing.current = true;
    try {
      setAsked(!stopped);
      await (stopped ? actions.resume(follow.id) : actions.stop(follow.id));
    } catch {
      setAsked(null);
      tell({ title: followTexts.notKept, message: followTexts.notKeptHint });
    } finally {
      pressing.current = false;
    }
  };

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Button
        kind="secondary"
        label={stopped ? listTexts.resume : listTexts.stop}
        accessibilityLabel={`${stopped ? listTexts.resume : listTexts.stop}, ${follow.title}`}
        onPress={() => void press()}
      />
      <Turned face={`${limited} ${stopped}`}>
        <ThemedText size="caption" color={limited ? 'text' : 'textMuted'} style={styles.centred}>
          {limited ? followTexts.limit : stopped ? listTexts.resumable : listTexts.stopsAlone}
        </ThemedText>
      </Turned>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  step: {
    flexDirection: 'row',
  },
  line: {
    alignSelf: 'center',
    flexGrow: 1,
  },
  texts: {
    flex: 1,
  },
  centred: {
    textAlign: 'center',
  },
});
