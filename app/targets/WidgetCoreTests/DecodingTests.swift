import Foundation
import Testing

@testable import WidgetCore

/// What the widget reads of `GET /api/editions` and `GET /api/editions/{date}` (design D4).
struct DecodingTests {
  /// The JSON members a value is written with: the same keys its decoding reads.
  private func members<T: Encodable>(of value: T) throws -> Set<String> {
    let object = try JSONSerialization.jsonObject(with: JSONEncoder().encode(value))
    return Set(try #require(object as? [String: Any]).keys)
  }

  @Test("Decoded members exist in the contract")
  func decodedMembersExistInTheContract() throws {
    // Every optional member set, so that each key is written.
    let story = Build.story(1, importance: "major", topic: "Swift", follow: true)
    let edition = Build.edition("2026-12-19", general: [story])
    let head = Build.head(of: edition)

    #expect(try members(of: EditionList(editions: [head])) == ["editions"])
    #expect(try members(of: head).isSubset(of: Contract.properties(of: "EditionHead")))
    #expect(
      try members(of: Build.state(1)).isSubset(of: Contract.properties(of: "EditionStoryState")))
    #expect(try members(of: edition).isSubset(of: Contract.properties(of: "Edition")))
    #expect(try members(of: story).isSubset(of: Contract.properties(of: "EditionStory")))
    #expect(
      try members(of: try #require(story.follow)).isSubset(
        of: Contract.properties(of: "EditionFollow")))
    #expect(try Contract.properties(of: "EditionList").contains("editions"))
  }

  @Test("an answer of the server decodes, with null members and members the widget ignores")
  func serverAnswer() throws {
    let list = Data(
      #"""
      {"editions":[{"date":"2026-12-19","made_at":"2026-12-19T05:12:00Z","read_at":null,
      "story_states":[{"id":3,"read":true,"dismissed":false}]}]}
      """#.utf8)
    let edition = Data(
      #"""
      {"date":"2026-12-19","made_at":"2026-12-19T05:12:00Z","read_at":null,"story_states":[],
      "sources_failed":false,"reading_minutes":null,"followed_quiet":0,
      "followed":[{"id":1,"title":"Suite","importance":"important","topic":null,
        "follow":{"id":"01JF0000000000000000000000","since":"2026-12-10","previous":null},
        "sentences":[],"articles":[{"title":"x"}]}],
      "general":[{"id":2,"title":"Un niveau inconnu","importance":"tremendous","topic":null,
        "follow":null,"sentences":[],"articles":[]}],
      "tech":[{"id":3,"title":"Swift","importance":null,"topic":"Swift","follow":null,
        "sentences":[],"articles":[]}]}
      """#.utf8)

    let heads = try JSONDecoder().decode(EditionList.self, from: list).editions
    let decoded = try JSONDecoder().decode(Edition.self, from: edition)

    #expect(heads == [Build.head("2026-12-19", states: [Build.state(3, read: true)])])
    #expect(decoded.readingMinutes == nil)
    #expect(decoded.followed.first?.follow?.id == "01JF0000000000000000000000")
    #expect(decoded.general.first?.importance == "tremendous")
    #expect(decoded.tech.first?.topic == "Swift")
  }
}
