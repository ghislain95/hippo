import { useLayoutEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, type CSSAnimationProperties } from 'react-native-reanimated';

import { useEntranceName } from './motion/EntranceScope';
import { titleBelowOf, titleRiseOf } from './motion/movements';
import { usePart, type Part } from './motion/Reveal';
import type { TitleSize } from './theme/theme';
import { useTheme } from './theme/useTheme';
import { ThemedText } from './ThemedText';
import { useReducedMotion } from './useReducedMotion';

type TextProps = Omit<ComponentProps<typeof ThemedText>, 'size' | 'weight' | 'mono'> & {
  /** `large` is the native bar's alone (`ui/largeTitle`); `display` is alone on its screen. */
  size: Exclude<TitleSize, 'large'>;
};

/** One that rises has no style of its own: its frame is as high as its text, and stands where it would. */
type Props =
  | (TextProps & { rises?: undefined })
  | (Omit<TextProps, 'style'> & {
      /**
       * It rises from behind the lower edge of its line (touch-and-depth design D4): with the `Reveal`
       * it is in, or when the `EntranceScope` around it is first drawn, and with its part too if that one
       * is further down. Outside them, and with reduced motion, it is simply there.
       */
      rises: 'part' | 'opening';
      /** At the opening, how long it stays behind its line first (ms): what covers it leaves. */
      wait?: number;
    });

/** The height of a line, in sizes of the font: its own, 1.3, would hold two lines too far apart. */
const LINE = 1.15;

/** What an accent on a capital needs above the first line, so shortened, in sizes of the font. */
const ACCENT_ROOM = 0.11;

/**
 * A title of the app, in the title font (art-direction design D5): of a screen, a fiche, a section,
 * an event of the edition or a message, and the name of a category on its tile. The title of an item
 * on a card or a row is a text, but on a large cover (today-scene design D7). Bold, which iOS gives
 * in its own font if this one is missing; the font has one weight and is not thickened.
 */
export function Title(props: Props) {
  if (props.rises === undefined) {
    return <TitleText {...props} />;
  }
  const { rises, wait = 0, ...title } = props;
  return rises === 'part' ? (
    <RisingTitle {...title} opening={null} />
  ) : (
    <OpeningTitle {...title} wait={wait} />
  );
}

/** What the accents need above a title, at the text size of iOS, which its padding does not follow. */
function useAccentRoom(size: TextProps['size']): number {
  const { titleSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  return ACCENT_ROOM * titleSizes[size] * fontScale;
}

/** How the text of a title is drawn. */
function useTitleText(size: TextProps['size']) {
  const theme = useTheme();
  const fontSize = theme.titleSizes[size];
  // iOS draws in the padding too; the margin takes it back, so that the title keeps its place.
  const room = useAccentRoom(size);
  return {
    fontFamily: theme.fonts.title,
    fontSize,
    lineHeight: LINE * fontSize,
    paddingTop: room,
    marginTop: -room,
  };
}

/** The same with its weight and its colour: for a field that has the words of a title at their place. */
export function useTitleStyle(size: TextProps['size']): TextStyle {
  const { colors } = useTheme();
  return { ...useTitleText(size), fontWeight: '700', color: colors.text };
}

/** `framed`: what is around it takes its margin. */
function TitleText({ size, style, framed = false, ...props }: TextProps & { framed?: boolean }) {
  const { marginTop, ...title } = useTitleText(size);
  return (
    <ThemedText
      {...props}
      weight="bold"
      style={StyleSheet.compose(framed ? title : { ...title, marginTop }, style)}
    />
  );
}

type RisingProps = Omit<TextProps, 'style'>;

/** Its movement is decided once, as an `Entrance`'s: another one given later would play again. */
function OpeningTitle({ wait, ...title }: RisingProps & { wait: number }) {
  const name = useEntranceName();
  const reducedMotion = useReducedMotion();
  const [opening, setOpening] = useState(() => (name === null ? null : titleRiseOf(wait)));
  if (reducedMotion && opening !== null) {
    // For good: the end of the setting is no opening.
    setOpening(null);
  }
  return <RisingTitle {...title} opening={opening} />;
}

/** One text all along, for VoiceOver as for the eye: a frame cuts it, and what is in the frame moves. */
function RisingTitle({
  opening,
  ...title
}: RisingProps & { opening: CSSAnimationProperties | null }) {
  /** Null in no part, and in one that does not enter. */
  const entered = usePart()?.entered ?? null;
  const reducedMotion = useReducedMotion();
  if (reducedMotion || (entered === null && opening === null)) {
    return <TitleText {...title} />;
  }
  const text = <TitleText {...title} framed />;
  const opens =
    opening === null ? (
      text
    ) : (
      <Animated.View testID="title-opening" style={opening}>
        {text}
      </Animated.View>
    );
  return (
    <Frame size={title.size} opens={opening !== null}>
      {entered === null ? opens : <WithPart entered={entered}>{opens}</WithPart>}
    </Frame>
  );
}

type FrameProps = { size: TextProps['size']; opens: boolean; children: ReactNode };

/**
 * What a title comes out of: as high as its text with the room of its accents, whose margin it takes.
 *
 * Reanimated is given a movement once React has drawn the view, and lays its first place over the next
 * drawing of React (`ReanimatedCommitHook`): drawn once, a title that opens would be seen at its place
 * for an image, then behind its line. So it is drawn twice in the same turn, which iOS shows as one.
 * What changes between the two is the cut, that hides nothing of a title at its place: the title stays
 * there if the movement never starts.
 */
function Frame({ size, opens, children }: FrameProps) {
  const [cuts, setCuts] = useState(!opens);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the second drawing is the point
  useLayoutEffect(() => setCuts(true), []);
  return (
    <View
      testID="title-frame"
      collapsable={false}
      style={{ marginTop: -useAccentRoom(size), overflow: cuts ? 'hidden' : 'visible' }}
    >
      {children}
    </View>
  );
}

type WithPartProps = { entered: Pick<Part['entered'], 'get'>; children: ReactNode };

function WithPart({ entered, children }: WithPartProps) {
  const risen = useAnimatedStyle(() => ({
    transform: [{ translateY: `${(100 * titleBelowOf(entered.get())).toFixed(2)}%` }],
  }));
  return (
    <Animated.View testID="title-part" style={risen}>
      {children}
    </Animated.View>
  );
}
