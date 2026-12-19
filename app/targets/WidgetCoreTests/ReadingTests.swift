import Foundation
import Testing

@testable import WidgetCore

/// Requirement: the widget counts the unread events and lists the first three (RG-122, RG-123,
/// RG-133, RG-135, design D6).
struct ReadingTests {
  @Test("Read and dismissed events are not unread")
  func readAndDismissedEventsAreNotUnread() {
    let edition = Build.edition("2026-12-19", events: 5)
    let head = Build.head(of: edition, read: [1], dismissed: [2])

    let reading = EditionReading(head: head, edition: edition)

    #expect(reading.unread == 3)
    #expect(reading.events == 5)
  }

  @Test("The first three unread, in the order of the edition")
  func theFirstThreeUnreadInTheOrderOfTheEdition() {
    let edition = Build.edition(
      "2026-12-19",
      followed: [Build.story(1, follow: true)],
      general: [Build.story(2), Build.story(3), Build.story(4)],
      tech: [Build.story(5, topic: "Swift"), Build.story(6, topic: "Go")])
    let head = Build.head(of: edition, read: [1], dismissed: [2])

    let reading = EditionReading(head: head, edition: edition)

    #expect(reading.listed.map(\.id) == [3, 4, 5])
    #expect(reading.unread == 4)
  }

  @Test("Fewer than three unread")
  func fewerThanThreeUnread() {
    let edition = Build.edition("2026-12-19", events: 4)
    let head = Build.head(of: edition, read: [1, 2, 4])

    #expect(EditionReading(head: head, edition: edition).listed.map(\.id) == [3])
  }

  @Test("Overlines of the listed events")
  func overlinesOfTheListedEvents() {
    let edition = Build.edition(
      "2026-12-19",
      followed: [Build.story(1, importance: "major", follow: true)],
      general: [
        Build.story(2, importance: "major"), Build.story(3, importance: "important"),
        Build.story(4, importance: "notable"),
      ],
      tech: [Build.story(5, topic: "Swift")])
    let reading = EditionReading(head: Build.head(of: edition), edition: edition)

    #expect(reading.listed.map(\.overline) == ["Tu suis", "Majeur", "Important"])
    #expect(EditionReading.overline(of: edition.general[2], in: .general) == nil)
    #expect(EditionReading.overline(of: edition.tech[0], in: .tech) == "Swift")
    #expect(EditionReading.overline(of: Build.story(7), in: .tech) == nil)
    #expect(EditionReading.overline(of: Build.story(8, importance: "info"), in: .general) == nil)
  }

  @Test("An event without state is unread")
  func anEventWithoutStateIsUnread() {
    let edition = Build.edition("2026-12-19", events: 3)
    let head = Build.head(
      "2026-12-19", states: [Build.state(1, read: true), Build.state(2, read: true)])

    let reading = EditionReading(head: head, edition: edition)

    #expect(reading.unread == 1)
    #expect(reading.listed.map(\.id) == [3])
  }

  @Test("without the edition, the counts come from the list and nothing is listed")
  func countsFromTheList() {
    let head = Build.head(
      "2026-12-19",
      states: [Build.state(1, read: true), Build.state(2, dismissed: true), Build.state(3)])

    let reading = EditionReading(head: head, edition: nil)

    #expect(reading.unread == 1)
    #expect(reading.events == 3)
    #expect(reading.listed.isEmpty)
    #expect(reading.minutes == nil)
  }

  @Test("an edition of another making is not read with the states of the list")
  func otherMaking() {
    let edition = Build.edition("2026-12-19", madeAt: "2026-12-19T05:12:00Z", minutes: 6)
    let head = Build.head("2026-12-19", madeAt: "2026-12-19T09:00:00Z", states: [Build.state(9)])

    let reading = EditionReading(head: head, edition: edition)

    #expect(reading.edition == nil)
    #expect(reading.events == 1)
    #expect(reading.minutes == nil)
  }

  @Test("a listed event carries its title and the link of its screen")
  func listedEvent() throws {
    let edition = Build.edition("2026-12-19", general: [Build.story(42, "Un titre")])
    let listed = try #require(
      EditionReading(head: Build.head(of: edition), edition: edition).listed.first)

    #expect(listed.title == "Un titre")
    #expect(listed.link == WidgetLinks.event(date: "2026-12-19", id: 42))
    #expect(listed.accessibilityLabel == "Un titre")
  }
}
