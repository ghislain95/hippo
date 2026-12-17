import { FormSection } from '@/ui/FormSection';
import { TextArea } from '@/ui/TextArea';

import { captureTexts } from './texts';

type Props = {
  note: string;
  onChangeNote: (note: string) => void;
  error: string | null;
  /** The capture is being kept. */
  disabled: boolean;
};

/** « Note » (C2): the text of the note only, which has no capture note (RG-07). */
export function NoteForm({ note, onChangeNote, error, disabled }: Props) {
  return (
    <FormSection error={error}>
      <TextArea
        label={captureTexts.noteText}
        value={note}
        onChangeText={onChangeNote}
        error={error}
        rows={[3, 5]}
        autoFocus
        disabled={disabled}
      />
    </FormSection>
  );
}
