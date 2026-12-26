import type { ApiClient } from '@/api/client';
import type { ImageUpload, UploadAnswer } from '@/api/upload';
import {
  IMAGE_TYPES,
  imageFileName,
  type CaptureNotice,
  type TextCaptureBody,
} from '@/features/offline/captures';
import type { CaptureFiles } from '@/features/offline/queue/captureFiles';
import type { CaptureQueue, QueuedCapture } from '@/features/offline/queue/CaptureQueue';
import { IMAGE_TIMEOUT_MS, RETRIED_LATER, WRITE_TIMEOUT_MS } from '@/features/offline/replayRules';

// No log in this module (app-capture design D12, ADR-0027): an answer keeps its status, its item
// id and, refused, the server's own detail; never a body, a URL, a text, an id nor the token.

type Answer =
  | { kind: 'accepted'; status: number; itemId: string | null; createdMs: number | null }
  | { kind: 'refused'; status: number; detail: string | null }
  /**
   * 401, 408, 429, any status outside 2xx and 4xx, no answer, the bound reached: the replay
   * stops, everything kept.
   */
  | { kind: 'stop' };

export type CaptureReplayDeps = {
  client: ApiClient;
  uploadImage: ImageUpload;
  captureFiles: CaptureFiles;
  /** A strictly increasing instant, shared with the start of the syncs. */
  tick: () => number;
  /** The captures to send, or their states, changed. */
  changed: () => void;
  notify: (notice: CaptureNotice) => void;
};

/**
 * The part of a replay that sends the captures (app-capture design D3), in the order they were
 * made, one at a time. Run by `Replayer` after the item writes, never twice at once.
 */
export class CaptureReplay {
  private readonly deps: CaptureReplayDeps;
  /** The capture whose request is under way, in memory only: nothing to repair after a kill. */
  private sendingId: string | null = null;

  constructor(deps: CaptureReplayDeps) {
    this.deps = deps;
  }

  isSending(clientId: string): boolean {
    return this.sendingId === clientId;
  }

  /**
   * Sends every capture neither accepted nor refused, until one must wait; `onAnswer` is called at
   * each answer of the server that settles one. True when it stopped before one because `isAsked`:
   * something else goes first.
   */
  async run(
    captures: CaptureQueue,
    onAnswer: () => void,
    isAsked: () => boolean,
  ): Promise<boolean> {
    let imageLost = false;
    let lastSeq = 0;
    try {
      for (;;) {
        const capture = await captures.next(lastSeq);
        if (capture === null) {
          return false;
        }
        if (isAsked()) {
          return true;
        }
        lastSeq = capture.seq;
        if (capture.kind === 'image' && !this.deps.captureFiles.exists(fileOf(capture))) {
          // Deleted by iOS, unless the user has just removed the capture: then nothing is said.
          if (await captures.drop(capture.seq)) {
            imageLost = true;
            this.deps.changed();
          }
        } else if (!(await this.send(captures, capture, onAnswer))) {
          return false;
        }
      }
    } finally {
      if (imageLost) {
        this.deps.notify({ kind: 'imageLost' });
      }
    }
  }

  /** Sends one capture and records what became of it; false when the replay must stop. */
  private async send(
    captures: CaptureQueue,
    capture: QueuedCapture,
    onAnswer: () => void,
  ): Promise<boolean> {
    // Before the first await: a removal asked from now on is refused, one asked before is seen by
    // `begin` (design D9).
    this.sendingId = capture.clientId;
    try {
      const started = await captures.begin(capture.seq);
      if (started === null) {
        return true;
      }
      this.deps.changed();
      const answer = await this.request(capture);
      switch (answer.kind) {
        case 'accepted':
          await captures.accept(capture.seq, this.deps.tick(), answer.itemId);
          onAnswer();
          if (capture.kind === 'image') {
            this.deps.captureFiles.delete(fileOf(capture));
          }
          if (capture.kind === 'link' && isDuplicate(capture, answer, started.first)) {
            this.deps.notify({
              kind: 'duplicate',
              clientId: capture.clientId,
              itemId: answer.itemId,
              withNote: capture.body.user_note !== undefined,
              isPrivate: capture.body.is_private,
            });
          } else {
            this.deps.notify({ kind: 'settled', clientId: capture.clientId, accepted: true });
          }
          return true;
        case 'refused':
          await captures.refuse(capture.seq, answer.status, answer.detail);
          onAnswer();
          this.deps.notify({ kind: 'settled', clientId: capture.clientId, accepted: false });
          return true;
        case 'stop':
          return false;
      }
    } finally {
      this.sendingId = null;
      this.deps.changed();
    }
  }

  /** One request, bounded by its own timer. */
  private async request(capture: QueuedCapture): Promise<Answer> {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      () => controller.abort(),
      capture.kind === 'image' ? IMAGE_TIMEOUT_MS : WRITE_TIMEOUT_MS,
    );
    try {
      return answerOf(
        capture.kind === 'image'
          ? await this.deps.uploadImage({
              uri: this.deps.captureFiles.uriOf(fileOf(capture)),
              type: IMAGE_TYPES[capture.format],
              fields: capture.body,
              signal,
            })
          : await this.post(capture.body, signal),
      );
    } catch {
      // No network, the bound reached, or an answer cut before its end: kept for later.
      return { kind: 'stop' };
    } finally {
      clearTimeout(timer);
    }
  }

  private async post(body: TextCaptureBody, signal: AbortSignal): Promise<UploadAnswer> {
    const { data, error, response } = await this.deps.client.POST('/api/items', {
      body,
      signal,
      // Read as a text: an accepted answer that is not JSON is accepted all the same (D3).
      parseAs: 'text',
    });
    return { status: response.status, body: response.ok ? parsed(data) : error };
  }
}

const fileOf = (capture: Extract<QueuedCapture, { kind: 'image' }>) =>
  imageFileName(capture.clientId, capture.format);

/**
 * Whether a link answered `200` was already in Hippo before its capture (design D5), rather than
 * created by a sending whose answer was lost: no sending had left before, or the item is not newer
 * than what the copy knew at the capture. Both dates are the server's.
 */
function isDuplicate(
  { knownMs }: QueuedCapture,
  { status, createdMs }: Extract<Answer, { kind: 'accepted' }>,
  first: boolean,
): boolean {
  return (
    status === 200 && (first || (knownMs !== null && createdMs !== null && createdMs <= knownMs))
  );
}

function answerOf({ status, body }: UploadAnswer): Answer {
  if (status >= 200 && status < 300) {
    const createdMs = Date.parse(textOf(body, 'created_at') ?? '');
    return {
      kind: 'accepted',
      status,
      itemId: textOf(body, 'id'),
      createdMs: Number.isNaN(createdMs) ? null : createdMs,
    };
  }
  if (status >= 400 && status < 500 && !RETRIED_LATER.has(status)) {
    return { kind: 'refused', status, detail: textOf(body, 'detail') };
  }
  return { kind: 'stop' };
}

/** The member `name` of a JSON object when it is a text that is not blank, else null. */
function textOf(body: unknown, name: 'id' | 'created_at' | 'detail'): string | null {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const value = (body as Record<string, unknown>)[name];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function parsed(text: unknown): unknown {
  try {
    return typeof text === 'string' ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}
