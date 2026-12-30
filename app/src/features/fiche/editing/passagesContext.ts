import { createContext, type ReactNode } from 'react';
import type { ViewInstance } from 'react-native';

import type { Live } from '@/features/fiche/live';
import type { SpokenAction } from '@/ui/menuAccessibility';
import type { WayMade } from '@/ui/motion/MakesWay';
import type { TextSize } from '@/ui/theme/theme';

import type { LiftableRow, PassageValues } from './passageRows';

/** How the fiche draws a passage: the layer draws it the same. */
export type PassageLook = {
  draw: (values: PassageValues) => ReactNode;
  /** The same of one added after it, without what is of this one alone. */
  drawAdded: (values: PassageValues) => ReactNode;
  /** As VoiceOver reads what is drawn, what is recalculated included. */
  read: (values: PassageValues) => string;
  /** The size of its text, for its field. */
  size: TextSize;
  /** What it is said of, over its field: the name of an alternative. */
  about: string | null;
  /** « Pour 2 personnes », when the quantities shown are not those written: over its fields. */
  writtenFor: string | null;
  /** The same of the words of Hippo that were there. */
  hippoFor: string | null;
};

/** A passage on the page, or what the user wrote beside one: what a touch on it lifts. */
export type PassageTarget = {
  row: LiftableRow;
  look: PassageLook;
  /** It is about to be written: the page has nothing of it. */
  isNew?: boolean;
};

/** What was last done to a passage here: what comes of it arrives, and what was there is not drawn again. */
export type PassageMove = { id: string; done: 'kept' | 'removed' | 'restored'; run: number };

/** What a line that was taken away leaves empty, in points, for the line `host` to fold: itself when it stays. */
export type FreedRoom = { of: string; host: string; space: number };

/** What a fiche does with its passages (RG-164); the same object as long as it is open. */
export type Passages = {
  /** The passage that the layer draws in place of the fiche (`useLift`). */
  hidden: Live<string | null>;
  moved: Live<PassageMove | null>;
  /** The lines that what was put back has just pushed, by their `id`: they go to their new place. */
  ways: Live<ReadonlyMap<string, WayMade>>;
  /** What was put back is laid out, and not shown yet. */
  laidOut: (id: string) => void;
  room: Live<FreedRoom | null>;
  /** The whole lines on the page, by their `id`, with their mark and what is under their text. */
  boxes: Map<string, ViewInstance>;
  /** Those on the page, by their `id`. */
  targets: Map<string, PassageTarget>;
  /** Where VoiceOver goes for one that is gone (`PassageRow.near`), by its `id`. */
  near: Map<string, string>;
  /** A touch on it, or on what says that it is the user's. */
  raise: (id: string) => void;
  /** What VoiceOver does with it, without lifting it first. */
  actionsOf: (row: PassageTarget['row']) => readonly SpokenAction[];
  /** « Remettre », of a removed one. */
  restore: (row: PassageTarget['row']) => void;
};

/** Null where nothing is touched: « Pas à pas », the fiche of another screen. */
export const PassagesContext = createContext<Passages | null>(null);

/**
 * Where VoiceOver goes for a passage, among the anchors, when that is not the view that is lifted: an
 * ingredient is one checkbox, and only its words are.
 */
export const spokenKeyOf = (id: string) => `spoken ${id}`;
