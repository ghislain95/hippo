// Test helper: captures what the code under test prints, so that a test can prove it logs
// nothing sensitive. Kept outside src/features/offline so that `git grep console` there stays
// empty (design D10 of offline-cache). jest.restoreAllMocks() puts the console back.

const METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

/** Captures every console call from now on; returns the printed lines so far, on demand. */
export function captureConsole(): () => string {
  const calls: unknown[][] = [];
  for (const method of METHODS) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      calls.push(args);
    });
  }
  return () => calls.map((args) => args.map(String).join(' ')).join('\n');
}
