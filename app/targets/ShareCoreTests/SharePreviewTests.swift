import Foundation
import Testing

@testable import ShareCore

/// Requirements: the preview of a post of Reddit never delays nor changes the capture, follows its
/// item once it is saved, never the one of a private item, and goes on after the sheet has closed by
/// itself (RG-01, RG-12, RG-154, ADR-0058).
final class SharePreviewTests {
  /// A directory of this test only (Swift Testing makes one instance per test), removed after it.
  private let directory: URL

  init() throws {
    directory = try TestFiles.directory()
  }

  deinit {
    try? FileManager.default.removeItem(at: directory)
  }

  private let post = "https://www.reddit.com/r/example/s/AbCdEf1234?share_id=x"
  private let clientId = Ulid(value: "01M7A5K2800000000000000000")
  private let itemId = "01M7A5K2800000000000000001"
  private let picture = SharePicture(data: Data([0x89, 0x50, 0x4E, 0x47]), format: .png)
  private var request: SharePreviewRequest {
    SharePreviewRequest(itemId: itemId, picture: picture)
  }

  private func item(_ status: Int, isPrivate: Bool = false) -> ServerAnswer {
    .http(
      status: status,
      body: Data(#"{"id":"\#(itemId)","kind":"link","is_private":\#(isPrivate)}"#.utf8))
  }

  /// The sheet of the post, saved with the Privé switch on or off.
  private func savedFlow(isPrivate: Bool = false) throws -> ShareFlow {
    var flow = ShareFlow(
      choice: CaptureChoice(form: .link(post), prefilledNote: ""), image: nil, clientId: clientId)
    flow.isPrivate = isPrivate
    let saved = flow.save(in: directory)
    _ = try #require(saved)
    return flow
  }

  /// What the sheet tells of its capture, once the server gave `answer`.
  private func answered(
    _ answer: ServerAnswer, isPrivate: Bool = false
  ) throws -> SharePreview.Event {
    var flow = try savedFlow(isPrivate: isPrivate)
    flow.receive(answer)
    return .answered(flow.previewTarget)
  }

  /// What a new preview has done after each of `events`.
  private func steps(_ events: SharePreview.Event...) -> [[SharePreview.Action]] {
    steps(events)
  }

  private func steps(_ events: [SharePreview.Event]) -> [[SharePreview.Action]] {
    var preview = SharePreview()
    return events.map { preview.actions(after: $0) }
  }

  @Test("The capture does not wait")
  func theCaptureDoesNotWait() throws {
    let flow = try savedFlow()

    // The address as it was shared, and nothing of a preview.
    let body = try #require(
      flow.request?.urlRequest(server: URL(string: "https://h.example")!, token: "t").httpBody)
    #expect(
      String(decoding: body, as: UTF8.self)
        == #"{"client_id":"\#(clientId.value)","is_private":false,"source":"share","url":"\#(post)"}"#
    )
    #expect(flow.previewTarget == .awaited)
    // The sheet confirms while the picture is still awaited.
    var confirmed = flow
    confirmed.receive(item(201))
    #expect(confirmed.state == .saved)
    #expect(steps(.answered(confirmed.previewTarget)) == [[.holdTime]])
  }

  @Test("The picture goes to the item answered", arguments: [201, 200])
  func thePictureGoesToTheItemAnswered(status: Int) throws {
    let saved = try answered(item(status))

    #expect(steps(.pictured(picture), saved) == [[], [.holdTime, .send(request)]])
    #expect(steps(saved, .pictured(picture)) == [[.holdTime], [.send(request)]])

    let sent = request.urlRequest(
      server: URL(string: "https://hippo.example.ts.net")!, token: "test-token")
    #expect(sent.httpMethod == "PUT")
    #expect(
      sent.url?.absoluteString
        == "https://hippo.example.ts.net/api/items/\(itemId)/share-preview")
    #expect(sent.value(forHTTPHeaderField: "Authorization") == "Bearer test-token")
    #expect(sent.value(forHTTPHeaderField: "Content-Type") == "image/png")
    #expect(sent.httpBody == picture.data)
  }

  @Test("A private post sends no picture")
  func aPrivatePostSendsNoPicture() throws {
    let switchedOn = try answered(item(201, isPrivate: true), isPrivate: true)
    // The switch alone is enough, whatever the server says of the item.
    let switchedOnAlone = try answered(item(200, isPrivate: false), isPrivate: true)
    let alreadyPrivate = try answered(item(200, isPrivate: true))

    for event in [switchedOn, switchedOnAlone, alreadyPrivate] {
      #expect(steps(.pictured(picture), event, .sheetClosed) == [[], [.stop], []])
      #expect(steps(event, .pictured(picture), .sheetClosed) == [[.stop], [], []])
    }
  }

  @Test("A capture that failed sends no picture")
  func aCaptureThatFailedSendsNoPicture() throws {
    for answer in [ServerAnswer.noAnswer, .http(status: 502, body: Data())] {
      let unreachable = try answered(answer)
      #expect(steps(.pictured(picture), unreachable, .sheetClosed) == [[], [], [.stop]])
      #expect(steps(unreachable, .pictured(picture), .sheetClosed) == [[], [], [.stop]])
    }
    for status in [400, 401, 413, 302] {
      let refused = try answered(.http(status: status, body: Data()))
      #expect(steps(.pictured(picture), refused) == [[], [.stop]])
      #expect(steps(refused, .pictured(picture)) == [[.stop], []])
    }
    // Cancelled while it was sent: an answer that comes after it changes nothing.
    let late = try answered(item(201))
    #expect(steps(.pictured(picture), .sheetClosed, late) == [[], [.stop], []])
  }

  @Test("a capture saved by « Réessayer » sends its picture")
  func aRetriedCapture() throws {
    var flow = try savedFlow()
    flow.receive(.noAnswer)
    let unreachable = SharePreview.Event.answered(flow.previewTarget)
    let retried = flow.retry()
    _ = try #require(retried)
    flow.receive(item(200))

    #expect(
      steps(.pictured(picture), unreachable, .answered(flow.previewTarget))
        == [[], [], [.holdTime, .send(request)]])
  }

  @Test("an item that cannot be decoded, or has no id, gets no picture")
  func anItemThatCannotBeDecoded() throws {
    for body in ["{}", #"{"is_private":false}"#, #"{"id":"\#(itemId)"}"#, "not json"] {
      let event = try answered(.http(status: 201, body: Data(body.utf8)))
      #expect(steps(.pictured(picture), event) == [[], [.stop]], "\(body)")
    }
  }

  @Test("A quick save keeps the preview going")
  func aQuickSaveKeepsThePreviewGoing() throws {
    let saved = try answered(item(201))

    #expect(
      steps(saved, .sheetClosed, .pictured(picture), .requestEnded)
        == [[.holdTime], [], [.send(request)], [.stop]])
    // Closed while the picture is on its way: its request goes on.
    #expect(
      steps(.pictured(picture), saved, .sheetClosed, .requestEnded)
        == [[], [.holdTime, .send(request)], [], [.stop]])
  }

  @Test("Cancel stops the preview")
  func cancelStopsThePreview() {
    #expect(steps(.sheetClosed, .pictured(picture)) == [[.stop], []])
    #expect(steps(.pictured(picture), .sheetClosed) == [[], [.stop]])
  }

  @Test("the time beyond the sheet is held for a known item with something left to do, never else")
  func timeHeld() throws {
    let saved = try answered(item(201))
    let unreachable = try answered(.noAnswer)
    let refused = try answered(.http(status: 400, body: Data()))

    // Not while the note is written, whatever the picture does.
    #expect(steps(.pictured(picture), unreachable) == [[], []])
    #expect(steps(refused) == [[.stop]])
    // Held after the end, it would never be given back.
    #expect(steps(.pictured(nil), saved) == [[.stop], []])
  }

  @Test("whatever the order, the time is held once at most and never after the end")
  func anyOrder() throws {
    let saved = try answered(item(201))
    let events: [SharePreview.Event] = [
      .pictured(picture), .pictured(nil), saved, .answered(.awaited), .answered(.nobody),
      .sheetClosed, .timeTakenBack, .requestEnded,
    ]

    var orders = [[Int]]()
    func order(_ taken: [Int]) {
      if taken.count == events.count { orders.append(taken) }
      for next in events.indices where !taken.contains(next) { order(taken + [next]) }
    }
    order([])
    #expect(orders.count == 40_320)
    let wrong = orders.filter { order in
      let actions = steps(order.map { events[$0] }).flatMap { $0 }
      let sends = actions.filter { $0 == .send(request) }.count
      // One end, and it is last: what was held or sent before it is given back and cancelled.
      return actions.filter { $0 == .stop }.count != 1 || actions.last != .stop
        || actions.filter { $0 == .holdTime }.count > 1 || sends > 1
        || (sends == 1 && !actions.contains(.holdTime))
    }
    #expect(wrong.isEmpty)
  }

  @Test("the time the system takes back stops everything")
  func timeTakenBack() throws {
    let saved = try answered(item(201))

    #expect(
      steps(saved, .sheetClosed, .timeTakenBack, .pictured(picture))
        == [[.holdTime], [], [.stop], []])
    #expect(
      steps(.pictured(picture), saved, .timeTakenBack, .requestEnded)
        == [[], [.holdTime, .send(request)], [.stop], []])
  }

  @Test("no picture in time ends the preview, and the limit changes nothing to one that came")
  func noPictureInTime() throws {
    let saved = try answered(item(201))

    #expect(steps(.pictured(nil), saved, .pictured(picture)) == [[.stop], [], []])
    #expect(steps(saved, .pictured(nil)) == [[.holdTime], [.stop]])
    #expect(
      steps(.pictured(picture), .pictured(nil), saved)
        == [[], [], [.holdTime, .send(request)]])
  }

  @Test("the preview is sent once")
  func sentOnce() throws {
    let saved = try answered(item(201))

    #expect(
      steps(.pictured(picture), saved, saved, .pictured(picture))
        == [[], [.holdTime, .send(request)], [], []])
  }

  @Test("the preview is sent and its item read as the contract says")
  func contract() throws {
    #expect(
      try Contract.bodyTypes(of: "put", "/api/items/{item_id}/share-preview") == ["image/*"])
    #expect(try Contract.properties(of: "Item").isSuperset(of: ["id", "is_private"]))
  }
}
