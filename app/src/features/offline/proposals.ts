// The proposals of less room in the copy (dismiss-learns design D7, D8, RG-141): the table
// `less_proposals`, the proposals as the last list of the editions answered them, in its order. Not
// synced by `/api/sync`: replaced by each refresh of the editions, a proposal answered leaving at
// once. No log in this module: a topic's name never leaves it.
import type { components } from '@/api/schema.gen';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { isRecord, isText } from '@/features/offline/editions';

export type LessProposal = components['schemas']['LessProposal'];

/** The proposals the copy holds, in the order of the list: the most dismissed first. */
export async function heldProposals(db: CacheExecutor): Promise<LessProposal[]> {
  return db.all<LessProposal>(
    'SELECT topic_id, name, dismissed FROM less_proposals ORDER BY position',
  );
}

/**
 * Replaces the proposals held by those of a list, inside the write of that list; true when it
 * changed what the copy held.
 */
export async function replaceProposals(
  tx: CacheExecutor,
  proposals: readonly LessProposal[],
): Promise<boolean> {
  const held = await heldProposals(tx);
  if (JSON.stringify(held) === JSON.stringify(proposals.map(rowOf))) {
    return false;
  }
  await tx.run('DELETE FROM less_proposals');
  for (const [position, { topic_id, name, dismissed }] of proposals.entries()) {
    await tx.run(
      'INSERT INTO less_proposals (topic_id, name, dismissed, position) VALUES (?, ?, ?, ?)',
      [topic_id, name, dismissed, position],
    );
  }
  return true;
}

/** Drops the proposal of a topic the server answered (« Moins », « Non merci »); true if held. */
export async function dropProposal(db: CacheDb, topicId: number): Promise<boolean> {
  return db.write(async (tx) => {
    const held = await tx.first('SELECT 1 FROM less_proposals WHERE topic_id = ?', [topicId]);
    if (held === null) {
      return false;
    }
    await tx.run('DELETE FROM less_proposals WHERE topic_id = ?', [topicId]);
    return true;
  });
}

/**
 * The proposals of a list: none from a server older than them (`less_proposals` absent); null when
 * they are out of the contract, which keeps those held.
 */
export function proposalsOf(list: Record<string, unknown>): LessProposal[] | null {
  const body = list.less_proposals;
  if (body === undefined) {
    return [];
  }
  return Array.isArray(body) && body.every(isProposal) ? body.map(rowOf) : null;
}

/** Only the members the copy keeps, in the order it reads them. */
const rowOf = ({ topic_id, name, dismissed }: LessProposal): LessProposal => ({
  topic_id,
  name,
  dismissed,
});

function isProposal(body: unknown): body is LessProposal {
  return (
    isRecord(body) &&
    Number.isSafeInteger(body.topic_id) &&
    isText(body.name) &&
    Number.isSafeInteger(body.dismissed)
  );
}
