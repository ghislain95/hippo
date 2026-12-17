import type { NewsTopic } from './choices';
import { lookOf } from './looks';
import { TickRow } from './TickRow';
import { TopicIcon } from './TopicIcon';
import { useAsked } from './useAsked';

type Props = {
  topic: NewsTopic;
  ticked: boolean;
  disabled: boolean;
  /** Answers whether the change was made. */
  onChange: (ticked: boolean) => Promise<boolean>;
};

/** A topic a source serves or not: its tick is sent at once. */
export function TopicTick({ topic, ticked, disabled, onChange }: Props) {
  const { shown, waiting, toggle } = useAsked(ticked, onChange);
  return (
    <TickRow
      name={topic.name}
      label={topic.name}
      ticked={shown}
      waiting={waiting}
      disabled={disabled}
      leading={<TopicIcon {...lookOf(topic.key)} />}
      onPress={toggle}
    />
  );
}
