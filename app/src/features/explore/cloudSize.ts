export type CloudSize = 'large' | 'medium' | 'small';

/**
 * The size of a tag in the cloud (explore design D3): large from two thirds of the most carried
 * tag's count, medium from one third, small below. Integers only: no rounding at the bounds.
 */
export function cloudSize(count: number, max: number): CloudSize {
  if (3 * count >= 2 * max) {
    return 'large';
  }
  return 3 * count >= max ? 'medium' : 'small';
}
