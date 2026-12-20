import type { components } from '@/api/schema.gen';
import { isInstagramPost } from '@/features/offline/normalizeUrl';

import { sourcesLine, sourceTexts, voiceMissingTexts, voiceNotHeard } from './texts';

type Item = components['schemas']['Item'];
export type ReelSources = components['schemas']['ReelSources'];

/** The outcomes after which the next analysis listens again (reel-voice design D15). */
const LISTENED_AGAIN: ReadonlySet<string> = new Set(['unreadable', 'unavailable', 'budget']);

/**
 * « Sources : légende, voix », or the caption and why the voice is missing; the reason alone without
 * caption (RG-106, reel-voice design D15). Null for a fiche written from neither: its voice was read
 * after it, and it had no caption.
 */
export function sourcesText({ caption, voice, in_fiche }: ReelSources): string | null {
  if (voice === 'read') {
    const read = [
      ...(caption ? [sourceTexts.caption] : []),
      ...(in_fiche ? [sourceTexts.voice] : []),
    ];
    return read.length === 0 ? null : sourcesLine(read.join(', '));
  }
  const missing = missingVoice(voice);
  return caption
    ? sourcesLine(`${sourceTexts.caption} · ${missing}`)
    : missing.charAt(0).toUpperCase() + missing.slice(1);
}

/**
 * Why there is no voice; an outcome of a newer server is still said, without its reason, and so is a
 * voice never listened to (`null`: the server has no transcription key, reel-images design D12).
 */
function missingVoice(voice: Exclude<ReelSources['voice'], 'read'>): string {
  return voice !== null && Object.hasOwn(voiceMissingTexts, voice)
    ? voiceMissingTexts[voice]
    : voiceNotHeard();
}

/**
 * Whether an analysis asked now listens to the voice first: a public reel or post of Instagram never
 * listened to, or whose voice may be tried again (RG-106). For the waiting line only: the server
 * decides what it listens to.
 */
export function listensToVoice({
  url,
  is_private,
  reel_sources,
}: Pick<Item, 'url' | 'is_private'> & Partial<Pick<Item, 'reel_sources'>>): boolean {
  if (is_private || url === null || !isInstagramPost(url)) {
    return false;
  }
  return !reel_sources || (reel_sources.voice !== null && LISTENED_AGAIN.has(reel_sources.voice));
}
