import Foundation

/// What came back from a request.
enum HTTPAnswer: Equatable, Sendable {
  /// No HTTP answer: no network, Tailscale off, time limit reached.
  case noAnswer
  case http(status: Int, body: Data)

  /// The answer a session gave: its status and body when it is HTTP.
  static func received(_ body: Data, _ response: URLResponse) -> HTTPAnswer {
    guard let response = response as? HTTPURLResponse else { return .noAnswer }
    return .http(status: response.statusCode, body: body)
  }
}

/// What a timeline draws, and what it keeps for the next one (nil: the file is left as it is).
struct FetchResult: Equatable, Sendable {
  let state: WidgetState
  let save: Snapshot?
}

/// The next thing a timeline does.
enum FetchStep: Equatable, Sendable {
  case finished(FetchResult)
  /// `GET /api/editions/{date}`, then `FetchPlan.afterEdition` with these heads.
  case askEdition(date: String, heads: [EditionHead])
}

/// How the widget reads the server and what each answer changes (RG-135, ADR-0049, design D4):
/// the list first; the edition it shows only when it does not hold that day with the same
/// `made_at`. A 401 refuses and keeps nothing new; any other failure draws what was kept.
struct FetchPlan: Sendable {
  let held: Snapshot?
  let now: Date

  func afterList(_ answer: HTTPAnswer) -> FetchStep {
    switch answer {
    case .http(401, _):
      return .finished(FetchResult(state: .refused, save: nil))
    case .http(200, let body):
      guard let list = try? JSONDecoder().decode(EditionList.self, from: body) else {
        return .finished(unreachable)
      }
      let heads = list.editions
      guard let shown = EditionChoice.shown(heads, now: now) else {
        return .finished(received(heads, edition: nil))
      }
      if let edition = held?.edition, Self.isEdition(edition, of: shown.head) {
        return .finished(received(heads, edition: edition))
      }
      return .askEdition(date: shown.head.date, heads: heads)
    default:
      return .finished(unreachable)
    }
  }

  /// Without the edition, the new heads are kept alone: the counts come from them.
  func afterEdition(_ answer: HTTPAnswer, date: String, heads: [EditionHead]) -> FetchResult {
    if case .http(401, _) = answer { return FetchResult(state: .refused, save: nil) }
    guard case .http(200, let body) = answer,
      let edition = try? JSONDecoder().decode(Edition.self, from: body),
      let head = heads.first(where: { $0.date == date }),
      Self.isEdition(edition, of: head)
    else { return received(heads, edition: nil) }
    return received(heads, edition: edition)
  }

  private var unreachable: FetchResult {
    FetchResult(state: .unreachable(held), save: nil)
  }

  private func received(_ heads: [EditionHead], edition: Edition?) -> FetchResult {
    let snapshot = Snapshot(receivedAt: now, heads: heads, edition: edition)
    return FetchResult(state: .received(snapshot), save: snapshot)
  }

  private static func isEdition(_ edition: Edition, of head: EditionHead) -> Bool {
    edition.date == head.date && edition.madeAt == head.madeAt
  }
}
