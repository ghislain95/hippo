import type { components } from '@/api/schema.gen';

type ReadStatus = components['schemas']['ReadStatus'];

// The TypeScript replica of editing.NextReading (backend/internal/editing/progress.go), checked
// by reading.test.ts, which recopies TestNextReading (progress_test.go) under the same names
// (item-fiche design D4). A change of one side changes the other.

/** The reading position from which a fiche is read (RG-75: 95 % of the scroll). */
export const READ_THRESHOLD = 0.95;

/** The reading of an item: its status, its position, and the dates the server keeps for them. */
export type ReadingState = {
  status: ReadStatus;
  progress: number;
  /** When it was first read; null unless read. */
  readAt: string | null;
  /** When the status or the position last changed. */
  progressAt: string | null;
};

/** A reading write, as `PUT /api/items/{item_id}/progress` takes it. */
export type ReadingWrite = { position?: number; status?: 'read' | 'to_read' };

/**
 * The reading after `write` is applied to `current` at `nowMs` (RG-75): forced to_read resets
 * everything; forced read reads now unless already read, with the position sent, else the
 * current one; a position alone is stored, moves to_read to in_progress and reads from the
 * threshold; a read item stays read. The date of the last write changes only with the status or
 * the position.
 */
export function nextReading(
  current: ReadingState,
  write: ReadingWrite,
  nowMs: number,
): ReadingState {
  if (write.status === 'to_read') {
    return { status: 'to_read', progress: 0, readAt: null, progressAt: null };
  }
  const now = new Date(nowMs).toISOString();
  const next: ReadingState = { ...current };
  if (write.position !== undefined) {
    next.progress = write.position;
  }
  if (current.status === 'read') {
    // Read stays read, with the date of its first reading.
  } else if (write.status === 'read' || next.progress >= READ_THRESHOLD) {
    next.status = 'read';
    next.readAt = now;
  } else {
    next.status = 'in_progress';
  }
  if (next.status !== current.status || next.progress !== current.progress) {
    next.progressAt = now;
  }
  return next;
}
