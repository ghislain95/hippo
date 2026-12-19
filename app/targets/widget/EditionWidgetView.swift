import SwiftUI
import WidgetKit

/// The widget, laid out from the content `Core` writes (`WidgetContent`), after the mockups
/// (option A, design D6, D9). Colours come from the colour sets generated from the app's tokens;
/// texts use SwiftUI text styles, which follow Dynamic Type within the widget's fixed size, and
/// truncate. A tap anywhere opens Aujourd'hui; in the medium size, a tap on a title opens its event.
struct EditionWidgetView: View {
  let entry: EditionEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    Group {
      switch family {
      case .systemMedium:
        MediumView(content: WidgetContent.medium(entry.state, now: entry.date))
      default:
        SmallView(content: WidgetContent.small(entry.state, now: entry.date))
      }
    }
    .foregroundStyle(Color("text"))
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .containerBackground(Color("surface"), for: .widget)
    .widgetURL(WidgetLinks.today)
  }
}

/// The count of unread events, or the sentence of the state, under the label.
private struct SmallView: View {
  let content: SmallContent

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      EditionLabel(text: content.label)
      Spacer(minLength: 4)
      MainText(main: content.main)
      if let foot = content.foot {
        MarkedLine(text: foot, mark: content.footMark, lineLimit: 2)
          .padding(.top, 6)
      }
    }
    // One sentence for VoiceOver: « Édition du jour, 5 non lues, 6 minutes, 9 événements ».
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(content.accessibilityLabel)
  }
}

/// The label and the counts, then the first three unread events, or the sentence of the state.
private struct MediumView: View {
  let content: MediumContent

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        EditionLabel(text: content.label)
          .layoutPriority(1)
        Spacer(minLength: 0)
        if let header = content.header {
          MarkedLine(text: header, mark: content.headerMark, lineLimit: 1)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(content.accessibilityLabel)

      switch content.body {
      case .rows(let rows):
        // As many of the three as the text size lets fit, the first ones first.
        ViewThatFits(in: .vertical) {
          EventRows(rows: Array(rows.prefix(3)))
          EventRows(rows: Array(rows.prefix(2)))
          EventRows(rows: Array(rows.prefix(1)))
        }
        .frame(maxHeight: .infinity, alignment: .top)
      case .message(let message):
        Text(message)
          .font(.subheadline)
          .foregroundStyle(Color("textMuted"))
          .lineLimit(3)
          .frame(maxHeight: .infinity, alignment: .leading)
      case .count(let main):
        VStack(alignment: .leading, spacing: 0) {
          Spacer(minLength: 0)
          MainText(main: main)
        }
        .frame(maxHeight: .infinity, alignment: .bottomLeading)
        .accessibilityElement(children: .combine)
      }

      if let foot = content.foot {
        MarkedLine(text: foot, mark: content.footMark, lineLimit: 1)
      }
    }
  }
}

/// « Édition du jour », in the accent colour, after the edition's symbol.
private struct EditionLabel: View {
  let text: String

  var body: some View {
    HStack(spacing: 4) {
      Image(systemName: "newspaper.fill")
        .imageScale(.small)
        .accessibilityHidden(true)
      Text(text)
        .lineLimit(1)
    }
    .font(.caption.weight(.semibold))
    .foregroundStyle(Color("accent"))
  }
}

/// The big count and its unit, or a sentence.
private struct MainText: View {
  let main: Main
  @ScaledMetric(relativeTo: .largeTitle) private var countSize: CGFloat = 46

  var body: some View {
    switch main {
    case .count(let count, let unit):
      VStack(alignment: .leading, spacing: 2) {
        Text(count)
          .font(.system(size: countSize, weight: .bold))
          .minimumScaleFactor(0.5)
          .lineLimit(1)
        Text(unit)
          .font(.subheadline.weight(.semibold))
          .lineLimit(1)
      }
    case .text(let text):
      Text(text)
        .font(.title3.weight(.bold))
        .minimumScaleFactor(0.7)
        .lineLimit(3)
    }
  }
}

/// A muted line, after the symbol of its mark: offline for an age, a clock for the awaited line.
private struct MarkedLine: View {
  let text: String
  let mark: Mark?
  let lineLimit: Int

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      if let mark {
        Image(systemName: mark == .offline ? "wifi.slash" : "clock")
          .imageScale(.small)
          .accessibilityHidden(true)
      }
      Text(text)
        .lineLimit(lineLimit)
    }
    .font(.caption)
    .foregroundStyle(Color("textMuted"))
  }
}

/// The listed events, each a link to its screen, with a hairline between them.
private struct EventRows: View {
  let rows: [ListedEvent]
  @Environment(\.displayScale) private var displayScale

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
        if index > 0 {
          Rectangle()
            .fill(Color("border"))
            .frame(height: 1 / displayScale)
            .padding(.leading, 12)
            .accessibilityHidden(true)
        }
        Link(destination: row.link) {
          EventRow(row: row)
        }
      }
    }
  }
}

/// An unread event: its dot, its overline, its title on one line.
private struct EventRow: View {
  let row: ListedEvent

  var body: some View {
    HStack(alignment: .center, spacing: 6) {
      Circle()
        .fill(Color("accent"))
        .frame(width: 6, height: 6)
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 0) {
        if let overline = row.overline {
          Text(overline)
            .font(.caption2)
            .foregroundStyle(Color("textMuted"))
            .lineLimit(1)
        }
        Text(row.title)
          .font(.footnote.weight(.semibold))
          .foregroundStyle(Color("text"))
          .lineLimit(1)
          .truncationMode(.tail)
      }
    }
    .padding(.vertical, 2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
    // One element for VoiceOver: « Majeur, <title> ».
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.accessibilityLabel)
  }
}
