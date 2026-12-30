import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { Button } from '@/ui/Button';
import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import {
  canServe,
  feedOf,
  topicOf,
  type FoundFeed,
  type NewsChoices,
  type NewsFeed,
} from './choices';
import type { FeedSheetMode } from './FeedSheet';
import { lookOf } from './looks';
import { useTellNews } from './NewsNotices';
import { ResultCard } from './ResultCard';
import {
  addedText,
  describeFound,
  heldBy,
  movedText,
  newsTexts,
  sheetTexts,
  spoken,
  tieText,
  usersText,
} from './texts';
import { TickRow } from './TickRow';
import { TopicIcon } from './TopicIcon';
import { useNewsWrites, wasDone } from './useNewsWrites';

type Props = {
  mode: FeedSheetMode;
  choices: NewsChoices;
  editable: boolean;
  found: FoundFeed;
  /** Its change waits for the server, and how to say so. */
  sending: boolean;
  onSending: (sending: boolean) => void;
};

/** A feed found: one the user has already, or one to add, or the new address of a source. */
export function FoundSource(props: Props) {
  const { mode, choices, found } = props;
  /** An addition had no answer: it may have been made. */
  const [lost, setLost] = useState(false);
  const addedId = lost ? choices.feeds.find(({ url }) => url === found.url)?.id : undefined;
  const heldId = found.feed_id ?? addedId ?? null;
  // The same source at another address is what « Changer l'adresse » looks for.
  const isOwn = mode.kind === 'address' && found.feed_id === mode.feedId;
  return heldId !== null && !isOwn ? (
    <HeldSource {...props} feedId={heldId} />
  ) : (
    <NewSource {...props} onLost={() => setLost(true)} />
  );
}

type HeldProps = Props & { feedId: number };

/** « Tu la suis déjà » : tied to the topic as it is, or opened. */
function HeldSource({ mode, choices, editable, found, sending, onSending, feedId }: HeldProps) {
  const router = useRouter();
  const close = useCloseSheet();
  const writes = useNewsWrites();
  const tellNews = useTellNews();
  const feed = feedOf(choices, feedId);
  const name = feed?.name ?? found.name;
  const topic = mode.kind === 'topic' ? topicOf(choices, mode.topicId) : null;
  const isUsed = topic?.feed_ids.includes(feedId) === true && feed?.status !== 'cut';
  const canBeTied = topic !== null && !isUsed && (feed === null || canServe(choices, feed, topic));

  const tie = async (topicId: number) => {
    onSending(true);
    const done = wasDone(await writes.changeLink({ topicId, feedId, linked: true }), 'link');
    onSending(false);
    if (done) {
      close();
      tellNews({ text: addedText(name), done: true });
    }
  };
  return (
    <ResultCard title={sheetTexts.held} text={heldText(choices, feed)}>
      <Title size="subheading">{name}</Title>
      {topic !== null && canBeTied ? (
        <Button
          label={tieText(topic.name)}
          disabled={!editable || sending}
          onPress={() => void tie(topic.id)}
        />
      ) : feed === null ? null : (
        <Button
          label={sheetTexts.open}
          kind="secondary"
          // In the tab below the sheet, which closes.
          onPress={() =>
            router.dismissTo({
              pathname: '/(tabs)/(today)/news/feed/[id]',
              params: { id: String(feed.id) },
            })
          }
        />
      )}
    </ResultCard>
  );
}

/** Where a source the user has already is; null when the choices do not tell it yet. */
function heldText(choices: NewsChoices, feed: NewsFeed | null): string | null {
  if (feed === null) {
    return null;
  }
  if (feed.status === 'cut') {
    return sheetTexts.heldCut;
  }
  if (feed.section === 'general') {
    return sheetTexts.heldGeneral;
  }
  const users = usersText(choices, feed.id);
  return users === null ? sheetTexts.heldUnused : heldBy(users);
}

type Section = NewsFeed['section'];

const SECTIONS: readonly SegmentOption<Section>[] = [
  { value: 'tech', label: sheetTexts.inTopics },
  { value: 'general', label: sheetTexts.inGeneral },
];

type NewProps = Props & { onLost: () => void };

/** What its site gives, before anything is written, then where it goes. */
function NewSource({ mode, choices, editable, found, sending, onSending, onLost }: NewProps) {
  const theme = useTheme();
  const close = useCloseSheet();
  const writes = useNewsWrites();
  const tellNews = useTellNews();
  const [chosen, setChosen] = useState(mode.kind === 'topic' ? [mode.topicId] : []);
  // One stopped on the other iPhone is no longer drawn: it could not be unticked.
  const ticked = chosen.filter((id) => topicOf(choices, id) !== null);
  // Only the general news take a source that refuses the AI.
  const isOpen = mode.kind === 'any' && !found.link_only && choices.topics.length > 0;
  const [section, setSection] = useState<Section>(
    mode.kind === 'topic' || isOpen ? 'tech' : 'general',
  );
  const changed = mode.kind === 'address' ? feedOf(choices, mode.feedId) : null;
  // A link-only source whose address changes may take the one of the catalogue: the server judges.
  const isRefused =
    found.link_only &&
    (mode.kind === 'topic' || (changed?.section === 'tech' && !changed.link_only));

  const send = async () => {
    onSending(true);
    const outcome =
      mode.kind === 'address'
        ? await writes.updateFeed({ id: mode.feedId, body: { address: found.url } })
        : await writes.addFeed({
            url: found.url,
            section,
            topic_ids: section === 'general' ? [] : ticked,
          });
    onSending(false);
    if (outcome.kind === 'noAnswer' && mode.kind !== 'address') {
      onLost();
    }
    if (wasDone(outcome, mode.kind === 'address' ? 'feed' : 'newFeed') && outcome.kind === 'done') {
      const { name } = outcome.data;
      close();
      tellNews({ text: mode.kind === 'address' ? movedText(name) : addedText(name), done: true });
    }
  };
  const label =
    mode.kind === 'address'
      ? sending
        ? sheetTexts.changing
        : sheetTexts.useAddress
      : sending
        ? sheetTexts.adding
        : sheetTexts.add;
  const isPlaced = mode.kind === 'address' || section === 'general' || ticked.length > 0;

  return (
    <>
      <FoundCard found={found} isRefused={isRefused} />
      {isOpen ? (
        <RowGroup title={sheetTexts.where}>
          <View style={{ padding: theme.spacing.sm }}>
            <ChoiceSegment
              label={sheetTexts.where}
              options={SECTIONS}
              selected={section}
              onChange={setSection}
              disabled={sending}
            />
          </View>
        </RowGroup>
      ) : null}
      {mode.kind === 'any' && !isOpen ? (
        <ThemedText size="callout">{sheetTexts.toGeneral}</ThemedText>
      ) : null}
      <Fold
        testID="for-topics"
        open={mode.kind !== 'address' && section === 'tech' && !isRefused}
        gap={theme.spacing.lg}
      >
        <RowGroup title={sheetTexts.forTopics}>
          {choices.topics.map(({ id, key, name }) => (
            <TickRow
              key={id}
              name={name}
              label={name}
              leading={<TopicIcon {...lookOf(key)} />}
              ticked={ticked.includes(id)}
              disabled={sending}
              onPress={() =>
                setChosen((before) =>
                  before.includes(id) ? before.filter((other) => other !== id) : [...before, id],
                )
              }
            />
          ))}
        </RowGroup>
      </Fold>
      {isRefused ? null : (
        <Button
          label={label}
          disabled={!editable || sending || !isPlaced}
          onPress={() => void send()}
        />
      )}
    </>
  );
}

function FoundCard({ found, isRefused }: { found: FoundFeed; isRefused: boolean }) {
  const description = describeFound(found);
  return (
    <>
      <ResultCard
        title={found.link_only ? newsTexts.linkOnly : sheetTexts.found}
        label={spoken(
          found.link_only ? newsTexts.linkOnly : sheetTexts.found,
          found.name,
          description,
        )}
      >
        <Title size="subheading">{found.name}</Title>
        <ThemedText size="callout" color="textMuted">
          {description}
        </ThemedText>
        {found.titles.map((title, index) => (
          // Two articles may have one title: their place is their identity.
          <ThemedText key={index} size="callout">
            {title}
          </ThemedText>
        ))}
      </ResultCard>
      <ThemedText size="callout" color="textMuted">
        {found.link_only ? sheetTexts.aiRefused : sheetTexts.aiAllowed}
      </ThemedText>
      {found.link_only ? (
        <ThemedText size="callout">
          {isRefused ? sheetTexts.refusedForTopic : sheetTexts.refusedForGeneral}
        </ThemedText>
      ) : null}
    </>
  );
}
