import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { SettingsSection } from '@/features/settings/SettingsSection';
import { tint } from '@/ui/colour';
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
  onCut: () => Promise<void>;
  onRetried: () => void;
};

/**
 * What is wrong with a source, or only quiet (RG-111, RG-127): a failure says why and what can be
 * done, a silence says that it is none.
 */
export function FeedTrouble({ feed, now, editable, onCut, onRetried }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const writes = useNewsWrites();
  const [retrying, setRetrying] = useState(false);
  const [stillFails, setStillFails] = useState<string | null>(null);
  useAnnounced(stillFails);
  const isFailing = feed.status === 'failing';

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
        style={{
          gap: theme.spacing.xs,
          padding: theme.spacing.lg,
          borderRadius: theme.radius.control,
          backgroundColor: isFailing
            ? tint(theme.colors.warning, theme.colors.surface)
            : theme.colors.surface,
        }}
      >
        <ThemedText weight="semibold" color={isFailing ? 'warning' : 'text'}>
          {stateText(feed, now)}
        </ThemedText>
        <ThemedText size="callout">
          {isFailing
            ? `${failureText(feed.failure)} ${newsTexts.retriesAlone}`
            : silentText(feed, now)}
        </ThemedText>
        {isFailing ? null : <ThemedText size="callout">{newsTexts.notAFailure}</ThemedText>}
        {stillFails === null ? null : (
          <ThemedText size="callout" weight="semibold">
            {stillFails}
          </ThemedText>
        )}
      </View>
      <SettingsSection>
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
      </SettingsSection>
    </>
  );
}
