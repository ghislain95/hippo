import type { ReactNode } from 'react';

import { Inked, InkedColumn, InkedReveal } from '@/ui/motion/Inked';
import { RevealColumn } from '@/ui/motion/Reveal';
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
 * root's `template`. Nothing of the fiche is hidden. Each member of the root enters as a section does,
 * without a title.
 */
export function FallbackTemplate({ fiche }: { fiche: unknown }) {
  const theme = useTheme();
  const { code, members } = isObject(fiche)
    ? partsOf(fiche, ['template'])
    : { code: null, members: [['fiche', fiche] as const] };
  return (
    <RevealColumn style={{ gap: theme.spacing.lg }}>
      {code === null ? null : (
        <InkedReveal>
          <Inked>{code}</Inked>
        </InkedReveal>
      )}
      {members.filter(isDrawn).map(([key, member]) => (
        <InkedReveal key={key}>
          <Value value={member} />
        </InkedReveal>
      ))}
    </RevealColumn>
  );
}

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlain(value: unknown): value is string | number {
  return typeof value === 'string' || typeof value === 'number';
}

/** Whether `Value` draws something of a member: a part around nothing would still take its gap. */
function isDrawn([, value]: readonly [string, unknown]): boolean {
  return isPlain(value) || (Array.isArray(value) ? value.length > 0 : isObject(value));
}

/** The code block an object holds, null without one, and what else it has, but for the keys `left` out. */
function partsOf(value: Fields, left: readonly string[] = []) {
  const { code, language, caption } = value;
  const inCode = typeof code === 'string' ? ['code', 'language', 'caption'] : [];
  return {
    code:
      typeof code === 'string' ? (
        <CodeBlock
          language={typeof language === 'string' ? language : ''}
          code={code}
          caption={typeof caption === 'string' ? caption : null}
        />
      ) : null,
    members: Object.entries(value).filter(([key]) => !left.includes(key) && !inCode.includes(key)),
  };
}

/** Each text takes its ink by itself, however deep it is: what is between it and its part is a column. */
function Value({ value }: { value: unknown }): ReactNode {
  const theme = useTheme();
  if (isPlain(value)) {
    return (
      <Inked>
        {typeof value === 'string' ? (
          <FicheText text={value} />
        ) : (
          <ThemedText selectable>{String(value)}</ThemedText>
        )}
      </Inked>
    );
  }
  if (Array.isArray(value)) {
    if (value.every(isPlain)) {
      return value.length === 0 ? null : <TextList items={value.map(String)} />;
    }
    return (
      <InkedColumn style={{ gap: theme.spacing.md }}>
        {value.map((element, index) => (
          <Value key={index} value={element} />
        ))}
      </InkedColumn>
    );
  }
  if (!isObject(value)) {
    return null;
  }
  const { code, members } = partsOf(value);
  return (
    <InkedColumn style={{ gap: theme.spacing.sm }}>
      {code === null ? null : <Inked>{code}</Inked>}
      {members.map(([key, member]) => (
        <Value key={key} value={member} />
      ))}
    </InkedColumn>
  );
}
