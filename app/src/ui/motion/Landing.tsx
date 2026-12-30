import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ComponentProps,
  type RefObject,
} from 'react';
import type { ViewInstance } from 'react-native';

import { LandingWatch } from './LandingWatch';
import { Settling } from './Settling';

/** What the link of a card tells the `Landing` around it. */
type Source = {
  /** A screen grows from the card. */
  opens: () => void;
  /** What it grew from is no longer there: it will not come back into it. */
  sourceGone: () => void;
};

const LandingContext = createContext<Source | null>(null);

/** For `useZoom` alone; null for a card that does not settle. */
export const useLanding = () => useContext(LandingContext);

type Props = Omit<ComponentProps<typeof Settling>, 'count'> & {
  /** What VoiceOver reads of the card. */
  card: RefObject<ViewInstance | null>;
};

/**
 * Around the link of a card that opens a screen by growing (`ZoomLink`, `ContextMenu` with `opens`): once
 * that screen is back in it, the card settles (`Settling`), once for each return (cards-that-open design
 * D5). Not for a card that leaves its place as it is opened, nor for one of the review, which flies away.
 */
export function Landing({ card, colour, radius, style, children }: Props) {
  /** Which touch opened the screen that has yet to come back; 0: none. */
  const [touch, setTouch] = useState(0);
  /** 1 once that screen is back; 0 again as another one opens. */
  const [landed, setLanded] = useState(0);
  const onLanded = useCallback(() => setLanded(1), []);
  const onOver = useCallback(() => setTouch(0), []);
  const source = useMemo(
    (): Source => ({
      opens: () => {
        setLanded(0);
        setTouch((before) => before + 1);
      },
      sourceGone: () => {
        setLanded(0);
        setTouch(0);
      },
    }),
    [],
  );

  return (
    <LandingContext value={source}>
      <Settling count={landed} colour={colour} radius={radius} style={style}>
        {children}
      </Settling>
      {touch === 0 ? null : (
        <LandingWatch key={touch} card={card} onLanded={onLanded} onOver={onOver} />
      )}
    </LandingContext>
  );
}
