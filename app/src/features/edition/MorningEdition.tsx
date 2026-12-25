import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, type ViewInstance } from 'react-native';

import { useFinishEdition, type ShownEdition } from '@/features/offline/useEditions';
import { Button } from '@/ui/Button';
import { FoldArrow } from '@/ui/FoldArrow';
import { Icon } from '@/ui/Icon';
import { RevealColumn } from '@/ui/motion/Reveal';
import { useShadow } from '@/ui/relief';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { EditionView } from './EditionView';
import { EmptyEdition } from './EmptyEdition';
import { eventsOf } from './stories';
import { editionTexts, morningTexts } from './texts';

type Props = {
  stored: ShownEdition;
  /** The edition of yesterday, until the one of the day is there (edition-redesign design D7). */
  past: boolean;
  /** « J'ai terminé » was pressed: the edition is folded in the same drawing. */
  onFinished: () => void;
  /** It was read on the other iPhone, and is folded. */
  onReadElsewhere: () => void;
};

/**
 * The edition Aujourd'hui shows (RG-122, RG-123): whole until « J'ai terminé », which alone makes it
 * read; then one line, which shows it again in place. Keyed by its day and when it was made.
 */
export function MorningEdition({
  stored: { edition, read, states },
  past,
  onFinished,
  onReadElsewhere,
}: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const finishEdition = useFinishEdition();
  // Folded at once, before the copy tells it.
  const [finished, setFinished] = useState(false);
  /** It was folded, then came back: it could not be kept as read. */
  const [cameBack, setCameBack] = useState(false);
  const [reopened, setReopened] = useState(false);
  // It takes the place of the button, and says that the edition is read.
  const line = useFocusWhen(finished);
  const wasRead = useRef(read);
  useEffect(() => {
    if (read && !wasRead.current && !finished) {
      onReadElsewhere();
    }
    wasRead.current = read;
  }, [finished, onReadElsewhere, read]);
  const texts = past ? morningTexts.yesterday : morningTexts.today;

  if (eventsOf(edition) === 0) {
    return <EmptyEdition edition={edition} />;
  }
  if (!read && !finished) {
    const finish = () => {
      setFinished(true);
      onFinished();
      finishEdition(edition.date).catch(() => {
        // Not kept (storage full): still to read, as it was.
        setCameBack(true);
        setFinished(false);
      });
    };
    return (
      <RevealColumn testID="edition-morning" style={{ gap: theme.spacing.sm }}>
        <EditionView
          edition={edition}
          states={states}
          title={texts.title}
          wasShown={cameBack}
          end={texts.end}
          next={texts.next}
          proposes
        />
        <Button label={editionTexts.done} onPress={finish} />
      </RevealColumn>
    );
  }
  return (
    <RevealColumn style={{ gap: theme.spacing.lg }}>
      <ReadLine
        ref={line}
        label={texts.read}
        expanded={reopened}
        onPress={() => setReopened((before) => !before)}
      >
        <Icon name="checkmark" size="body" color="success" />
        <ThemedText weight="semibold" style={styles.text}>
          {texts.read}
        </ThemedText>
        <FoldArrow expanded={reopened} reducedMotion={reducedMotion} />
      </ReadLine>
      {reopened ? (
        <EditionView
          edition={edition}
          states={states}
          title={null}
          end={texts.end}
          next={texts.next}
          proposes
        />
      ) : null}
    </RevealColumn>
  );
}

type ReadLineProps = {
  ref: Ref<ViewInstance>;
  label: string;
  expanded: boolean;
  onPress: () => void;
  children: ReactNode;
};

/**
 * The line of an edition that is read, raised as a row; pressed, flat. It unfolds: neither shrink nor
 * drop. Apart, so that the light of the page draws it again without the edition under it.
 */
function ReadLine({ ref, label, expanded, onPress, children }: ReadLineProps) {
  const theme = useTheme();
  const shadow = useShadow('row');
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.line,
        pressed ? null : shadow,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  text: {
    flex: 1,
  },
});
