import { useRef, useState } from 'react';

/**
 * How long a write lasts before the sheet shows it. The usual one is over sooner: shown at once, each
 * filing would end on a sheet that turns grey.
 */
const SHOWN_AFTER_MS = 300;

export type Writing = ReturnType<typeof useWriting>;

/**
 * The one write « Ranger » makes at a time, of the item or of what it creates (filing-sheet design D2):
 * meanwhile nothing is chosen, which would be neither written nor said, and nothing else is written.
 */
export function useWriting() {
  const writing = useRef(false);
  const [inactive, setInactive] = useState(false);
  return {
    /** From the touch that writes; to be read when something is touched. */
    isWriting: () => writing.current,
    /** The same, once it lasts: what chooses and what writes is shown inactive. */
    inactive,
    /**
     * Runs a write, unless one runs already: the second of a double touch does nothing. `write` answers
     * whether the sheet leaves; it then never takes a touch again.
     */
    hold: async (write: () => Promise<boolean>): Promise<void> => {
      if (writing.current) {
        return;
      }
      writing.current = true;
      const showing = setTimeout(() => setInactive(true), SHOWN_AFTER_MS);
      let leaves = false;
      try {
        leaves = await write();
      } finally {
        clearTimeout(showing);
        if (!leaves) {
          writing.current = false;
          setInactive(false);
        }
      }
    },
  };
}
