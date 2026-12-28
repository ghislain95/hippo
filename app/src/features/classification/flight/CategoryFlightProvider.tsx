import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { movements } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useScreenReader } from '@/ui/useScreenReader';

import { CategoryFlight } from './CategoryFlight';
import { FLIGHT_WAITS_MS, FlightContext, type Flights, type LeavingHeader } from './flight';
import type { Frame } from './windowFrame';

type Flight = LeavingHeader & { to: Frame | null; onOver: () => void };

/**
 * Draws the header that goes from the card of a category just created to where it lives, over every screen
 * and sheet (category-card design D11). It holds nothing: whatever the screens do, it is gone by the clock,
 * and nothing is mounted without it. Never with reduced motion, nor with VoiceOver, whose focus the overlay
 * of iOS takes as it comes.
 */
export function CategoryFlightProvider({ children }: { children: ReactNode }) {
  const [flight, setFlight] = useState<Flight | null>(null);
  const reducedMotion = useReducedMotion();
  const spoken = useScreenReader();
  const flies = !reducedMotion && !spoken;
  const canFly = useRef(flies);
  useEffect(() => {
    canFly.current = flies;
  }, [flies]);

  const flights = useMemo<Flights>(
    () => ({
      leave: (header, onOver) => {
        if (canFly.current) {
          setFlight({ ...header, to: null, onOver });
        }
        return canFly.current;
      },
      aim: (id, to) => setFlight((now) => (now?.id === id ? { ...now, to } : now)),
      drop: () => setFlight(null),
    }),
    [],
  );

  useEffect(() => {
    if (flight === null) {
      return;
    }
    const lasts = flight.to === null ? FLIGHT_WAITS_MS : movements.land.duration;
    const timer = setTimeout(() => setFlight(null), lasts);
    return () => clearTimeout(timer);
  }, [flight]);

  // Whatever ends it: the clock, its screen that is left, or another one.
  const onOver = flight?.onOver;
  useEffect(() => onOver, [onOver]);

  return (
    <FlightContext.Provider value={flights}>
      {children}
      {flight === null ? null : <CategoryFlight {...flight} />}
    </FlightContext.Provider>
  );
}
