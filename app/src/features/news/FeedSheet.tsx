import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, TextInput, View } from 'react-native';

import { WaitWave } from '@/ui/art/WaitWave';
import { HeaderButton } from '@/ui/HeaderButton';
import { FoldRows } from '@/ui/motion/FoldRows';
import { RowGroup } from '@/ui/RowGroup';
import { SheetScroll } from '@/ui/SheetScroll';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { ActionRow } from './ActionRow';
import { feedOf, topicOf, type NewsChoices } from './choices';
import { FoundSource } from './FoundSource';
import { NewsGate } from './NewsGate';
import { NoticeBar } from './NoticeBar';
import { OtherSources } from './OtherSources';
import { lookupFailure } from './problems';
import { ResultCard } from './ResultCard';
import { formTexts, newsTexts, sheetTexts } from './texts';
import { useFeedLookup } from './useFeedLookup';

/** What a source is looked for: a topic, the general news, another address, or not said yet. */
export type FeedSheetMode =
  | { kind: 'topic'; topicId: number }
  | { kind: 'general' }
  | { kind: 'address'; feedId: number }
  | { kind: 'any' };

/** The sheet of a source (RG-127): the address of a site, what is found there, where it goes. */
export function FeedSheet({ mode }: { mode: FeedSheetMode }) {
  const router = useRouter();
  return (
    <>
      <Stack.Screen
        options={{
          title: mode.kind === 'address' ? newsTexts.changeAddress : newsTexts.add,
          headerLeft: () => <HeaderButton label={formTexts.cancel} onPress={() => router.back()} />,
        }}
      />
      <SheetScroll testID="news-feed-sheet">
        <NewsGate>
          {(choices, editable) => (
            <FeedSheetBody mode={mode} choices={choices} editable={editable} />
          )}
        </NewsGate>
      </SheetScroll>
      <NoticeBar />
    </>
  );
}

type BodyProps = { mode: FeedSheetMode; choices: NewsChoices; editable: boolean };

function FeedSheetBody(props: BodyProps) {
  const { mode, choices } = props;
  // Gone before it opened; one that goes meanwhile loses nothing of what is written.
  const [gone] = useState(() =>
    mode.kind === 'topic' && topicOf(choices, mode.topicId) === null
      ? newsTexts.topicGone
      : mode.kind === 'address' && feedOf(choices, mode.feedId) === null
        ? newsTexts.feedGone
        : null,
  );
  return gone === null ? <Search {...props} /> : <ThemedText color="textMuted">{gone}</ThemedText>;
}

function Search({ mode, choices, editable }: BodyProps) {
  const theme = useTheme();
  const { search, look, stop } = useFeedLookup();
  const [address, setAddress] = useState('');
  /** What was found is being added: it is of the address written. */
  const [sending, setSending] = useState(false);
  const [stopped, setStopped] = useState(false);
  /** Its answer is a new one, even when the one before still folds: VoiceOver goes to it. */
  const [looks, setLooks] = useState(0);
  // « Arrêter la recherche » is gone once pressed.
  const again = useFocusWhen(stopped);
  const isSearching = search.kind === 'searching';
  useAnnounced(isSearching ? sheetTexts.searching : null);
  const canSearch = editable && !isSearching && !sending && address.trim() !== '';
  const label = mode.kind === 'address' ? sheetTexts.newAddress : sheetTexts.address;
  const topic = mode.kind === 'topic' ? topicOf(choices, mode.topicId) : null;

  const start = () => {
    if (canSearch) {
      // What is found is under the keyboard otherwise.
      Keyboard.dismiss();
      setStopped(false);
      setLooks((count) => count + 1);
      void look(address.trim());
    }
  };

  return (
    <>
      <RowGroup title={label}>
        <TextInput
          accessibilityLabel={label}
          value={address}
          onChangeText={(typed) => {
            // What was found, or is being looked for, is of another address.
            stop();
            setStopped(false);
            setAddress(typed);
          }}
          editable={!sending}
          onSubmitEditing={start}
          placeholder={sheetTexts.placeholder}
          placeholderTextColor={theme.colors.textMuted}
          // Under a topic, the other sources are offered below: the keyboard would hide them.
          autoFocus={topic === null}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="search"
          textContentType="URL"
          style={{
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
            fontSize: theme.textSizes.body,
            color: theme.colors.text,
          }}
        />
        <ActionRow
          ref={again}
          label={sheetTexts.search}
          icon="magnifyingglass"
          disabled={!canSearch}
          onPress={start}
        />
      </RowGroup>
      {/* One at a time under the field: the one that comes unfolds as the one before folds. */}
      <FoldRows gap={theme.spacing.lg}>
        {isSearching ? (
          <RowGroup key={`searching:${looks}`}>
            <View style={{ gap: theme.spacing.md, padding: theme.spacing.lg }}>
              <WaitWave size="large" colour={theme.colors.textMuted} />
              <ThemedText size="callout" color="textMuted">
                {sheetTexts.searching}
              </ThemedText>
            </View>
            <ActionRow
              label={sheetTexts.stopSearch}
              onPress={() => {
                stop();
                setStopped(true);
              }}
            />
          </RowGroup>
        ) : search.kind === 'failed' ? (
          <ResultCard key={`failed:${looks}`} {...lookupFailure(search.outcome)} />
        ) : search.kind === 'found' ? (
          <View key={`found:${looks}`} style={{ gap: theme.spacing.lg }}>
            <FoundSource
              mode={mode}
              choices={choices}
              editable={editable}
              found={search.feed}
              sending={sending}
              onSending={setSending}
            />
          </View>
        ) : topic !== null && address === '' ? (
          <OtherSources key="others" choices={choices} topic={topic} editable={editable} />
        ) : null}
      </FoldRows>
    </>
  );
}
