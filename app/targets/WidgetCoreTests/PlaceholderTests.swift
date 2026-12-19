import Foundation
import Testing

@testable import WidgetCore

/// The state of the gallery and of the masked widget (design D6, mockups).
struct PlaceholderTests {
  @Test("the placeholder is the edition of the day of the mockups: 5 unread of 9, 6 minutes")
  func placeholder() {
    let now = Build.paris("2026-12-19 08:00")
    let state = Placeholder.state(now: now)

    let small = WidgetContent.small(state, now: now)
    let medium = WidgetContent.medium(state, now: now)

    #expect(small.main == .count("5", unit: "non lues"))
    #expect(small.foot == "6\(Build.nbsp)min · 9 événements")
    guard case .rows(let rows) = medium.body else {
      Issue.record("expected rows, got \(medium.body)")
      return
    }
    #expect(rows.map(\.overline) == ["Tu suis", "Majeur", "Important"])
  }
}
