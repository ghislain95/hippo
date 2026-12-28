import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type TextStyle,
  type ViewInstance,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { Live } from '@/features/fiche/live';
import { notKept } from '@/features/fiche/notKept';
import { passageTexts } from '@/features/fiche/texts';
import { useBarHeight, useFloatingBottom } from '@/ui/glass/measures';
import { afterDrawn } from '@/ui/afterDrawn';
import { success, tick } from '@/ui/haptics';
import { PEEK, timingOf } from '@/ui/motion/movements';
import { useKeyboardRise } from '@/ui/motion/useKeyboardRise';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';
import { askAbandon, useLeaving } from '@/ui/useLeaving';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { createKeepPlace, EditBar, EditMascot } from './EditBar';
import { AROUND, LiftedPassage } from './LiftedPassage';
import { PassageActions } from './PassageActions';
import { aboveKeyboard, cardTopOf } from './place';
import type { Lift, Lifted } from './useLift';

/** What may be written in place of a passage. */
export type PassageWords = {
  /** As they are kept. */
  clean: (words: string) => string;
  /** Neither blank nor too long. */
  allows: (words: string) => boolean;
  /** As many characters at most. */
  max: number;
};

/** What Hippo had written there, of a passage that its user changed. */
export type Former = {
  /** « Hippo avait écrit ». */
  title: string;
  text: string;
  /** Puts it back: resolves to whether it is, once it has said that it could not be. */
  onPutBack: () => Promise<boolean>;
};

type Props = {
  lift: Lift;
  lifted: Lifted;
  /** What the fiche shows there now. */
  text: string;
  /** How it draws it: the card and its field draw it the same. */
  style: TextStyle;
  /** What VoiceOver calls the field. */
  label: string;
  words: PassageWords;
  /** Null for a passage of Hippo. */
  former: Former | null;
  /**
   * Keeps words that are allowed and are not those the field was opened with: resolves to whether something
   * was written, rejects when it could not be.
   */
  onKeep: (words: string) => Promise<boolean>;
  /** The height of the bar of iOS at the top, which blurs a field that is under it. */
  top: number;
  /** The mascot of the end of the fiche is still there. */
  mascotWaits: Live<boolean>;
};

/** How much of the page the veil hides. */
const VEIL = 0.68;

/** How long the card waits at most for the fiche to show what was just kept (ms). */
const FICHE_MS = 500;

/**
 * A passage of a fiche lifted over it, then written (item-title design D6): a veil of the colour of the page,
 * the card, what can be done with it, then a field in its place and its bar. Laid over the scroll view: the
 * fiche is neither laid out nor drawn again meanwhile. One for each time a passage is lifted: give it
 * `lifted.run` for its key.
 */
export function PassageLayer({
  lift,
  lifted,
  text,
  style,
  label,
  words,
  former,
  onKeep,
  top: barTop,
  mascotWaits,
}: Props) {
  const { from, home, phase, wrote } = lifted;
  const { putBack, keep, write, placeAgain, drop } = lift;
  const { colors, spacing, sizes } = useTheme();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  const inset = useBottomInset();
  const floatingBottom = useFloatingBottom();
  const [over, setOver] = useBarHeight();
  const { height: keyboard, risen } = useKeyboardRise();
  const [keepPlace] = useState(createKeepPlace);
  const card = useRef<ViewInstance>(null);

  const up = phase === 'lifted' || phase === 'writing';
  const writing = phase === 'writing';
  /** Not opened by the menu: what can be done with it was beside it. */
  const [touched] = useState(phase === 'lifted');
  /** What it said then. */
  const [lifts] = useState(text);
  /** A long text leaves no room for its eyes over the keyboard: it stays away. */
  const [crowded, setCrowded] = useState(false);
  const withMascot = !reducedMotion && !large && !crowded;

  // At its place from its first drawing, with reduced motion.
  const raised = useSharedValue(reducedMotion ? 1 : 0);
  const shown = useSharedValue(0);
  useEffect(() => {
    const to = up ? 1 : 0;
    const move = () => {
      raised.set(reducedMotion ? to : withTiming(to, timingOf('enter')));
      shown.set(withTiming(to, timingOf(reducedMotion ? 'fade' : 'enter')));
    };
    if (up && touched) {
      move();
      return;
    }
    // A keyboard that iOS lets go, or a menu that closes, holds the screen for a tenth of a second: the
    // start of a movement would be lost in it, and the card would jump.
    return afterDrawn(move);
  }, [raised, reducedMotion, shown, touched, up]);
  const veil = useAnimatedStyle(() => ({ opacity: VEIL * shown.get() }));

  // Where the card may be: over the bar, wherever the keyboard has it, and over the mascot when there is room.
  const top = barTop + spacing.sm;
  const free = window.height - inset - over - spacing.md;
  const most = free - aboveKeyboard(keyboard, floatingBottom, spacing.sm) - top - 2 * AROUND.y;
  const overMascot = withMascot ? Math.min(PEEK.eyes, Math.max(most - from.height, 0)) : 0;
  if (withMascot && keyboard > 0 && overMascot < PEEK.eyes / 2) {
    setCrowded(true);
  }
  const bottom = useDerivedValue(
    () => free - overMascot - aboveKeyboard(risen.get(), floatingBottom, spacing.sm),
  );

  const [begun, setBegun] = useState<string | null>(null);
  const [draft, setDraft] = useState(text);
  /** What was just kept, or put back, until the fiche shows it. */
  const [awaited, setAwaited] = useState<{
    text: string;
    cheers: boolean;
    former: Former | null;
  } | null>(null);
  if (writing && begun === null) {
    // What the fiche shows as the field opens: a sync may change it later, and never what is typed.
    setBegun(text);
    setDraft(text);
  }
  const changed = begun !== null && words.clean(draft) !== words.clean(begun);
  // Not once they are kept: the fiche alone is waited for.
  const holds = writing && changed && awaited === null;
  useLeaving({ holds });

  const keeping = useRef(false);
  /** `typed`: from the return key, whose last correction may not have been drawn yet. */
  const onSave = async (typed = draft) => {
    if (!writing || begun === null || keeping.current || !words.allows(typed)) {
      return;
    }
    if (words.clean(typed) === words.clean(begun)) {
      putBack();
      return;
    }
    keeping.current = true;
    try {
      const cheers = await onKeep(typed);
      success();
      setAwaited({ text: words.clean(typed), cheers: cheers && withMascot, former });
    } catch {
      // Its words stay in the field.
      keeping.current = false;
      notKept();
    }
  };
  const onPutBack = async (asked: Former) => {
    if (keeping.current) {
      return;
    }
    keeping.current = true;
    if (await asked.onPutBack()) {
      setAwaited({ text: words.clean(asked.text), cheers: false, former: asked });
    } else {
      putBack();
    }
  };
  // The card goes back once the fiche is what it will be: what the new words push moves under the veil.
  const isThere = awaited !== null && words.clean(text) === awaited.text;
  useEffect(() => {
    if (awaited === null) {
      return;
    }
    const goBack = () => keep(awaited.cheers);
    if (isThere) {
      goBack();
      return;
    }
    const timer = setTimeout(goBack, FICHE_MS);
    return () => clearTimeout(timer);
  }, [awaited, isThere, keep]);
  /** One question at a time: two touches, or two sizes one after the other, ask once. */
  const asking = useRef(false);
  const ask = useCallback((dropped: () => void, stay: () => void = () => undefined) => {
    if (asking.current) {
      return;
    }
    asking.current = true;
    const answered = (then: () => void) => () => {
      asking.current = false;
      then();
    };
    askAbandon(answered(dropped), answered(stay));
  }, []);
  const leave = () => {
    if (!up || keeping.current) {
      return;
    }
    if (holds) {
      ask(putBack);
    } else {
      putBack();
    }
  };

  // Laid out again by iOS, nothing is where it was measured.
  const size = `${window.width} ${window.height} ${window.fontScale}`;
  const [measuredAt, setMeasuredAt] = useState(size);
  const resized = size !== measuredAt;
  const onResized = useCallback(() => {
    setMeasuredAt(size);
    if (holds) {
      placeAgain();
      ask(drop, placeAgain);
    } else {
      drop();
    }
  }, [ask, drop, holds, placeAgain, size]);
  useEffect(() => {
    if (resized) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the layer answers what iOS did
      onResized();
    }
  }, [onResized, resized]);

  // The finger feels what it lifts.
  useEffect(() => {
    if (touched) {
      tick();
    }
  }, [touched]);
  // What was touched has left its place to the card.
  useEffect(() => (wrote ? undefined : focusLater(() => card.current)), [wrote]);

  /** What Hippo had written stays beside the card until it leaves with its actions. */
  const before = awaited === null ? former : awaited.former;
  const height = from.height + 2 * AROUND.y;
  const cardTop = cardTopOf(from.y - AROUND.y, height, top, free - overMascot);
  return (
    <View
      testID="passage-layer"
      pointerEvents={up ? 'auto' : 'none'}
      accessibilityViewIsModal={up}
      onAccessibilityEscape={leave}
      style={styles.whole}
    >
      <Animated.View
        testID="passage-veil"
        style={[styles.whole, { backgroundColor: colors.background }, veil]}
      />
      {writing ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={passageTexts.close}
          onPress={leave}
          style={styles.whole}
        />
      )}
      {wrote && withMascot ? (
        <EditMascot
          risen={risen}
          gone={phase === 'returning' || phase === 'clearing'}
          jumps={phase === 'kept' || phase === 'landed'}
          over={over}
          keepPlace={keepPlace}
          waits={mascotWaits}
        />
      ) : null}
      {phase === 'landed' || phase === 'clearing' ? null : (
        <LiftedPassage
          ref={card}
          from={from}
          home={home}
          // Words written are there from the field; those of Hippo come in as the fiche has them.
          text={wrote && awaited !== null ? awaited.text : text}
          style={style}
          arrives={!wrote && text !== lifts}
          field={
            writing && awaited === null
              ? {
                  label,
                  value: draft,
                  max: words.max,
                  onChange: setDraft,
                  onSubmit: (typed) => void onSave(typed),
                }
              : null
          }
          raised={raised}
          shown={shown}
          top={top}
          bottom={bottom}
          most={Math.max(most, sizes.target)}
        />
      )}
      {touched ? (
        <PassageActions
          actions={[
            {
              key: 'write',
              icon: 'pencil',
              word: passageTexts.write,
              onPress: () => {
                if (!keeping.current) {
                  write(lifted.key);
                }
              },
            },
            ...(before === null
              ? []
              : [
                  {
                    key: 'back',
                    icon: 'arrow.uturn.backward' as const,
                    word: passageTexts.putBack,
                    onPress: () => void onPutBack(before),
                  },
                ]),
          ]}
          former={before}
          card={{ top: cardTop, bottom: cardTop + height }}
          room={{ top, bottom: free }}
          gone={phase !== 'lifted'}
        />
      ) : null}
      {wrote ? (
        <EditBar
          risen={risen}
          gone={phase === 'returning' || phase === 'clearing'}
          canKeep={words.allows(draft)}
          onCancel={leave}
          onKeep={() => void onSave()}
          onHeight={setOver}
          keepPlace={keepPlace}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  whole: {
    ...StyleSheet.absoluteFill,
  },
});
