import { newUlid } from '@/features/offline/queue/newUlid';

/** In memory: an app ended before its answer is shown loses the name, and the hundred (D3). */
let kept: string | null = null;

/**
 * The name every completion of a review bears (RG-153, hundredth-item design D3), whatever the review:
 * the server answers a hundred to one name only, and again to that one. So a hundred whose answer was
 * lost, or came once the review was left, is shown at the next try.
 */
export function completionName(): string {
  kept ??= newUlid();
  return kept;
}

/** Its answer had no hundred, or that one is being shown: the next completion has another name. */
export function dropCompletionName(): void {
  kept = null;
}
