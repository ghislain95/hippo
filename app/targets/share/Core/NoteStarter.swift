/// The four beginnings of a sentence offered under a capture note (RG-158): what it asks to search
/// or to compare, then what to look at and what to leave out. The note stays free: a starter only
/// adds its words.
enum NoteStarter: CaseIterable, Sendable {
  case search
  case compare
  case above
  case without

  /// What it adds to the note.
  var words: String {
    switch self {
    case .search: "Cherche"
    case .compare: "Compare avec"
    case .above: "Surtout"
    case .without: "Sans"
    }
  }

  /// « Cherche… »: what its button says.
  var label: String { "\(words)…" }

  /// The note once the starter is added at its end, on a new line when it holds a text.
  func added(to note: String) -> String {
    let isBlank = note.allSatisfy(\.isWhitespace)
    let lineBreak = isBlank || note.last?.isNewline == true ? "" : "\n"
    return "\(isBlank ? "" : note)\(lineBreak)\(words) "
  }
}
