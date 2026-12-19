import Foundation
import Testing

@testable import WidgetCore

/// Requirement: the widget shows the edition Aujourd'hui would show (RG-122, RG-124, RG-135,
/// design D5).
struct EditionChoiceTests {
  private let both = [Build.head("2026-12-19"), Build.head("2026-12-18")]
  private let yesterdayOnly = [Build.head("2026-12-18")]

  @Test("The edition of the day is shown")
  func theEditionOfTheDayIsShown() throws {
    let shown = try #require(EditionChoice.shown(both, now: Build.paris("2026-12-19 07:00")))

    #expect(shown.head.date == "2026-12-19")
    #expect(shown.day == .today)
    #expect(shown.awaited == nil)
  }

  @Test("Yesterday's edition before 05:00 says nothing of today's")
  func yesterdaysEditionBefore0500SaysNothingOfTodays() throws {
    let shown = try #require(
      EditionChoice.shown(yesterdayOnly, now: Build.paris("2026-12-19 04:59")))

    #expect(shown.head.date == "2026-12-18")
    #expect(shown.day == .yesterday)
    #expect(shown.awaited == nil)
  }

  @Test("Yesterday's edition in the morning says today's is not there yet")
  func yesterdaysEditionInTheMorningSaysTodaysIsNotThereYet() throws {
    let shown = try #require(
      EditionChoice.shown(yesterdayOnly, now: Build.paris("2026-12-19 05:00")))

    #expect(shown.head.date == "2026-12-18")
    #expect(shown.awaited == .notYetThere)
    #expect(shown.awaited?.text == "Celle du jour n'est pas encore là")
    #expect(
      EditionChoice.shown(yesterdayOnly, now: Build.paris("2026-12-19 11:59"))?.awaited
        == .notYetThere)
  }

  @Test("Yesterday's edition after noon says there is none today")
  func yesterdaysEditionAfterNoonSaysThereIsNoneToday() throws {
    let shown = try #require(
      EditionChoice.shown(yesterdayOnly, now: Build.paris("2026-12-19 12:00")))

    #expect(shown.head.date == "2026-12-18")
    #expect(shown.awaited == .noneToday)
    #expect(shown.awaited?.text == "Pas d'édition aujourd'hui")
  }

  @Test("An older edition is not shown")
  func anOlderEditionIsNotShown() {
    let heads = [Build.head("2026-12-17")]

    #expect(EditionChoice.shown(heads, now: Build.paris("2026-12-19 08:00")) == nil)
  }

  @Test("The day turns at midnight in Paris, not in UTC")
  func theDayTurnsAtMidnightInParisNotInUTC() throws {
    let now = Build.utc("2026-12-18 23:30")

    #expect(try #require(EditionChoice.shown(both, now: now)).head.date == "2026-12-19")
    #expect(ParisTime.day(of: now) == "2026-12-19")
  }

  @Test("the day before in Paris crosses months and years")
  func dayBefore() {
    #expect(ParisTime.dayBefore(Build.paris("2027-01-01 08:00")) == "2026-12-31")
    #expect(ParisTime.dayBefore(Build.paris("2026-03-01 08:00")) == "2026-02-28")
  }
}
