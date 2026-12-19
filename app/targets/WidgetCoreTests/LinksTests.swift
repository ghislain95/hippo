import Foundation
import Testing

@testable import WidgetCore

/// Requirement: a tap opens the event or Aujourd'hui (RG-123, RG-136, design D7). The routes are
/// the app's (expo-router): `/` for Aujourd'hui, `/editions/[date]/[story]` for an event.
struct LinksTests {
  @Test("Link of an event")
  func linkOfAnEvent() {
    #expect(
      WidgetLinks.event(date: "2026-12-19", id: 42).absoluteString
        == "hippo:///editions/2026-12-19/42")
  }

  @Test("Link of the widget")
  func linkOfTheWidget() {
    #expect(WidgetLinks.today.absoluteString == "hippo:///")
  }
}
