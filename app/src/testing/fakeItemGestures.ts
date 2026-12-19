// A fake server of /api/item-gestures for the app's own client (reading-gestures design D5): it
// holds the swipe setting of « À lire » and changes it whole, as the contract says. A scripted
// answer (`answer`, `hold`) is taken first. The sync reads the setting from the sync server
// (`h.server.itemGestures`), not from here. Imported by tests only.
import type { components } from '@/api/schema.gen';

import { FakeWrites, writeAnswers, type SeenWrite, type WriteAnswer } from './fakeWrites';

export class FakeItemGestures extends FakeWrites {
  /** The swipe setting of « À lire », changed whole by `PUT /api/item-gestures`. */
  gestures: components['schemas']['ItemGestures'] = { right: 'read', left: 'pin' };

  constructor() {
    super();
    this.fallback = (seen) => this.serve(seen);
  }

  /** The requests that change the setting, in order. */
  sent(): [method: string, path: string, body: unknown][] {
    return this.requests
      .filter(({ method }) => method !== 'GET')
      .map(({ method, path, body }) => [method, path, body]);
  }

  private serve({ method, body }: SeenWrite): WriteAnswer {
    if (method === 'PUT') {
      this.gestures = body as components['schemas']['ItemGestures'];
    }
    return method === 'PUT' || method === 'GET'
      ? writeAnswers.ok(this.gestures)
      : writeAnswers.problem(405);
  }
}
