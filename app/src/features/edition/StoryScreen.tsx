import { useState } from 'react';
import { Linking, View } from 'react-native';

import { FollowRow } from '@/features/follow/FollowRow';
import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEdition } from '@/features/offline/useEditions';
import { useKeptPages } from '@/features/offline/useKept';
import { firstEditionDay } from '@/ui/dates';
import { Notice } from '@/ui/Notice';
import { Screen } from '@/ui/Screen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useNow } from '@/ui/useNow';

import { keptOf } from './keep';
import { KeepRow } from './KeepRow';
import { storyOfKey } from './navigation';
import { StepText } from './StepText';
import type { Edition, EditionStory } from './stories';
import { editionTexts } from './texts';

type Props = {
  /** The day of the edition, from the route: it may be anything. */
  date: string;
  /** The event in the route (`storyKey`). */
  storyKey: string;
};

/**
 * The screen of an event (RG-122, edition-redesign design D11), pushed in the stack of the tab from
 * its line. PROVISIONAL (task 5.3): its title, what a next step tells, « Garder » and « Suivre » as
 * the unfolded event had them; section 6 of the change replaces it with the screen of the mockups
 * (who wrote it, the tags of the sentences, the media, « Pas pour moi », « Précédente » and
 * « Suivante », the mark read on arrival).
 */
export function StoryScreen({ date, storyKey }: Props) {
  const now = useNow();
  const { value, unavailable, answered } = useEdition(date);
  const gate = useCopyGate(unavailable);
  const edition = date < firstEditionDay(now) ? null : (value?.edition ?? null);
  const story = edition === null ? null : storyOfKey(edition, storyKey);

  return (
    <Screen testID="story-screen">
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : !answered ? null : edition === null || story === null ? (
        <Notice icon="newspaper" text={editionTexts.gone} />
      ) : (
        <StoryContent key={`${edition.made_at} ${storyKey}`} edition={edition} story={story} />
      )}
    </Screen>
  );
}

function StoryContent({ edition, story }: { edition: Edition; story: EditionStory }) {
  const theme = useTheme();
  const pages = useKeptPages(edition);
  const [failed, setFailed] = useState(false);
  useAnnounced(failed ? editionTexts.linkFailed : null);
  const open = (url: string) => {
    setFailed(false);
    // The error is not kept: it can hold the address (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };

  return (
    <View style={{ gap: theme.spacing.md }}>
      <ThemedText size="subheading" weight="bold" accessibilityRole="header">
        {story.title}
      </ThemedText>
      {story.follow != null ? <StepText story={story} date={edition.date} onOpen={open} /> : null}
      {failed ? (
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {editionTexts.linkFailed}
        </ThemedText>
      ) : null}
      {pages === null ? null : <KeepRow story={story} kept={keptOf(story, pages)} />}
      <FollowRow story={story} edition={edition} />
    </View>
  );
}
