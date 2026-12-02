type Frame = { object: boolean; key: string | null };

/**
 * The text of a fiche for the local index (design D11): every string value, in document order,
 * one per line, except the root member `template` and a member `language` of a nested object
 * (a code block's language); keys, numbers, booleans and null are left out.
 *
 * Mirrors `analysis.SearchText` (backend/internal/analysis/searchtext.go): a change there must be
 * made here too.
 */
export function searchText(fiche: unknown): string {
  const lines: string[] = [];
  walk(fiche, [], lines);
  return lines.join('\n');
}

function walk(value: unknown, stack: Frame[], lines: string[]): void {
  if (typeof value === 'string') {
    if (!skipped(stack)) {
      lines.push(value);
    }
  } else if (Array.isArray(value)) {
    for (const element of value) {
      walk(element, [...stack, { object: false, key: null }], lines);
    }
  } else if (value !== null && typeof value === 'object') {
    for (const [key, member] of Object.entries(value)) {
      walk(member, [...stack, { object: true, key }], lines);
    }
  }
}

/** The root member `template`, or a member `language` of a nested object. */
function skipped(stack: Frame[]): boolean {
  const innermost = stack[stack.length - 1];
  if (!innermost?.object) {
    return false;
  }
  const objects = stack.filter((frame) => frame.object).length;
  return (
    (stack.length === 1 && innermost.key === 'template') ||
    (objects > 1 && innermost.key === 'language')
  );
}
