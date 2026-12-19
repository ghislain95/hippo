import Foundation
import Testing

@testable import WidgetCore

/// Requirement: each state of the widget has its text (RG-114, RG-122, RG-136, design D6).
struct ContentTests {
  private let nbsp = Build.nbsp
  private let morning = Build.paris("2026-12-19 08:00")

  /// The edition of the day with `count` events, the first `read` of them read.
  private func today(events count: Int, read: Int, minutes: Int? = 6) -> WidgetState {
    let edition = Build.edition("2026-12-19", events: count, minutes: minutes)
    return .received(
      Build.snapshot(edition, read: Set((0..<read).map { Int64($0 + 1) }), receivedAt: morning))
  }

  @Test("Unread count, minutes and events")
  func unreadCountMinutesAndEvents() {
    let small = WidgetContent.small(today(events: 9, read: 4), now: morning)

    #expect(small.label == "Édition du jour")
    #expect(small.main == .count("5", unit: "non lues"))
    #expect(small.foot == "6\(nbsp)min · 9 événements")
    #expect(small.footMark == nil)
    #expect(small.accessibilityLabel == "Édition du jour, 5 non lues, 6 minutes, 9 événements")
    #expect(small.link == WidgetLinks.today)
  }

  @Test("One unread event")
  func oneUnreadEvent() {
    let small = WidgetContent.small(today(events: 1, read: 0, minutes: 1), now: morning)

    #expect(small.main == .count("1", unit: "non lue"))
    #expect(small.foot == "1\(nbsp)min · 1 événement")
    #expect(small.accessibilityLabel == "Édition du jour, 1 non lue, 1 minute, 1 événement")
  }

  @Test("Nothing left to read")
  func nothingLeftToRead() {
    let edition = Build.edition("2026-12-19", events: 9)
    let state = WidgetState.received(
      Build.snapshot(edition, read: [1, 2, 3, 4, 5, 6, 7], dismissed: [8, 9], receivedAt: morning))

    let small = WidgetContent.small(state, now: morning)
    let medium = WidgetContent.medium(state, now: morning)

    #expect(small.main == .text("Tout est lu"))
    #expect(small.foot == "6\(nbsp)min · 9 événements")
    #expect(medium.body == .message("Tout est lu. Rien de nouveau avant demain matin."))
    #expect(medium.header == "9 événements")
  }

  @Test("Nothing left to read in yesterday's edition says nothing of tomorrow")
  func nothingLeftToReadYesterday() {
    let edition = Build.edition("2026-12-18", events: 2)
    let state = WidgetState.received(
      Build.snapshot(edition, read: [1, 2], receivedAt: morning))

    let medium = WidgetContent.medium(state, now: morning)

    #expect(medium.body == .message("Tout est lu."))
  }

  @Test("Empty list without its edition says it has no event")
  func emptyListWithoutItsEdition() {
    let state = WidgetState.received(
      Snapshot(receivedAt: morning, heads: [Build.head("2026-12-19")], edition: nil))

    #expect(WidgetContent.small(state, now: morning).main == .text("Aucun événement"))
    #expect(WidgetContent.medium(state, now: morning).body == .message("Aucun événement"))
  }

  @Test("No reading time")
  func noReadingTime() {
    let small = WidgetContent.small(today(events: 9, read: 4, minutes: nil), now: morning)
    let medium = WidgetContent.medium(today(events: 9, read: 4, minutes: nil), now: morning)

    #expect(small.foot == "9 événements")
    #expect(small.accessibilityLabel == "Édition du jour, 5 non lues, 9 événements")
    #expect(medium.header == "5\(nbsp)non lues")
  }

  @Test("The medium header names the day")
  func theMediumHeaderNamesTheDay() {
    let now = Build.paris("2026-12-01 09:00")
    let edition = Build.edition(
      "2026-12-01", minutes: 4, general: [Build.story(1), Build.story(2)])
    let state = WidgetState.received(Build.snapshot(edition, receivedAt: now))

    let medium = WidgetContent.medium(state, now: now)

    #expect(medium.label == "Édition du 1er décembre")
    #expect(medium.header == "2\(nbsp)non lues · 4\(nbsp)min")
    #expect(medium.headerMark == nil)
    #expect(medium.accessibilityLabel == "Édition du 1er décembre, 2 non lues, 4 minutes")
    #expect(medium.link == WidgetLinks.today)
  }

  @Test("Empty edition, calm day or failed sources")
  func emptyEditionCalmDayOrFailedSources() {
    let calm = Build.edition("2026-12-19", minutes: nil)
    let failed = Build.edition("2026-12-19", minutes: nil, sourcesFailed: true)
    let calmState = WidgetState.received(Build.snapshot(calm, receivedAt: morning))
    let failedState = WidgetState.received(Build.snapshot(failed, receivedAt: morning))

    #expect(
      WidgetContent.small(calmState, now: morning).main
        == .text("Un jour calme\(nbsp): rien à raconter."))
    #expect(
      WidgetContent.medium(calmState, now: morning).body
        == .message("Un jour calme\(nbsp): rien à raconter."))
    #expect(
      WidgetContent.small(failedState, now: morning).main
        == .text("Les sources n'ont pas pu être lues."))
    #expect(
      WidgetContent.medium(failedState, now: morning).body
        == .message("Les sources n'ont pas pu être lues."))
    #expect(WidgetContent.small(calmState, now: morning).foot == nil)
    #expect(WidgetContent.medium(calmState, now: morning).header == nil)
  }

  @Test("No edition")
  func noEdition() {
    let state = WidgetState.received(
      Snapshot(receivedAt: morning, heads: [Build.head("2026-12-16")], edition: nil))

    let small = WidgetContent.small(state, now: morning)
    let medium = WidgetContent.medium(state, now: morning)

    #expect(small.main == .text("Pas d'édition"))
    #expect(small.foot == nil)
    #expect(medium.body == .message("Pas d'édition"))
    #expect(medium.label == "Édition du 19 décembre")
  }

  @Test("the medium widget lists the first three unread, each with its overline and its link")
  func mediumRows() throws {
    let edition = Build.edition(
      "2026-12-19",
      followed: [Build.story(1, "Suite", follow: true)],
      general: [Build.story(2, "Séisme", importance: "major"), Build.story(3, "Vote")],
      tech: [Build.story(4, "Swift 6.3", topic: "Swift")])
    let state = WidgetState.received(Build.snapshot(edition, receivedAt: morning))

    let medium = WidgetContent.medium(state, now: morning)

    guard case .rows(let rows) = medium.body else {
      Issue.record("expected rows, got \(medium.body)")
      return
    }
    #expect(rows.map(\.title) == ["Suite", "Séisme", "Vote"])
    #expect(rows.map(\.overline) == ["Tu suis", "Majeur", nil])
    #expect(rows.map(\.accessibilityLabel) == ["Tu suis, Suite", "Majeur, Séisme", "Vote"])
    #expect(rows[1].link == WidgetLinks.event(date: "2026-12-19", id: 2))
    #expect(medium.header == "4\(nbsp)non lues · 6\(nbsp)min")
  }

  @Test("yesterday's edition is labelled « Édition d'hier », with the awaited line in its foot")
  func yesterdayWithTheAwaitedLine() {
    let edition = Build.edition("2026-12-18", events: 3, minutes: 2)
    let state = WidgetState.received(Build.snapshot(edition, read: [1], receivedAt: morning))

    let small = WidgetContent.small(state, now: morning)
    let medium = WidgetContent.medium(state, now: morning)

    #expect(small.label == "Édition d'hier")
    #expect(small.main == .count("2", unit: "non lues"))
    #expect(small.foot == "Celle du jour n'est pas encore là")
    #expect(small.footMark == .awaited)
    #expect(
      small.accessibilityLabel
        == "Édition d'hier, 2 non lues, Celle du jour n'est pas encore là")
    #expect(medium.label == "Édition d'hier")
    #expect(medium.header == "2\(nbsp)non lues · 2\(nbsp)min")
    #expect(medium.foot == "Celle du jour n'est pas encore là")
    #expect(medium.footMark == .awaited)
  }

  @Test("Unreachable server keeps the last state with its age")
  func unreachableServerKeepsTheLastStateWithItsAge() {
    let received = Build.paris("2026-12-19 08:00")
    let now = Build.paris("2026-12-19 10:05")
    let edition = Build.edition("2026-12-19", events: 9)
    let state = WidgetState.unreachable(
      Build.snapshot(edition, read: [1, 2, 3, 4], receivedAt: received))

    let small = WidgetContent.small(state, now: now)
    let medium = WidgetContent.medium(state, now: now)

    #expect(small.main == .count("5", unit: "non lues"))
    #expect(small.foot == "il y a 2\(nbsp)h")
    #expect(small.footMark == .offline)
    #expect(small.accessibilityLabel == "Édition du jour, 5 non lues, il y a 2 heures")
    #expect(medium.header == "5\(nbsp)non lues · il y a 2\(nbsp)h")
    #expect(medium.headerMark == .offline)
  }

  @Test("Unreachable server before any answer")
  func unreachableServerBeforeAnyAnswer() {
    let small = WidgetContent.small(.unreachable(nil), now: morning)
    let medium = WidgetContent.medium(.unreachable(nil), now: morning)

    #expect(small.main == .text("Serveur injoignable"))
    #expect(small.foot == nil)
    #expect(medium.body == .message("Serveur injoignable"))
    #expect(medium.header == nil)
  }

  @Test("Refused token")
  func refusedToken() {
    let small = WidgetContent.small(.refused, now: morning)
    let medium = WidgetContent.medium(.refused, now: morning)

    #expect(small.main == .text("Accès refusé"))
    #expect(small.foot == nil)
    #expect(small.accessibilityLabel == "Édition du jour, Accès refusé")
    #expect(medium.body == .message("Accès refusé"))
    #expect(medium.header == nil)
  }

  @Test("without the edition's titles, the medium widget shows the count of the small one")
  func mediumWithoutTitles() {
    let head = Build.head(
      "2026-12-19", states: [Build.state(1), Build.state(2), Build.state(3, read: true)])
    let state = WidgetState.received(Snapshot(receivedAt: morning, heads: [head], edition: nil))

    let medium = WidgetContent.medium(state, now: morning)

    #expect(medium.body == .count(.count("2", unit: "non lues")))
    #expect(medium.header == "2\(nbsp)non lues")
  }

  @Test("ages: à l'instant, minutes, hours rounded down, days")
  func ages() {
    let start = Build.paris("2026-12-19 08:00")
    func age(_ seconds: TimeInterval) -> String {
      WidgetTexts.age(since: start, now: start.addingTimeInterval(seconds))
    }

    #expect(age(-120) == "à l'instant")
    #expect(age(59) == "à l'instant")
    #expect(age(60) == "il y a 1\(nbsp)min")
    #expect(age(59 * 60 + 59) == "il y a 59\(nbsp)min")
    #expect(age(3600) == "il y a 1\(nbsp)h")
    #expect(age(23 * 3600 + 3599) == "il y a 23\(nbsp)h")
    #expect(age(24 * 3600) == "il y a 1\(nbsp)j")
    #expect(age(3 * 24 * 3600 + 5) == "il y a 3\(nbsp)j")
    #expect(
      WidgetTexts.spokenAge(since: start, now: start.addingTimeInterval(60)) == "il y a 1 minute")
    #expect(
      WidgetTexts.spokenAge(since: start, now: start.addingTimeInterval(2 * 86400))
        == "il y a 2 jours")
  }

  @Test("days of the medium label, in French")
  func dayNames() {
    #expect(WidgetTexts.dayName("2026-12-01") == "1er décembre")
    #expect(WidgetTexts.dayName("2027-01-02") == "2 janvier")
    #expect(WidgetTexts.dayName("2026-08-15") == "15 août")
    #expect(WidgetTexts.dayName("not a day") == nil)
  }
}
