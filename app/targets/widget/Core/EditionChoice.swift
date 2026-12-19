import Foundation

/// What the widget says of the edition of the day while it shows the one of the day before.
enum Awaited: Equatable, Sendable {
  /// From 05:00 to 11:59 in Paris.
  case notYetThere
  /// From noon: the NAS makes no edition any more (RG-114).
  case noneToday

  var text: String {
    switch self {
    case .notYetThere: WidgetTexts.notYetThere
    case .noneToday: WidgetTexts.noneToday
    }
  }
}

/// The edition the widget shows, and the line it adds.
struct Shown: Equatable, Sendable {
  enum Day: Equatable, Sendable {
    case today
    case yesterday
  }

  let head: EditionHead
  let day: Day
  let awaited: Awaited?
}

/// Which edition Aujourd'hui would show (RG-122, RG-135, design D5): the one of the day in Paris,
/// else the one of the day before; with neither, none. A simpler form of the app's `blockState`:
/// no 06:15 promise, no « late ».
enum EditionChoice {
  static let awaitedFrom = 5 * 60
  static let noon = 12 * 60

  static func shown(_ heads: [EditionHead], now: Date) -> Shown? {
    let today = ParisTime.day(of: now)
    if let head = heads.first(where: { $0.date == today }) {
      return Shown(head: head, day: .today, awaited: nil)
    }
    let yesterday = ParisTime.dayBefore(now)
    guard let head = heads.first(where: { $0.date == yesterday }) else { return nil }
    let minutes = ParisTime.minutes(of: now)
    let awaited: Awaited? =
      minutes < awaitedFrom ? nil : minutes < noon ? .notYetThere : .noneToday
    return Shown(head: head, day: .yesterday, awaited: awaited)
  }
}
