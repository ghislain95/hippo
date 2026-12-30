import { Stack, usePreventRemove } from 'expo-router';
import { useReducer, useRef, useState, type ComponentRef } from 'react';
import { Alert, Keyboard, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { useCaptureActions } from '@/features/offline/useCaptures';
import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { FormSection } from '@/ui/FormSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useToast } from '@/ui/Toast';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';
import { useKeyboardHeight } from '@/ui/useKeyboardHeight';
import { useRevealFocused } from '@/ui/useRevealFocused';

import {
  captureForm,
  checkForm,
  EMPTY_FORM,
  holdsContent,
  type CaptureForm,
  type CaptureFormAction,
} from './captureForm';
import { FormSwap } from './FormSwap';
import { ImageForm } from './ImageForm';
import { kindIcons } from './kindIcons';
import { LinkForm } from './LinkForm';
import { NoteForm } from './NoteForm';
import { sayCapture } from './sayCapture';
import { captureTexts } from './texts';
import { usePhotoPicker } from './usePhotoPicker';

const KINDS: readonly SegmentOption<CaptureForm['kind']>[] = [
  { value: 'link', label: captureTexts.link, icon: kindIcons.link },
  { value: 'note', label: captureTexts.note, icon: kindIcons.note },
  { value: 'image', label: captureTexts.image, icon: kindIcons.image },
];

/**
 * The Capture sheet (C1 to C4, RG-01 to RG-10, app-capture design D11): a link, a note or an image,
 * kept on the iPhone by « Enregistrer », which closes the sheet without waiting for the network.
 * Closing it, « Annuler » and the swipe down alike, asks first while it holds something.
 */
export function CaptureScreen() {
  const theme = useTheme();
  const captures = useCaptureActions();
  const show = useToast();
  const close = useCloseSheet();
  const [form, dispatch] = useReducer(captureForm, EMPTY_FORM);
  const choosePhoto = usePhotoPicker(dispatch);
  const [leaving, setLeaving] = useState(false);
  // The ref stops a second press at once; the state, drawn a moment later, disables the sheet.
  const saving = useRef(false);
  const [keeping, setKeeping] = useState(false);
  const keyboardHeight = useKeyboardHeight();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const reveal = useRevealFocused(scroll, content);
  const asking = useRef(false);

  const { contentError, noteError, draft } = checkForm(form);
  useAnnounced(contentError);
  useAnnounced(noteError);

  const letClose = usePreventRemove(holdsContent(form) && !leaving, ({ repeat }) => {
    // Being kept, the capture closes the sheet itself; one question at a time.
    if (saving.current || asking.current) {
      return;
    }
    asking.current = true;
    Alert.alert(captureTexts.abandonTitle, undefined, [
      {
        text: captureTexts.goOn,
        style: 'cancel',
        onPress: () => {
          asking.current = false;
        },
      },
      {
        text: captureTexts.abandon,
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  const markSaving = (on: boolean) => {
    saving.current = on;
    setKeeping(on);
  };

  const save = () => {
    // A second press before the sheet closes must not make a second capture.
    if (draft === null || saving.current) {
      return;
    }
    markSaving(true);
    captures.capture(draft).then(
      (clientId) => {
        sayCapture({ clientId, isPrivate: draft.isPrivate }, captures, show);
        // Both: the prevention is lifted before the closing is asked (`usePreventRemove`).
        setLeaving(true);
        letClose();
        close();
      },
      () => {
        markSaving(false);
        Alert.alert(captureTexts.notKept, captureTexts.notKeptMessage);
      },
    );
  };

  // What is being kept was taken at the press: a later change (a paste iOS answers late, a switch
  // touched before the sheet is drawn disabled) must not be shown as captured.
  const change = (action: CaptureFormAction) => {
    if (!saving.current) {
      dispatch(action);
    }
  };

  const showForm = (kind: CaptureForm['kind']) => {
    if (saving.current) {
      return;
    }
    if (kind === 'image') {
      // No field of it takes the keyboard from the one that leaves, which would still be typed in.
      Keyboard.dismiss();
    }
    dispatch({ type: 'kind', kind });
    if (kind === 'image' && form.photo.kind !== 'chosen') {
      choosePhoto();
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <HeaderButton label={captureTexts.cancel} disabled={keeping} onPress={close} />
          ),
          headerRight: () => (
            <HeaderButton
              label={captureTexts.save}
              bold
              disabled={draft === null || keeping}
              onPress={save}
            />
          ),
        }}
      />
      <ScrollView
        ref={scroll}
        innerViewRef={content}
        testID="capture-scroll"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // `useRevealFocused` may ask an offset above 0, between the header and the top.
        scrollToOverflowEnabled
        onContentSizeChange={reveal}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        // The keyboard's height is added below the content, so that the capture note and « Privé »
        // scroll above it. Not `automaticallyAdjustKeyboardInsets`: at each move of the keyboard it
        // scrolls to an offset bounded by the list's own insets (`_keyboardWillChangeFrame:` then
        // `scrollTo:`, RCTScrollViewComponentView.mm), which ignore the one iOS adds for the header:
        // the top of the sheet went under it. A taller content leaves the offset alone.
        contentContainerStyle={{
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + keyboardHeight,
          gap: theme.spacing.md,
        }}
      >
        <FormSection>
          <View style={{ padding: theme.spacing.sm }}>
            <ChoiceSegment
              label={captureTexts.kinds}
              options={KINDS}
              selected={form.kind}
              onChange={showForm}
              disabled={keeping}
            />
          </View>
        </FormSection>
        <FormSwap kind={form.kind} gap={theme.spacing.md}>
          {form.kind === 'link' ? (
            <LinkForm
              url={form.url}
              onChangeUrl={(text) => change({ type: 'typed', field: 'url', text })}
              urlError={contentError}
              note={form.linkNote}
              onChangeNote={(text) => change({ type: 'typed', field: 'linkNote', text })}
              noteError={noteError}
              starters={!form.isPrivate}
              disabled={keeping}
            />
          ) : form.kind === 'note' ? (
            <NoteForm
              note={form.note}
              onChangeNote={(text) => change({ type: 'typed', field: 'note', text })}
              error={noteError}
              disabled={keeping}
            />
          ) : (
            <ImageForm
              photo={form.photo}
              choosing={form.choosing}
              onChoose={() => {
                if (!saving.current) {
                  choosePhoto();
                }
              }}
              photoError={contentError}
              note={form.imageNote}
              onChangeNote={(text) => change({ type: 'typed', field: 'imageNote', text })}
              noteError={noteError}
              starters={!form.isPrivate}
              disabled={keeping}
            />
          )}
        </FormSwap>
        <FormSection footnote={captureTexts.privateNote}>
          <View
            style={[
              styles.private,
              {
                gap: theme.spacing.md,
                minHeight: theme.sizes.target,
                paddingHorizontal: theme.spacing.lg,
                paddingVertical: theme.spacing.sm,
              },
            ]}
          >
            <Icon name="lock.fill" size="body" />
            {/* Read once, by the switch. */}
            <ThemedText accessible={false} style={styles.label}>
              {captureTexts.private}
            </ThemedText>
            <Switch
              accessibilityRole="switch"
              accessibilityLabel={captureTexts.private}
              value={form.isPrivate}
              trackColor={{ true: theme.colors.accent }}
              disabled={keeping}
              onValueChange={(isPrivate) => change({ type: 'private', isPrivate })}
            />
          </View>
        </FormSection>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  private: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  label: {
    flex: 1,
  },
});
