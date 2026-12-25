import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { tell } from '@/features/classification/dialogs';
import { KeepBox } from '@/features/edition/KeepBox';
import { KeepText } from '@/features/edition/KeepText';
import { RowAction } from '@/features/edition/RowAction';
import { controlLabel } from '@/features/edition/texts';
import { useFocusOnShown } from '@/features/edition/useFocusOnShown';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { FOLLOW_ICON } from './icon';
import { followTexts } from './texts';
import { useFollow, type FollowOutcome } from './useFollow';

type Edition = components['schemas']['Edition'];
type EditionStory = components['schemas']['EditionStory'];

type Props = {
  /** An event of `edition`, as it was read with it: its place is found by its identity. */
  story: EditionStory;
  edition: Edition;
};

/**
 * On the screen of an event, under « Garder » (RG-128, edition-redesign design D11): « Suivre »,
 * or what is followed and « Ne plus suivre ». A client of `useFollow`, whole by itself: it names
 * the event by the edition it is given, and knows nothing of the screen. Nothing for an edition
 * of a server older than the follows.
 */
export function FollowRow({ story, edition }: Props) {
  const { state, follow, unfollow } = useFollow(story, edition);
  // What takes the place of the control just pressed takes the focus of VoiceOver, and nothing
  // else: a refresh may also bring or stop a followed event.
  const [gesture, setGesture] = useState<'follow' | 'stop' | null>(null);
  const onShown = useCallback(() => setGesture(null), []);

  const act = async (kind: 'follow' | 'stop'): Promise<FollowOutcome> => {
    setGesture(kind);
    try {
      const outcome = await (kind === 'follow' ? follow() : unfollow());
      if (outcome !== 'kept') {
        setGesture(null);
      }
      return outcome;
    } catch {
      setGesture(null);
      tell({ title: followTexts.notKept, message: followTexts.notKeptHint });
      return 'nothing';
    }
  };

  switch (state.kind) {
    case 'none':
      return null;
    case 'refused':
      return (
        <KeepBox testID="follow-box">
          <KeepText>
            <ThemedText size="caption" color="textMuted">
              {followTexts.refused}
            </ThemedText>
          </KeepText>
        </KeepBox>
      );
    case 'notFollowed':
    case 'limit':
      return (
        <FollowOffer
          story={story}
          full={state.kind === 'limit'}
          focused={gesture === 'stop'}
          onShown={onShown}
          onFollow={() => act('follow')}
        />
      );
    case 'followed':
    case 'waiting':
      return (
        <FollowedLine
          story={story}
          detail={state.detail}
          focused={gesture === 'follow'}
          onShown={onShown}
          onStop={() => void act('stop')}
        />
      );
  }
}

type OfferProps = {
  story: EditionStory;
  /** Ten are followed: the limit, once met, is said as long as it holds. */
  full: boolean;
  /** « Ne plus suivre » has just brought it back. */
  focused: boolean;
  onShown: () => void;
  /** « Suivre » is pressed: `limit` when ten are followed and nothing was sent. */
  onFollow: () => Promise<FollowOutcome>;
};

/** « Suivre », and what it does, said before the gesture; the limit, once it is met. */
function FollowOffer({ story, full, focused, onShown, onFollow }: OfferProps) {
  const theme = useTheme();
  const router = useRouter();
  const button = useFocusOnShown(focused, onShown);
  const [met, setMet] = useState(false);
  // A follow stopped meanwhile, here or on the other iPhone, leaves room again.
  const limited = met && full;
  // A role « alert » says nothing on iOS.
  useAnnounced(limited ? followTexts.limit : null);

  const press = async () => {
    if ((await onFollow()) === 'limit') {
      setMet(true);
    }
  };

  return (
    <KeepBox testID="follow-box">
      <Pressable
        ref={button}
        accessibilityRole="button"
        accessibilityLabel={controlLabel(followTexts.follow, story)}
        onPress={() => void press()}
        drop={null}
        style={({ pressed }) => [
          styles.button,
          {
            gap: theme.spacing.sm,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radius.control,
            borderColor: theme.colors.border,
            // As `RowAction`: a pressed background would take the caption beside it under 4.5:1.
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <Icon name={FOLLOW_ICON} size="callout" color="text" />
        <ThemedText size="callout" weight="semibold" style={styles.label}>
          {followTexts.follow}
        </ThemedText>
      </Pressable>
      <KeepText>
        <ThemedText size="caption" color={limited ? 'text' : 'textMuted'}>
          {limited ? followTexts.limit : followTexts.followHint}
        </ThemedText>
      </KeepText>
      {limited ? (
        <RowAction
          label={followTexts.seeAll}
          accessibilityLabel={controlLabel(followTexts.seeAll, story)}
          onPress={() => router.navigate('/follows')}
        />
      ) : null}
    </KeepBox>
  );
}

type FollowedProps = {
  story: EditionStory;
  detail: string;
  /** « Suivre » has just been pressed. */
  focused: boolean;
  onShown: () => void;
  onStop: () => void;
};

/** « Suivie », since when or whether it waits, and « Ne plus suivre », without confirmation. */
function FollowedLine({ story, detail, focused, onShown, onStop }: FollowedProps) {
  const theme = useTheme();
  const text = useFocusOnShown(focused, onShown);
  return (
    <KeepBox testID="follow-box">
      <KeepText ref={text} label={`${followTexts.followed}, ${detail}`}>
        <View style={[styles.title, { gap: theme.spacing.xs }]}>
          <Icon name={FOLLOW_ICON} size="callout" color="accent" />
          <ThemedText size="callout" weight="semibold" color="accent" style={styles.label}>
            {followTexts.followed}
          </ThemedText>
        </View>
        <ThemedText size="caption" color="textMuted">
          {detail}
        </ThemedText>
      </KeepText>
      <RowAction
        label={followTexts.unfollow}
        accessibilityLabel={controlLabel(followTexts.unfollow, story)}
        onPress={onStop}
      />
    </KeepBox>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
