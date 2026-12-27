import Foundation

/// What the bundled contract (`api/openapi.bundled.gen.json`) declares, so that the extension never
/// sends nor reads an undeclared member, nor calls an undeclared operation.
enum Contract {
  static let repository = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent()  // ShareCoreTests
    .deletingLastPathComponent()  // targets
    .deletingLastPathComponent()  // app
    .deletingLastPathComponent()  // repository

  static func properties(of schema: String) throws -> Set<String> {
    let definition = try member(["components", "schemas", schema, "properties"])
    return Set(definition.keys)
  }

  /// The types of the body an operation takes.
  static func bodyTypes(of method: String, _ path: String) throws -> Set<String> {
    Set(try member(["paths", path, method, "requestBody", "content"]).keys)
  }

  private static func member(_ names: [String]) throws -> [String: Any] {
    let file = repository.appendingPathComponent("api/openapi.bundled.gen.json")
    var found = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any]
    for name in names { found = found?[name] as? [String: Any] }
    guard let found else { throw ContractError.missing(names.joined(separator: " > ")) }
    return found
  }
}

enum ContractError: Error {
  case missing(String)
}
