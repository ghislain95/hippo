import Foundation

/// The only two requests the widget sends, with the build-time URL and token (RG-90, ADR-0014,
/// ADR-0016, ADR-0049). Never anything else of the server.
enum EditionRequests {
  static func list(server: URL, token: String) -> URLRequest {
    request(server.appendingPathComponent("api/editions"), token: token)
  }

  static func edition(date: String, server: URL, token: String) -> URLRequest {
    request(
      server.appendingPathComponent("api/editions").appendingPathComponent(date), token: token)
  }

  private static func request(_ url: URL, token: String) -> URLRequest {
    var request = URLRequest(url: url)
    request.httpMethod = "GET"
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Accept")
    return request
  }
}

/// The session the widget reads with (design D1): ephemeral, so that it stores no cookie and no
/// cache, and bounded, so that a NAS that does not answer leaves the last state drawn within
/// seconds.
enum EditionSession {
  /// The longest wait without any byte, name resolution and connection included.
  static let requestTimeout: TimeInterval = 10
  /// The whole of one request; the list and the edition each have their own.
  static let resourceTimeout: TimeInterval = 20

  static func configuration() -> URLSessionConfiguration {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.timeoutIntervalForRequest = requestTimeout
    configuration.timeoutIntervalForResource = resourceTimeout
    configuration.waitsForConnectivity = false
    configuration.urlCache = nil
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    configuration.httpShouldSetCookies = false
    return configuration
  }
}
