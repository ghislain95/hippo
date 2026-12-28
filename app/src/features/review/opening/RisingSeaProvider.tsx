import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { RisingSea, type SeaPhase } from '@/ui/art/RisingSea';
import type { SeaLook } from '@/ui/art/water';
import { StatusBarHeld } from '@/ui/statusBar';
import { useTheme } from '@/ui/theme/useTheme';

import { OpenContext, OpeningContext, type Go, type Opening } from './openingSea';
import { ReadAhead } from './ReadAhead';
import { COVERS_MS, FALLS_MS, risesFor } from './seaClock';

type Size = { width: number; height: number };

type Rising = {
  /** The colours and the window of the touch, kept to its end. */
  look: SeaLook;
  window: Size;
  go: Go;
  phase: SeaPhase;
  /** The review was opened, and iOS has not told that it shows it. */
  awaits: boolean;
};

/**
 * The sea that opens the review, over every screen, the native bars and a message (rising-sea design D1,
 * D3): it rises, covers the window while the review opens under it, then falls. By the clock alone:
 * whatever the server, iOS or the review do, it goes. A phase draws the sea again, never what is under it.
 */
export function RisingSeaProvider({ children }: { children: ReactNode }) {
  const [sea, setSea] = useState<Rising | null>(null);
  /** Its phase, known before it is drawn: a second touch, or the review, may ask sooner. */
  const at = useRef<SeaPhase | null>(null);
  /** What waits under it for its fall. */
  const waiting = useRef(new Set<() => void>());

  const open = useCallback((look: SeaLook, go: Go, plainly: boolean) => {
    if (at.current === 'rises' || at.current === 'covers') {
      return;
    }
    if (plainly || at.current === 'falls') {
      go(() => undefined);
      return;
    }
    at.current = 'rises';
    const { width, height } = Dimensions.get('window');
    setSea({ look, go, window: { width, height }, phase: 'rises', awaits: false });
  }, []);

  const enter = useCallback((phase: SeaPhase | null, awaits?: boolean) => {
    if (phase === 'falls') {
      // Each is told once: the sea may be told to fall again.
      const told = [...waiting.current];
      waiting.current.clear();
      told.forEach((surface) => surface());
    }
    at.current = phase;
    setSea((now) =>
      now === null || phase === null ? null : { ...now, phase, awaits: awaits ?? now.awaits },
    );
  }, []);

  const opening = useMemo<Opening>(
    () => ({
      covers: () => at.current === 'covers',
      shown: (answered) => {
        if (at.current === 'covers' || at.current === 'falls') {
          enter(answered ? 'falls' : at.current, false);
        }
      },
      onFall: (surface) => {
        waiting.current.add(surface);
        return () => void waiting.current.delete(surface);
      },
    }),
    [enter],
  );

  const phase = sea?.phase ?? null;
  // Each phase has its time, which starts once it is drawn, as its movement does.
  const start = useEffectEvent((now: SeaPhase) => {
    switch (now) {
      case 'rises':
        return setTimeout(() => enter('covers', true), sea === null ? 0 : risesFor(sea.window));
      case 'covers':
        sea?.go(() => enter('falls', false));
        return setTimeout(() => enter('falls'), COVERS_MS);
      case 'falls':
        return setTimeout(() => enter(null), FALLS_MS);
    }
  });
  useEffect(() => {
    if (phase === null) {
      return;
    }
    const timer = start(phase);
    return () => clearTimeout(timer);
  }, [phase]);

  return (
    <OpenContext.Provider value={open}>
      <OpeningContext.Provider value={opening}>
        <View style={styles.fill}>
          {children}
          {sea === null ? null : <Over {...sea} />}
        </View>
      </OpeningContext.Provider>
    </OpenContext.Provider>
  );
}

/** The sea over the app, and what goes with it. */
function Over({ look, window, phase, awaits }: Rising) {
  const { colors } = useTheme();
  const falls = phase === 'falls';
  return (
    <>
      <View
        testID="rising-sea-over"
        // It takes every touch until it falls on a screen that iOS shows: before, a finger would reach the
        // one that was left, unseen under the page. React Native would flatten it, and let them through.
        collapsable={false}
        pointerEvents={falls && !awaits ? 'none' : 'auto'}
        style={StyleSheet.absoluteFill}
      >
        {awaits ? (
          // iOS may show the review after the sea started to fall: never Aujourd'hui again meanwhile.
          <View
            {...DECORATION}
            testID="rising-sea-page"
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
          />
        ) : null}
        <RisingSea look={look} phase={phase} window={window} />
      </View>
      {falls ? null : (
        <>
          <StatusBarHeld />
          <ReadAhead />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
