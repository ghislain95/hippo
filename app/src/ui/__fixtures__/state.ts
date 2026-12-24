// What a screen with nothing to show draws (`ui/StateMessage`). Imported by tests only.
import { isHiddenFromAccessibility, within } from 'expo-router/testing-library';

import { styleOf, textOf } from '@/testing/renderApp';
import { mascotPoses, type Pose } from '@/ui/art/mascotPoses';

/** The drawings are hidden from VoiceOver, so from the queries too. */
const hidden = { includeHiddenElements: true };

type Queries = ReturnType<typeof within>;
type Host = ReturnType<Queries['getByTestId']>;

/** The message of this screen; fails when there is none, or more than one. */
export const stateIn = (root: Queries): Host => root.getByTestId('state-message');

/** The symbol drawn over it; null without any. */
export const iconOf = (state: Host): string | null => symbolsOf(state)[0] ?? null;

/** The names of the symbols drawn in this view. */
export const symbolsOf = (view: Host): string[] =>
  view
    .queryAll((node) => /SymbolModule/.test(node.type))
    .map((symbol) => String(symbol.props.name));

/**
 * The poses of the mascot drawn on this whole screen, and how high. The scene of Aujourd'hui has its
 * own, in the tab beside.
 */
export function mascotsIn(shown: Queries): { pose: Pose | undefined; height: unknown }[] {
  return shown.queryAllByTestId('mascot', hidden).map((mascot) => {
    const { source } = within(mascot).getByTestId('mascot-drawing', hidden).props;
    const poses = Object.keys(mascotPoses) as Pose[];
    return {
      pose: poses.find((pose) => Object.values(mascotPoses[pose].images).includes(source)),
      height: styleOf(mascot).height,
    };
  });
}

/** Whether VoiceOver can meet what is drawn over the message, or a name in it. */
export function isDrawingSilent(state: Host): boolean {
  const drawing = within(state).getByTestId(/^(state-drawing|mascot)$/, hidden);
  const named = drawing.queryAll(({ props }) => props.accessibilityLabel !== undefined);
  return isHiddenFromAccessibility(drawing) && named.length === 0;
}

/** What VoiceOver reads of a message, in order, each with its role. */
export const readOf = (state: Host): [role: string, text: string][] =>
  within(state)
    .getAllByText(/./)
    .map((text) => {
      let role: unknown;
      for (let view: Host | null = text; view !== null && role === undefined; view = view.parent) {
        role = view === state ? 'text' : view.props.accessibilityRole;
      }
      return [String(role), textOf(text)];
    });
