import Foundation

/// Performs the requests `FetchPlan` asks for, with the build-time URL and token, and keeps what
/// it says to keep in the extension's own `Library/Caches` (design D1, D4, ADR-0049). It decides
/// nothing, and logs nothing: a failure is drawn by the widget.
struct EditionFetcher {
  /// The kept snapshot's file; nil if the system gives no Caches directory.
  static var file: URL? {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?
      .appendingPathComponent(SnapshotFile.name)
  }

  /// What was last received, if anything could be read.
  static func kept() -> Snapshot? {
    file.flatMap(SnapshotFile.load(from:))
  }

  func fetch(now: Date) async -> WidgetState {
    let session = URLSession(configuration: EditionSession.configuration())
    defer { session.finishTasksAndInvalidate() }
    let server = BuildConfig.serverURL
    let token = BuildConfig.apiToken
    let plan = FetchPlan(held: Self.kept(), now: now)

    let result: FetchResult
    switch plan.afterList(await answer(EditionRequests.list(server: server, token: token), session))
    {
    case .finished(let finished):
      result = finished
    case .askEdition(let date, let heads):
      let request = EditionRequests.edition(date: date, server: server, token: token)
      result = plan.afterEdition(await answer(request, session), date: date, heads: heads)
    }
    if let snapshot = result.save, let file = Self.file {
      // A file that cannot be written leaves the previous one: the state is drawn all the same.
      try? SnapshotFile.save(snapshot, to: file)
    }
    return result.state
  }

  private func answer(_ request: URLRequest, _ session: URLSession) async -> HTTPAnswer {
    do {
      let (body, response) = try await session.data(for: request)
      return .received(body, response)
    } catch {
      return .noAnswer
    }
  }
}
