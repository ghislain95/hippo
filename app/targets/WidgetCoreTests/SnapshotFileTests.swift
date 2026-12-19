import Foundation
import Testing

@testable import WidgetCore

/// What the widget keeps in its own container (design D4).
final class SnapshotFileTests {
  private let directory: URL

  init() throws {
    directory = FileManager.default.temporaryDirectory
      .appendingPathComponent("WidgetCoreTests-\(UUID().uuidString)", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
  }

  deinit {
    try? FileManager.default.removeItem(at: directory)
  }

  private var file: URL { directory.appendingPathComponent(SnapshotFile.name) }

  @Test("What is kept survives a new process")
  func whatIsKeptSurvivesANewProcess() throws {
    let edition = Build.edition(
      "2026-12-19", minutes: nil,
      followed: [Build.story(1, "Suite", importance: "major", follow: true)],
      tech: [Build.story(2, topic: "Swift")])
    let snapshot = Snapshot(
      receivedAt: Date(timeIntervalSinceReferenceDate: 788_000_123.456),
      heads: [Build.head(of: edition, read: [1]), Build.head("2026-12-18")], edition: edition)

    try SnapshotFile.save(snapshot, to: file)

    #expect(SnapshotFile.load(from: file) == snapshot)
    #expect(SnapshotFile.load(from: directory.appendingPathComponent("missing.json")) == nil)

    // A file that cannot be read comes back as nothing.
    try Data("{ not json".utf8).write(to: file)
    #expect(SnapshotFile.load(from: file) == nil)
  }

  @Test("a file of another version, or without one, is nothing")
  func otherVersion() throws {
    let snapshot = Snapshot(receivedAt: Date(), heads: [], edition: nil)
    try SnapshotFile.save(snapshot, to: file)
    var object = try #require(
      try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
    #expect(object["version"] as? Int == 1)

    object["version"] = 2
    try JSONSerialization.data(withJSONObject: object).write(to: file)
    #expect(SnapshotFile.load(from: file) == nil)

    object["version"] = nil
    try JSONSerialization.data(withJSONObject: object).write(to: file)
    #expect(SnapshotFile.load(from: file) == nil)
  }

  @Test("saving replaces the file whole")
  func replaces() throws {
    try SnapshotFile.save(
      Snapshot(receivedAt: Date(), heads: [Build.head("2026-12-18")], edition: nil), to: file)
    let second = Snapshot(receivedAt: Date(), heads: [], edition: nil)

    try SnapshotFile.save(second, to: file)

    #expect(SnapshotFile.load(from: file) == second)
    let left = try FileManager.default.contentsOfDirectory(atPath: directory.path)
    #expect(left == [SnapshotFile.name])
  }
}
