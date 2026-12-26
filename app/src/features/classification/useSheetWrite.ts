import { useState } from 'react';

import { ANSWERED } from './changedIn';
import { tell } from './dialogs';
import { creationOutcome, type WriteOutcome } from './problems';
import { reportOutcome } from './useClassificationActions';
import { useIsShown } from './useCloseSheet';

type Sent<T> = {
  request: () => Promise<WriteOutcome<T>>;
  /** The members an edition sends; none for a creation. */
  members: readonly string[];
  /** Said when the name is refused: under the field, or by an alert once the sheet is closed. */
  takenMessage: string;
  /** What the sheet does then, closing without asking or going on; given null when it is gone. */
  leave: (written: T | null) => void;
};

/**
 * The write of a sheet that creates or edits a category or a type, and what the sheet does of its
 * answer (content-type-create design D7): once done it leaves, or files with what it created (« Ranger »,
 * filing-sheet design D5); otherwise it keeps what was typed.
 */
export function useSheetWrite(subject: 'category' | 'type', creating: boolean) {
  const isShown = useIsShown();
  const [sending, setSending] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);
  const [refusals, setRefusals] = useState(0);
  const [unanswered, setUnanswered] = useState(ANSWERED);

  const send = async <T>({ request, members, takenMessage, leave }: Sent<T>) => {
    // The same name refused twice is said twice, by VoiceOver too.
    setTaken(null);
    setSending(true);
    const answered = await request();
    setSending(false);
    const outcome = creating ? creationOutcome(answered) : answered;
    switch (outcome.kind) {
      case 'done':
        leave(outcome.data);
        break;
      case 'nameTaken':
        if (isShown()) {
          setTaken(takenMessage);
          setRefusals((count) => count + 1);
        } else {
          tell({ title: takenMessage });
        }
        break;
      case 'gone':
        reportOutcome(outcome, subject);
        leave(null);
        break;
      case 'noAnswer':
        setUnanswered((before) => new Set([...before, ...members]));
        reportOutcome(outcome, subject);
        break;
      default:
        reportOutcome(outcome, subject);
    }
  };

  return {
    /** This sheet waits for its answer: closing it then loses nothing. */
    sending,
    /** Why the name was refused; null once another one is typed. */
    taken,
    forgetTaken: () => setTaken(null),
    /** How many times the name was refused: the sheet goes back to its top each time. */
    refusals,
    /** The members sent without an answer, to send again. */
    unanswered,
    send,
  };
}
