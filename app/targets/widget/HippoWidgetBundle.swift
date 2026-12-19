import SwiftUI
import WidgetKit

/// The widgets of Hippo: the edition of the morning only (RG-136, ADR-0049).
@main
struct HippoWidgetBundle: WidgetBundle {
  var body: some Widget {
    EditionWidget()
  }
}
