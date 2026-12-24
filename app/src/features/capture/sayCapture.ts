import type { HeardEngine } from '@/features/offline/useCaptures';
import type { Toast } from '@/ui/Toast';

import { saidTexts } from './texts';

// No log in this module (app-capture design D12): it knows a capture by its id only.

/**
 * What an answer waits before it is said: on a fast network, it comes while the sheet that made the
 * capture is still leaving the screen.
 */
export const SHEET_CLOSING_MS = 400;

/** How long the answer of the server is waited for before saying where the capture is. */
const ANSWER_MS = 1_500;

/** What is known of the capture at the press: the sheet is closed when it is said. */
type Kept = { clientId: string; isPrivate: boolean };

/**
 * Says what became of the capture that has just been kept (capture-and-states design D5): what the
 * server answered of it; without an answer in time, that it is on the iPhone, or « Envoi en cours… »
 * while its request is under way, then only that it was refused or that it is still on the iPhone.
 * Then it hears nothing more: « À envoyer » tells what is sent later. Called as soon as the capture
 * is kept, by a sheet it outlives.
 */
export function sayCapture(
  { clientId, isPrivate }: Kept,
  engine: HeardEngine,
  show: (toast: Toast) => void,
): void {
  const say = (text: string) => show({ text, closesOnTouch: true });
  const sheetClosed = new Promise<void>((resolve) => setTimeout(resolve, SHEET_CLOSING_MS));
  let saidSending = false;
  let over = false;

  const stopNotices = engine.onCaptureNotice((notice) => {
    if (notice.kind === 'imageLost' || notice.clientId !== clientId) {
      return;
    }
    stop();
    // « Déjà dans Hippo » says a duplicate (`CaptureNotices`); an acceptance adds nothing to
    // « Envoi en cours… ».
    if (notice.kind === 'duplicate' || (notice.accepted && saidSending)) {
      return;
    }
    const text = !notice.accepted
      ? saidTexts.refused
      : isPrivate
        ? saidTexts.private
        : saidTexts.filed;
    void sheetClosed.then(() => say(text));
  });
  const stopChanges = engine.onApplied(() => {
    // The sending said under way ended without an answer, whose notice comes first: the capture
    // waits, and its next sending is one made later.
    if (saidSending && !engine.isSending(clientId)) {
      stop();
      say(saidTexts.kept);
    }
  });
  const waiting = setTimeout(() => void sayWhereItIs(), ANSWER_MS);

  function stop(): void {
    over = true;
    clearTimeout(waiting);
    stopNotices();
    stopChanges();
  }

  async function sayWhereItIs(): Promise<void> {
    const isThere = await engine.capturesToSend().then(
      (captures) => captures.some((capture) => capture.clientId === clientId),
      () => false,
    );
    // Answered while the queue was read: that was said.
    if (over) {
      return;
    }
    saidSending = isThere && engine.isSending(clientId);
    if (!saidSending) {
      stop();
    }
    // Taken back meanwhile, there is nothing to say of it.
    if (isThere) {
      say(saidSending ? saidTexts.sending : saidTexts.kept);
    }
  }
}
