import Foundation

/// What a timeline knows (design D4): what was just received, what was kept when the server could
/// not be reached (nil before any answer), or a refused token.
enum WidgetState: Equatable, Sendable {
  case received(Snapshot)
  case unreachable(Snapshot?)
  case refused
}

/// A small sign before a line; the view picks the symbol.
enum Mark: Equatable, Sendable {
  /// The server could not be reached: the line says since when.
  case offline
  /// The edition of the day is not there.
  case awaited
}

/// The main text of the small widget: a count with its unit, or a sentence.
enum Main: Equatable, Sendable {
  case count(String, unit: String)
  case text(String)
}

/// The small widget, laid out by the view as it is.
struct SmallContent: Equatable, Sendable {
  let label: String
  let main: Main
  let foot: String?
  let footMark: Mark?
  /// The whole widget, read as one sentence.
  let accessibilityLabel: String
  let link: URL
}

/// The body of the medium widget.
enum MediumBody: Equatable, Sendable {
  case rows([ListedEvent])
  case message(String)
  /// The count of the small widget, when the titles are not known.
  case count(Main)
}

/// The medium widget, laid out by the view as it is.
struct MediumContent: Equatable, Sendable {
  let label: String
  /// Right of the label.
  let header: String?
  let headerMark: Mark?
  let body: MediumBody
  let foot: String?
  let footMark: Mark?
  /// The label and the header, read as one element.
  let accessibilityLabel: String
  /// Anywhere but a listed event.
  let link: URL
}

/// What each size shows in each state, and in which priority (RG-136, design D6).
enum WidgetContent {
  static func small(_ state: WidgetState, now: Date) -> SmallContent {
    let situation = Situation(state, now: now)
    let label =
      situation.shown?.day == .yesterday ? WidgetTexts.yesterdayLabel : WidgetTexts.todayLabel
    let main = situation.main
    let foot: (WidgetTexts.Text, Mark?)? =
      if situation.blocked != nil {
        nil
      } else if let age = situation.age {
        (age, .offline)
      } else if let awaited = situation.shown?.awaited {
        (WidgetTexts.Text(awaited.text), .awaited)
      } else if let reading = situation.reading, reading.events > 0 {
        (
          situation.joined([
            reading.minutes.map(WidgetTexts.minutes), WidgetTexts.events(reading.events),
          ]), nil
        )
      } else {
        nil
      }
    let spokenMain =
      switch main {
      case .count(let count, let unit): "\(count) \(unit)"
      case .text(let text): text
      }
    return SmallContent(
      label: label, main: main, foot: foot?.0.shown, footMark: foot?.1,
      accessibilityLabel: [label, spokenMain, foot?.0.spoken].compactMap { $0 }.joined(
        separator: ", "),
      link: WidgetLinks.today)
  }

  static func medium(_ state: WidgetState, now: Date) -> MediumContent {
    let situation = Situation(state, now: now)
    let label =
      situation.shown?.day == .yesterday
      ? WidgetTexts.yesterdayLabel
      : WidgetTexts.mediumLabel(day: situation.shown?.head.date ?? ParisTime.day(of: now))

    var header: WidgetTexts.Text?
    if situation.blocked == nil {
      let reading = situation.reading
      let lead: WidgetTexts.Text? =
        if let reading, reading.unread > 0 {
          WidgetTexts.unread(reading.unread)
        } else if let reading, reading.events > 0 {
          WidgetTexts.events(reading.events)
        } else {
          nil
        }
      let tail: WidgetTexts.Text? =
        situation.age
        ?? reading.flatMap { $0.unread > 0 ? $0.minutes.map(WidgetTexts.minutes) : nil }
      header = lead == nil && tail == nil ? nil : situation.joined([lead, tail])
    }

    let body: MediumBody =
      if let blocked = situation.blocked {
        .message(blocked)
      } else if let reading = situation.reading {
        if reading.events == 0 {
          .message(situation.emptyText)
        } else if reading.unread == 0 {
          .message(
            situation.shown?.day == .yesterday ? WidgetTexts.allReadPast : WidgetTexts.allReadLong)
        } else if reading.listed.isEmpty {
          .count(situation.main)
        } else {
          .rows(reading.listed)
        }
      } else {
        .message(WidgetTexts.noEdition)
      }

    let awaited = situation.blocked == nil ? situation.shown?.awaited : nil
    return MediumContent(
      label: label, header: header?.shown,
      headerMark: header != nil && situation.age != nil ? .offline : nil,
      body: body, foot: awaited?.text, footMark: awaited == nil ? nil : .awaited,
      accessibilityLabel: [label, header?.spoken].compactMap { $0 }.joined(separator: ", "),
      link: WidgetLinks.today)
  }

  /// What the state says once read at `now`.
  private struct Situation {
    /// The whole message when nothing else can be said: a refused token, or nothing ever received.
    let blocked: String?
    let shown: Shown?
    let reading: EditionReading?
    /// Since when the kept state was received, when the server could not be reached.
    let age: WidgetTexts.Text?

    init(_ state: WidgetState, now: Date) {
      let snapshot: Snapshot?
      switch state {
      case .refused:
        blocked = WidgetTexts.refused
        snapshot = nil
        age = nil
      case .unreachable(nil):
        blocked = WidgetTexts.unreachable
        snapshot = nil
        age = nil
      case .unreachable(let kept?):
        blocked = nil
        snapshot = kept
        age = WidgetTexts.ageText(since: kept.receivedAt, now: now)
      case .received(let received):
        blocked = nil
        snapshot = received
        age = nil
      }
      shown = snapshot.flatMap { EditionChoice.shown($0.heads, now: now) }
      reading = shown.map { EditionReading(head: $0.head, edition: snapshot?.edition) }
    }

    /// What an edition without events says (RG-114); without the edition, only that it has none.
    var emptyText: String {
      guard let edition = reading?.edition else { return WidgetTexts.events(0).shown }
      return edition.sourcesFailed ? WidgetTexts.sourcesFailed : WidgetTexts.calmDay
    }

    var main: Main {
      if let blocked { return .text(blocked) }
      guard let reading else { return .text(WidgetTexts.noEdition) }
      if reading.events == 0 { return .text(emptyText) }
      if reading.unread == 0 { return .text(WidgetTexts.allRead) }
      return .count(String(reading.unread), unit: WidgetTexts.unreadUnit(reading.unread))
    }

    /// « 6 min · 9 événements », spoken « 6 minutes, 9 événements ».
    func joined(_ parts: [WidgetTexts.Text?]) -> WidgetTexts.Text {
      let present = parts.compactMap { $0 }
      return WidgetTexts.Text(
        shown: present.map(\.shown).joined(separator: " · "),
        spoken: present.map(\.spoken).joined(separator: ", "))
    }
  }
}
