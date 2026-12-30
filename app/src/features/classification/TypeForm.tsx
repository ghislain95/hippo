import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { CopyGate } from '@/features/offline/CopyGate';
import { listContentTypes } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { FormSection } from '@/ui/FormSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { Fold } from '@/ui/motion/Fold';
import { SheetScroll } from '@/ui/SheetScroll';
import { TextArea } from '@/ui/TextArea';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useLeaving } from '@/ui/useLeaving';

import { descriptionError } from './categoryChanges';
import { alertOf } from './problems';
import { ProposalBanner } from './ProposalBanner';
import {
  changedMembers,
  creationBody,
  fieldsOf,
  isNameValid,
  nameError,
  NEW_TYPE,
  type TypeFields,
} from './typeChanges';
import { useClassificationWrites } from './useClassificationWrites';
import { useCloseSheet } from './useCloseSheet';
import { useSheetWrite } from './useSheetWrite';
import { WritePending } from './WritePending';

type ContentType = components['schemas']['ContentType'];

type Props = {
  /** The key of the type edited; null creates one. */
  typeKey: string | null;
};

const NEW_TITLE = 'Nouveau type';
const EDIT_TITLE = 'Modifier';
const WHEN = "Quand l'utiliser (facultatif)";
const AI_READS = "Le nom et cette phrase sont lus par l'IA pour reconnaître ce type.";
const GENERIC_FICHES = 'Ses éléments prennent une fiche générique.';
const PROPOSAL = "Proposé par l'IA. Renommer l'accepte ; changer la phrase, non.";

/** The sheet that creates or edits a content type (content-type-create design D7). */
export function TypeForm({ typeKey }: Props) {
  return typeKey === null ? <TypeFormBody type={null} /> : <StoredTypeForm typeKey={typeKey} />;
}

/**
 * Edition starts from the copy as it was when the sheet opened: a sync meanwhile does not reset
 * what is typed.
 */
function StoredTypeForm({ typeKey }: { typeKey: string }) {
  const router = useRouter();
  const theme = useTheme();
  const types = useCopyQuery(['typeForm'], listContentTypes);
  const [opened, setOpened] = useState<{ type: ContentType | null } | null>(null);

  // Taken once, at the first fresh read of the copy, as the sheet of a category does.
  if (opened === null && types.settled && types.value !== undefined) {
    setOpened({ type: types.value.find(({ key }) => key === typeKey) ?? null });
  }

  if (opened !== null && opened.type !== null) {
    return <TypeFormBody type={opened.type} />;
  }
  return (
    <>
      <Stack.Screen
        options={{
          title: EDIT_TITLE,
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () => null,
        }}
      />
      <View style={{ padding: theme.spacing.xl }}>
        {types.unavailable ? (
          <CopyGate gate="unavailable" />
        ) : opened === null ? null : (
          <ThemedText color="textMuted">{alertOf({ kind: 'gone' }, 'type')?.title}</ThemedText>
        )}
      </View>
    </>
  );
}

function TypeFormBody({ type }: { type: ContentType | null }) {
  const router = useRouter();
  const theme = useTheme();
  const writes = useClassificationWrites();
  const close = useCloseSheet();
  const initial = type === null ? NEW_TYPE : fieldsOf(type);
  const [fields, setFields] = useState(initial);
  const write = useSheetWrite('type', type === null);

  const changed = changedMembers(initial, fields, write.unanswered);
  const isChanged = Object.keys(changed).length > 0;
  const leave = useLeaving({ holds: isChanged && !write.sending });
  // What an edition does not send is not checked: the server took it before.
  const checksName = type === null || 'name' in changed;
  const checksDescription = type === null || 'description' in changed;
  const nameSaid = (checksName ? nameError(fields.name) : null) ?? write.taken;
  const descriptionSaid = checksDescription ? descriptionError(fields.description) : null;
  useAnnounced(nameSaid);
  useAnnounced(descriptionSaid);
  const canSend =
    !writes.pending &&
    (!checksName || isNameValid(fields.name)) &&
    descriptionSaid === null &&
    (type === null || isChanged);
  const change = (next: Partial<TypeFields>) => setFields((now) => ({ ...now, ...next }));

  const submit = async () => {
    if (!canSend) {
      return;
    }
    await write.send({
      request: () =>
        type === null
          ? writes.createContentType(creationBody(fields))
          : writes.updateContentType({ key: type.key, body: changed }),
      members: type === null ? [] : Object.keys(changed),
      // In the words of the alert of a refused gesture.
      takenMessage: alertOf({ kind: 'nameTaken' }, 'type')?.title ?? '',
      leave: () => leave(close),
    });
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: type === null ? NEW_TITLE : EDIT_TITLE,
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () =>
            writes.pending ? (
              <ActivityIndicator
                accessibilityLabel="Envoi au serveur…"
                color={theme.colors.textMuted}
              />
            ) : (
              <HeaderButton
                label={type === null ? 'Créer' : 'Enregistrer'}
                bold
                disabled={!canSend}
                onPress={() => void submit()}
              />
            ),
        }}
      />
      <SheetScroll testID="type-form" refusals={write.refusals}>
        <Fold open={writes.pending} gap={theme.spacing.lg}>
          <WritePending pending={writes.pending} />
        </Fold>
        {type?.status === 'proposed' ? (
          <ProposalBanner text={PROPOSAL} reason={type.proposal_reason} />
        ) : null}
        <FormSection title="Nom" error={nameSaid}>
          <TextInput
            accessibilityLabel="Nom"
            accessibilityHint={nameSaid ?? undefined}
            value={fields.name}
            onChangeText={(name) => {
              write.forgetTaken();
              change({ name });
            }}
            editable={!write.sending}
            autoCapitalize="sentences"
            returnKeyType="done"
            style={{
              minHeight: theme.sizes.target,
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.md,
              fontSize: theme.textSizes.body,
              color: theme.colors.text,
            }}
          />
        </FormSection>
        <FormSection title={WHEN} error={descriptionSaid} footnote={AI_READS}>
          <TextArea
            label={WHEN}
            value={fields.description}
            onChangeText={(description) => change({ description })}
            error={descriptionSaid}
            rows={[2, 6]}
            disabled={write.sending}
          />
        </FormSection>
        {type?.has_template === true ? null : (
          <ThemedText
            size="caption"
            color="textMuted"
            style={{ marginHorizontal: theme.spacing.lg }}
          >
            {GENERIC_FICHES}
          </ThemedText>
        )}
      </SheetScroll>
    </>
  );
}
