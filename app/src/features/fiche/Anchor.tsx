import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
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

/** What VoiceOver goes to: the text of a heading, or the view around the title of the item. */
type Title = TextInstance | ViewInstance;

/** Where a part is, in the template or, for one below it, in the content (`contents.ts`). */
export type Place = { y: number; height: number };

/** The places and the titles of the parts a fiche shows, outside React: a layout draws nothing. */
export type Anchors = {
  placeOf: (key: string) => Place | null;
  titleOf: (key: string) => Title | null;
  /** Every place known, in no order. */
  places: () => ReadonlyMap<string, Place>;
  place: (key: string, place: Place | null) => void;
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
      if (place === null) {
        places.delete(key);
        return;
      }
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

type Props = {
  /** Its key in the « Sommaire »: the one of `outlineOf` or of `belowOf`. */
  id: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A part of a fiche the « Sommaire » goes to (RG-149, fiche-redesign design D5): it tells its place
 * and its title. Its parent is the column of the template, or the content of the scroll view.
 */
export function Anchor({ id, style, children }: Props) {
  const anchors = useContext(AnchorsContext);
  const title = useTitleOf(id);
  // Not a passive effect: it would come after the layout of a part that takes the same key, when
  // another analysis changes the template, and take its new place away.
  useLayoutEffect(() => () => anchors?.place(id, null), [anchors, id]);
  // Sent again by iOS when the layout changes, a change of the text size included.
  const onLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    anchors?.place(id, { y, height });
  };
  return (
    <TitleContext.Provider value={title}>
      <View testID={`fiche-anchor-${id}`} onLayout={onLayout} style={style}>
        {children}
      </View>
    </TitleContext.Provider>
  );
}
