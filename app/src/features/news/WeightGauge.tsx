import { useCallback } from 'react';

import type { CategoryFill } from '@/ui/colour';
import { InkGauge, type GaugePlace } from '@/ui/InkGauge';

import type { NewsTopic, TopicWeight } from './choices';
import { weightEvents, weightLabel, weightNames } from './texts';
import { useWeight } from './useWeight';

/** From the least filled: a place for each event of the topic a morning holds at most (RG-141). */
const WEIGHTS = ['less', 'normal', 'more'] as const satisfies readonly TopicWeight[];
const PLACES: readonly GaugePlace[] = WEIGHTS.map((weight) => ({
  name: weightNames[weight],
  detail: weightEvents(weight),
}));

type Props = {
  topic: NewsTopic;
  /** The choices were just read: it can be set. */
  editable: boolean;
  colours: CategoryFill;
};

/**
 * The weight of a topic on its card (RG-141, news-screens design D4). One change is sent as the finger lets
 * go, none for the same weight; refused or not answered, the ink goes back.
 */
export function WeightGauge({ topic, editable, colours }: Props) {
  const { shown, choose } = useWeight(topic);
  const onSet = useCallback((place: number) => choose(WEIGHTS[place - 1] ?? 'normal'), [choose]);
  return (
    <InkGauge
      places={PLACES}
      at={WEIGHTS.indexOf(shown) + 1}
      onSet={onSet}
      enabled={editable}
      label={weightLabel(topic.name)}
      colours={colours}
      panID={`weight-pan-${topic.id}`}
    />
  );
}
