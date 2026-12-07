// The proposals of the review and what was done to them on this screen (review design D10). Pure.
import { oneLine } from '@/features/classification/names';
import { itemCount } from '@/ui/itemCount';

/** A proposal of the review: a category by its id, a type by its key, with its name as answered. */
export type ProposalRef =
  { kind: 'category'; id: number; name: string } | { kind: 'type'; key: string; name: string };

/** The key of a proposal among the treated ones: « category:7 », « type:video_guide ». */
export function proposalKey(ref: ProposalRef): string {
  return ref.kind === 'category' ? `category:${ref.id}` : `type:${ref.key}`;
}

/** What was done to a proposal on this screen; the last one done wins. */
export type Treatment =
  { kind: 'accepted' } | { kind: 'renamed'; to: string } | { kind: 'merged'; target: string };

/** The treatments with `treatment` for the proposal `key`, replacing the one before. */
export function withTreatment(
  treated: ReadonlyMap<string, Treatment>,
  key: string,
  treatment: Treatment,
): Map<string, Treatment> {
  return new Map(treated).set(key, treatment);
}

export type TreatedLines = { kicker: string; title: string; line: string };

/**
 * What a treated proposal shows (mockup R3): « ✓ Acceptée » with its usual line, « ✓ Renommée et
 * acceptée » with « Kubernetes → Conteneurs », « ✓ Fusionné » with « Guide vidéo → Tuto » and
 * « 4 éléments passés dans Tuto », the count being the one the review answered.
 */
export function treatedLines(
  ref: ProposalRef,
  treatment: Treatment,
  usual: { line: string; count: number },
): TreatedLines {
  const feminine = ref.kind === 'category';
  const name = oneLine(ref.name);
  switch (treatment.kind) {
    case 'accepted':
      return { kicker: feminine ? '✓ Acceptée' : '✓ Accepté', title: name, line: usual.line };
    case 'renamed':
      return {
        kicker: feminine ? '✓ Renommée et acceptée' : '✓ Renommé et accepté',
        title: `${name} → ${oneLine(treatment.to)}`,
        line: usual.line,
      };
    case 'merged': {
      const target = oneLine(treatment.target);
      const moved = usual.count < 2 ? 'passé' : 'passés';
      return {
        kicker: feminine ? '✓ Fusionnée' : '✓ Fusionné',
        title: `${name} → ${target}`,
        line: `${itemCount(usual.count)} ${moved} dans ${target}`,
      };
    }
  }
}

/** « Sous Infra & DevOps · 3 éléments » read by VoiceOver: commas, not a middle dot. */
function spoken(line: string): string {
  return line.split(' · ').join(', ');
}

/**
 * The texts of a proposal's card as one VoiceOver element (its buttons apart): without « ✓ », « → »
 * nor quotes, which VoiceOver reads or skips badly. « Catégorie proposée : Kubernetes, Sous
 * Infra & DevOps, 3 éléments, <reason> », « Fusionné : Podcast dans Ressource, 4 éléments passés
 * dans Ressource ».
 */
export function proposalLabel(
  ref: ProposalRef,
  treatment: Treatment | undefined,
  usual: { line: string; count: number; reason: string | null },
): string {
  const feminine = ref.kind === 'category';
  const name = oneLine(ref.name);
  const line = spoken(usual.line);
  if (treatment === undefined) {
    const kicker = feminine ? 'Catégorie proposée' : 'Type proposé';
    const reason = usual.reason?.trim() ?? '';
    return [`${kicker} : ${name}`, line, reason].filter((part) => part !== '').join(', ');
  }
  switch (treatment.kind) {
    case 'accepted':
      return `${feminine ? 'Acceptée' : 'Accepté'} : ${name}, ${line}`;
    case 'renamed':
      return `${feminine ? 'Renommée et acceptée' : 'Renommé et accepté'} : ${name} en ${oneLine(treatment.to)}, ${line}`;
    case 'merged': {
      const { line: moved } = treatedLines(ref, treatment, usual);
      return `${feminine ? 'Fusionnée' : 'Fusionné'} : ${name} dans ${oneLine(treatment.target)}, ${moved}`;
    }
  }
}

/**
 * What VoiceOver announces once a gesture is done: the card changes and its focused button goes.
 * « Kubernetes acceptée », « Podcast fusionné dans Ressource ».
 */
export function treatedAnnouncement(ref: ProposalRef, treatment: Treatment): string {
  const feminine = ref.kind === 'category';
  const name = oneLine(ref.name);
  const accepted = feminine ? 'acceptée' : 'accepté';
  switch (treatment.kind) {
    case 'accepted':
      return `${name} ${accepted}`;
    case 'renamed':
      return `${name} ${feminine ? 'renommée' : 'renommé'} ${oneLine(treatment.to)} et ${accepted}`;
    case 'merged':
      return `${name} ${feminine ? 'fusionnée' : 'fusionné'} dans ${oneLine(treatment.target)}`;
  }
}
