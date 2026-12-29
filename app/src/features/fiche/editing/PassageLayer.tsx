import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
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
import { isTaller, type FormNote, type PassageField } from './PassageForm';
import { PassageActions, type PassageAction } from './PassageActions';
import { aboveKeyboard, cardTopOf } from './place';
import { isGoing, type Lift, type Lifted } from './useLift';
import { useOpening } from './useOpening';

/** What may be written in a field. */
export type PassageWords = {
  /** As they are kept. */
  clean: (words: string) => string;
  /** Neither blank nor too long. */
  allows: (words: string) => boolean;
  /** As many characters at most. */
  max: number;
};

/** A field of the card: one for a text, two for an ingredient. */
export type PassageEntryField = Pick<
  PassageField,
  'label' | 'named' | 'asks' | 'style' | 'returns'
> & {
  words: PassageWords;
};

/** What Hippo had written there, of a passage that its user changed. */
export type Former = {
  /** « Hippo avait écrit ». */
  title: string;
  /** For how many its quantities are written, when others are shown. */
  note?: string | null;
  text: string;
  /** The same, field by field. */
  values: readonly string[];
  /** Puts it back: resolves to whether it is, once it has said that it could not be. */
  onPutBack: () => Promise<boolean>;
  /** « Remettre » is with these words, and not among the actions. */
  inCard?: boolean;
};

type Props = {
  lift: Lift;
  lifted: Lifted;
  /** What the fiche shows there now, field by field; what it last showed once it does not any more. */
  values: readonly string[];
  /**
   * Whether the fiche shows it. `coming`: not yet, it will once it is kept. `gone`: not any more, removed, or
   * replaced by another analysis.
   */
  place?: 'there' | 'coming' | 'gone';
  /** Draws it as the fiche does. */
  draw: (values: readonly string[]) => ReactNode;
  /** Reads it as VoiceOver does. */
  read: (values: readonly string[]) => string;
  heading?: boolean;
  fields: readonly PassageEntryField[];
  /** Read over the fields. */
  notes?: readonly FormNote[];
  /** Null for a passage of Hippo. */
  former: Former | null;
  /**
   * Keeps words that are allowed and are not those the field was opened with: resolves to whether something
   * was written, rejects when it could not be.
   */
  onKeep: (values: readonly string[]) => Promise<boolean>;
  /** Takes it away, as `onPutBack` does; absent from what always stays. */
  onRemove?: () => Promise<boolean>;
  removeWord?: string;
  /** What else can be done with it, after « Modifier ». */
  actions?: readonly PassageAction[];
  /** The height of the bar of iOS at the top, which blurs a field that is under it. */
  top: number;
  /** The mascot of the end of the fiche is still there. */
  mascotWaits: Live<boolean>;
};

/** How much of the page the veil hides. */
const VEIL = 0.68;

/** How long the card waits at most for the fiche to show what was just kept (ms). */
const FICHE_MS = 500;

const NO_ACTION: readonly PassageAction[] = [];
const NO_NOTE: readonly FormNote[] = [];

/**
 * A passage of a fiche lifted over it, then written (item-title design D6): a veil of the colour of the page,
 * the card, what can be done with it, then a field in its place and its bar. Laid over the scroll view: the
 * fiche is neither laid out nor drawn again meanwhile. One for each time a passage is lifted: give it
 * `lifted.run` for its key.
 */
export function PassageLayer({
  lift,
  lifted,
  values,
  place = 'there',
  draw,
  read,
  heading = false,
  fields,
  notes = NO_NOTE,
  former,
  onKeep,
  onRemove,
  removeWord = passageTexts.remove,
  actions = NO_ACTION,
  top: barTop,
  mascotWaits,
}: Props) {
  const { from, home, phase, wrote, veil: veiled } = lifted;
  const { putBack: goBack, keep, leave: fadeAway, write, placeAgain, drop } = lift;
  const { colors, spacing, sizes, textSizes } = useTheme();
  const window = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  const inset = useBottomInset();
  const floatingBottom = useFloatingBottom();
  const [over, setOver] = useBarHeight();
  const { height: keyboard, risen } = useKeyboardRise();
  const [keepPlace] = useState(createKeepPlace);
  const card = useRef<ViewInstance>(null);

  /** Where it was, or nowhere: it is not in the fiche yet, or any more. */
  const isThere = place === 'there';
  const putBack = isThere ? goBack : fadeAway;

  const up = phase === 'lifted' || phase === 'writing';
  const writing = phase === 'writing';
  const opening = useOpening(writing);
  /** Not opened by the menu: what can be done with it was beside it. */
  const [touched] = useState(phase === 'lifted');
  /** What it said then. */
  const [lifts] = useState(() => read(values));
  /** A long text leaves no room for its eyes over the keyboard: it stays away. */
  const [crowded, setCrowded] = useState(false);
  const withMascot = !reducedMotion && !large && !crowded;

  // At its place from its first drawing, with reduced motion.
  const raised = useSharedValue(reducedMotion ? 1 : 0);
  const shown = useSharedValue(0);
  /** The veil is there already for a card opened from another one. */
  const covers = useSharedValue(veiled === 'stays' ? 1 : 0);
  useEffect(() => {
    const to = up ? 1 : 0;
    const move = () => {
      // What has no place to go back to fades where it is.
      if (phase !== 'leaving') {
        raised.set(reducedMotion ? to : withTiming(to, timingOf('enter')));
      }
      shown.set(withTiming(to, timingOf(reducedMotion ? 'fade' : 'enter')));
      covers.set(withTiming(to, timingOf(reducedMotion ? 'fade' : 'enter')));
    };
    // Beside a card that is up, nothing holds the screen: both are done before the keyboard comes.
    const isBeside = veiled === 'none' || (up && veiled === 'stays');
    if ((up && touched) || isBeside) {
      move();
      return;
    }
    // A keyboard that iOS lets go, or a menu that closes, holds the screen for a tenth of a second: the
    // start of a movement would be lost in it, and the card would jump.
    return afterDrawn(move);
  }, [covers, phase, raised, reducedMotion, shown, touched, up, veiled]);
  const veil = useAnimatedStyle(() => ({ opacity: VEIL * covers.get() }));

  // Where the card may be: over the bar, wherever the keyboard has it, and over the mascot when there is room.
  const top = barTop + spacing.sm;
  const free = window.height - inset - over - spacing.md;
  const most = free - aboveKeyboard(keyboard, floatingBottom, spacing.sm) - top - 2 * AROUND.y;
  // What is read over the fields, and their own room, come on top of the text, about as high as this.
  const more =
    wrote && isTaller(fields, notes)
      ? sizes.target + (1 + Math.max(notes.length, 1)) * textSizes.caption * window.fontScale
      : 0;
  const overMascot = withMascot ? Math.min(PEEK.eyes, Math.max(most - from.height - more, 0)) : 0;
  if (withMascot && keyboard > 0 && overMascot < PEEK.eyes / 2) {
    setCrowded(true);
  }
  const bottom = useDerivedValue(
    () => free - overMascot - aboveKeyboard(risen.get(), floatingBottom, spacing.sm),
  );

  const [begun, setBegun] = useState<readonly string[] | null>(null);
  const [draft, setDraft] = useState(values);
  /** What was just kept, put back or, without words, removed, until the fiche shows it. */
  const [awaited, setAwaited] = useState<{
    values: readonly string[] | null;
    cheers: boolean;
    former: Former | null;
  } | null>(null);
  const areSame = (some: readonly string[], others: readonly string[]) =>
    fields.every(({ words }, index) => words.clean(some[index]!) === words.clean(others[index]!));
  const allows = (typed: readonly string[]) =>
    fields.every(({ words }, index) => words.allows(typed[index]!));
  if (writing && begun === null) {
    // What the fiche shows as the field opens: a sync may change it later, and never what is typed.
    setBegun(values);
    setDraft(values);
  }
  const changed = begun !== null && !areSame(draft, begun);
  // Not once they are kept: the fiche alone is waited for.
  const holds = writing && changed && awaited === null;
  useLeaving({ holds });

  const keeping = useRef(false);
  /** `typed`: from the return key, whose last correction may not have been drawn yet. */
  const onSave = async (typed = draft) => {
    if (!writing || begun === null || keeping.current || !allows(typed)) {
      return;
    }
    if (areSame(typed, begun)) {
      putBack();
      return;
    }
    keeping.current = true;
    try {
      const cheers = await onKeep(typed);
      success();
      setAwaited({
        values: fields.map(({ words }, index) => words.clean(typed[index]!)),
        cheers: cheers && withMascot,
        former,
      });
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
      setAwaited({ values: asked.values, cheers: false, former: asked });
    } else {
      putBack();
    }
  };
  const onTakeAway = async (asked: () => Promise<boolean>) => {
    if (keeping.current) {
      return;
    }
    keeping.current = true;
    if (await asked()) {
      setAwaited({ values: null, cheers: false, former });
    } else {
      putBack();
    }
  };
  // The card goes back once the fiche is what it will be: what the new words push moves under the veil.
  const isDone =
    awaited !== null &&
    (awaited.values === null
      ? !isThere
      : place === 'gone' || (isThere && areSame(values, awaited.values)));
  useEffect(() => {
    if (awaited === null) {
      return;
    }
    const land = () => (awaited.values === null || !isThere ? fadeAway() : keep(awaited.cheers));
    if (isDone) {
      land();
      return;
    }
    const timer = setTimeout(land, FICHE_MS);
    return () => clearTimeout(timer);
  }, [awaited, fadeAway, isDone, isThere, keep]);
  // Nothing was written yet: there is nothing left to do with it.
  const isLost = !isThere && phase === 'lifted' && awaited === null;
  useEffect(() => {
    if (isLost && !keeping.current) {
      fadeAway();
    }
  }, [fadeAway, isLost]);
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
    // One that gave its place to another only fades.
    if (resized && veiled !== 'none') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the layer answers what iOS did
      onResized();
    }
  }, [onResized, resized, veiled]);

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
  const drawn = wrote && awaited?.values ? awaited.values : values;
  const asFields = fields.map(({ words, ...field }, index): PassageField => {
    const typed = (value: string) => draft.map((each, at) => (at === index ? value : each));
    return {
      ...field,
      value: draft[index]!,
      max: words.max,
      onChange: (value) => setDraft(typed(value)),
      onSubmit: (value) => void onSave(typed(value)),
    };
  });
  return (
    <View
      testID="passage-layer"
      pointerEvents={up ? 'auto' : 'none'}
      accessibilityViewIsModal={up}
      onAccessibilityEscape={leave}
      style={styles.whole}
    >
      {/* Never two of them, not even for a frame: taken away, and not paler. */}
      {veiled === 'none' ? null : (
        <Animated.View
          testID="passage-veil"
          style={[styles.whole, { backgroundColor: colors.background }, veil]}
        />
      )}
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
          gone={isGoing(phase)}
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
          read={read(drawn)}
          heading={heading}
          arrives={wrote ? isTaller(fields, notes) : read(values) !== lifts}
          fields={writing && awaited === null ? asFields : null}
          notes={notes}
          opening={opening}
          fades={phase === 'leaving' || (place === 'coming' && awaited === null)}
          raised={raised}
          shown={shown}
          top={top}
          bottom={bottom}
          most={Math.max(most, sizes.target)}
        >
          {draw(drawn)}
        </LiftedPassage>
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
            ...actions.map(({ onPress, ...action }) => ({
              ...action,
              onPress: () => {
                if (!keeping.current) {
                  onPress();
                }
              },
            })),
            ...(before === null || before.inCard === true
              ? []
              : [
                  {
                    key: 'back',
                    icon: 'arrow.uturn.backward' as const,
                    word: passageTexts.putBack,
                    onPress: () => void onPutBack(before),
                  },
                ]),
            ...(onRemove === undefined
              ? []
              : [
                  {
                    key: 'remove',
                    icon: 'trash' as const,
                    word: removeWord,
                    onPress: () => void onTakeAway(onRemove),
                  },
                ]),
          ]}
          former={before}
          onPutBack={before?.inCard === true ? () => void onPutBack(before) : null}
          card={{ top: cardTop, bottom: cardTop + height }}
          room={{ top, bottom: free }}
          gone={phase !== 'lifted'}
          cleared={opening.opened}
        />
      ) : null}
      {wrote ? (
        <EditBar
          risen={risen}
          gone={isGoing(phase)}
          canKeep={allows(draft)}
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
