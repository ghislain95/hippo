import Foundation

/// An event the medium widget lists: a short overline, its title, the link of its screen.
struct ListedEvent: Equatable, Sendable {
  let id: Int64
  let overline: String?
  let title: String
  let link: URL

  /// One element for VoiceOver: « Majeur, <title> » (design D6).
  var accessibilityLabel: String {
    [overline, title].compactMap { $0 }.joined(separator: ", ")
  }
}

/// What the widget reads of the edition it shows (RG-122, RG-123, RG-133, RG-135): how many events
/// are unread and which come first. The states come from the head, never from the edition.
struct EditionReading: Equatable, Sendable {
  /// The sections of an edition, in its order.
  enum Section: Equatable, Sendable {
    case followed
    case general
    case tech
  }

  static let listedCount = 3

  /// The edition, when it is the one of the head (same day, same making); else nil, and the counts
  /// come from the head alone.
  let edition: Edition?
  /// Every event of the edition, the dismissed ones included.
  let events: Int
  let unread: Int
  let minutes: Int?
  /// The first three unread events, in the order of the edition; empty without the edition.
  let listed: [ListedEvent]

  init(head: EditionHead, edition: Edition?) {
    let matching = edition.flatMap {
      $0.date == head.date && $0.madeAt == head.madeAt ? $0 : nil
    }
    let states = Dictionary(
      head.storyStates.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    let isUnread = { (id: Int64) -> Bool in
      guard let state = states[id] else { return true }
      return !state.read && !state.dismissed
    }
    self.edition = matching
    if let matching {
      let stories: [(EditionStory, Section)] =
        matching.followed.map { ($0, .followed) } + matching.general.map { ($0, .general) }
        + matching.tech.map { ($0, .tech) }
      let unread = stories.filter { isUnread($0.0.id) }
      events = stories.count
      self.unread = unread.count
      minutes = matching.readingMinutes
      listed = unread.prefix(Self.listedCount).map { story, section in
        ListedEvent(
          id: story.id, overline: Self.overline(of: story, in: section), title: story.title,
          link: WidgetLinks.event(date: head.date, id: story.id))
      }
    } else {
      events = head.storyStates.count
      unread = head.storyStates.filter { isUnread($0.id) }.count
      minutes = nil
      listed = []
    }
  }

  /// « Tu suis » for a next step, « Majeur » or « Important » for the general news, the topic for
  /// the tech watch, none otherwise (RG-117, RG-118, RG-129).
  static func overline(of story: EditionStory, in section: Section) -> String? {
    switch section {
    case .followed:
      return WidgetTexts.followed
    case .tech:
      return story.topic
    case .general:
      switch story.importance {
      case "major": return WidgetTexts.major
      case "important": return WidgetTexts.important
      default: return nil
      }
    }
  }
}
