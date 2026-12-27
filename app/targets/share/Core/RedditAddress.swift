import Foundation

/// The address the preview of a shared link is asked for (ADR-0058): a post of Reddit only.
enum RedditAddress {
  private static let longestPlace = 50

  /// The page of the post that `url` names, without what a share adds to it (`share_id`, `utm_…`),
  /// or nil for any other link. The same rules as `RedditPostOf` in the backend (RG-154), checked
  /// on the same cases.
  static func page(of url: String) -> URL? {
    guard let shared = URLComponents(string: url.trimmingCharacters(in: .whitespacesAndNewlines)),
      ["http", "https"].contains(shared.scheme?.lowercased()),
      var host = shared.host?.lowercased()
    else { return nil }
    if host.hasSuffix(".") { host.removeLast() }
    guard isPost(host: host, path: shared.path) else { return nil }
    var page = URLComponents()
    page.scheme = "https"
    page.host = host
    page.percentEncodedPath = shared.percentEncodedPath
    return page.url
  }

  private static func isPost(host: String, path: String) -> Bool {
    var path = Substring(path)
    if path.hasPrefix("/") { path.removeFirst() }
    if path.hasSuffix("/") { path.removeLast() }
    var segments = path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
    if host == "redd.it" {
      return segments.count == 1 && isIdentifier(segments[0])
    }
    guard host == "reddit.com" || host.hasSuffix(".reddit.com") else { return false }
    var hasPlace = false
    if segments.count >= 4, ["r", "u", "user"].contains(segments[0]) {
      guard isIdentifier(segments[1], and: "-_"), segments[1].count <= longestPlace else {
        return false
      }
      hasPlace = true
      segments.removeFirst(2)
    }
    guard segments.count >= 2, isIdentifier(segments[1]) else { return false }
    switch segments[0] {
    case "comments": return true
    case "gallery": return !hasPlace
    case "s": return hasPlace && segments.count == 2
    default: return false
    }
  }

  private static func isIdentifier(_ text: String, and others: String = "") -> Bool {
    !text.isEmpty
      && text.unicodeScalars.allSatisfy { scalar in
        scalar.isASCII
          && (CharacterSet.alphanumerics.contains(scalar) || others.unicodeScalars.contains(scalar))
      }
  }
}
