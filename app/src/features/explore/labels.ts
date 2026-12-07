/** What VoiceOver reads of a row: « Kubernetes, dans Infra & DevOps, proposée, 3 éléments ». */
export function rowLabel(parts: (string | null | undefined)[]): string {
  return parts.filter((part): part is string => typeof part === 'string' && part !== '').join(', ');
}

/**
 * Above the menu of a proposal, why the AI proposed it (E2, H1): « Proposée par l'IA : « … » »;
 * nothing otherwise.
 */
export function menuTitle(
  row: { status: string; proposal_reason: string | null },
  proposed: 'Proposée' | 'Proposé',
): string | undefined {
  return row.status === 'proposed' && row.proposal_reason !== null
    ? `${proposed} par l'IA : « ${row.proposal_reason} »`
    : undefined;
}
