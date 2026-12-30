import { useRouter } from 'expo-router';
import { useState, type Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { markedCard } from '@/ui/colour';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { ActionRow } from './ActionRow';
import type { NewsFeed } from './choices';
import { retryFailure } from './problems';
import { failureText, newsTexts, silentText, stateText } from './texts';
import { useNewsWrites, wasDone } from './useNewsWrites';

type Props = {
  /** A source that fails or is silent. */
  feed: NewsFeed;
  now: number;
  editable: boolean;
  onCut: () => Promise<boolean>;
  onRetried: () => void;
  /** What it says, to give it VoiceOver's focus. */
  ref?: Ref<ViewInstance>;
};

/**
 * What is wrong with a source, or only quiet (RG-111, RG-127): a failure says why and what can be
 * done, a silence says that it is none.
 */
export function FeedTrouble({ feed, now, editable, onCut, onRetried, ref }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const writes = useNewsWrites();
  const [retrying, setRetrying] = useState(false);
  const [stillFails, setStillFails] = useState<string | null>(null);
  useAnnounced(stillFails);
  const isFailing = feed.status === 'failing';

  const { ground, edge } = markedCard(theme.colors.warning, theme.colors.surface);
  const state = stateText(feed, now) ?? '';
  const why = isFailing
    ? `${failureText(feed.failure)} ${newsTexts.retriesAlone}`
    : silentText(feed, now);

  const retry = async () => {
    setRetrying(true);
    setStillFails(null);
    const outcome = await writes.retryFeed(feed.id);
    const failure = retryFailure(outcome);
    setRetrying(false);
    setStillFails(failure);
    if (failure === null && wasDone(outcome, 'feed')) {
      onRetried();
    }
  };

  return (
    <>
      <View
        ref={ref}
        testID="feed-trouble"
        accessible
        accessibilityLabel={[`${state}.`, why, isFailing ? null : newsTexts.notAFailure, stillFails]
          .filter((part) => part !== null)
          .join(' ')
          .replaceAll(NO_BREAK_SPACE, ' ')}
        style={[
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.lg,
            borderRadius: theme.radius.control,
            backgroundColor: theme.colors.surface,
          },
          // Only a failure is an alert.
          isFailing && {
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: edge,
            backgroundColor: ground,
          },
        ]}
      >
        <ThemedText weight="semibold" color={isFailing ? 'warning' : 'text'}>
          {state}
        </ThemedText>
        <ThemedText size="callout">{why}</ThemedText>
        {isFailing ? null : <ThemedText size="callout">{newsTexts.notAFailure}</ThemedText>}
        <Fold testID="still-fails" open={stillFails !== null} gap={theme.spacing.xs}>
          {stillFails === null ? null : (
            <ThemedText size="callout" weight="semibold">
              {stillFails}
            </ThemedText>
          )}
        </Fold>
      </View>
      <RowGroup>
        {isFailing ? (
          <ActionRow
            label={retrying ? newsTexts.retrying : newsTexts.retry}
            waiting={retrying}
            disabled={!editable || retrying}
            onPress={() => void retry()}
          />
        ) : null}
        {isFailing ? (
          <ActionRow
            label={newsTexts.changeAddress}
            disabled={!editable || retrying}
            onPress={() =>
              router.navigate({ pathname: '/news-feed', params: { address: String(feed.id) } })
            }
          />
        ) : null}
        <ActionRow
          label={newsTexts.cut}
          destructive
          disabled={!editable || retrying}
          onPress={() => void onCut()}
        />
      </RowGroup>
    </>
  );
}
