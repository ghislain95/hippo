import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import type { GestureAction, GestureKind } from '@/features/offline/useGestures';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';

import { SettingsIcon, UnfoldedIcon } from './SettingsIcon';
import { SettingsValueRow } from './SettingsValueRow';
import { gestureNames, gestureTexts, sectionTexts, type GestureSide } from './texts';
import { UnfoldedNote, UnfoldingRow } from './UnfoldingRow';
import { useShownGestures } from './useShownGestures';

/** « Gestes »: what a swipe does in the edition (RG-134), and in « À lire » (RG-137). */
export function GesturesSection() {
  return (
    <RowGroup title={sectionTexts.gestures}>
      <GestureRows key="edition" kind="edition" />
      <GestureRows key="item" kind="item" />
    </RowGroup>
  );
}

const icons: Record<GestureKind, ComponentProps<typeof SettingsIcon>> = {
  edition: { icon: 'hand.draw', colour: 'Orange' },
  item: { icon: 'hand.point.left', colour: 'Vert' },
};

const SIDES: readonly GestureSide[] = ['right', 'left'];

/**
 * One setting, that unfolds what each swipe does, as the copy holds it, each side opening its choice
 * (edition-redesign design D13, reading-gestures design D5); greyed offline, or when the copy cannot be
 * read, where it cannot be changed.
 */
function GestureRows<K extends GestureKind>({ kind }: { kind: K }) {
  const router = useRouter();
  const gestures = useShownGestures(kind);
  const names: Readonly<Record<GestureAction<K>, string>> = gestureNames[kind];
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const known = gestures !== 'unknown';
  // An unknown setting first: going back online does not make it known.
  const why = known ? (offline ? menuTexts.needsNetwork : null) : gestureTexts.unknown;
  return (
    <View testID={`gestures-${kind}`}>
      <UnfoldingRow icon={<SettingsIcon {...icons[kind]} />} title={gestureTexts.title[kind]}>
        {SIDES.map((side) => (
          <SettingsValueRow
            key={side}
            icon={<UnfoldedIcon icon={side === 'right' ? 'arrow.right' : 'arrow.left'} />}
            label={gestureTexts.side[side]}
            value={gestures === null || gestures === 'unknown' ? null : names[gestures[side]]}
            disabledBecause={why}
            onPress={() => router.navigate({ pathname: '/gesture-side', params: { kind, side } })}
          />
        ))}
        <View key="notes">
          <Fold open={why !== null}>
            {why === null ? null : (
              <UnfoldedNote testID={known ? 'gestures-offline' : 'gestures-unknown'}>
                {why}
              </UnfoldedNote>
            )}
          </Fold>
          <UnfoldedNote>{gestureTexts.note[kind]}</UnfoldedNote>
        </View>
      </UnfoldingRow>
    </View>
  );
}
