import { useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

import { isNameTaken } from '../creation';
import { existsNow } from '../filingTexts';
import { oneLine } from '../names';
import { alertOf } from '../problems';
import { creationBody, nameError, NEW_TYPE } from '../typeChanges';
import { useClassificationWrites } from '../useClassificationWrites';
import { useIsShown } from '../useCloseSheet';
import { useSheetWrite } from '../useSheetWrite';
import type { FilingKind } from './FilingKinds';
import type { Writing } from './useWriting';

type ContentType = components['schemas']['ContentType'];

type Props = {
  kind: FilingKind;
  /** The text of the field. */
  typed: string;
  types: readonly ContentType[];
  writing: Writing;
  /** Once the server has created it, while the sheet is still there. */
  onType: (type: ContentType) => void;
};

export type Creation = ReturnType<typeof useCreation>;

/**
 * The type « Ranger » creates where it is wanted (filing-sheet design D2, D5), with the name typed.
 * Online, at once and never sent again by itself: the item is given it after, by the draft. What fails
 * keeps the name and the draft. A category has its card (category-card design D1).
 */
export function useCreation({ kind, typed, types, writing, onType }: Props) {
  const writes = useClassificationWrites();
  const write = useSheetWrite('type', true);
  const isShown = useIsShown();
  const show = useToast();
  const offline = useSyncSelector((sync) => sync.kind === 'offline');

  // The answer comes seconds later: a sync may have changed the draft meanwhile.
  const latest = useRef(onType);
  useEffect(() => {
    latest.current = onType;
  });

  const name = typed.trim();
  const isType = kind === 'type' && name !== '';
  const tooLong = isType ? nameError(name) : null;
  // One sent from here is shown once it lasts; one sent from elsewhere has to be waited for.
  const waits = writes.pending && (!write.sending || writing.inactive);

  const create = () =>
    void writing.hold(async () => {
      Keyboard.dismiss();
      await write.send({
        request: () => writes.createContentType(creationBody({ ...NEW_TYPE, name })),
        members: [],
        takenMessage: alertOf({ kind: 'nameTaken' }, 'type')?.title ?? '',
        leave: (written) => {
          if (written === null) {
            return;
          }
          if (isShown()) {
            latest.current(written);
          } else {
            show({ text: existsNow(oneLine(written.name)) });
          }
        },
      });
      return false;
    });

  return {
    name,
    /** A type can be created with what is typed. */
    offered: isType && !isNameTaken(name, types),
    /** Why the name cannot be created, said under the field. */
    error: isType ? (tooLong ?? write.taken) : null,
    /** To be called when the text changes. */
    forgetTaken: write.forgetTaken,
    offline,
    /** From the touch on « Créer »: the text of the field is still needed. */
    sending: write.sending,
    /** The server has not answered yet, and it is shown. */
    waits,
    /** The item may be the one being written, which no server is waited for. */
    canCreate: tooLong === null && !waits && !writing.inactive,
    create,
  };
}
