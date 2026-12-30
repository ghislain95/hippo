import { useRouter } from 'expo-router';
import { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { useArrivals } from '@/features/classification/useArrivals';
import { FOLLOW_ICON } from '@/features/follow/icon';
import { followMark } from '@/features/follow/view';
import type { StoryState } from '@/features/offline/useEditions';
import { useFollows } from '@/features/offline/useFollows';
import type { EditionGestures } from '@/features/offline/useGestures';
import type { KeptPages } from '@/features/offline/useKept';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { Icon } from '@/ui/Icon';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Arrival } from '@/ui/motion/Arrival';
import { transitionOf } from '@/ui/motion/movements';
import { Pressable } from '@/ui/motion/Pressable';
import { Settling } from '@/ui/motion/Settling';
import { SwipeRow } from '@/ui/SwipeRow';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import { lineGrew, lineTouched, useOpenCards } from './cardInFront';
import { isKeptHere, keptOf, lineText, type Kept } from './keep';
import { LeadBand } from './LeadBand';
import type { Lines } from './lines';
import { MediaInitials } from './MediaInitials';
import { storyKey } from './navigation';
import { mediaOf, type Edition, type EditionStory } from './stories';
import { actionFor, actionTexts, type StoryAction } from './storyActions';
import { useRaise } from './StoryRows';
import { labelOf, lineHint, mediaText, overlineOf } from './texts';
import { useStoryActions } from './useStoryActions';

/** The most lines of a title at a standard text size, which may be the 300 characters of an article's. */
const TITLE_LINES = 3;

/** The dot of an event that is read, or no longer. */
const TURNS = transitionOf('turn', 'opacity');

type Props = {
  story: EditionStory;
  /** The edition it was read with (news-follow design D14). */
  edition: Edition;
  /** Read, and dismissed, as the copy and the queue tell it. */
  state: StoryState;
  tech: boolean;
  /** The first of its section: on the front page for a topic, and without a line above it. */
  first: boolean;
  /** « À la une » for the first of a topic; never for a next step of « Tu suis ». */
  front?: boolean;
  /** The first shown of « Actualités »: a band above it and a larger title, but at the largest texts. */
  lead?: boolean;
  /** The pages of the edition in the library, or about to be; null until it is known. */
  pages: KeptPages | null;
  /** The action of each side of a swipe (RG-134). */
  gestures: EditionGestures;
  reducedMotion: boolean;
  /** Where its list finds it, to follow the cards and settle it. */
  lines: Lines;
  /** It was just dismissed here (`EditionSection` moves the focus of VoiceOver). */
  onDismissed?: () => void;
  /** Given its button. */
  ref?: (button: ViewInstance | null) => void;
};

/**
 * An event of an edition, on one line of the page (RG-122, edition-redesign design D12,
 * today-scene design D10): whether it is read, its overline, its title, its media, whether it is
 * kept or followed, and a chevron; touched, it grows into the card of the event, which goes back into
 * it as long as it is the one in front (news-cards design D9, D10). It swipes, and a long press or
 * VoiceOver gives every action (RG-134).
 */
export const StoryRow = memo(function StoryRow({
  story,
  edition,
  state,
  tech,
  first,
  front = first,
  lead = false,
  pages,
  gestures,
  reducedMotion,
  lines,
  onDismissed,
  ref,
}: Props) {
  const theme = useTheme();
  const router = useRouter();
  const large = useAccessibilityTextSize();
  // A plain style for the menu's link (`ContextMenu`): the pressed look by hand.
  const [pressed, setPressed] = useState(false);
  const section = { tech, first: front };
  const kept = pages === null ? null : keptOf(story, pages);
  const keptMark = kept === null ? null : lineText(kept);
  const { value: follows } = useFollows();
  const mark = followMark(edition, story, follows ?? null);
  const step = story.follow != null ? mark : null;
  const followed = story.follow != null ? null : mark;
  const overline = overlineOf(story, section, step);
  const unread = !state.read;
  const leads = lead && !large;
  const { actions, run } = useStoryActions({ story, edition, state, pages, onDismissed });

  const key = storyKey(edition, story);
  const href = {
    pathname: '/editions/[date]/[story]',
    params: { date: edition.date, story: key },
  } as const;
  const place = useRef<ViewInstance>(null);
  const button = useRef<ViewInstance | null>(null);
  const holdButton = useCallback(
    (view: ViewInstance | null) => {
      button.current = view;
      ref?.(view);
    },
    [ref],
  );
  const raise = useRaise();
  const [settles, setSettles] = useState(false);
  useLayoutEffect(
    () => lines.hold(key, { place, button, raise, settle: setSettles }),
    [key, lines, raise],
  );
  const aims = useOpenCards(
    edition.made_at,
    (cards) => cards?.touched?.key !== key || cards.front === key,
  );
  const opens = {
    href,
    aims,
    ready: () =>
      lineTouched(edition.made_at, { key, top: place.current?.getBoundingClientRect().y ?? 0 }),
    onGrow: () => lineGrew(edition.made_at),
  };
  const menu: MenuAction[] = [
    {
      key: 'open',
      title: actionTexts.open,
      icon: 'arrow.up.right.square',
      onPress: () => router.push(href),
    },
    ...actions.map((action) => toMenu(action, run)),
  ];
  // VoiceOver opens it by activating it: « Ouvrir » is the menu's only.
  const accessibility = menuAccessibility(menu.slice(1));

  return (
    <Settling count={settles ? 1 : 0}>
      <SwipeRow
        ref={place}
        shape={{ kind: 'line', first }}
        reducedMotion={reducedMotion}
        actions={{
          right: actionFor(actions, gestures.right),
          left: actionFor(actions, gestures.left),
        }}
        onSwiped={run}
      >
        <ContextMenu actions={menu} opens={opens}>
          <Pressable
            ref={holdButton}
            testID="edition-story"
            // `role`, as on the rows (ShelfRow): it wins over the link's `role="link"`.
            role="button"
            accessibilityLabel={labelOf(story, section, { followed, kept: keptMark, unread }, step)}
            accessibilityHint={lineHint}
            {...accessibility}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            style={{
              ...styles.line,
              gap: theme.spacing.md,
              minHeight: theme.sizes.target,
              paddingVertical: theme.spacing.md,
              backgroundColor: pressed ? theme.colors.border : theme.colors.background,
            }}
          >
            {leads ? <LeadBand id={key} /> : null}
            <View style={[styles.row, { gap: theme.spacing.sm }]}>
              <View
                style={[styles.dotPlace, { width: theme.sizes.dot, paddingTop: theme.spacing.sm }]}
              >
                <Animated.View
                  testID={unread ? 'unread-dot' : undefined}
                  style={[
                    {
                      width: theme.sizes.dot,
                      height: theme.sizes.dot,
                      borderRadius: theme.radius.pill,
                      backgroundColor: theme.colors.signal,
                      opacity: unread ? 1 : 0,
                    },
                    reducedMotion ? null : TURNS,
                  ]}
                />
              </View>
              <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
                {overline.length === 0 ? null : (
                  <ThemedText testID="edition-story-overline" size="caption" weight="semibold">
                    {overline.map(({ text, colour }, index) => (
                      <ThemedText key={text} size="caption" weight="semibold" color={colour}>
                        {index === 0 ? text : ` · ${text}`}
                      </ThemedText>
                    ))}
                  </ThemedText>
                )}
                <Title
                  testID="edition-story-title"
                  size={leads ? 'subheading' : 'body'}
                  color={unread ? 'text' : 'textMuted'}
                  numberOfLines={large ? undefined : TITLE_LINES}
                >
                  {story.title}
                </Title>
                <View
                  style={[
                    styles.marks,
                    {
                      columnGap: theme.spacing.sm,
                      rowGap: theme.spacing.xxs,
                      marginTop: theme.spacing.xxs,
                    },
                  ]}
                >
                  <View style={[styles.mark, { gap: theme.spacing.xs }]}>
                    <MediaInitials media={mediaOf(story)} />
                    <ThemedText testID="edition-story-media" size="caption" color="textMuted">
                      {mediaText(story)}
                    </ThemedText>
                  </View>
                  {/* Anew once they are read: what they say then is simply there. */}
                  <Marks
                    key={pages === null || follows === undefined ? 'reading' : 'read'}
                    kept={kept}
                    followed={followed}
                  />
                </View>
              </View>
              <Icon name="chevron.right" />
            </View>
          </Pressable>
        </ContextMenu>
      </SwipeRow>
    </Settling>
  );
});

type MarksProps = { kept: Kept | null; followed: string | null };

/** Whether the event is kept, then followed: a mark that comes while its line is there grows into it. */
function Marks({ kept, followed }: MarksProps) {
  const theme = useTheme();
  const arrivals = useArrivals();
  const keptMark = kept === null ? null : lineText(kept);
  const mark = [styles.mark, { gap: theme.spacing.xxs }];
  return (
    <>
      {keptMark === null || kept === null ? null : (
        <Arrival {...arrivals} style={mark}>
          <Icon
            name={isKeptHere(kept) ? 'bookmark.fill' : 'checkmark'}
            color={isKeptHere(kept) ? 'success' : 'textMuted'}
          />
          <ThemedText
            size="caption"
            weight="semibold"
            color={isKeptHere(kept) ? 'success' : 'textMuted'}
            style={styles.markText}
          >
            {keptMark}
          </ThemedText>
        </Arrival>
      )}
      {followed === null ? null : (
        <Arrival {...arrivals} style={mark}>
          <Icon name={FOLLOW_ICON} color="accent" />
          <ThemedText size="caption" weight="semibold" color="accent" style={styles.markText}>
            {followed}
          </ThemedText>
        </Arrival>
      )}
    </>
  );
}

/** An action in the menu, and among those of VoiceOver: it does what its swipe does. */
function toMenu(action: StoryAction, run: (action: StoryAction) => Promise<boolean>): MenuAction {
  return {
    key: action.key,
    title: action.title,
    icon: action.icon,
    onPress: () => void run(action),
  };
}

const styles = StyleSheet.create({
  line: {
    justifyContent: 'center',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  dotPlace: {
    alignSelf: 'flex-start',
  },
  texts: {
    flex: 1,
  },
  marks: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  mark: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  markText: {
    flexShrink: 1,
  },
});
