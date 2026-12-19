import Foundation

// The members of the contract the widget reads (`api/openapi.bundled.gen.json`), and nothing more:
// a member it does not need is left undecoded, so that a change elsewhere in the answer never
// breaks it. The same keys write the snapshot file (design D4). A test checks each key against the
// contract.

/// `GET /api/editions`: the latest first.
struct EditionList: Codable, Equatable, Sendable {
  let editions: [EditionHead]
}

/// An edition without what it tells, with the state of its events.
struct EditionHead: Codable, Equatable, Sendable {
  /// The day of the edition in Paris, `2026-12-19`.
  let date: String
  /// When it was made; another value for the same day is another edition. Compared as received.
  let madeAt: String
  /// Every event of the edition, in its order, with whether it is read and dismissed.
  let storyStates: [EditionStoryState]

  enum CodingKeys: String, CodingKey {
    case date
    case madeAt = "made_at"
    case storyStates = "story_states"
  }
}

/// The state of an event (RG-123, RG-133). A dismissed event is read.
struct EditionStoryState: Codable, Equatable, Sendable {
  let id: Int64
  let read: Bool
  let dismissed: Bool
}

/// `GET /api/editions/{date}`: the edition whole, but for its own `story_states`, never read (the
/// list is the fresher of the two, design D4).
struct Edition: Codable, Equatable, Sendable {
  let date: String
  let madeAt: String
  /// Null without any event.
  let readingMinutes: Int?
  /// Tells an empty edition from the one of a calm day (RG-114).
  let sourcesFailed: Bool
  /// « Tu suis », then the general news, then the tech watch: the order of the edition.
  let followed: [EditionStory]
  let general: [EditionStory]
  let tech: [EditionStory]

  enum CodingKeys: String, CodingKey {
    case date
    case madeAt = "made_at"
    case readingMinutes = "reading_minutes"
    case sourcesFailed = "sources_failed"
    case followed
    case general
    case tech
  }
}

/// An event of an edition.
struct EditionStory: Codable, Equatable, Sendable {
  let id: Int64
  let title: String
  /// `info`, `notable`, `important`, `major`; a value the widget does not know says nothing.
  let importance: String?
  /// The followed topic of an event of the tech watch.
  let topic: String?
  /// On a next step of « Tu suis », the followed event it continues.
  let follow: EditionFollow?
}

/// The followed event a next step continues.
struct EditionFollow: Codable, Equatable, Sendable {
  let id: String
}
