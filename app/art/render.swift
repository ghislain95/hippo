// Draws SVG files to pixels, with AppKit. Called by build.mjs, with the path of a JSON file: what to
// draw, and where to write it, as rows of premultiplied RGBA from the top.
import AppKit

struct Drawing: Decodable {
  let svg: String
  let pixels: String
  let width: Int
  let height: Int
}

struct NotDrawn: Error {
  let svg: String
}

let list = URL(fileURLWithPath: CommandLine.arguments[1])

for drawing in try JSONDecoder().decode([Drawing].self, from: Data(contentsOf: list)) {
  let (width, height) = (drawing.width, drawing.height)
  guard
    let image = NSImage(contentsOfFile: drawing.svg),
    let space = CGColorSpace(name: CGColorSpace.sRGB),
    let context = CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
      space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
  else { throw NotDrawn(svg: drawing.svg) }

  NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
  image.draw(in: NSRect(x: 0, y: 0, width: width, height: height))

  guard let data = context.data else { throw NotDrawn(svg: drawing.svg) }
  try Data(bytes: data, count: width * height * 4)
    .write(to: URL(fileURLWithPath: drawing.pixels))
}
