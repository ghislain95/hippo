import { Stack, useRouter, type NativeStackHeaderItemButton } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  Linking,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';

import { FollowRow } from '@/features/follow/FollowRow';
import { useSeen } from '@/features/navigation/useSeen';
import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import {
  markedStory,
  stateOf,
  useEdition,
  useStoryMarks,
  type ShownEdition,
} from '@/features/offline/useEditions';
import { useKeptPages } from '@/features/offline/useKept';
import { firstEditionDay } from '@/ui/dates';
import { useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { headerIcon } from '@/ui/headerIcon';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Screen } from '@/ui/Screen';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useBottomInset, useWithoutTabs } from '@/ui/tabBar';
import { ThemedText } from '@/ui/ThemedText';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useNow } from '@/ui/useNow';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { keptOf } from './keep';
import { KeepRow } from './KeepRow';
import { MediaList } from './MediaList';
import { hasPager, storyKey, storyOfKey, walkOf } from './navigation';
import { StoryBody } from './StoryBody';
import { StoryHeader } from './StoryHeader';
import { StoryPager } from './StoryPager';
import type { EditionArticle, EditionStory, ToldSentence } from './stories';
import { controlLabel, editionTexts, storyTexts } from './texts';
import type { StoryAction } from './storyActions';
import { useStoryActions, type StoryActions } from './useStoryActions';
import { WrittenBy } from './WrittenBy';

type Props = {
  /** The day of the edition, from the route: it may be anything. */
  date: string;
  /** The event in the route (`storyKey`). */
  storyKey: string;
};

/** No item at the right of the bar: neither the envelope nor the stack's « Capturer » and « Réglages ». */
const NO_ITEM = () => [];

/**
 * The screen of an event (RG-122, RG-123, RG-133, edition-redesign design D11), pushed in the stack
 * of the tab from its line: its overline and title, who wrote its text, its sentences and their
 * tags, « Garder », « Suivre », its media, « Pas pour moi », the envelope in the bar and the way to its
 * neighbours at the bottom. Arriving on it marks the event read. « Précédente » and « Suivante »
 * change the event in the route in place: going back always shows the edition.
 */
export function StoryScreen({ date, storyKey: key }: Props) {
  // One reads here, whatever it then shows.
  useWithoutTabs(useSeen());
  const now = useNow();
  const router = useRouter();
  const screen = useRef<ScrollViewInstance>(null);
  const { value, unavailable, answered, settled } = useEdition(date);
  const gate = useCopyGate(unavailable);
  const shown = date < firstEditionDay(now) ? null : (value ?? null);
  const story = shown === null ? null : storyOfKey(shown.edition, key);
  // How many times « Précédente » or « Suivante » was touched: the screen goes back to its top.
  const [turns, setTurns] = useState(0);
  const [pagerHeight, setPagerHeight] = useBarHeight();
  const sizes = useScreenSizes();

  const go = (target: EditionStory) => {
    if (shown === null) {
      return;
    }
    setTurns((count) => count + 1);
    router.setParams({ story: storyKey(shown.edition, target) });
  };

  const content = gate === 'content' && answered && shown !== null && story !== null;
  const walk = content ? walkOf(shown.edition, shown.states, story) : null;
  const says = walk !== null && hasPager(walk);
  // Once there, the bar keeps its room and goes down when it has nothing more to say: « Pas pour moi »
  // on the last event would otherwise move the page just before it closes.
  const [hadPager, setHadPager] = useState(false);
  if (says && !hadPager) {
    setHadPager(true);
  }
  const pager = says || hadPager ? walk : null;
  return (
    <>
      {content ? null : <Stack.Screen options={{ unstable_headerRightItems: NO_ITEM }} />}
      <Screen
        ref={screen}
        testID="story-screen"
        onLayout={sizes.onLayout}
        onContentSizeChange={sizes.onContentSizeChange}
      >
        {gate !== 'content' ? (
          <CopyGate gate={gate} />
        ) : !answered ? null : shown === null || story === null ? (
          <StateMessage icon={stateIcons.gone} title={editionTexts.gone} />
        ) : (
          <StoryContent
            key={`${shown.edition.made_at} ${key}`}
            shown={shown}
            story={story}
            settled={settled}
            turned={turns > 0}
            screen={screen}
            sizes={sizes.current}
            bottom={pager === null ? 0 : pagerHeight}
          />
        )}
      </Screen>
      {/* After the scroll view, which the native screen looks for first; over what scrolls. */}
      {pager === null ? null : (
        <>
          <PageFade height={pagerHeight} gone={!says} />
          <StoryPager walk={pager} onGo={go} height={pagerHeight} onHeight={setPagerHeight} />
        </>
      )}
      <ScrollToTop screen={screen} when={turns} animated={false} />
    </>
  );
}

/** The height of the screen and of its content, as iOS last laid them out. */
type Sizes = { screen: number; content: number };

function useScreenSizes() {
  const current = useRef<Sizes>({ screen: 0, content: 0 });
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    current.current.screen = event.nativeEvent.layout.height;
  }, []);
  const onContentSizeChange = useCallback((_width: number, height: number) => {
    current.current.content = height;
  }, []);
  return { current, onLayout, onContentSizeChange };
}

type ContentProps = {
  shown: ShownEdition;
  story: EditionStory;
  /** The copy read is the latest: whether the event is read can be trusted. */
  settled: boolean;
  /** Shown by « Précédente » or « Suivante »: VoiceOver goes to its title. */
  turned: boolean;
  screen: RefObject<ScrollViewInstance | null>;
  sizes: RefObject<Sizes>;
  /** What the bar at the bottom covers. */
  bottom: number;
};

/**
 * What the screen shows of an event; a fragment: each part is a child of the scroll view, so that
 * the layout of the list of the media gives its place in the content.
 */
function StoryContent({ shown, story, settled, turned, screen, sizes, bottom }: ContentProps) {
  const theme = useTheme();
  const router = useRouter();
  const { edition, states } = shown;
  const state = stateOf(states, story);
  const pages = useKeptPages(edition);
  const marks = useStoryMarks();
  const title = useFocusWhen(turned);
  const { actions, run } = useStoryActions({
    story,
    edition,
    state,
    pages,
    onDismissed: () => router.back(),
  });
  const reveal = useReveal(screen, sizes);

  // Arriving marks it read, once (RG-123): « Marquer non lue » touched here then stays until it is opened
  // again. Only on what the copy says now, never on an answer read before a mark.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current || !settled) {
      return;
    }
    arrived.current = true;
    const marked = markedStory(edition, story);
    if (marked !== null && !state.read) {
      // The bar keeps « Marquer lue » when the queue cannot be written.
      marks.setRead(marked, true).catch(() => undefined);
    }
  }, [edition, marks, settled, state.read, story]);

  const toggle = actions.find(({ key }) => key === 'read' || key === 'unread');
  const dismiss = actions.find(({ key }) => key === 'dismiss');

  const [failed, setFailed] = useState(false);
  useAnnounced(failed ? editionTexts.linkFailed : null);
  const open = (url: string) => {
    setFailed(false);
    // The error is not kept: it can hold the address (ADR-0027).
    Linking.openURL(url).catch(() => setFailed(true));
  };

  // An event without text shows its articles at once.
  const [unfolded, setUnfolded] = useState(story.sentences.length === 0);
  const [marked, setMarked] = useState<readonly EditionArticle[]>([]);
  const [tagged, setTagged] = useState(0);
  const onTag = (sentence: ToldSentence) => {
    setMarked(sentence.articles.map(({ article }) => article));
    setUnfolded(true);
    setTagged((count) => count + 1);
    reveal.ask(unfolded);
  };

  return (
    <>
      <Stack.Screen
        options={{
          unstable_headerRightItems:
            toggle === undefined ? NO_ITEM : () => [readItem(theme, toggle, story, run)],
        }}
      />
      <StoryHeader ref={title} story={story} edition={edition} />
      <WrittenBy story={story} />
      <StoryBody story={story} date={edition.date} onTag={onTag} />
      {pages === null ? null : <KeepRow story={story} kept={keptOf(story, pages)} />}
      <FollowRow story={story} edition={edition} />
      <MediaList
        story={story}
        unfolded={unfolded}
        onToggle={() => {
          setMarked([]);
          setUnfolded((was) => !was);
        }}
        marked={marked}
        focusWhen={tagged}
        onOpen={open}
        onLayout={reveal.onLayout}
      />
      {failed ? (
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {editionTexts.linkFailed}
        </ThemedText>
      ) : null}
      {dismiss === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={controlLabel(storyTexts.dismiss, story)}
          accessibilityHint={storyTexts.dismissHint}
          onPress={() => void run(dismiss)}
          style={({ pressed }) => [
            styles.dismiss,
            {
              gap: theme.spacing.sm,
              minHeight: theme.sizes.target,
              paddingHorizontal: theme.spacing.lg,
              borderRadius: theme.radius.control,
              borderColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
            },
          ]}
        >
          <Icon name="eye.slash" size="callout" color="textMuted" />
          <ThemedText size="callout" weight="semibold" color="textMuted" style={styles.label}>
            {storyTexts.dismiss}
          </ThemedText>
        </Pressable>
      )}
      {/* The bar at the bottom covers as much. */}
      {bottom === 0 ? null : <View style={{ height: bottom }} />}
    </>
  );
}

/**
 * The envelope at the right of the bar, as in Mail: « Marquer non lue » on a read event, « Marquer
 * lue » on an unread one, the same action, icon and words as the menu of its line. A native item,
 * which iOS keeps from scrolling the screen to its top when touched (conventions-app, « Routes et
 * navigation »). It changes the state without a message: the icon says it.
 */
function readItem(
  theme: Theme,
  toggle: StoryAction,
  story: EditionStory,
  run: StoryActions['run'],
): NativeStackHeaderItemButton {
  return headerIcon(theme, {
    label: controlLabel(toggle.title, story),
    icon: toggle.icon,
    onPress: () => void run(toggle, { quiet: true }),
  });
}

/**
 * Brings the list of the media under the bar once a tag unfolds it, within what the screen can
 * scroll: beyond its end, iOS would leave a void under the content.
 */
function useReveal(screen: RefObject<ScrollViewInstance | null>, sizes: RefObject<Sizes>) {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const bottom = useBottomInset();
  const reducedMotion = useReducedMotion();
  const top = useRef<number | null>(null);
  // A tag asked while the list was folded: its rows are not laid out yet.
  const waiting = useRef(false);

  const scroll = useCallback(() => {
    const y = top.current;
    if (y === null) {
      return;
    }
    const { screen: height, content } = sizes.current;
    const end = Math.max(content + bottom - height, -headerHeight);
    screen.current?.scrollTo({
      y: Math.min(Math.max(y - headerHeight - theme.spacing.sm, -headerHeight), end),
      animated: !reducedMotion,
    });
  }, [bottom, headerHeight, reducedMotion, screen, sizes, theme.spacing.sm]);

  return {
    ask: (unfolded: boolean) => {
      if (unfolded) {
        scroll();
      } else {
        waiting.current = true;
      }
    },
    onLayout: (event: LayoutChangeEvent) => {
      top.current = event.nativeEvent.layout.y;
      if (waiting.current) {
        waiting.current = false;
        // The size of the content is told after the layout of its parts.
        setTimeout(scroll, 0);
      }
    },
  };
}

const styles = StyleSheet.create({
  dismiss: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
});
