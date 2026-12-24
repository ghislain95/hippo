// What the picture of an item is made of, wherever it stands. Imported by tests only.
import { styleOf, within } from '@/testing/renderApp';

type Root = Parameters<typeof within>[0];

/** The picture is hidden from VoiceOver, so from the queries too. */
export const hidden = { includeHiddenElements: true };

/** What is drawn in the frame of `root`, first the lowest. */
export function pictureIn(root: Root) {
  const frame = within(root).getByTestId('cover', hidden);
  const surface = within(frame).getByTestId('ink-pattern', hidden).parent!;
  const layers = surface.children.flatMap((layer) => (typeof layer === 'string' ? [] : [layer]));
  const icons = frame.queryAll((node) => /SymbolModule/.test(node.type));
  const curves = within(frame).getByTestId('ink-pattern-image', hidden);
  const { tintColor, width, height, marginLeft, marginTop, transform } = styleOf(curves);
  return {
    /** `icon` for the symbol, which has no `testID`. */
    layers: layers.map((layer) => String(layer.props.testID ?? 'icon')),
    drawing: {
      fill: styleOf(surface).backgroundColor,
      symbols: icons.map((icon) => icon.props.name),
      icon: icons[0]?.props.tintColor,
      curves: tintColor,
      pattern: {
        source: curves.props.source,
        transform,
        /** The point of the curves at the middle of the frame, whatever their size. */
        centre: [-Number(marginLeft) / Number(width), -Number(marginTop) / Number(height)],
      },
      /** How wide the curves are drawn. */
      width: Number(width),
    },
  };
}
