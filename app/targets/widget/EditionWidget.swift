import SwiftUI
import WidgetKit

/// The widget of the edition, small and medium (RG-136, design D2, D8). The app asks every kind to
/// reload when it goes to the background (`ExtensionStorage.reloadWidget()`).
struct EditionWidget: Widget {
  static let kind = "EditionWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: Self.kind, provider: EditionProvider()) { entry in
      EditionWidgetView(entry: entry)
    }
    .configurationDisplayName(WidgetTexts.galleryName)
    .description(WidgetTexts.galleryDescription)
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

/// What a timeline knows, and when it was made: the texts are written for that instant.
struct EditionEntry: TimelineEntry {
  let date: Date
  let state: WidgetState
}

/// One entry per timeline, made from the server's answer or, without one, from what was kept; the
/// next timeline is asked at the time `RefreshSchedule` gives (design D8).
struct EditionProvider: TimelineProvider {
  func placeholder(in context: Context) -> EditionEntry {
    let now = Date()
    return EditionEntry(date: now, state: Placeholder.state(now: now))
  }

  /// The gallery and quick previews: what was kept, without asking the server.
  func getSnapshot(in context: Context, completion: @escaping (EditionEntry) -> Void) {
    let now = Date()
    let state = EditionFetcher.kept().map(WidgetState.received) ?? Placeholder.state(now: now)
    completion(EditionEntry(date: now, state: state))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<EditionEntry>) -> Void) {
    Task {
      let now = Date()
      let state = await EditionFetcher().fetch(now: now)
      completion(
        Timeline(
          entries: [EditionEntry(date: now, state: state)],
          policy: .after(RefreshSchedule.next(after: now))))
    }
  }
}
