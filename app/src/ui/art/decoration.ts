/** What every drawing is: VoiceOver never meets it, and it takes no touch. */
export const DECORATION = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  pointerEvents: 'none',
} as const;
