import Testing

@testable import ShareCore

/// Requirement: four starters help to write the capture note of a share (RG-158). What offers them
/// is in `ShareFlowTests`. The app adds the same texts (`starters.test.ts`).
struct NoteStarterTests {
  @Test(
    "a starter adds its words and a space at the end, on a new line after a text",
    arguments: [
      ("", "Compare avec "),
      (" \n ", "Compare avec "),
      ("pour le salon", "pour le salon\nCompare avec "),
      ("pour le salon ", "pour le salon \nCompare avec "),
      ("pour le salon\n", "pour le salon\nCompare avec "),
      ("pour le salon\r\n", "pour le salon\r\nCompare avec "),
      ("pour le salon\r", "pour le salon\rCompare avec "),
      ("pour le salon\u{85}", "pour le salon\u{85}Compare avec "),
      ("pour le salon\u{2028}", "pour le salon\u{2028}Compare avec "),
      ("pour le salon\u{2029}", "pour le salon\u{2029}Compare avec "),
      ("Cherche ", "Cherche \nCompare avec "),
      ("Pour Zoé 🛋️", "Pour Zoé 🛋️\nCompare avec "),
    ])
  func added(note: String, expected: String) {
    #expect(NoteStarter.compare.added(to: note) == expected)
  }

  @Test("each starter says what it adds")
  func labels() {
    #expect(
      NoteStarter.allCases.map { [$0.label, $0.added(to: "")] } == [
        ["Cherche…", "Cherche "],
        ["Compare avec…", "Compare avec "],
        ["Surtout…", "Surtout "],
        ["Sans…", "Sans "],
      ])
  }
}
