import { useEffect, useRef, type RefObject } from 'react';
import type { TextInputInstance } from 'react-native';

import { starterAdded, type Starter } from './starters';

/**
 * A starter pressed under the field of a note (RG-158): its words at the end of the note, then the
 * cursor after them. `field` is the ref of that field.
 */
export function useStarter(
  note: string,
  onChange: (note: string) => void,
): { field: RefObject<TextInputInstance | null>; begin: (starter: Starter) => void } {
  const field = useRef<TextInputInstance>(null);
  /** The note a starter has just made, until it is drawn: its cursor is placed then. */
  const begun = useRef<string | null>(null);
  useEffect(() => {
    if (begun.current === note) {
      field.current?.focus();
      // Last: iOS keeps the cursor where it was, which may be in the middle of the note.
      field.current?.setSelection(note.length, note.length);
    }
    begun.current = null;
  }, [note]);

  const begin = (starter: Starter) => {
    const next = starterAdded(note, starter);
    begun.current = next;
    onChange(next);
  };
  return { field, begin };
}
