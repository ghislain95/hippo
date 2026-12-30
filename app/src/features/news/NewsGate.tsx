import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { FoldRows } from '@/ui/motion/FoldRows';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useNow } from '@/ui/useNow';

import type { NewsChoices } from './choices';
import { alertFor } from './problems';
import { choicesAge, newsTexts } from './texts';
import { useNewsChoices, type ReadProblem } from './useNewsChoices';

type Props = {
  /** `editable`: the last read succeeded, so a change can be sent. */
  children: (choices: NewsChoices, editable: boolean) => ReactNode;
  /**
   * What the page shows from the iPhone, whatever the server answers (« Écartés ces 7 jours »):
   * above the choices, or under why there are none.
   */
  always?: ReactNode;
};

const refusedToken = alertFor({ kind: 'tokenRefused' }, 'feed');

const PROBLEMS: Record<ReadProblem, { icon: IconName; title: string; text: string }> = {
  offline: { icon: stateIcons.noAnswer, title: newsTexts.offline, text: newsTexts.setWhenUp },
  outdated: { icon: stateIcons.failed, title: newsTexts.outdated, text: newsTexts.outdatedText },
  tokenRefused: {
    icon: stateIcons.tokenRefused,
    title: refusedToken?.title ?? '',
    text: refusedToken?.message ?? '',
  },
  failed: { icon: stateIcons.failed, title: newsTexts.failed, text: newsTexts.failedText },
};

/**
 * What every screen and sheet of « Ta veille » shows first (news-sources design D11): the last
 * choices of the session, dated and unchangeable when the last read failed; without any, why, and
 * « Réessayer ».
 */
export function NewsGate({ children, always = null }: Props) {
  const theme = useTheme();
  const { choices, answeredAt, problem, readAgain } = useNewsChoices();
  /** Why it failed, kept while « Réessayer » waits: the query forgets it then. */
  const [trying, setTrying] = useState<ReadProblem | null>(null);
  const [tried, setTried] = useState(false);
  const shown = trying ?? problem;
  // A later failure, which may end by itself, is not one « Réessayer » was pressed for.
  if (tried && trying === null && problem !== null) {
    setTried(false);
  }
  // « Réessayer » is gone: the line above the choices takes its place.
  const line = useFocusWhen(tried && shown === null);

  const tryAgain = async () => {
    setTrying(problem);
    setTried(true);
    await readAgain();
    setTrying(null);
  };
  const retry = (
    <Button
      label={trying === null ? newsTexts.tryAgain : newsTexts.tryingAgain}
      disabled={trying !== null}
      onPress={() => void tryAgain()}
    />
  );

  if (choices === null) {
    return (
      <>
        {shown === null ? (
          <StateMessage title={newsTexts.reading} text={newsTexts.readingText} />
        ) : (
          <StateMessage
            icon={PROBLEMS[shown].icon}
            title={PROBLEMS[shown].title}
            text={PROBLEMS[shown].text}
          >
            {retry}
          </StateMessage>
        )}
        {always}
      </>
    );
  }
  return (
    <>
      <FoldRows gap={theme.spacing.lg}>
        {shown === null ? (
          <View key="fresh" ref={line} accessible accessibilityRole="text">
            <ThemedText size="callout" color="textMuted">
              {newsTexts.nextEdition}
            </ThemedText>
          </View>
        ) : (
          <StaleNotice key="stale" problem={shown} answeredAt={answeredAt}>
            {retry}
          </StaleNotice>
        )}
      </FoldRows>
      {always}
      {children(choices, shown === null)}
    </>
  );
}

type StaleProps = { problem: ReadProblem; answeredAt: number; children: ReactNode };

/** Above choices that cannot be changed: why, and their age. */
function StaleNotice({ problem, answeredAt, children }: StaleProps) {
  const theme = useTheme();
  const now = useNow('minute');
  const { icon, title, text } = PROBLEMS[problem];
  const age = choicesAge(answeredAt, now);
  return (
    <View
      testID="stale-notice"
      style={[
        styles.notice,
        {
          padding: theme.spacing.lg,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${title}. ${text} ${age}`}
        style={{ gap: theme.spacing.xs }}
      >
        <View style={[styles.title, { gap: theme.spacing.sm }]}>
          <Icon name={icon} />
          <ThemedText weight="semibold" style={styles.shrink}>
            {title}
          </ThemedText>
        </View>
        <ThemedText size="callout" color="textMuted">
          {text}
        </ThemedText>
        <ThemedText size="callout" color="textMuted">
          {age}
        </ThemedText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  shrink: {
    flexShrink: 1,
  },
});
