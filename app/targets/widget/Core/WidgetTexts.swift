import Foundation

/// The French texts of the widget (RG-135, design D6), written as the app writes its own: a
/// NO-BREAK SPACE between a number and its unit and before « : » (`features/edition/texts.ts`).
/// Each count has a shown form and a spoken one, for VoiceOver.
enum WidgetTexts {
  static let nbsp = "\u{00A0}"

  static let todayLabel = "Édition du jour"
  static let yesterdayLabel = "Édition d'hier"
  static let allRead = "Tout est lu"
  static let allReadLong = "Tout est lu. Rien de nouveau avant demain matin."
  /// Over yesterday's edition, today's may still come: nothing is said of tomorrow.
  static let allReadPast = "Tout est lu."
  static let calmDay = "Un jour calme\(nbsp): rien à raconter."
  static let sourcesFailed = "Les sources n'ont pas pu être lues."
  static let noEdition = "Pas d'édition"
  static let unreachable = "Serveur injoignable"
  static let refused = "Accès refusé"
  static let notYetThere = "Celle du jour n'est pas encore là"
  static let noneToday = "Pas d'édition aujourd'hui"
  static let followed = "Tu suis"
  static let major = "Majeur"
  static let important = "Important"
  /// The name and the description the widget gallery shows.
  static let galleryName = "Édition du matin"
  static let galleryDescription = "Ce qui reste à lire de l'édition du jour."

  private static let months = [
    "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre",
    "octobre", "novembre", "décembre",
  ]

  /// « Édition du 19 décembre », for the medium widget; « Édition du jour » for a day it cannot
  /// read.
  static func mediumLabel(day: String) -> String {
    dayName(day).map { "Édition du \($0)" } ?? todayLabel
  }

  /// « 19 décembre », « 1er décembre ».
  static func dayName(_ day: String) -> String? {
    guard let parts = ParisTime.parts(of: day) else { return nil }
    let number = parts.day == 1 ? "1er" : String(parts.day)
    return "\(number) \(months[parts.month - 1])"
  }

  static func unreadUnit(_ count: Int) -> String {
    count < 2 ? "non lue" : "non lues"
  }

  /// « 5 non lues ».
  static func unread(_ count: Int) -> Text {
    Text(
      shown: "\(count)\(nbsp)\(unreadUnit(count))", spoken: "\(count) \(unreadUnit(count))")
  }

  /// « 6 min », spoken « 6 minutes ».
  static func minutes(_ count: Int) -> Text {
    Text(shown: "\(count)\(nbsp)min", spoken: "\(count) \(count < 2 ? "minute" : "minutes")")
  }

  /// « Aucun événement », « 1 événement », « 9 événements », as the app writes them.
  static func events(_ count: Int) -> Text {
    let text =
      count == 0 ? "Aucun événement" : "\(count) \(count < 2 ? "événement" : "événements")"
    return Text(shown: text, spoken: text)
  }

  /// How long ago the kept state was received: « à l'instant », « il y a 5 min », « il y a 2 h »
  /// (rounded down), « il y a 3 j ».
  static func age(since received: Date, now: Date) -> String {
    ageText(since: received, now: now).shown
  }

  /// The same, spoken: « il y a 2 heures ».
  static func spokenAge(since received: Date, now: Date) -> String {
    ageText(since: received, now: now).spoken
  }

  static func ageText(since received: Date, now: Date) -> Text {
    let seconds = Int(now.timeIntervalSince(received).rounded(.down))
    func ago(_ value: Int, _ short: String, _ one: String, _ many: String) -> Text {
      Text(
        shown: "il y a \(value)\(nbsp)\(short)",
        spoken: "il y a \(value) \(value < 2 ? one : many)")
    }
    switch seconds {
    case ..<60:
      return Text(shown: "à l'instant", spoken: "à l'instant")
    case ..<3600:
      return ago(seconds / 60, "min", "minute", "minutes")
    case ..<(24 * 3600):
      return ago(seconds / 3600, "h", "heure", "heures")
    default:
      return ago(seconds / (24 * 3600), "j", "jour", "jours")
    }
  }

  /// A text as shown, and as VoiceOver reads it.
  struct Text: Equatable, Sendable {
    let shown: String
    let spoken: String

    init(shown: String, spoken: String) {
      self.shown = shown
      self.spoken = spoken
    }

    init(_ both: String) {
      self.init(shown: both, spoken: both)
    }
  }
}
