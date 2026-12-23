import { View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CodeBlock } from '../CodeBlock';
import { FicheText } from './FicheText';
import { TextList } from './TextList';

type Fields = Record<string, unknown>;

/**
 * Any fiche of a template the app has no template for (a proposed type), or that the app cannot
 * read as its template (item-fiche design D10, fiche-templates D2, RG-41): every string and
 * number in the fiche's order, a list of texts as a list, an
 * object with a `code` text as a code block; only null, booleans and keys are left out, and the
 * root's `template`. Nothing of the fiche is hidden.
 */
export function FallbackTemplate({ fiche }: { fiche: unknown }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.lg }}>
      <Value value={fiche} root />
    </View>
  );
}

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlain(value: unknown): value is string | number {
  return typeof value === 'string' || typeof value === 'number';
}

function Value({ value, root = false }: { value: unknown; root?: boolean }) {
  const theme = useTheme();
  if (typeof value === 'string') {
    return <FicheText text={value} />;
  }
  if (typeof value === 'number') {
    return <ThemedText selectable>{String(value)}</ThemedText>;
  }
  if (Array.isArray(value)) {
    if (value.every(isPlain)) {
      return value.length === 0 ? null : <TextList items={value.map(String)} />;
    }
    return (
      <View style={{ gap: theme.spacing.md }}>
        {value.map((element, index) => (
          <Value key={index} value={element} />
        ))}
      </View>
    );
  }
  if (!isObject(value)) {
    return null;
  }
  const { code } = value;
  const members = Object.entries(value).filter(
    ([key]) =>
      !(root && key === 'template') &&
      !(typeof code === 'string' && (key === 'code' || key === 'language' || key === 'caption')),
  );
  return (
    <View style={{ gap: root ? theme.spacing.lg : theme.spacing.sm }}>
      {typeof code === 'string' ? (
        <CodeBlock
          language={typeof value.language === 'string' ? value.language : ''}
          code={code}
          caption={typeof value.caption === 'string' ? value.caption : null}
        />
      ) : null}
      {members.map(([key, member]) => (
        <Value key={key} value={member} />
      ))}
    </View>
  );
}
