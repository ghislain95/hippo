import type { components } from '@/api/schema.gen';

import { redditSourceOf } from './origin';
import { analysisTexts, failureReasons, menuTexts, noticeTexts } from './texts';

type Item = components['schemas']['Item'];

export type NoticeKey = 'private' | 'partial' | 'truncated' | 'reanalysis';

/** A notice above the template: its title, then its lines. */
export type Notice = { key: NoticeKey; title: string; lines: string[] };

export type AnalysisActionKey = 'retry' | 'analyze';

/**
 * A button of a failed item, or of one that waits for the night: disabled offline, with the reason
 * as its note.
 */
export type AnalysisAction = {
  key: AnalysisActionKey;
  title: string;
  disabled: boolean;
  note: string | null;
};

/** Why an item has no fiche, or that its analysis failed, with its buttons. */
export type AnalysisStateView = {
  key: 'linkOnly' | 'private' | 'extracted' | 'queued' | 'submitted' | 'failed';
  title: string;
  lines: string[];
  actions: AnalysisAction[];
};

type ItemFacts = Pick<
  Item,
  | 'kind'
  | 'site_name'
  | 'extraction_mode'
  | 'fiche'
  | 'status'
  | 'is_private'
  | 'link_only'
  | 'content_ok'
  | 'content_issue'
  | 'content_truncated'
  | 'last_error'
  | 'analyzed_at'
  | 'assets'
>;

function hasFiche(item: ItemFacts): boolean {
  return item.fiche !== undefined && item.fiche !== null;
}

/**
 * The notices above a fiche, in order (design D11): private (RG-12), partial content with the
 * AI's reason (RG-37) and, for a post of Reddit, the advice to share a screenshot (RG-154),
 * truncated content (RG-24), a new analysis queued (RG-36). An item without fiche has none:
 * `analysisStateOf` says why.
 */
export function noticesOf(item: ItemFacts): Notice[] {
  if (!hasFiche(item)) {
    return [];
  }
  const notices: Notice[] = [];
  if (item.is_private) {
    notices.push({ key: 'private', title: noticeTexts.private, lines: [] });
  }
  if (item.content_ok === false) {
    const reason = item.content_issue?.trim();
    const lines: string[] = reason ? [reason, noticeTexts.partialHint] : [noticeTexts.partialHint];
    const source = redditSourceOf(item);
    if (source !== null) {
      lines.push(noticeTexts.redditHint[source]);
    }
    notices.push({ key: 'partial', title: noticeTexts.partial, lines });
  }
  if (item.content_truncated) {
    notices.push({
      key: 'truncated',
      title: noticeTexts.truncated,
      lines: [noticeTexts.truncatedHint],
    });
  }
  if (!item.is_private && (item.status === 'extracted' || item.status === 'submitted')) {
    notices.push({
      key: 'reanalysis',
      title: noticeTexts.reanalysis,
      lines: [noticeTexts.reanalysisHint],
    });
  }
  return notices;
}

/**
 * The state of an item without fiche, or failed (design D11): a link-only item first, private or
 * not, for its reason lasts (RG-125); then a private one, whatever its status (RG-12, RG-13); then a
 * failed one with its reason and its two buttons, absent when private and disabled offline (RG-33,
 * RG-35); then the pending statuses, the one that waits for the night with its button. Null for an
 * item that shows its fiche and nothing else.
 */
export function analysisStateOf(
  item: ItemFacts,
  { offline }: { offline: boolean },
): AnalysisStateView | null {
  const withFiche = hasFiche(item);
  const action = (key: AnalysisActionKey): AnalysisAction => ({
    key,
    title: analysisTexts[key],
    disabled: offline,
    note: offline ? menuTexts.needsNetwork : null,
  });
  if (item.link_only) {
    return {
      key: 'linkOnly',
      title: analysisTexts.linkOnly,
      lines: [analysisTexts.linkOnlyHint],
      actions: [],
    };
  }
  if (item.is_private && !withFiche) {
    return {
      key: 'private',
      title: noticeTexts.private,
      lines: [analysisTexts.privateHint],
      actions: [],
    };
  }
  if (item.status === 'failed') {
    return {
      key: 'failed',
      title: analysisTexts.failed,
      lines: item.last_error === null ? [] : [failureReasons[item.last_error]],
      actions: item.is_private ? [] : [action('retry'), action('analyze')],
    };
  }
  if (withFiche) {
    return null;
  }
  switch (item.status) {
    case 'extracted':
      return {
        key: 'extracted',
        title: analysisTexts.extracted,
        lines: [analysisTexts.extractedHint],
        actions: [action('analyze')],
      };
    case 'queued':
    case 'submitted':
      return { key: item.status, title: analysisTexts[item.status], lines: [], actions: [] };
    case 'analyzed':
      return null;
  }
}
