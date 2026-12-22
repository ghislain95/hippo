// What Reanimated draws of an element, read in jest. Reanimated's own matcher does not type-check
// with the types of jest 30 (testing.md, « Mouvement »). Only in a file that runs its real engine:
// `jest.unmock('react-native-reanimated')`. Imported by tests only.
import type { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

/** The style of an element now: the one React gave, then what the animation last put over it. */
export function drawnStyle(element: ReturnType<typeof screen.getByTestId>) {
  const animated = element.props.jestAnimatedStyle as { value: object } | undefined;
  return { ...StyleSheet.flatten(element.props.style), ...animated?.value } as {
    opacity?: number;
    transform?: Record<string, number>[];
  };
}
