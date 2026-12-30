import {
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
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { FollowRow } from '@/features/follow/FollowRow';
import type { StoryState } from '@/features/offline/useEditions';
import type { KeptPages } from '@/features/offline/useKept';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { Fold } from '@/ui/motion/Fold';
import { useFollowedScroll } from '@/ui/motion/scroll';
import { useCardPlace } from '@/ui/motion/useCardPlace';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { ZoomTarget } from '@/ui/ZoomTarget';

import { CardFoot } from './CardFoot';
import type { Moving } from './CardPlace';
import { keptOf } from './keep';
import { KeepRow } from './KeepRow';
import { MediaList } from './MediaList';
import type { Edition, EditionArticle, EditionStory, NamedArticle, ToldSentence } from './stories';
import { StoryBody } from './StoryBody';
import { StoryHeader } from './StoryHeader';
import { waysFrom, type OnStep } from './StoryPlace';
import { editionTexts } from './texts';
import { WrittenBy } from './WrittenBy';

type Props = Moving & {
  story: EditionStory;
  /** The edition it was read with: « Suivre » finds the event in it. */
  edition: Edition;
  state: StoryState;
  /** The pages of the edition in the library; null until they are known. */
  pages: KeptPages | null;
  /** The one the screen opened on: its line grows into its head. */
  opened: boolean;
  /** Its text is opened for the first time, by its line: its parts enter, once. Read once. */
  enters: boolean;
  inFront: boolean;
  /** The one that iOS last stopped at: another one is at its top. */
  stopped: boolean;
  /** How many there are: VoiceOver goes to its neighbours from its title. */
  count: number;
  onStep: OnStep;
  /** The medium chosen in « Autre média »; null for the one proposed. */
  chosen: NamedArticle | null;
  onChoose: (named: NamedArticle) => void;
  /** « Suivre » was touched while it could not follow. */
  asked: boolean;
  title: Ref<ViewInstance> | undefined;
  /** What the bar at the bottom covers; 0 at the accessibility text sizes, without it. */
  bottom: number;
  /** What ends the card: its actions, where they are not in the bar. */
  children: ReactNode;
};

/**
 * What the card of an event says (RG-122, RG-123, RG-133), in a scroll of its own: its head, who wrote the
 * text, its sentences and their tags, what is kept and followed of it, its media, then its foot. Each part
 * is a child of the scroll view, so that the layout of the list of the media gives its place in it. They
 * enter in turn, but the head, which its line grows into.
 */
export function StoryCard({
  story,
  edition,
  state,
  pages,
  opened,
  enters,
  inFront,
  stopped,
  place,
  card,
  count,
  onStep,
  chosen,
  onChoose,
  asked,
  title,
  bottom,
  children,
}: Props) {
  const theme = useTheme();
  const inset = useBottomInset();
  const large = useAccessibilityTextSize();
  const away = useCardPlace(place, card);
  const screen = useRef<ScrollViewInstance>(null);
  const { ref, position } = useFollowedScroll(screen);
  const reveal = useReveal(screen);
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
  /** By a tag, which brings it in sight. */
  const [byTag, setByTag] = useState(false);
  const [marked, setMarked] = useState<readonly EditionArticle[]>([]);
  const [tagged, setTagged] = useState(0);
  const onTag = (sentence: ToldSentence) => {
    setMarked(sentence.articles.map(({ article }) => article));
    setUnfolded(true);
    setByTag(true);
    setTagged((count) => count + 1);
    reveal.ask(unfolded);
  };

  return (
    <Animated.ScrollView
      ref={ref}
      testID="story-screen"
      // A touch on the status bar scrolls one view, which must be the only one to accept it.
      scrollsToTop={inFront}
      contentInsetAdjustmentBehavior="never"
      onLayout={reveal.onScreenLayout}
      onContentSizeChange={reveal.onContentSizeChange}
      contentContainerStyle={[
        styles.content,
        {
          gap: theme.spacing.lg,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + inset,
        },
      ]}
    >
      {/* From edge to edge around the target, which iOS measures. */}
      <View style={{ marginHorizontal: -theme.spacing.lg }}>
        <ZoomTarget on={opened}>
          <StoryHeader
            ref={title}
            story={story}
            edition={edition}
            dismissed={state.dismissed}
            away={away}
            position={position}
            actions={waysFrom(card, count, onStep)}
          />
        </ZoomTarget>
      </View>
      <EntranceScope plays={enters} entrance="firstReading">
        <Entrance testID="story-part">
          <WrittenBy story={story} />
        </Entrance>
        <Entrance testID="story-part" order={1}>
          <StoryBody story={story} date={edition.date} onTag={onTag} />
        </Entrance>
        {pages === null ? null : (
          <KeepRow story={story} kept={keptOf(story, pages)} chosen={chosen} onChoose={onChoose} />
        )}
        <FollowRow story={story} edition={edition} asked={asked} />
        <Entrance testID="story-part" order={4} onLayout={reveal.onLayout}>
          <MediaList
            story={story}
            unfolded={unfolded}
            still={byTag}
            onToggle={() => {
              setMarked([]);
              setByTag(false);
              setUnfolded((was) => !was);
            }}
            marked={marked}
            focusWhen={tagged}
            onOpen={open}
          />
        </Entrance>
      </EntranceScope>
      <Fold open={failed} gap={theme.spacing.lg}>
        <ThemedText size="caption" color="danger" accessibilityRole="alert">
          {editionTexts.linkFailed}
        </ThemedText>
      </Fold>
      {children}
      {large ? null : <CardFoot away={away} position={position} inFront={inFront} />}
      {/* The bar at the bottom covers as much. */}
      <View style={{ height: bottom }} />
    </Animated.ScrollView>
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
function useReveal(screen: RefObject<ScrollViewInstance | null>) {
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
    const end = Math.max(sizes.current.content - sizes.current.screen, 0);
    screen.current?.scrollTo({
      y: Math.min(Math.max(y - theme.spacing.sm, 0), end),
      animated: !reducedMotion,
    });
  }, [reducedMotion, screen, theme.spacing.sm]);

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
  content: {
    flexGrow: 1,
  },
});
