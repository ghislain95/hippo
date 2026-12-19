import Foundation

/// The days and hours of the editions, in Paris whatever the zone of the iPhone (design D5).
enum ParisTime {
  static let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone =
      TimeZone(identifier: "Europe/Paris") ?? TimeZone(secondsFromGMT: 3600) ?? .current
    return calendar
  }()

  /// The day of `date` in Paris, as the contract writes it: `2026-12-19`.
  static func day(of date: Date) -> String {
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    let year = parts.year ?? 0
    let month = parts.month ?? 0
    let day = parts.day ?? 0
    return "\(padded(year, 4))-\(padded(month, 2))-\(padded(day, 2))"
  }

  /// The day before the one of `date`, in Paris.
  static func dayBefore(_ date: Date) -> String {
    let start = calendar.startOfDay(for: date)
    let before = calendar.date(byAdding: .day, value: -1, to: start) ?? start
    return day(of: before)
  }

  /// Minutes since midnight in Paris: 05:00 is 300.
  static func minutes(of date: Date) -> Int {
    let parts = calendar.dateComponents([.hour, .minute], from: date)
    return (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
  }

  /// The first 05:00 in Paris after `date`.
  static func nextFive(after date: Date) -> Date {
    calendar.nextDate(
      after: date, matching: DateComponents(hour: 5, minute: 0, second: 0),
      matchingPolicy: .nextTime) ?? date.addingTimeInterval(24 * 3600)
  }

  /// Day, month and year of a contract day; nil when it is not one.
  static func parts(of day: String) -> (year: Int, month: Int, day: Int)? {
    let fields = day.split(separator: "-", omittingEmptySubsequences: false)
    guard fields.count == 3, fields[0].count == 4, fields[1].count == 2, fields[2].count == 2,
      let year = Int(fields[0]), let month = Int(fields[1]), let dayOfMonth = Int(fields[2]),
      (1...12).contains(month), (1...31).contains(dayOfMonth)
    else { return nil }
    return (year, month, dayOfMonth)
  }

  private static func padded(_ value: Int, _ width: Int) -> String {
    let digits = String(value)
    return String(repeating: "0", count: max(0, width - digits.count)) + digits
  }
}
