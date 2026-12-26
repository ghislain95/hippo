// What the app asks of a text field of iOS, which jest does not draw: its focus, then where its cursor
// goes. React Native's own mock knows no `setSelection`. Imported by tests only.
import { TextInput } from 'react-native';

type Field = { props: { accessibilityLabel?: string } };
export type FieldCommand =
  | { command: 'focus'; field: string | undefined }
  | { command: 'select'; field: string | undefined; range: [start: number, end: number] };

/** Records, from now on, what is asked of every field, in order. */
export function watchFields(): FieldCommand[] {
  const seen: FieldCommand[] = [];
  Object.assign((TextInput as unknown as { prototype: object }).prototype, {
    focus(this: Field) {
      seen.push({ command: 'focus', field: this.props.accessibilityLabel });
    },
    setSelection(this: Field, start: number, end: number) {
      seen.push({
        command: 'select',
        field: this.props.accessibilityLabel,
        range: [start, end],
      });
    },
  });
  return seen;
}
