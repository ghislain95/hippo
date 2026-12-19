import Foundation

/// When the widget asks its next timeline (RG-135, design D8): 30 minutes later from 05:00 to noon
/// in Paris, else 2 hours later but no later than the next 05:00. iOS may space them more.
enum RefreshSchedule {
  static let morning: TimeInterval = 30 * 60
  static let otherwise: TimeInterval = 2 * 3600

  static func next(after now: Date) -> Date {
    let minutes = ParisTime.minutes(of: now)
    if minutes >= EditionChoice.awaitedFrom && minutes < EditionChoice.noon {
      return now.addingTimeInterval(morning)
    }
    return min(now.addingTimeInterval(otherwise), ParisTime.nextFive(after: now))
  }
}
