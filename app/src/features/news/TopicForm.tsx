import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import type { WriteOutcome } from '@/features/classification/problems';
import { WaitWave } from '@/ui/art/WaitWave';
import { Button } from '@/ui/Button';
import { FormSection } from '@/ui/FormSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { RowGroup } from '@/ui/RowGroup';
import { TextArea } from '@/ui/TextArea';
import { SheetScroll } from '@/ui/SheetScroll';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useLeaving } from '@/ui/useLeaving';
import { useNow } from '@/ui/useNow';

import {
  followForm,
  proposedRow,
  topicOf,
  type CatalogueFeed,
  type NewsChoices,
  type NewsTopic,
} from './choices';
import { lookOf } from './looks';
import { NewsGate } from './NewsGate';
import { NoticeBar } from './NoticeBar';
import { useTellNews } from './NewsNotices';
import { sourceRowTexts } from './sources';
import { collapsed, followedText, formTexts, nameError, newsTexts, wordsError } from './texts';
import { TickRow } from './TickRow';
import { TopicIcon } from './TopicIcon';
import { useNewsWrites, wasDone } from './useNewsWrites';

/** What the form does: follow a proposal, change a topic, or create one. */
export type TopicFormMode =
  { kind: 'follow'; key: string } | { kind: 'change'; id: number } | { kind: 'create' };

/** The topic of the catalogue that speaks of shares (RG-120). */
const INVESTING = 'finance';

type Opened = { name: string; text: string; feeds: CatalogueFeed[]; ticked: string[] };

/** What the form starts from, taken once: a later read does not reset what is typed. */
function openedOf(choices: NewsChoices, mode: TopicFormMode): Opened | null {
  switch (mode.kind) {
    case 'create':
      return { name: '', text: '', feeds: [], ticked: [] };
    case 'change': {
      const topic = topicOf(choices, mode.id);
      return topic && { name: topic.name, text: topic.text, feeds: [], ticked: [] };
    }
    case 'follow': {
      const proposal = choices.catalogue.topics.find(({ key }) => key === mode.key);
      return proposal === undefined
        ? null
        : { name: proposal.name, text: proposal.text, ...followForm(choices, proposal) };
    }
  }
}

/** The sheet of a topic (RG-126): its name, its words, and the sources of a proposal. */
export function TopicForm({ mode }: { mode: TopicFormMode }) {
  const router = useRouter();
  const [refusals, setRefusals] = useState(0);
  return (
    <>
      <Stack.Screen
        options={{
          title: formTexts[mode.kind].title,
          headerLeft: () => <HeaderButton label={formTexts.cancel} onPress={() => router.back()} />,
        }}
      />
      <SheetScroll testID="news-topic-sheet" refusals={refusals}>
        <NewsGate>
          {(choices, editable) => (
            <TopicFormBody
              mode={mode}
              choices={choices}
              editable={editable}
              onRefused={() => setRefusals((count) => count + 1)}
            />
          )}
        </NewsGate>
      </SheetScroll>
      <NoticeBar />
    </>
  );
}

type BodyProps = {
  mode: TopicFormMode;
  choices: NewsChoices;
  editable: boolean;
  /** The name was refused: the button pressed may be far below it. */
  onRefused: () => void;
};

function TopicFormBody(props: BodyProps) {
  const { mode, choices } = props;
  const [opened] = useState(() => openedOf(choices, mode));
  return opened === null ? (
    <ThemedText color="textMuted">
      {mode.kind === 'follow' ? newsTexts.notProposed : newsTexts.topicGone}
    </ThemedText>
  ) : (
    <Fields {...props} opened={opened} />
  );
}

type FieldsProps = BodyProps & { opened: Opened };

function Fields({ mode, choices, editable, onRefused, opened }: FieldsProps) {
  const theme = useTheme();
  const router = useRouter();
  const writes = useNewsWrites();
  const tellNews = useTellNews();
  const [name, setName] = useState(opened.name);
  const [text, setText] = useState(opened.text);
  const [ticked, setTicked] = useState(opened.ticked);
  const [taken, setTaken] = useState(false);
  const [sending, setSending] = useState(false);

  const nameProblem = nameError(name) ?? (taken ? formTexts.nameTaken : null);
  const textProblem = wordsError(text);
  useAnnounced(nameProblem);
  useAnnounced(textProblem);

  const sent = { name: collapsed(name), text: collapsed(text) };
  const patch: components['schemas']['TopicPatch'] = {
    ...(sent.name === opened.name ? {} : { name: sent.name }),
    ...(sent.text === opened.text ? {} : { text: sent.text }),
  };
  const isChanged = Object.keys(patch).length > 0;
  const leave = useLeaving({
    holds:
      isChanged ||
      ticked.length !== opened.ticked.length ||
      ticked.some((key) => !opened.ticked.includes(key)),
    sending,
  });
  const canSend =
    editable &&
    !sending &&
    sent.name !== '' &&
    sent.text !== '' &&
    nameProblem === null &&
    textProblem === null &&
    (mode.kind !== 'change' || isChanged);

  const write = (): Promise<WriteOutcome<NewsTopic>> => {
    if (mode.kind === 'change') {
      return writes.updateTopic({ id: mode.id, body: patch });
    }
    const chosen = opened.feeds.filter(({ key }) => ticked.includes(key));
    return writes.followTopic({
      ...(mode.kind === 'follow' ? { key: mode.key } : {}),
      ...sent,
      feed_ids: chosen.flatMap(({ feed_id }) => feed_id ?? []),
      catalogue_feeds: chosen.filter(({ feed_id }) => feed_id === null).map(({ key }) => key),
    });
  };

  const send = async () => {
    setSending(true);
    const outcome = await write();
    setSending(false);
    if (outcome.kind === 'nameTaken') {
      setTaken(true);
      onRefused();
    } else if (
      wasDone(outcome, mode.kind === 'change' ? 'topic' : 'newTopic') &&
      outcome.kind === 'done'
    ) {
      const { id } = outcome.data;
      leave(() =>
        mode.kind === 'create'
          ? // Its page, where its sources are added, in the tab below the sheet.
            router.dismissTo({
              pathname: '/(tabs)/(today)/news/topic/[id]',
              params: { id: String(id) },
            })
          : router.back(),
      );
      if (mode.kind === 'follow') {
        // Where it is now may be out of view; a topic created is on its own page.
        tellNews({ text: followedText(outcome.data.name), done: true });
      }
    }
  };

  const texts = formTexts[mode.kind];
  return (
    <>
      {mode.kind === 'follow' ? null : (
        <Stack.Screen
          options={{
            headerRight: () =>
              sending ? (
                <WaitWave label="Envoi au serveur…" colour={theme.colors.textMuted} />
              ) : (
                <HeaderButton
                  label={texts.send}
                  bold
                  disabled={!canSend}
                  onPress={() => void send()}
                />
              ),
          }}
        />
      )}
      <FormSection title={formTexts.name} error={nameProblem}>
        <View style={[styles.name, { paddingLeft: theme.spacing.lg }]}>
          {mode.kind === 'follow' ? <TopicIcon {...lookOf(mode.key)} /> : null}
          <TextInput
            accessibilityLabel={formTexts.name}
            accessibilityHint={nameProblem ?? undefined}
            value={name}
            onChangeText={(typed) => {
              setTaken(false);
              setName(typed);
            }}
            editable={!sending}
            autoFocus={mode.kind === 'create'}
            autoCapitalize="sentences"
            returnKeyType="done"
            style={[
              styles.field,
              {
                minHeight: theme.sizes.target,
                paddingVertical: theme.spacing.md,
                paddingLeft: mode.kind === 'follow' ? theme.spacing.md : 0,
                paddingRight: theme.spacing.lg,
                fontSize: theme.textSizes.body,
                color: theme.colors.text,
              },
            ]}
          />
        </View>
      </FormSection>
      <FormSection title={texts.words} error={textProblem} footnote={formTexts.toTheAi}>
        <TextArea
          label={texts.words}
          value={text}
          onChangeText={setText}
          placeholder={formTexts.placeholder}
          error={textProblem}
          rows={[3, 8]}
          disabled={sending}
        />
      </FormSection>
      {mode.kind === 'follow' && mode.key === INVESTING ? (
        <ThemedText size="callout" style={{ marginHorizontal: theme.spacing.lg }}>
          {formTexts.facts}
        </ThemedText>
      ) : null}
      {opened.feeds.length === 0 ? null : (
        <Sources
          choices={choices}
          feeds={opened.feeds}
          ticked={ticked}
          disabled={sending}
          onChange={setTicked}
        />
      )}
      {mode.kind === 'follow' ? (
        <Button label={texts.send} disabled={!canSend} onPress={() => void send()} />
      ) : null}
    </>
  );
}

type SourcesProps = {
  choices: NewsChoices;
  feeds: CatalogueFeed[];
  ticked: string[];
  disabled: boolean;
  onChange: (ticked: string[]) => void;
};

/** The sources of a proposal, each with its pace and its tick. */
function Sources({ choices, feeds, ticked, disabled, onChange }: SourcesProps) {
  const now = useNow();
  return (
    <RowGroup title={formTexts.untick}>
      {feeds.map((offer) => {
        const isTicked = ticked.includes(offer.key);
        return (
          <TickRow
            key={offer.key}
            name={offer.name}
            language={offer.language}
            {...sourceRowTexts(proposedRow(choices, offer), now)}
            ticked={isTicked}
            disabled={disabled}
            onPress={() =>
              onChange(
                isTicked ? ticked.filter((key) => key !== offer.key) : [...ticked, offer.key],
              )
            }
          />
        );
      })}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  name: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  field: {
    flex: 1,
  },
});
