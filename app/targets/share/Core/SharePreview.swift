import Foundation

/// The picture the iPhone made of a shared post, as it came: never decoded, for the memory of the
/// extension.
struct SharePicture: Equatable, Sendable {
  let data: Data
  let format: ImageFormat
}

/// `PUT <server>/api/items/{item_id}/share-preview`: the picture itself, for a saved post (RG-154).
struct SharePreviewRequest: Equatable, Sendable {
  let itemId: String
  let picture: SharePicture

  func urlRequest(server: URL, token: String) -> URLRequest {
    var request = URLRequest(
      url: server.appendingPathComponent("api/items/\(itemId)/share-preview"))
    request.httpMethod = "PUT"
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue(picture.format.mimeType, forHTTPHeaderField: "Content-Type")
    request.httpBody = picture.data
    return request
  }
}

/// The preview of one shared post of Reddit: which picture leaves, for which item, when the time
/// beyond the sheet is held, and when all of it stops (RG-154, RG-12, ADR-0058). The capture knows
/// nothing of it (RG-01). `SharePreviewSender` only does what it says.
struct SharePreview: Sendable {
  /// The longest wait for the picture, which then cancels the provider.
  static let pictureTimeout: TimeInterval = 14
  /// When the provider gives up. Before a site that never answers, it needs both, in this order
  /// (seen on macOS 27): cancelled, it goes on until then; not cancelled before, it never ends.
  /// With its request (`CaptureSession.sharePreviewTimeout`), all ends within 30 seconds.
  static let providerTimeout: TimeInterval = 15

  enum Event: Sendable {
    /// The picture, or nil when the iPhone made none in time.
    case pictured(SharePicture?)
    /// The server answered the capture (`ShareFlow.previewTarget`).
    case answered(PreviewTarget)
    /// By itself after a confirmation, or by « Annuler » or « Fermer ».
    case sheetClosed
    /// The system wants the time it granted back.
    case timeTakenBack
    /// Whatever its answer: a refused preview says nothing and is not sent again.
    case requestEnded
  }

  enum Action: Equatable, Sendable {
    /// Ask the system for time beyond the sheet: `stop`, which always follows, gives it back.
    case holdTime
    case send(SharePreviewRequest)
    /// Cancel what runs and give the time back. The last one.
    case stop
  }

  private var picture: SharePicture?
  private var itemId: String?
  private var isOver = false

  mutating func actions(after event: Event) -> [Action] {
    guard !isOver else { return [] }
    switch event {
    case .pictured(let made):
      // The first counts: the time limit comes after a picture that waits for its item.
      guard picture == nil else { return [] }
      guard let made else { return stop() }
      picture = made
      return sending()
    case .answered(.item(let id)):
      guard itemId == nil else { return [] }
      itemId = id
      // Not from the opening of the sheet: the time could run out while a note is written.
      return [.holdTime] + sending()
    case .answered(.awaited):
      return []
    case .sheetClosed:
      // Once the capture is confirmed, the sheet only closes by itself, and the preview goes on.
      return itemId == nil ? stop() : []
    case .answered(.nobody), .timeTakenBack, .requestEnded:
      return stop()
    }
  }

  /// Once: when the second of the picture and the item comes, and each comes once.
  private func sending() -> [Action] {
    guard let picture, let itemId else { return [] }
    return [.send(SharePreviewRequest(itemId: itemId, picture: picture))]
  }

  private mutating func stop() -> [Action] {
    isOver = true
    picture = nil
    return [.stop]
  }
}
