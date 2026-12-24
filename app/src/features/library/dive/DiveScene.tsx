import { memo } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import type { FollowedList } from '@/ui/motion/scroll';

import { DiveBar } from './DiveBar';
import { DiveLine } from './DiveLine';
import { DiveMascot } from './DiveMascot';
import type { Places } from './places';
import type { DiveStop } from './stops';
import { useCrossedStop } from './useCrossedStop';

type Props = {
  stops: readonly DiveStop[];
  now: number;
  followed: FollowedList;
  bar: number;
  /** Null at the accessibility sizes: neither line nor mascot, and the bar keeps its title. */
  places: Places | null;
  /** From how far the screen is scrolled the bar names each stop (`reachedAt`); none, never. */
  reached: readonly number[];
  arrived: Pick<SharedValue<boolean>, 'get'>;
  toStop: (key: string) => void;
  toSurface: () => void;
};

/**
 * What follows the list of « Plonger », drawn under it: the title of the bar, the line and the mascot
 * that dives along it (dive design D5, D7). Apart from the list, which is not drawn again when a stop
 * is reached: this is, once, with the line around it.
 */
export const DiveScene = memo(function DiveScene({
  stops,
  now,
  followed,
  bar,
  places,
  reached,
  arrived,
  toStop,
  toSurface,
}: Props) {
  const crossed = useCrossedStop(followed.distance, reached);
  return (
    <>
      <DiveBar
        title={stops[crossed]?.title}
        stops={stops}
        now={now}
        toStop={toStop}
        toSurface={toSurface}
      />
      {places === null ? null : (
        <>
          <DiveLine places={places} bar={bar} pulled={followed.pulled} crossed={crossed} />
          <DiveMascot places={places} bar={bar} distance={followed.distance} arrived={arrived} />
        </>
      )}
    </>
  );
});
