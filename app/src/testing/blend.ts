/** The colour seen where `top` is drawn at `opacity` over `base`, all as `#RRGGBB`. */
export function blend(top: string, base: string, opacity: number): string {
  const channel = (colour: string, start: number) =>
    Number.parseInt(colour.slice(start, start + 2), 16);
  const seen = [1, 3, 5].map((start) => {
    const [over, under] = [channel(top, start), channel(base, start)];
    return Math.round(under + (over - under) * opacity)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${seen.join('')}`.toUpperCase();
}
