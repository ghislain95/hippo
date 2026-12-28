import { useIsFocused } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef } from 'react';

import type { Frame } from './windowFrame';

/**
 * How long a header waits for its place (ms): the time of a keyboard that leaves, or of a scroll, and a
 * little more.
 */
export const FLIGHT_WAITS_MS = 600;

/** The header of the card of a category just created, as it was on the screen. */
export type LeavingHeader = { id: number; colour: string; icon: string; from: Frame };

/** What draws the header over every screen (category-card design D11). Each does nothing without one. */
export type Flights = {
  /**
   * It is where it was in the card, and waits for its place; it goes by itself if none is told. Whether it
   * does: false where nothing flies. `onOver` is called once nothing is left of it, whatever ended it.
   */
  leave: (header: LeavingHeader, onOver: () => void) => boolean;
  /** Where the category lives: it goes there. */
  aim: (id: number, to: Frame) => void;
  /** Its place is no longer seen: nothing is left of it. */
  drop: () => void;
};

export const FlightContext = createContext<Flights | null>(null);

export function useFlight(): Flights {
  const flights = useContext(FlightContext);
  if (flights === null) {
    throw new Error('A header flies inside the CategoryFlightProvider of the root layout');
  }
  return flights;
}

/**
 * For the screen where the category lives: tells its place, once the card over it has gone. When the screen
 * is left, nothing of the header stays over the next one.
 */
export function useFlightPlace(): Flights['aim'] {
  const { aim, drop } = useFlight();
  const isFocused = useIsFocused();
  const focused = useRef(isFocused);
  const waits = useRef<(() => void) | null>(null);
  useEffect(() => {
    focused.current = isFocused;
    if (!isFocused) {
      return;
    }
    waits.current?.();
    waits.current = null;
    return drop;
  }, [drop, isFocused]);
  return useCallback(
    (id, to) => {
      const go = () => aim(id, to);
      if (focused.current) {
        go();
      } else {
        waits.current = go;
      }
    },
    [aim],
  );
}
