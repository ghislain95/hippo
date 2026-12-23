import { useRef, useState } from 'react';

import { nextInstant } from '@/features/offline/useOpenedItem';

type Choice<T> = {
  /** What the item was when it was first changed here. */
  before: T;
  value: T;
  /** When the queue had it; null until then. */
  keptAt: number | null;
};

/** What the copy says of a field, and when that read began. */
type Read<T> = { value: T; readAt: number };

/**
 * A field of an item changed at once, with its write (secondary-categories design D8). It follows
 * the item; a choice is shown until a read made after the queue had it, which then says what the
 * item is: a write the server refused has left the queue. `settle` answers what is shown of a choice
 * the read knows. `choice` is the last one, null before any: the item may have left it since.
 */
export function useChoice<T>(
  read: Read<T> | null,
  settle: (choice: { before: T; value: T }, now: T) => T,
) {
  const [choice, setChoice] = useState<Choice<T> | null>(null);
  /** The last choice the queue kept, and how many were made. */
  const kept = useRef<Choice<T> | null>(null);
  const made = useRef(0);

  const isKnown =
    read !== null && choice !== null && choice.keptAt !== null && choice.keptAt < read.readAt;
  const value =
    read === null
      ? null
      : choice === null
        ? read.value
        : isKnown
          ? settle(choice, read.value)
          : choice.value;

  /** Shows a choice, then writes it; false when the iPhone could not keep it. */
  const choose = async (next: T, write: () => Promise<void>): Promise<boolean> => {
    if (value === null) {
      return false;
    }
    made.current += 1;
    const mine = made.current;
    const chosen = { before: choice?.before ?? value, value: next };
    setChoice({ ...chosen, keptAt: null });
    let done = true;
    try {
      await write();
      kept.current = { ...chosen, keptAt: nextInstant() };
    } catch {
      done = false;
    }
    // A choice made meanwhile started from what the screen showed: it stays.
    if (mine === made.current) {
      setChoice(kept.current);
    }
    return done;
  };

  return { value, choice, choose };
}
