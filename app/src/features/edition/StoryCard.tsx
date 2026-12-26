import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { FollowRow } from '@/features/follow/FollowRow';
import type { StoryState } from '@/features/offline/useEditions';
import type { KeptPages } from '@/features/offline/useKept';
import { Icon } from '@/ui/Icon';
import type { SpokenAction } from '@/ui/menuAccessibility';
import { Pressable } from '@/ui/motion/Pressable';
import { useBottomInset } from '@/ui/tabBar';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Lay } from './cards';
import { keptOf } from './keep';
import { KeepRow } from './KeepRow';
import { MediaList } from './MediaList';
import type { Edition, EditionArticle, EditionStory, ToldSentence } from './stories';
import { StoryBody } from './StoryBody';
import { StoryHeader } from './StoryHeader';
import { controlLabel, editionTexts, storyTexts } from './texts';
import { WrittenBy } from './WrittenBy';

type PlaceProps = {
  lay: Lay;
  /** The nearest to its place: the one that is touched and read by VoiceOver. */
  inFront: boolean;
  /** Null for a card far from the screen: its place and its surface alone (news-cards design D3). */
  children: ReactNode;
};

/**
 * The place of a card among the others, and its surface, from under the bar to the bottom of the screen
 * (news-cards design D2). Empty, it is not drawn again while the others go by: an edition has thirty.
 */
export const CardPlace = memo(function CardPlace({ lay, inFront, children }: PlaceProps) {
  const theme = useTheme();
  return (
    <View testID="story-place" style={{ width: lay.interval, paddingHorizontal: lay.gap / 2 }}>
      <View
        testID="story-card"
        pointerEvents={inFront ? 'auto' : 'none'}
        accessibilityElementsHidden={!inFront}
        importantForAccessibility={inFront ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
});

type Props = {
  story: EditionStory;
  /** The edition it was read with: « Suivre » finds the event in it. */
  edition: Edition;
  state: StoryState;
  /** The pages of the edition in the library; null until they are known. */
  pages: KeptPages | null;
  inFront: boolean;
  /** The one that iOS last stopped at: another one is at its top. */
  stopped: boolean;
  /** What VoiceOver does from its title. */
  actions: readonly SpokenAction[];
  onDismiss: () => void;
  title: Ref<ViewInstance> | undefined;
  /** What the bar at the bottom covers. */
  bottom: number;
};

/**
 * What the card of an event says (RG-122, RG-123, RG-133), in a scroll of its own: the overline and
 * title, who wrote the text, its sentences and their tags, « Garder », « Suivre », its media and « Pas
 * pour moi ». Each part is a child of the scroll view, so that the layout of the list of the media
 * gives its place in it.
 */
export function StoryCard({
  story,
  edition,
  state,
  pages,
  inFront,
  stopped,
  actions,
  onDismiss,
  title,
  bottom,
}: Props) {
  const theme = useTheme();
  const inset = useBottomInset();
  const screen = useRef<ScrollViewInstance>(null);
  const reveal = useReveal(screen, inset);
  useTopOnceLeft(screen, stopped);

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
    <ScrollView
      ref={screen}
      testID="story-screen"
      // A touch on the status bar scrolls one view, which must be the only one to accept it.
      scrollsToTop={inFront}
      contentInsetAdjustmentBehavior="never"
      contentInset={{ bottom: inset }}
      onLayout={reveal.onScreenLayout}
      onContentSizeChange={reveal.onContentSizeChange}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
    >
      <StoryHeader
        ref={title}
        story={story}
        edition={edition}
        dismissed={state.dismissed}
        actions={actions}
      />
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
      {/* Nothing for an event of a server older than the marks, nor for one already dismissed. */}
      {story.id === undefined || state.dismissed ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={controlLabel(storyTexts.dismiss, story)}
          accessibilityHint={storyTexts.dismissHint}
          onPress={onDismiss}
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
      <View style={{ height: bottom }} />
    </ScrollView>
  );
}

/** Brings a card back to its top once another one has stopped in front, unseen (design D3). */
function useTopOnceLeft(screen: RefObject<ScrollViewInstance | null>, stopped: boolean) {
  const was = useRef(stopped);
  useEffect(() => {
    if (was.current && !stopped) {
      screen.current?.scrollTo({ y: 0, animated: false });
    }
    was.current = stopped;
  }, [screen, stopped]);
}

/**
 * Brings the list of the media to the top of the card once a tag unfolds it, within what the card can
 * scroll: beyond its end, iOS would leave a void under the content.
 */
function useReveal(screen: RefObject<ScrollViewInstance | null>, inset: number) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  /** The heights of the card and of its content, as iOS last laid them out. */
  const sizes = useRef({ screen: 0, content: 0 });
  const top = useRef<number | null>(null);
  // A tag asked while the list was folded: its rows are not laid out yet.
  const waiting = useRef(false);

  const scroll = useCallback(() => {
    const y = top.current;
    if (y === null) {
      return;
    }
    const end = Math.max(sizes.current.content + inset - sizes.current.screen, 0);
    screen.current?.scrollTo({
      y: Math.min(Math.max(y - theme.spacing.sm, 0), end),
      animated: !reducedMotion,
    });
  }, [inset, reducedMotion, screen, theme.spacing.sm]);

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
    onScreenLayout: (event: LayoutChangeEvent) => {
      sizes.current.screen = event.nativeEvent.layout.height;
    },
    onContentSizeChange: (_width: number, height: number) => {
      sizes.current.content = height;
    },
  };
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    // Its scroll stops at its round corners.
    overflow: 'hidden',
  },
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
