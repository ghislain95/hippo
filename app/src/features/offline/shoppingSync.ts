import type { ApiClient } from '@/api/client';
import { boundedRequest } from '@/features/offline/boundedRequest';
import { RETRIED_LATER, WRITE_TIMEOUT_MS } from '@/features/offline/replayRules';
import {
  isShoppingList,
  storeShoppingList,
  type ShoppingChange,
  type ShoppingList,
} from '@/features/offline/shopping';
import type { Stores } from '@/features/offline/sync';

// No log in this module (shopping-list design D3, ADR-0027).

/** The most changes one request takes. */
const MAX_CHANGES = 100;

type Answer =
  | { kind: 'accepted'; list: ShoppingList }
  | { kind: 'refused' }
  /** 404 (a server not updated yet), 408, 429, 5xx, an unreadable body: kept, the replay goes on. */
  | { kind: 'later' }
  /** 401, no answer, the bound reached: the replay stops, everything kept. */
  | { kind: 'stop' };

export type ShoppingSyncDeps = {
  /** The client of the reading, and the one of the changes. */
  client: ApiClient;
  writeClient: ApiClient;
  /** The bound of the reading. */
  timeoutMs: number;
  /** A strictly increasing instant, shared with the syncs. */
  tick: () => number;
  /** The list shown changed. */
  changed: () => void;
};

/** Sends the changes of the shopping list and reads it, each answer being the whole list. */
export class ShoppingSync {
  private readonly deps: ShoppingSyncDeps;
  /** When the server last accepted changes: a list asked before may not hold them. */
  private acceptedAt = 0;

  constructor(deps: ShoppingSyncDeps) {
    this.deps = deps;
  }

  /**
   * Sends every change in order, 100 at a time, one by one once a set is refused; `onRefused` is
   * called for each one dropped. False when the replay must stop.
   */
  async send({ db, shopping }: Stores, onRefused: () => void): Promise<boolean> {
    let oneByOne = 0;
    for (;;) {
      const set = (await shopping.pending()).slice(0, oneByOne > 0 ? 1 : MAX_CHANGES);
      if (set.length === 0) {
        return true;
      }
      const answer = await this.post(set.map(({ change }) => change));
      if (answer.kind === 'later' || answer.kind === 'stop') {
        return answer.kind === 'later';
      }
      if (answer.kind === 'refused' && set.length > 1) {
        oneByOne = set.length;
        continue;
      }
      if (answer.kind === 'accepted') {
        // The list first: cut in between, the changes are sent again, and applied once (RG-102).
        await db.write((tx) => {
          this.acceptedAt = this.deps.tick();
          return storeShoppingList(tx, answer.list);
        });
      } else {
        onRefused();
      }
      await shopping.drop(set);
      oneByOne -= 1;
      this.deps.changed();
    }
  }

  /** Reads the list after a sync. Rejects without answer: the list held stays, as after any failure. */
  async read({ db }: Stores, signal: AbortSignal): Promise<void> {
    const askedAt = this.deps.tick();
    const { data } = await boundedRequest(
      this.deps.timeoutMs,
      (bounded) => this.deps.client.GET('/api/shopping-list', { signal: bounded }),
      signal,
    );
    if (
      isShoppingList(data) &&
      // Inside the write: changes may be accepted while it waits for its turn.
      (await db.write(async (tx) => askedAt > this.acceptedAt && storeShoppingList(tx, data)))
    ) {
      this.deps.changed();
    }
  }

  private async post(changes: ShoppingChange[]): Promise<Answer> {
    try {
      const { data, response } = await boundedRequest(WRITE_TIMEOUT_MS, (signal) =>
        this.deps.writeClient.POST('/api/shopping-list/changes', { body: { changes }, signal }),
      );
      const { status } = response;
      if (isShoppingList(data)) {
        return { kind: 'accepted', list: data };
      }
      if (status === 401) {
        return { kind: 'stop' };
      }
      const refused = status >= 400 && status < 500 && status !== 404 && !RETRIED_LATER.has(status);
      return { kind: refused ? 'refused' : 'later' };
    } catch (error) {
      // A body that is not JSON is the server's fault; anything else is the network's.
      return { kind: error instanceof SyntaxError ? 'later' : 'stop' };
    }
  }
}
