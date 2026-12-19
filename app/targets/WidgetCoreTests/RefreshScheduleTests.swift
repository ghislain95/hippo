import Foundation
import Testing

@testable import WidgetCore

/// Requirement: the widget refreshes on a schedule (RG-135, ADR-0049, design D8).
struct RefreshScheduleTests {
  @Test("Every 30 minutes in the morning")
  func every30MinutesInTheMorning() {
    #expect(
      RefreshSchedule.next(after: Build.paris("2026-12-19 05:00"))
        == Build.paris("2026-12-19 05:30"))
    #expect(
      RefreshSchedule.next(after: Build.paris("2026-12-19 11:59"))
        == Build.paris("2026-12-19 12:29"))
  }

  @Test("Every 2 hours otherwise")
  func every2HoursOtherwise() {
    #expect(
      RefreshSchedule.next(after: Build.paris("2026-12-19 12:00"))
        == Build.paris("2026-12-19 14:00"))
    #expect(
      RefreshSchedule.next(after: Build.paris("2026-12-19 23:00"))
        == Build.paris("2026-12-20 01:00"))
  }

  @Test("Not later than 05:00")
  func notLaterThan0500() {
    #expect(
      RefreshSchedule.next(after: Build.paris("2026-12-19 03:30"))
        == Build.paris("2026-12-19 05:00"))
    #expect(
      RefreshSchedule.next(after: Build.paris("2026-12-19 04:59"))
        == Build.paris("2026-12-19 05:00"))
  }

  @Test("the morning follows Paris time across a change of hour")
  func daylightSaving() {
    // 2027-03-28: clocks go from 02:00 to 03:00 in Paris.
    #expect(
      RefreshSchedule.next(after: Build.paris("2027-03-28 01:30"))
        == Build.paris("2027-03-28 04:30"))
    #expect(
      RefreshSchedule.next(after: Build.paris("2027-03-28 03:30"))
        == Build.paris("2027-03-28 05:00"))
  }
}
