import Foundation
import LinkPresentation

/// Asks the iPhone for the preview of a shared post of Reddit, then sends its picture to its item
/// (RG-154, ADR-0058). It outlives the sheet: what it runs holds it until `SharePreview`, which
/// decides everything, stops it. Nothing is written, logged nor shown.
@MainActor
final class SharePreviewSender {
  private var preview = SharePreview()
  private let provider = LPMetadataProvider()
  private var time: GrantedTime?
  private var asked: Task<Void, Never>?
  private var limit: Task<Void, Never>?
  private var session: URLSession?

  /// Asks once, beside the capture, which knows nothing of it (RG-01).
  func ask(_ page: URL) {
    provider.timeout = SharePreview.providerTimeout
    asked = Task { handle(.pictured(await picture(of: page))) }
    limit = Task {
      try? await Task.sleep(for: .seconds(SharePreview.pictureTimeout))
      handle(.pictured(nil))
    }
  }

  func handle(_ event: SharePreview.Event) {
    for action in preview.actions(after: event) {
      switch action {
      case .holdTime: time = GrantedTime { self.handle(.timeTakenBack) }
      case .send(let request): send(request)
      case .stop: stop()
      }
    }
  }

  /// The picture alone, in a format the server takes: another one would have to be decoded. The
  /// title is never read.
  private func picture(of page: URL) async -> SharePicture? {
    guard !Task.isCancelled,
      let images = try? await provider.startFetchingMetadata(for: page).imageProvider,
      case .keep(let format, let type) =
        SharedImage(typeIdentifiers: images.registeredTypeIdentifiers).load
    else { return nil }
    let data = await withCheckedContinuation { continuation in
      _ = images.loadDataRepresentation(forTypeIdentifier: type) { data, _ in
        continuation.resume(returning: data)
      }
    }
    return data.map { SharePicture(data: $0, format: format) }
  }

  private func send(_ request: SharePreviewRequest) {
    let session = URLSession(configuration: CaptureSession.sharePreviewConfiguration)
    self.session = session
    let urlRequest = request.urlRequest(server: BuildConfig.serverURL, token: BuildConfig.apiToken)
    Task {
      _ = try? await session.data(for: urlRequest)
      handle(.requestEnded)
    }
  }

  private func stop() {
    asked?.cancel()
    limit?.cancel()
    // A cancelled task does not cancel the provider.
    provider.cancel()
    session?.invalidateAndCancel()
    time?.giveBack()
  }
}

/// The time the system grants the extension beyond its sheet: as long as its block has not returned.
/// It calls the block again, with true, to take that time back; at once when it grants none.
private final class GrantedTime: Sendable {
  private let isGivenBack = DispatchSemaphore(value: 0)

  init(onTakenBack: @escaping @MainActor @Sendable () -> Void) {
    ProcessInfo.processInfo.performExpiringActivity(withReason: "Share preview") {
      [isGivenBack] expired in
      if expired {
        Task { @MainActor in onTakenBack() }
      } else {
        isGivenBack.wait()
      }
    }
  }

  func giveBack() {
    isGivenBack.signal()
  }
}
