import Foundation
import Security

enum VaultError: Error { case unavailable, invalid, network }

enum Vault {
    private static func query(_ name: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword,
         kSecAttrService: (Bundle.main.bundleIdentifier ?? "P1S") + ".local",
         kSecAttrAccount: name]
    }
    static func read(_ name: String) throws -> String {
        var q = query(name)
        q[kSecReturnData] = true
        q[kSecMatchLimit] = kSecMatchLimitOne
        var data: CFTypeRef?
        let result = SecItemCopyMatching(q as CFDictionary, &data)
        if result == errSecItemNotFound { return "" }
        guard result == errSecSuccess, let bytes = data as? Data,
              let value = String(data: bytes, encoding: .utf8) else { throw VaultError.unavailable }
        return value
    }
    static func put(_ name: String, _ value: String) throws {
        var q = query(name)
        if value.isEmpty {
            let result = SecItemDelete(q as CFDictionary)
            guard result == errSecSuccess || result == errSecItemNotFound else { throw VaultError.unavailable }
            return
        }
        let data = Data(value.utf8)
        guard data.count <= 16384 else { throw VaultError.invalid }
        let update = [kSecValueData: data] as CFDictionary
        let status = SecItemUpdate(q as CFDictionary, update)
        if status == errSecSuccess { return }
        guard status == errSecItemNotFound else { throw VaultError.unavailable }
        q[kSecValueData] = data
        q[kSecAttrAccessible] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        if SecItemAdd(q as CFDictionary, nil) != errSecSuccess { throw VaultError.unavailable }
    }
}

struct Relay: Codable {
    let serial: String
    let origin: String
    let token: String

    init(serial: String, origin: String, token: String) throws {
        let root = origin.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        let normalized = root.hasSuffix("/") ? String(root.dropLast()) : root
        guard serial.range(of: #"^[a-zA-Z0-9_-]{4,64}$"#, options: .regularExpression) != nil,
              normalized.utf8.count < 256,
              normalized.range(of: #"^https://([a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,24}$"#, options: .regularExpression) != nil,
              token.range(of: #"^[0-9a-f]{64}$"#, options: .regularExpression) != nil,
              let url = URL(string: normalized), url.absoluteString == normalized else { throw VaultError.invalid }
        self.serial = serial
        self.origin = normalized
        self.token = token
    }
    static func load() throws -> Relay? {
        let text = try Vault.read("viewer")
        guard !text.isEmpty else { return nil }
        let value = try JSONDecoder().decode(Relay.self, from: Data(text.utf8))
        return try Relay(serial: value.serial, origin: value.origin, token: value.token)
    }
    func save() throws {
        try Vault.put("viewer", String(decoding: JSONEncoder().encode(self), as: UTF8.self))
    }
}
