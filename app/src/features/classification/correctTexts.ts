// Every text of the Corriger sheet (F2, F3), as the mockups give them; the empty values and the
// accessibility labels are session texts (item-fiche design, « Texts »). Pure.

export const correctTexts = {
  title: 'Corriger',
  ok: 'OK',
  cancel: 'Annuler',
  category: 'Catégorie',
  type: 'Type',
  tags: 'Tags',
  /** The category row of an item without category (RG-13). */
  unsorted: 'À trier',
  /** The type and tags rows without any. */
  none: 'Aucun',
  proposedCategory: 'Proposée',
  proposedType: 'Proposé',
  correctionKept: "Une correction n'est jamais défaite par une réanalyse.",
  addTag: 'Ajouter un tag',
  add: 'Ajouter',
  tagsHelp: '5 tags au plus. Écrits en minuscules, avec des tirets.',
  existingTags: 'Tags existants',
} as const;

/** The accessibility label of the ✕ of a chosen tag. */
export function removeTagLabel(name: string): string {
  return `Retirer ${name}`;
}
