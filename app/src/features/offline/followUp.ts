/**
 * What follows a sync without belonging to it (the editions, the shopping list): one run at a time,
 * the one before cancelled first. A failure is silent: the run after the next sync makes up for it.
 */
export class FollowUp {
  private current: { controller: AbortController; done: Promise<void> } | null = null;

  start(task: (signal: AbortSignal) => Promise<void>): void {
    this.cancel();
    const controller = new AbortController();
    const { signal } = controller;
    // The cancelled one may still be writing.
    const before = this.current?.done ?? Promise.resolve();
    const run = {
      controller,
      done: before
        .then(() => (signal.aborted ? undefined : task(signal)))
        .catch(() => undefined)
        .finally(() => {
          if (this.current === run) {
            this.current = null;
          }
        }),
    };
    this.current = run;
  }

  /** What the run stored stays. */
  cancel(): void {
    this.current?.controller.abort();
  }

  /** Waits for the run under way; false when there is none. */
  async settle(): Promise<boolean> {
    if (this.current === null) {
      return false;
    }
    await this.current.done;
    return true;
  }
}
