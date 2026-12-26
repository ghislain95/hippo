import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { useCopyGate } from '@/features/offline/useCopyGate';
import { OFFLINE_QUERY_KEY } from '@/features/offline/useSyncState';
import { StatusBarOver } from '@/ui/statusBar';
import { useTheme } from '@/ui/theme/useTheme';

import { isLaunchScreenHeld, onAppShown, showApp } from './launchScreen';

/**
 * Shows the app as soon as its first screen, whichever it is, says something true (capture-and-states
 * design D1): the copy has answered all that this screen reads, or cannot, or holds nothing yet. Never
 * the network, whose readings are not under that key. Mounted once, after the screens: their readings
 * have started when it looks. Draws nothing, but the status bar over the launch screen.
 */
export function LaunchEnd() {
  const held = useSyncExternalStore(onAppShown, isLaunchScreenHeld);
  const { scheme } = useTheme();
  const gate = useCopyGate(false);
  const readings = useIsFetching({
    queryKey: OFFLINE_QUERY_KEY,
    predicate: ({ state }) => state.data === undefined,
  });
  const ready = gate !== 'blank' && (gate !== 'content' || readings === 0);

  useEffect(() => {
    if (!ready) {
      return;
    }
    // A block may start its own reading once the first has answered: this frame is then cancelled.
    const frame = requestAnimationFrame(showApp);
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  // The one of the page: ivory for the night sky of Aujourd'hui, it would be lost on the launch screen.
  // Mounted after the one of that sky, it wins until it leaves.
  return held ? <StatusBarOver ground={scheme} /> : null;
}
