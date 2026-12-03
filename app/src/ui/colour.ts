/** A colour as the app's tokens and the server write it. */
const HEX = /^#[0-9a-f]{6}$/i;

/** The most a category's colour may tint a surface: beyond, a text on it loses its contrast (D7). */
export const MAX_TINT = 0.12;

/** A category's colour when it is one (`#RRGGBB`, RG-59), else `fallback`. */
export function categoryColour(colour: string | null | undefined, fallback: string): string {
  return typeof colour === 'string' && HEX.test(colour) ? colour : fallback;
}

/** `surface` tinted with `colour`, `MAX_TINT` at most; both as `#RRGGBB`. */
export function tint(colour: string, surface: string, amount: number = MAX_TINT): string {
  const part = Math.min(Math.max(amount, 0), MAX_TINT);
  const top = channels(colour);
  const channel = channels(surface).map((base, i) =>
    Math.round(base + ((top[i] ?? base) - base) * part),
  );
  return `#${channel.map((value) => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}
