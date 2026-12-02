// The few members of Node's built-in modules the tests of the offline copy use (design D1 of
// offline-cache): tsconfig.json has `types: ["jest"]` and the app has no @types/node dependency.
// Only src/features/offline/testing and the tests import these modules.

declare module 'node:sqlite' {
  type SqlInput = null | number | bigint | string | Uint8Array;

  export class StatementSync {
    all(...params: SqlInput[]): Record<string, unknown>[];
    get(...params: SqlInput[]): Record<string, unknown> | undefined;
    run(...params: SqlInput[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  }

  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module 'node:fs' {
  export function mkdtempSync(prefix: string): string;
  export function mkdirSync(path: string, options: { recursive: boolean }): void;
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string): Uint8Array;
  export function rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}

declare module 'node:os' {
  export function tmpdir(): string;
}

declare module 'node:path' {
  export function join(...parts: string[]): string;
}
