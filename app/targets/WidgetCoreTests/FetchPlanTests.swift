import Foundation
import Testing

@testable import WidgetCore

/// Requirement: the widget reads the server itself and keeps its last answer (RG-90, RG-136,
/// ADR-0014, ADR-0049, design D4).
struct FetchPlanTests {
  private let now = Build.paris("2026-12-19 10:05")
  private let earlier = Build.paris("2026-12-19 08:00")
  private let made = "2026-12-19T05:12:00Z"

  private func list(_ heads: EditionHead...) -> HTTPAnswer {
    Build.json(EditionList(editions: heads))
  }

  @Test("The edition is asked only when it is not held")
  func theEditionIsAskedOnlyWhenItIsNotHeld() {
    let edition = Build.edition("2026-12-19", madeAt: made, events: 2)
    let held = Build.snapshot(edition, receivedAt: earlier)
    let plan = FetchPlan(held: held, now: now)

    let sameMaking = plan.afterList(list(Build.head(of: edition)))
    let newMaking = Build.head("2026-12-19", madeAt: "2026-12-19T09:00:00Z", states: [])
    let madeAgain = plan.afterList(list(newMaking))

    guard case .finished(let result) = sameMaking else {
      Issue.record("the same making asked the edition again")
      return
    }
    #expect(result.save?.edition == edition)
    #expect(madeAgain == .askEdition(date: "2026-12-19", heads: [newMaking]))
  }

  @Test("States come from the list")
  func statesComeFromTheList() throws {
    let edition = Build.edition("2026-12-19", madeAt: made, events: 3)
    let held = Build.snapshot(edition, receivedAt: earlier)
    #expect(EditionReading(head: held.heads[0], edition: edition).unread == 3)

    let step = FetchPlan(held: held, now: now).afterList(
      list(Build.head(of: edition, read: [3])))

    guard case .finished(let result) = step else {
      Issue.record("the edition was asked again")
      return
    }
    let saved = try #require(result.save)
    #expect(result.state == .received(saved))
    #expect(saved.receivedAt == now)
    #expect(EditionReading(head: saved.heads[0], edition: saved.edition).unread == 2)
  }

  @Test("Requests carry the token and the server URL")
  func requestsCarryTheTokenAndTheServerURL() throws {
    let server = try #require(URL(string: "https://hippo.example.ts.net"))
    let token = "test-token-0123456789-abcdefghijklmnop"

    let list = EditionRequests.list(server: server, token: token)
    let edition = EditionRequests.edition(date: "2026-12-19", server: server, token: token)

    #expect(list.httpMethod == "GET")
    #expect(list.url?.absoluteString == "https://hippo.example.ts.net/api/editions")
    #expect(list.value(forHTTPHeaderField: "Authorization") == "Bearer \(token)")
    #expect(edition.httpMethod == "GET")
    #expect(edition.url?.absoluteString == "https://hippo.example.ts.net/api/editions/2026-12-19")
    #expect(edition.value(forHTTPHeaderField: "Authorization") == "Bearer \(token)")
    #expect(list.httpBody == nil && edition.httpBody == nil)
  }

  @Test("Unreachable server keeps the last state with its age")
  func unreachableServerKeepsTheLastStateWithItsAge() {
    let held = Build.snapshot(Build.edition("2026-12-19", events: 9), receivedAt: earlier)
    let plan = FetchPlan(held: held, now: now)

    for answer in [
      HTTPAnswer.noAnswer, .http(status: 500, body: Data()), .http(status: 404, body: Data()),
      .http(status: 200, body: Data("not json".utf8)),
    ] {
      #expect(
        plan.afterList(answer) == .finished(FetchResult(state: .unreachable(held), save: nil)))
    }
    #expect(WidgetContent.small(.unreachable(held), now: now).foot == "il y a 2\(Build.nbsp)h")
  }

  @Test("Unreachable server before any answer")
  func unreachableServerBeforeAnyAnswer() {
    let step = FetchPlan(held: nil, now: now).afterList(.noAnswer)

    #expect(step == .finished(FetchResult(state: .unreachable(nil), save: nil)))
    #expect(WidgetContent.small(.unreachable(nil), now: now).main == .text("Serveur injoignable"))
  }

  @Test("Refused token")
  func refusedToken() {
    let held = Build.snapshot(Build.edition("2026-12-19", events: 2), receivedAt: earlier)
    let plan = FetchPlan(held: held, now: now)
    let head = Build.head("2026-12-19", madeAt: "2026-12-19T09:00:00Z")

    #expect(
      plan.afterList(.http(status: 401, body: Data()))
        == .finished(FetchResult(state: .refused, save: nil)))
    #expect(
      plan.afterEdition(.http(status: 401, body: Data()), date: "2026-12-19", heads: [head])
        == FetchResult(state: .refused, save: nil))
    #expect(WidgetContent.small(.refused, now: now).main == .text("Accès refusé"))
  }

  @Test("a received edition is kept with the new list")
  func editionReceived() {
    let edition = Build.edition("2026-12-19", madeAt: made, events: 2)
    let heads = [Build.head(of: edition, read: [1])]

    let result = FetchPlan(held: nil, now: now).afterEdition(
      Build.json(edition), date: "2026-12-19", heads: heads)

    let saved = Snapshot(receivedAt: now, heads: heads, edition: edition)
    #expect(result == FetchResult(state: .received(saved), save: saved))
  }

  @Test("an edition that cannot be read keeps the new list and drops the old edition")
  func editionFailed() {
    let old = Build.edition("2026-12-18", events: 2)
    let held = Build.snapshot(old, receivedAt: earlier)
    let heads = [Build.head("2026-12-19", states: [Build.state(1)]), held.heads[0]]
    let plan = FetchPlan(held: held, now: now)
    let saved = Snapshot(receivedAt: now, heads: heads, edition: nil)

    #expect(
      plan.afterList(Build.json(EditionList(editions: heads)))
        == .askEdition(date: "2026-12-19", heads: heads))
    for answer in [
      HTTPAnswer.noAnswer, .http(status: 500, body: Data()),
      .http(status: 200, body: Data("{}".utf8)),
    ] {
      #expect(
        plan.afterEdition(answer, date: "2026-12-19", heads: heads)
          == FetchResult(state: .received(saved), save: saved))
    }
  }

  @Test("an edition made again between the two requests is not kept")
  func editionOfAnotherMaking() {
    let heads = [Build.head("2026-12-19", madeAt: made, states: [Build.state(1)])]
    let remade = Build.edition("2026-12-19", madeAt: "2026-12-19T09:00:00Z", events: 1)

    let result = FetchPlan(held: nil, now: now).afterEdition(
      Build.json(remade), date: "2026-12-19", heads: heads)

    #expect(result.save == Snapshot(receivedAt: now, heads: heads, edition: nil))
  }

  @Test("a list without the day's nor the day before's asks no edition and keeps none")
  func nothingToShow() {
    let held = Build.snapshot(Build.edition("2026-12-18", events: 1), receivedAt: earlier)
    let heads = [Build.head("2026-12-15")]

    let step = FetchPlan(held: held, now: Build.paris("2026-12-20 10:00")).afterList(
      Build.json(EditionList(editions: heads)))

    let saved = Snapshot(receivedAt: Build.paris("2026-12-20 10:00"), heads: heads, edition: nil)
    #expect(step == .finished(FetchResult(state: .received(saved), save: saved)))
  }

  @Test("the session stores nothing and gives up after 10 seconds without a byte, 20 in all")
  func session() {
    let configuration = EditionSession.configuration()

    #expect(configuration.timeoutIntervalForRequest == 10)
    #expect(configuration.timeoutIntervalForResource == 20)
    #expect(configuration.urlCache == nil)
    #expect(configuration.requestCachePolicy == .reloadIgnoringLocalCacheData)
    #expect(configuration.waitsForConnectivity == false)
    #expect(configuration.httpShouldSetCookies == false)
  }

  @Test("an HTTP answer keeps its status and its body; anything else is no answer")
  func received() throws {
    let url = try #require(URL(string: "https://hippo.example.ts.net/api/editions"))
    let response = try #require(
      HTTPURLResponse(url: url, statusCode: 401, httpVersion: nil, headerFields: nil))
    let other = URLResponse(
      url: url, mimeType: nil, expectedContentLength: 0, textEncodingName: nil)

    #expect(
      HTTPAnswer.received(Data("x".utf8), response) == .http(status: 401, body: Data("x".utf8)))
    #expect(HTTPAnswer.received(Data(), other) == .noAnswer)
  }
}
