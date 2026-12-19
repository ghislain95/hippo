import Foundation

/// What the widget last received (design D4): the list of editions, and the edition of the day
/// it shows when it holds it. Kept in its own container, never shared with the app (ADR-0049).
struct Snapshot: Codable, Equatable, Sendable {
  static let currentVersion = 1

  let version: Int
  let receivedAt: Date
  let heads: [EditionHead]
  let edition: Edition?

  init(receivedAt: Date, heads: [EditionHead], edition: Edition?) {
    version = Self.currentVersion
    self.receivedAt = receivedAt
    self.heads = heads
    self.edition = edition
  }
}

/// The snapshot as one JSON file, in the extension's `Library/Caches` (out of backups).
enum SnapshotFile {
  static let name = "edition-widget.json"

  private struct Versioned: Decodable {
    let version: Int
  }

  /// The kept snapshot; nil for a missing or unreadable file, or another version.
  static func load(from url: URL) -> Snapshot? {
    guard let data = try? Data(contentsOf: url),
      let versioned = try? JSONDecoder().decode(Versioned.self, from: data),
      versioned.version == Snapshot.currentVersion
    else { return nil }
    return try? JSONDecoder().decode(Snapshot.self, from: data)
  }

  /// Replaces the file whole: a reader sees the old one or the new one, never a part.
  static func save(_ snapshot: Snapshot, to url: URL) throws {
    try FileManager.default.createDirectory(
      at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try JSONEncoder().encode(snapshot).write(to: url, options: .atomic)
  }
}
