// swift-tools-version: 6.0
// The pure logic of the extensions (share-extension design D3, ios-widget design D2). `share/Core`
// and `widget/Core` are each compiled twice: into their extension by the Xcode target that
// @bacons/apple-targets generates from `share/` or `widget/`, and here as the `ShareCore` and
// `WidgetCore` libraries that `swift test` checks. The two libraries share no code: the contract is
// what they share (ADR-0036). Nothing in this file is part of a target.
import PackageDescription

let package = Package(
  name: "HippoShare",
  platforms: [.iOS(.v18), .macOS(.v14)],
  products: [
    .library(name: "ShareCore", targets: ["ShareCore"]),
    .library(name: "WidgetCore", targets: ["WidgetCore"]),
  ],
  targets: [
    .target(name: "ShareCore", path: "share/Core"),
    .testTarget(name: "ShareCoreTests", dependencies: ["ShareCore"], path: "ShareCoreTests"),
    .target(name: "WidgetCore", path: "widget/Core"),
    .testTarget(name: "WidgetCoreTests", dependencies: ["WidgetCore"], path: "WidgetCoreTests"),
  ]
)
