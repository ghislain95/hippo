// The four starters of a capture note (RG-158, capture-note design D22), pure: the beginning of a
// sentence that asks a search or a comparison, or that says what to look at and what to leave out.
// The share extension has the same (`targets/share/Core/NoteStarter.swift`), with the same cases in
// its tests.

/** What each one adds to the note. */
export const STARTERS = ['Cherche', 'Compare avec', 'Surtout', 'Sans'] as const;

export type Starter = (typeof STARTERS)[number];

/** « Cherche… »: what its button says. */
export const starterLabel = (starter: Starter): string => `${starter}…`;

/** The line breaks of Swift's `Character.isNewline`, which the share extension reads. */
const ENDS_A_LINE = /[\n\v\f\r\u0085\u2028\u2029]$/;

/** The note once the starter is added at its end, on a new line when it holds a text. */
export function starterAdded(note: string, starter: Starter): string {
  const before = note.trim() === '' ? '' : ENDS_A_LINE.test(note) ? note : `${note}\n`;
  return `${before}${starter} `;
}
