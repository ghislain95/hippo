import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { usePastMornings, type PastMorning } from '@/features/offline/useEditions';
import { useAmbient } from '@/ui/art/useAmbient';
import { firstEditionDay, parisTime } from '@/ui/dates';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { FoldRows } from '@/ui/motion/FoldRows';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useNow } from '@/ui/useNow';

import { Dawn } from './Dawn';
import { dawnDate, editionTexts } from './texts';

/** « Matins précédents » (RG-124): the mornings of the last seven days but the one Aujourd'hui shows. */
export function PastEditionsScreen() {
  const now = useNow();
  const { value, unavailable } = usePastMornings(parisTime(now).date, firstEditionDay(now));
  const gate = useCopyGate(unavailable);

  return (
    <Screen testID="past-editions-screen">
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : value === undefined ? null : value.length === 0 ? (
        <StateMessage
          icon="newspaper"
          title={editionTexts.noPastMorning}
          text={editionTexts.keptMornings}
        />
      ) : (
        <Dawns mornings={value} />
      )}
    </Screen>
  );
}

/** The mornings as dawns, under the name of their month, then how long they are kept. */
function Dawns({ mornings }: { mornings: PastMorning[] }) {
  const { spacing } = useTheme();
  const large = useAccessibilityTextSize();
  // One answer for them all, without `scroll`: a morning that leaves would give those under it a wrong place.
  // They rest after their minute.
  const { moves } = useAmbient();
  return (
    <>
      <EntranceScope>
        <FoldRows gap={spacing.lg} bleed={spacing.lg}>
          {mornings.map((morning, index) => {
            const { month } = dawnDate(morning.date);
            const before = mornings[index - 1];
            const opens = before === undefined || dawnDate(before.date).month !== month;
            return (
              <Entrance key={morning.date} order={index} style={{ gap: spacing.md }}>
                {opens && month !== null ? (
                  <Title size={large ? 'body' : 'subheading'} accessibilityRole="header">
                    {month}
                  </Title>
                ) : null}
                <Dawn morning={morning} order={index} moves={moves} />
              </Entrance>
            );
          })}
        </FoldRows>
      </EntranceScope>
      <ThemedText size="caption" color="textMuted">
        {editionTexts.keptMornings}
      </ThemedText>
    </>
  );
}
