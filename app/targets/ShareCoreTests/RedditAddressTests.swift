import Foundation
import Testing

@testable import ShareCore

/// Which links have their preview asked for: the cases of the backend, so that both agree.
struct RedditAddressTests {
  private struct Case: Decodable {
    struct Post: Decodable {}

    let name: String
    let `in`: String
    let want: Post?
  }

  @Test("Only a post of Reddit is asked")
  func onlyAPostOfRedditIsAsked() throws {
    let file = Contract.repository
      .appendingPathComponent("backend/internal/capture/testdata/reddit.json")
    let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: file))

    #expect(cases.count >= 38)
    for one in cases {
      let page = RedditAddress.page(of: one.in)
      #expect((page != nil) == (one.want != nil), "\(one.name)")
      #expect(page?.query() == nil && page?.fragment() == nil, "\(one.name)")
    }
  }

  @Test("the preview is asked for without what the share added")
  func address() {
    #expect(
      RedditAddress.page(of: " http://WWW.Reddit.com/r/example/s/AbCdEf1234?share_id=x#top\n")?
        .absoluteString == "https://www.reddit.com/r/example/s/AbCdEf1234")
    #expect(
      RedditAddress.page(of: "https://www.reddit.com/r/example/comments/abc123/%C3%A9t%C3%A9/")?
        .absoluteString == "https://www.reddit.com/r/example/comments/abc123/%C3%A9t%C3%A9/")
  }

  @Test("another scheme or no address has no preview")
  func notAnAddress() {
    #expect(RedditAddress.page(of: "ftp://www.reddit.com/r/example/s/AbCdEf1234") == nil)
    #expect(RedditAddress.page(of: "") == nil)
  }
}
