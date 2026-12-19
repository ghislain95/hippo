import Foundation

@testable import WidgetCore

/// Editions, heads and instants built by the tests: titles are invented.
enum Build {
  /// The NO-BREAK SPACE the texts put between a number and its unit, and before « : ».
  static let nbsp = "\u{00A0}"

  /// An instant given as a wall-clock time in Paris: `paris("2026-12-19 07:00")`.
  static func paris(_ text: String) -> Date {
    instant(text, zone: "Europe/Paris")
  }

  /// An instant given as a wall-clock time in UTC.
  static func utc(_ text: String) -> Date {
    instant(text, zone: "UTC")
  }

  private static func instant(_ text: String, zone: String) -> Date {
    let parts = text.split(whereSeparator: { "- :".contains($0) }).compactMap { Int($0) }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: zone)!
    let components = DateComponents(
      year: parts[0], month: parts[1], day: parts[2], hour: parts[3], minute: parts[4])
    return calendar.date(from: components)!
  }

  static func state(_ id: Int64, read: Bool = false, dismissed: Bool = false) -> EditionStoryState {
    EditionStoryState(id: id, read: read, dismissed: dismissed)
  }

  static func head(
    _ date: String, madeAt: String? = nil, states: [EditionStoryState] = []
  ) -> EditionHead {
    EditionHead(date: date, madeAt: madeAt ?? "\(date)T05:12:00Z", storyStates: states)
  }

  static func story(
    _ id: Int64, _ title: String? = nil, importance: String? = nil, topic: String? = nil,
    follow: Bool = false
  ) -> EditionStory {
    EditionStory(
      id: id, title: title ?? "Événement \(id)", importance: importance, topic: topic,
      follow: follow ? EditionFollow(id: "01JF0000000000000000000000") : nil)
  }

  static func edition(
    _ date: String, madeAt: String? = nil, minutes: Int? = 6, sourcesFailed: Bool = false,
    followed: [EditionStory] = [], general: [EditionStory] = [], tech: [EditionStory] = []
  ) -> Edition {
    Edition(
      date: date, madeAt: madeAt ?? "\(date)T05:12:00Z", readingMinutes: minutes,
      sourcesFailed: sourcesFailed, followed: followed, general: general, tech: tech)
  }

  /// The head of an edition, with one state per event of it: unread unless listed.
  static func head(
    of edition: Edition, read: Set<Int64> = [], dismissed: Set<Int64> = []
  ) -> EditionHead {
    let stories = edition.followed + edition.general + edition.tech
    return EditionHead(
      date: edition.date, madeAt: edition.madeAt,
      storyStates: stories.map {
        state(
          $0.id, read: read.contains($0.id) || dismissed.contains($0.id),
          dismissed: dismissed.contains($0.id))
      })
  }

  /// An edition of `count` general events, numbered from 1.
  static func edition(
    _ date: String, madeAt: String? = nil, events count: Int, minutes: Int? = 6
  ) -> Edition {
    edition(
      date, madeAt: madeAt, minutes: minutes, general: (0..<count).map { story(Int64($0 + 1)) })
  }

  /// What the widget holds after a list and an edition were received at `receivedAt`.
  static func snapshot(
    _ edition: Edition, read: Set<Int64> = [], dismissed: Set<Int64> = [],
    receivedAt: Date
  ) -> Snapshot {
    Snapshot(
      receivedAt: receivedAt, heads: [head(of: edition, read: read, dismissed: dismissed)],
      edition: edition)
  }

  /// A server's answer.
  static func json<T: Encodable>(_ value: T, status: Int = 200) -> HTTPAnswer {
    .http(status: status, body: try! JSONEncoder().encode(value))
  }
}
