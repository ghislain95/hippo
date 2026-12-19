import Foundation

/// The state drawn before any timeline, in the widget gallery and while WidgetKit masks the widget:
/// an edition of the day of 9 events, 5 unread, read in 6 minutes, as the mockups. Its titles say
/// what they stand for; nothing of it is ever saved.
enum Placeholder {
  static func state(now: Date) -> WidgetState {
    let day = ParisTime.day(of: now)
    let madeAt = "\(day)T05:00:00Z"
    let story = { (id: Int64, importance: String?) in
      EditionStory(
        id: id, title: "Titre d'un événement de l'édition", importance: importance, topic: nil,
        follow: nil)
    }
    let edition = Edition(
      date: day, madeAt: madeAt, readingMinutes: 6, sourcesFailed: false,
      followed: [story(1, nil)],
      general: [story(2, "major"), story(3, "important")] + (4...7).map { story($0, nil) },
      tech: [story(8, nil), story(9, nil)])
    let read: Set<Int64> = [4, 5, 6, 7]
    let head = EditionHead(
      date: day, madeAt: madeAt,
      storyStates: (1...9).map {
        EditionStoryState(id: $0, read: read.contains($0), dismissed: false)
      })
    return .received(Snapshot(receivedAt: now, heads: [head], edition: edition))
  }
}
