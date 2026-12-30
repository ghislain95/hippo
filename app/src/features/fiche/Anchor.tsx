import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefCallback,
} from 'react';
import {
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextInstance,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

import { InkedReveal } from '@/ui/motion/Inked';

import type { Live } from './live';

/** What VoiceOver goes to: the text of a heading, or the view around the title of the item. */
type Title = TextInstance | ViewInstance;

/** Where a part is, in the template or, for one below it, in the content (`contents.ts`). */
export type Place = { y: number; height: number };

/** The places and the titles of the parts a fiche shows, outside React: a layout draws nothing. */
export type Anchors = {
  placeOf: (key: string) => Place | null;
  titleOf: (key: string) => Title | null;
  /**
   * Every place known, in no order; the last one of a part that is gone too: the « Sommaire » reads
   * those of the parts there are.
   */
  places: () => ReadonlyMap<string, Place>;
  place: (key: string, place: Place) => void;
  title: (key: string, title: Title | null) => void;
  /** Called after each layout of a part; the last one given. */
  onPlaced: (listener: () => void) => void;
};

function createAnchors(): Anchors {
  const places = new Map<string, Place>();
  const titles = new Map<string, Title>();
  let placed: () => void = () => undefined;
  return {
    placeOf: (key) => places.get(key) ?? null,
    titleOf: (key) => titles.get(key) ?? null,
    places: () => places,
    place: (key, place) => {
      places.set(key, place);
      placed();
    },
    title: (key, title) => {
      if (title === null) {
        titles.delete(key);
      } else {
        titles.set(key, title);
      }
    },
    onPlaced: (listener) => {
      placed = listener;
    },
  };
}

/** The anchors of a fiche, given to its parts by `AnchorsContext`. */
export function useAnchors(): Anchors {
  const [anchors] = useState(createAnchors);
  return anchors;
}

export const AnchorsContext = createContext<Anchors | null>(null);

/** The ref for the title gone to under `key`: of a part, or of the item for the top of the fiche. */
export function useTitleOf(key: string): RefCallback<Title> {
  const anchors = useContext(AnchorsContext);
  return useCallback((view) => anchors?.title(key, view), [anchors, key]);
}

/** The ref for the title of the part being drawn; undefined outside one. */
const TitleContext = createContext<RefCallback<TextInstance> | undefined>(undefined);

/** For the heading of a part: where VoiceOver goes when the « Sommaire » takes the fiche there. */
export function useAnchorTitle(): RefCallback<TextInstance> | undefined {
  return useContext(TitleContext);
}

/** Where the `FoldedPart` around a part is in the content, which its own place is counted from; null outside one. */
export const FoldTopContext = createContext<Live<number> | null>(null);

type Props = {
  /** Its key in the « Sommaire »: the one of `outlineOf` or of `belowOf`. */
  id: string;
  /** It enters once, when the user first scrolls to it, and its paragraphs take their ink (`Inked`). */
  enters?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A part of a fiche the « Sommaire » goes to (RG-149, fiche-redesign design D5): it tells its place
 * and its title. Its parent is the column of the template, or the content of the scroll view.
 */
export function Anchor({ id, enters = false, style, children }: Props) {
  const anchors = useContext(AnchorsContext);
  const title = useTitleOf(id);
  const fold = useContext(FoldTopContext);
  const own = useRef<Place | null>(null);
  const tell = useCallback(() => {
    if (own.current !== null) {
      const { y, height } = own.current;
      anchors?.place(id, { y: y + (fold?.get() ?? 0), height });
    }
  }, [anchors, fold, id]);
  useEffect(() => fold?.subscribe(tell), [fold, tell]);
  // Sent again by iOS when the layout changes, a change of the text size included.
  const onLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    own.current = { y, height };
    tell();
  };
  const Block = enters ? InkedReveal : View;
  return (
    <TitleContext.Provider value={title}>
      <Block testID={`fiche-anchor-${id}`} onLayout={onLayout} style={style}>
        {children}
      </Block>
    </TitleContext.Provider>
  );
}
