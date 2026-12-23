// Builders of the review the server answers (GET /api/review), typed by the contract. Fictitious
// data only. Imported by tests only.
import type { components } from '@/api/schema.gen';
import type { Item } from '@/features/offline/__fixtures__/builders';

export type Review = components['schemas']['Review'];
type ItemSummary = components['schemas']['ItemSummary'];

/** An item as a list answers it. */
export function asSummary(item: Item): ItemSummary {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    url: item.url,
    site_name: item.site_name,
    status: item.status,
    is_private: item.is_private,
    link_only: item.link_only,
    content_type: item.content_type,
    category_id: item.category_id,
    secondary_category_ids: item.secondary_category_ids,
    tag_ids: item.tag_ids,
    is_pinned: item.is_pinned,
    read_status: item.read_status,
    read_progress: item.read_progress,
    read_progress_at: item.read_progress_at,
    reading_minutes: item.reading_minutes,
    content_ok: item.content_ok,
    cover: item.cover,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

/**
 * A review answering nothing new since Friday 4 December 2026 at 08:12, Paris time; `items` takes
 * whole items, answered as summaries.
 */
export function aReview(
  overrides: Partial<Omit<Review, 'items'>> & { items?: Item[] } = {},
): Review {
  const { items = [], ...rest } = overrides;
  return {
    items: items.map(asSummary),
    proposed_categories: [],
    proposed_content_types: [],
    last_review_at: '2026-12-04T07:12:00Z',
    reviewed_until: '2026-12-07T02:01:00Z',
    ...rest,
  };
}
