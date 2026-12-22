// The texts of the confirmations of design D9 (H3, G2 to G4), counts from the copy, names on one
// line. Pure.
import { oneLine } from './names';

export type Confirmation = {
  title: string;
  message: string;
  verb: string;
  /** Its verb in red: a deletion or a merge; true unless said otherwise. */
  destructive?: boolean;
};

const FINAL_MERGE = "Une fusion ne s'annule pas.";

/** H3: an empty category deleted. */
export function deleteConfirmation(stored: string): Confirmation {
  const name = oneLine(stored);
  return {
    title: `Supprimer « ${name} » ?`,
    message: "Elle est vide. La suppression ne s'annule pas.",
    verb: 'Supprimer',
  };
}

/** An empty content type deleted (content-type-create design D7). */
export function typeDeleteConfirmation(stored: string): Confirmation {
  return {
    title: `Supprimer le type « ${oneLine(stored)} » ?`,
    message: "Il est vide. La suppression ne s'annule pas.",
    verb: 'Supprimer',
  };
}

/**
 * G2: a category merged; one with subcategories says where they go. The target is named by its whole
 * path (`pathOf`): two branches may hold the same name, and a merge is final.
 */
export function categoryMergeConfirmation(
  source: { name: string; item_count: number },
  targetPath: string,
  withSubcategories: boolean,
): Confirmation {
  const name = oneLine(source.name);
  const count = source.item_count;
  const into = oneLine(targetPath);
  const items =
    count === 0
      ? `« ${name} » est vide et disparaît.`
      : count === 1
        ? `Son élément y passe et « ${name} » disparaît.`
        : `Ses ${count} éléments y passent et « ${name} » disparaît.`;
  const subcategories = withSubcategories
    ? ` Ses sous-catégories passent sous ${into} ; celles de même nom y sont réunies.`
    : '';
  return {
    title: `Fusionner « ${name} » dans « ${into} » ?`,
    message: `${items}${subcategories} ${FINAL_MERGE}`,
    verb: 'Fusionner',
  };
}

/**
 * G3: a type without its own template merged; the fiches of its items, not all generic (RG-60), keep
 * their format until a reanalysis (RG-63, RG-72).
 */
export function typeMergeConfirmation(
  source: { name: string; item_count: number },
  target: { name: string },
): Confirmation {
  const count = source.item_count;
  const items =
    count === 0
      ? "Il n'a aucun élément."
      : count === 1
        ? "Son élément y passe. Sa fiche garde son format jusqu'à une réanalyse."
        : `Ses ${count} éléments y passent. Leurs fiches gardent leur format jusqu'à une réanalyse.`;
  return {
    title: `Fusionner le type « ${oneLine(source.name)} » dans « ${oneLine(target.name)} » ?`,
    message: `${items} ${FINAL_MERGE}`,
    verb: 'Fusionner',
  };
}

/** G4: a tag merged. */
export function tagMergeConfirmation(
  source: { name: string; item_count: number },
  target: { name: string },
): Confirmation {
  const count = source.item_count;
  const items =
    count === 0
      ? 'Aucun élément ne le porte.'
      : count === 1
        ? `Son élément porte désormais « ${target.name} ».`
        : `Ses ${count} éléments portent désormais « ${target.name} ».`;
  return {
    title: `Fusionner le tag « ${source.name} » dans « ${target.name} » ?`,
    message: `${items} ${FINAL_MERGE}`,
    verb: 'Fusionner',
  };
}

/** G1: the line above the targets of a category. */
export function categoryMergeLine(count: number): string {
  const items =
    count === 0
      ? "Elle n'a aucun élément."
      : count === 1
        ? 'Son élément y passe.'
        : `Ses ${count} éléments y passent.`;
  return `${items} La cible garde son nom, sa couleur et sa description.`;
}
