import Foundation

/// The links the widget opens, read by the app's own routing (expo-router, scheme `hippo`): `/` is
/// Aujourd'hui, `/editions/<date>/<id>` the screen of an event, which marks it read (RG-123,
/// design D7). The one place where their form is written.
enum WidgetLinks {
  static let today = URL(string: "hippo:///") ?? URL(fileURLWithPath: "/")

  static func event(date: String, id: Int64) -> URL {
    URL(string: "hippo:///editions/\(date)/\(id)") ?? today
  }
}
