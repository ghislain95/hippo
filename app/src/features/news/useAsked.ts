import { useState } from 'react';

/**
 * The state a switch or a tick shows: the one asked while its change waits, its own again when the
 * change is refused. `change` answers whether it was made.
 */
export function useAsked(
  on: boolean,
  change: (next: boolean) => Promise<boolean>,
): { shown: boolean; waiting: boolean; toggle: () => void } {
  const [asked, setAsked] = useState<boolean | null>(null);
  // Kept until the choices tell it too: going back to the former state between the two would flicker.
  if (asked !== null && asked === on) {
    setAsked(null);
  }
  const toggle = () => {
    if (asked !== null) {
      return;
    }
    setAsked(!on);
    void change(!on).then((made) => {
      if (!made) {
        setAsked(null);
      }
    });
  };
  return { shown: asked ?? on, waiting: asked !== null, toggle };
}
