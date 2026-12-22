import type { components } from '@/api/schema.gen';

export type Cover = components['schemas']['Cover'];

/**
 * The cover of an item (RG-147), null without one. The member is absent from an item an older
 * server answered, or an older app copied.
 */
export function coverOf(item: { cover?: Cover | null }): Cover | null {
  return item.cover ?? null;
}
