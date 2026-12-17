import { FormSection } from '@/ui/FormSection';
import { TextArea } from '@/ui/TextArea';

import { captureTexts } from './texts';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  error: string | null;
  disabled: boolean;
};

/** « Note (facultative) », the capture note of a link or an image (RG-03). */
export function CaptureNoteField({ value, onChangeText, placeholder, error, disabled }: Props) {
  return (
    <FormSection title={captureTexts.captureNote} error={error}>
      <TextArea
        label={captureTexts.captureNote}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        error={error}
        rows={[2, 3]}
        disabled={disabled}
      />
    </FormSection>
  );
}
