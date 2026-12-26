import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

import { creationBody, findInTree, nameError, newFields, takenName } from '../categoryChanges';
import {
  isNameTaken,
  placesShown,
  rootColour,
  type Library,
  type PlacesTouched,
} from '../creation';
import { existsNow } from '../filingTexts';
import { oneLine } from '../names';
import { alertOf, type WriteOutcome } from '../problems';
import * as typeChanges from '../typeChanges';
import { useClassificationWrites } from '../useClassificationWrites';
import { useIsShown } from '../useCloseSheet';
import { useSheetWrite } from '../useSheetWrite';
import type { FilingKind } from './FilingKinds';
import type { Writing } from './useWriting';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];

type Props = {
  kind: FilingKind;
  /** The text of the field. */
  typed: string;
  /** No category has what is typed. */
  hasNoCategory: boolean;
  /** The main category of the draft. */
  main: number | null;
  library: Library;
  writing: Writing;
  /** Brings « Où la mettre ? » in sight, once it is asked for. */
  onAsk: () => void;
  /** Brings what the field finds in sight: the category of a lost answer is there. */
  onArrived: () => void;
  /** Once the server has created it, while the sheet is still there. */
  onCategory: (category: Category) => void;
  onType: (type: ContentType) => void;
};

export type Creation = ReturnType<typeof useCreation>;

const UNTOUCHED = {};

/**
 * What « Ranger » creates where it is wanted (filing-sheet design D2, D5): a category in a place, or a
 * type, with the name typed. Online, at once and never sent again by itself: the item is filed there
 * after, by the draft. What fails keeps the name, the place and the draft.
 */
export function useCreation({
  kind,
  typed,
  hasNoCategory,
  main,
  library: { tree, types },
  writing,
  onAsk,
  onArrived,
  onCategory,
  onType,
}: Props) {
  const writes = useClassificationWrites();
  const write = useSheetWrite(kind === 'type' ? 'type' : 'category', true);
  const isShown = useIsShown();
  const show = useToast();
  const offline = useSyncSelector((sync) => sync.kind === 'offline');
  /** « Créer « … » » was touched under what is found, before or after what was tried arrived. */
  const [askedAt, setAskedAt] = useState<{ arrived: boolean } | null>(null);
  const [touched, setTouched] = useState<Pick<PlacesTouched, 'picked' | 'brought'>>(UNTOUCHED);
  // Kept as long as the sheet: the answer may be lost, and the same name typed again.
  const [tried, setTried] = useState<PlacesTouched['tried']>(null);
  const [elsewhere, setElsewhere] = useState(false);

  const name = typed.trim();
  // An emptied field starts another name.
  if (name === '' && (askedAt !== null || touched !== UNTOUCHED)) {
    setAskedAt(null);
    setTouched(UNTOUCHED);
  }

  // The answer comes seconds later: a sync may have changed the draft and the tree meanwhile.
  const latest = useRef({ onCategory, onType });
  useEffect(() => {
    latest.current = { onCategory, onType };
  });

  const ofType = kind === 'type';
  const tooLong = kind === 'tags' ? null : ofType ? typeChanges.nameError(name) : nameError(name);
  const where = placesShown(name, tree, main, { ...touched, tried });
  const { arrived } = where;
  // What was tried and has arrived is among what is found: it is not asked where any more.
  const asked = askedAt?.arrived === arrived;
  const showFound = useEffectEvent(onArrived);
  useEffect(() => {
    if (arrived) {
      showFound();
    }
  }, [arrived]);
  // One sent from here is shown once it lasts; one sent from elsewhere has to be waited for.
  const waits = writes.pending && (!write.sending || writing.inactive);
  // The item may be the one being written, which no server is waited for.
  const disabled = waits || writing.inactive;

  const send = <T extends { name: string }>(
    request: () => Promise<WriteOutcome<T>>,
    takenMessage: string,
    onDone: (written: T) => void,
  ) =>
    void writing.hold(async () => {
      Keyboard.dismiss();
      await write.send({
        request,
        members: [],
        takenMessage,
        leave: (written) => {
          if (written === null) {
            return;
          }
          if (isShown()) {
            onDone(written);
          } else {
            show({ text: existsNow(oneLine(written.name)) });
          }
        },
      });
      return false;
    });

  const createCategory = () => {
    const { chosen } = where;
    if (chosen === undefined || writing.isWriting()) {
      return;
    }
    setTried({ name, place: chosen });
    const parent = chosen === null ? null : findInTree(tree, chosen);
    const color = chosen === null ? rootColour(tree) : null;
    send(
      () => writes.createCategory(creationBody({ ...newFields(chosen), name, color })),
      takenName(name, parent === null ? null : oneLine(parent.category.name)),
      (category) => latest.current.onCategory(category),
    );
  };
  const createType = () =>
    send(
      () => writes.createContentType(typeChanges.creationBody({ ...typeChanges.NEW_TYPE, name })),
      alertOf({ kind: 'nameTaken' }, 'type')?.title ?? '',
      (type) => latest.current.onType(type),
    );

  const ask = () => {
    setAskedAt({ arrived });
    onAsk();
  };
  /** Not while it is being created in another place. */
  const touch = (places: typeof touched) => {
    if (!writing.isWriting()) {
      write.forgetTaken();
      setTouched((before) => ({ ...before, ...places }));
    }
  };
  const backFromElsewhere = () => {
    setElsewhere(false);
    ask();
  };

  return {
    name,
    ofType,
    /** Something can be created with what is typed. */
    offered: name !== '' && (ofType ? !isNameTaken(name, types) : kind === 'category'),
    /** « Où la mettre ? » is shown: asked for, or at once when no category has this name. */
    open: !ofType && (asked || hasNoCategory),
    asked,
    where,
    /** Why the name cannot be created, said under the field. */
    error: name === '' ? null : (tooLong ?? write.taken),
    /** To be called when the text changes. */
    forgetTaken: write.forgetTaken,
    offline,
    /** From the touch on « Créer »: the text of the field is still needed. */
    sending: write.sending,
    /** The server has not answered yet, and it is shown. */
    waits,
    /** Nothing answers: something is being written. */
    disabled,
    /** The name can be created, in the place chosen for a category. */
    canCreate: tooLong === null && !disabled,
    create: ofType ? createType : createCategory,
    ask,
    pick: (place: number | null) => touch({ picked: place }),
    /** « Ailleurs… »: every place, in a view of the same sheet. */
    elsewhere,
    openElsewhere: () => {
      if (!writing.isWriting()) {
        setElsewhere(true);
      }
    },
    backFromElsewhere,
    pickElsewhere: (place: number | null) => {
      touch({ picked: place, brought: place });
      backFromElsewhere();
    },
  };
}
