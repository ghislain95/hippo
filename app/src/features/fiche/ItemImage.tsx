import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ImageLoadEvent, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import type { components } from '@/api/schema.gen';
import { useImageArrival } from '@/features/covers/useImageArrival';
import { useFailedImage } from '@/features/offline/useFailedImage';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ON_PICTURE } from '@/ui/onPicture';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { assetSource } from './imageSource';
import type { Frame } from './editing/place';
import { drawnIn } from './imageStand';
import { ImageViewer } from './ImageViewer';
import { imageTexts } from './texts';

type Asset = components['schemas']['Asset'];

/** Without its size (HEIC, WebP), an image has a place of this ratio on the page, and is whole in it. */
const DEFAULT_RATIO = 4 / 3;

/** Of the place kept for an image that is not loaded: a square, as the share preview of a post. */
const TALLEST_PLACE = 1;

/**
 * The image of an item, on top of its fiche: the one captured (G5, design D15), or the share preview
 * of a post of Reddit (RG-154). Loaded on demand with the token; not loaded, it says so, and is
 * asked again after the next sync that succeeds; pressed, it is shown full screen (RG-45).
 */
export function ItemImage(props: { asset: Asset; label: string }) {
  return <OneImage key={props.asset.id} {...props} />;
}

function OneImage({ asset, label }: { asset: Asset; label: string }) {
  const theme = useTheme();
  const [failed, onError] = useFailedImage();
  const { onLoad, style: arriving } = useImageArrival(asset.id);
  /** Where it was in the window as it was pressed; null while it is not full screen. */
  const [full, setFull] = useState<{ from: Frame | null } | null>(null);
  /** The viewer has it: its place on the page is empty meanwhile. */
  const [taken, setTaken] = useState(false);
  const place = useRef<ViewInstance>(null);
  const source = useMemo(() => assetSource(asset.id), [asset.id]);
  /** Told by the image itself once loaded. Its place on the page keeps its own: the text does not move. */
  const [loaded, setLoaded] = useState<number | null>(null);
  const learn = ({ nativeEvent }: ImageLoadEvent) => {
    const told = ratioOf(nativeEvent.source);
    setLoaded((now) => now ?? told);
  };
  const known = ratioOf(asset);
  const ratio = known ?? DEFAULT_RATIO;
  const shape = known ?? loaded;
  const placeOf = useCallback(() => {
    const frame = frameOf(place.current);
    return frame === null || shape === null ? null : drawnIn(frame, shape);
  }, [shape]);

  if (failed) {
    return (
      <View
        style={[
          styles.missing,
          { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
        ]}
      >
        {/* The place of the image, so that it comes back without moving the text (RG-76), but never
            taller than a square: offline, a long screenshot would leave an empty screen before the
            text. A sibling of what is said, laid over it, and not its frame: a text taller than the
            place is not cut. */}
        <View
          testID="item-image-place"
          style={[styles.image, { aspectRatio: Math.max(ratio, TALLEST_PLACE) }]}
        />
        <View
          testID="item-image-missing"
          style={[styles.said, { gap: theme.spacing.sm, padding: theme.spacing.xl }]}
        >
          <Icon name="photo" size="heading" />
          <ThemedText size="callout" color="textMuted">
            {imageTexts.unavailable}
          </ThemedText>
        </View>
      </View>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={imageTexts.enlarge}
        onPress={() => {
          setTaken(false);
          setFull({ from: placeOf() });
        }}
        drop={ON_PICTURE}
        // Round as the image: its drop is cut like it.
        style={({ pressed }) => ({ borderRadius: theme.radius.card, opacity: pressed ? 0.6 : 1 })}
      >
        <View
          ref={place}
          collapsable={false}
          style={{ borderRadius: theme.radius.card, backgroundColor: theme.colors.surface }}
        >
          <Animated.Image
            testID="item-image"
            source={source}
            resizeMode="contain"
            onLoad={(event) => {
              learn(event);
              onLoad();
            }}
            onError={onError}
            style={[
              styles.image,
              { aspectRatio: ratio, borderRadius: theme.radius.card },
              arriving,
              // Its file may arrive once it is closed: the page has its image again whatever comes.
              taken && full !== null ? styles.taken : null,
            ]}
          />
        </View>
      </Pressable>
      <ImageViewer
        source={source}
        label={label}
        ratio={shape}
        visible={full !== null}
        from={full?.from ?? null}
        placeOf={placeOf}
        onLoad={(event) => {
          learn(event);
          setTaken(true);
        }}
        onClose={() => {
          setTaken(false);
          setFull(null);
        }}
      />
    </>
  );
}

/** Null when its size is not known. */
function ratioOf({ width, height }: Pick<Asset, 'width' | 'height'>): number | null {
  return width !== null && height !== null && width > 0 && height > 0 ? width / height : null;
}

/** Where it is in the window; null when that is not known. */
function frameOf(view: ViewInstance | null): Frame | null {
  const frame = view?.getBoundingClientRect();
  return frame === undefined || frame.width === 0 || frame.height === 0
    ? null
    : { x: frame.x, y: frame.y, width: frame.width, height: frame.height };
}

const styles = StyleSheet.create({
  taken: {
    opacity: 0,
  },
  image: {
    width: '100%',
  },
  missing: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  said: {
    alignItems: 'center',
    marginLeft: '-100%',
    width: '100%',
  },
});
