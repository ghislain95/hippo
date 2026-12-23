import type { components } from '@/api/schema.gen';
import { isInstagramPost } from '@/features/offline/normalizeUrl';

import {
  actionTexts,
  isShown,
  screenMissingTexts,
  screenNotRead,
  sourcesLine,
  sourceTexts,
  transcriptTexts,
  voiceMissingTexts,
  voiceNotHeard,
} from './texts';

type Item = components['schemas']['Item'];
export type ReelSources = components['schemas']['ReelSources'];

/**
 * The outcomes after which the next analysis listens again, or looks again (reel-voice design D15,
 * reel-images design D13): the same three for the voice and the screen.
 */
const TRIED_AGAIN: ReadonlySet<string> = new Set(['unreadable', 'unavailable', 'budget']);

/** The members of the screen, absent from an item a server stored before them (reel-images D12). */
type ScreenMembers = 'screen' | 'screen_in_fiche' | 'screen_text' | 'screen_shown';

/** Sources as the copy may hold them: an item synced before the screens lacks their members. */
type StoredReelSources = Omit<ReelSources, ScreenMembers> &
  Partial<Pick<ReelSources, ScreenMembers>>;

/**
 * The sources of an item, its screen members read as null where they are absent (an item synced
 * before the screens, reel-images design D13), without migrating the copy. Null for an item never
 * listened to nor looked at, or one an older server answered without the member.
 */
export function reelSourcesOf(item: {
  reel_sources?: StoredReelSources | null;
}): ReelSources | null {
  const sources = item.reel_sources ?? null;
  return sources === null
    ? null
    : {
        ...sources,
        screen: sources.screen ?? null,
        screen_in_fiche: sources.screen_in_fiche ?? false,
        screen_text: sources.screen_text ?? null,
        screen_shown: sources.screen_shown ?? null,
      };
}

/**
 * What of a reel the fiche was written from, in words (RG-106, RG-107); a voice or a screen read
 * after the fiche is not named. Said twice, by the origin of the fiche and by its sources.
 */
export function readPartsOf(sources: ReelSources): string[] {
  const { caption, voice, in_fiche, screen, screen_in_fiche } = sources;
  return [
    ...(caption ? [sourceTexts.caption] : []),
    ...(voice === 'read' && in_fiche ? [sourceTexts.voice] : []),
    ...(screen === 'read' && screen_in_fiche ? [sourceTexts.screen] : []),
    ...(screen === 'cover' && screen_in_fiche ? [sourceTexts.cover] : []),
  ];
}

/**
 * « Sources : légende, voix, écran », what the fiche was written from, then why the voice or the
 * screen is missing, each after « · »; the reasons alone, capitalised, when nothing was read (RG-106,
 * RG-107, reel-images design D13). A voice or a screen read after the fiche is not named, and a null
 * one is never listened to or looked at: nothing is said of either. Null for a fiche written from
 * nothing that is named.
 */
export function sourcesText(sources: ReelSources): string | null {
  const { voice, screen } = sources;
  const read = readPartsOf(sources);
  const missing = [
    ...(voice === null || voice === 'read' ? [] : [missingVoice(voice)]),
    ...(screen === null || screen === 'read' || screen === 'cover' ? [] : [missingScreen(screen)]),
  ];
  if (read.length > 0) {
    return [sourcesLine(read.join(', ')), ...missing].join(' · ');
  }
  const reasons = missing.join(' · ');
  return reasons === '' ? null : reasons.charAt(0).toUpperCase() + reasons.slice(1);
}

/** Why there is no voice; an outcome of a newer server is still said, without its reason. */
function missingVoice(voice: Exclude<ReelSources['voice'], 'read' | null>): string {
  return Object.hasOwn(voiceMissingTexts, voice) ? voiceMissingTexts[voice] : voiceNotHeard();
}

/** Why there is no screen; an outcome of a newer server is still said, without its reason. */
function missingScreen(screen: Exclude<ReelSources['screen'], 'read' | 'cover' | null>): string {
  return Object.hasOwn(screenMissingTexts, screen) ? screenMissingTexts[screen] : screenNotRead();
}

/**
 * The text under « Analyse en cours… » while an analysis asked now waits: a public reel or post of
 * Instagram whose voice is listened to, or whose screen is read, first (RG-106, RG-107). A voice is
 * still to be done without sources or when it may be tried again; a screen, without sources, never
 * looked at, or when it may be tried again. A null voice stays null: the server has no transcription
 * key. For the waiting line only: the server decides what it listens to and looks at.
 */
export function waitingHint(
  item: Pick<Item, 'url' | 'is_private'> & Partial<Pick<Item, 'reel_sources'>>,
): string | null {
  const { url, is_private } = item;
  if (is_private || url === null || !isInstagramPost(url)) {
    return null;
  }
  const sources = reelSourcesOf(item);
  const voice = sources === null || (sources.voice !== null && TRIED_AGAIN.has(sources.voice));
  const screen = sources === null || sources.screen === null || TRIED_AGAIN.has(sources.screen);
  if (voice && screen) {
    return actionTexts.listeningAndLooking;
  }
  return voice ? actionTexts.listening : screen ? actionTexts.looking : null;
}

/** A part of the sheet: its title, none for a transcript alone, and its whole text. */
export type MachinePart = { title: string | null; text: string };

/** What the fiche and the sheet offer of what a machine heard and read of a reel. */
export type MachineTexts = {
  /** The label of the button of the fiche. */
  open: string;
  title: string;
  warning: string;
  parts: MachinePart[];
};

/**
 * The transcript, the text written on screen and what its pictures show (RG-106, RG-107, reel-images
 * design D13): « Lire la transcription » and its sheet of today with a transcript alone; otherwise
 * « Voix », « Lu à l'écran » and « Montré », each only with its text. Null without any text: no
 * button, and never an empty sheet.
 */
export function machineTextsOf(sources: ReelSources | null): MachineTexts | null {
  const transcript = isShown(sources?.transcript) ? sources.transcript : null;
  const written = isShown(sources?.screen_text) ? sources.screen_text : null;
  const shown = isShown(sources?.screen_shown) ? sources.screen_shown : null;
  if (written === null && shown === null) {
    return transcript === null
      ? null
      : {
          open: transcriptTexts.open,
          title: transcriptTexts.title,
          warning: transcriptTexts.warning,
          parts: [{ title: null, text: transcript }],
        };
  }
  const parts: MachinePart[] = [
    ...(transcript === null ? [] : [{ title: transcriptTexts.voice, text: transcript }]),
    ...(written === null ? [] : [{ title: transcriptTexts.written, text: written }]),
    ...(shown === null ? [] : [{ title: transcriptTexts.shown, text: shown }]),
  ];
  return transcript === null
    ? {
        open: transcriptTexts.openScreen,
        title: transcriptTexts.titleScreen,
        warning: transcriptTexts.warningScreen,
        parts,
      }
    : {
        open: transcriptTexts.openBoth,
        title: transcriptTexts.titleBoth,
        warning: transcriptTexts.warningBoth,
        parts,
      };
}
