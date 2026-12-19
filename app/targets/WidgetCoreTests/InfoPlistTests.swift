import Foundation
import Testing

/// Requirement: the widget is an extension without any shared capability (RG-136, ADR-0013,
/// ADR-0014, ADR-0049, design D2). Reads the versioned files of `widget/`.
struct InfoPlistTests {
  private let widgetFolder = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent()  // WidgetCoreTests
    .deletingLastPathComponent()  // targets
    .appendingPathComponent("widget", isDirectory: true)

  @Test("Versioned configuration of the widget target")
  func versionedConfigurationOfTheWidgetTarget() throws {
    let files = try FileManager.default.contentsOfDirectory(atPath: widgetFolder.path)
    let config = try String(
      contentsOf: widgetFolder.appendingPathComponent("expo-target.config.js"), encoding: .utf8)
    let data = try Data(contentsOf: widgetFolder.appendingPathComponent("Info.plist"))
    let plist = try #require(
      try PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any])

    // No entitlements: no App Group, no shared keychain.
    #expect(!files.contains { $0.hasSuffix(".entitlements") })
    #expect(config.firstMatch(of: /entitlements\s*:/) == nil)
    #expect(!config.contains("application-groups"))
    #expect(!config.contains("keychain-access-groups"))
    #expect(config.contains("type: 'widget'"))
    #expect(config.contains("bundleIdentifier: '.widget'"))

    // The extension point of a widget, and nothing else in the versioned file.
    #expect(Set(plist.keys) == ["NSExtension", "NSAppTransportSecurity"])
    let extensionInfo = try #require(plist["NSExtension"] as? [String: Any])
    #expect(Set(extensionInfo.keys) == ["NSExtensionPointIdentifier"])
    #expect(
      extensionInfo["NSExtensionPointIdentifier"] as? String == "com.apple.widgetkit-extension")

    // Plain HTTP for local addresses only (the simulator reaches the Mac's backend).
    let transport = try #require(plist["NSAppTransportSecurity"] as? [String: Any])
    #expect(Set(transport.keys) == ["NSAllowsLocalNetworking"])
    #expect(transport["NSAllowsLocalNetworking"] as? Bool == true)
  }

  @Test("nothing under widget/ is a test, a package or a log")
  func onlyTheTargetUnderWidget() throws {
    let enumerator = try #require(FileManager.default.enumerator(atPath: widgetFolder.path))
    for case let path as String in enumerator where path.hasSuffix(".swift") {
      let source = try String(
        contentsOf: widgetFolder.appendingPathComponent(path), encoding: .utf8)
      #expect(!path.hasSuffix("Package.swift"), "\(path)")
      #expect(!source.contains("import Testing"), "\(path)")
      #expect(!source.contains("import XCTest"), "\(path)")
      #expect(source.firstMatch(of: /\bprint\(|os_log|Logger\b|NSLog/) == nil, "\(path)")
    }
  }
}
