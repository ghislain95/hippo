import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, TextInput, View } from 'react-native';

import { SettingsSection } from '@/features/settings/SettingsSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { ActionRow } from './ActionRow';
import { topicOf, type NewsChoices } from './choices';
import { FoundSource } from './FoundSource';
import { NewsGate } from './NewsGate';
import { OtherSources } from './OtherSources';
import { lookupFailure } from './problems';
import { ResultCard } from './ResultCard';
import { SheetScroll } from './SheetScroll';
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
    </>
  );
}

type BodyProps = { mode: FeedSheetMode; choices: NewsChoices; editable: boolean };

function FeedSheetBody({ mode, choices, editable }: BodyProps) {
  const theme = useTheme();
  const { search, look, stop } = useFeedLookup();
  const [address, setAddress] = useState('');
  const isSearching = search.kind === 'searching';
  useAnnounced(isSearching ? sheetTexts.searching : null);
  const canSearch = editable && !isSearching && address.trim() !== '';
  const label = mode.kind === 'address' ? sheetTexts.newAddress : sheetTexts.address;
  const topic = mode.kind === 'topic' ? topicOf(choices, mode.topicId) : null;

  const start = () => {
    if (canSearch) {
      // What is found is under the keyboard otherwise.
      Keyboard.dismiss();
      void look(address.trim());
    }
  };

  return (
    <>
      <SettingsSection title={label}>
        <TextInput
          accessibilityLabel={label}
          value={address}
          onChangeText={(typed) => {
            // What was found, or is being looked for, is of another address.
            stop();
            setAddress(typed);
          }}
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
          label={sheetTexts.search}
          icon="magnifyingglass"
          disabled={!canSearch}
          onPress={start}
        />
      </SettingsSection>
      {isSearching ? (
        <SettingsSection>
          <View style={{ gap: theme.spacing.md, padding: theme.spacing.lg }}>
            <ActivityIndicator color={theme.colors.textMuted} />
            <ThemedText size="callout" color="textMuted">
              {sheetTexts.searching}
            </ThemedText>
          </View>
          <ActionRow label={sheetTexts.stopSearch} onPress={stop} />
        </SettingsSection>
      ) : null}
      {search.kind === 'failed' ? <ResultCard {...lookupFailure(search.outcome)} /> : null}
      {search.kind === 'found' ? (
        <FoundSource mode={mode} choices={choices} editable={editable} found={search.feed} />
      ) : null}
      {topic !== null && search.kind === 'idle' && address === '' ? (
        <OtherSources choices={choices} topic={topic} editable={editable} />
      ) : null}
    </>
  );
}
