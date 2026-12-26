import CommonCrypto
import Foundation

// Automatic chamber access requires two things the existing iPhone already has:
// the trusted relay record AND access to this exact printer in Bambu Cloud.
// The access code and the derived key never cross the WebKit bridge or the relay.
enum SharedPrinter {
    static func key(relay: Relay, access: String) throws -> Data {
        guard access.utf8.count == 8, access.range(of: "^[A-Za-z0-9]{8}$", options: .regularExpression) != nil
            else { throw VaultError.invalid }
        let salt = Array("LCARS-G7/2\n\(relay.origin)\n\(relay.serial)\n\(relay.token)".utf8)
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = access.withCString { password in
            CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password, access.utf8.count,
                salt, salt.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), 600_000, &bytes, 32)
        }
        guard status == kCCSuccess else { throw VaultError.unavailable }
        return Data(bytes)
    }

    static func authenticate(_ relay: Relay, account: String) async throws -> Data {
        guard let user = try JSONSerialization.jsonObject(with: Data(account.utf8)) as? [String: Any],
              let region = user["region"] as? String, ["china", "global"].contains(region),
              let token = user["accessToken"] as? String, !token.isEmpty else { throw VaultError.invalid }
        #if targetEnvironment(simulator) && LCARS_SIMULATOR_TEST
        if relay.origin == "https://loopback.invalid", relay.serial == "TEST00000000001",
           token == "fixture", ProcessInfo.processInfo.arguments.contains("-lcars-smoke") {
            return try key(relay: relay, access: "TEST1234")
        }
        #endif
        let headers = ["Authorization": "Bearer " + token, "Accept": "application/json",
                       "Content-Type": "application/json", "X-BBL-Client-Name": "OrcaSlicer",
                       "X-BBL-Client-Type": "slicer", "X-BBL-Client-Version": "01.09.05.51",
                       "X-BBL-Language": "en-US", "X-BBL-OS-Type": "linux", "X-BBL-OS-Version": "6.2.0",
                       "X-BBL-Agent-Version": "01.09.05.01", "X-BBL-Executable-info": "{}",
                       "X-BBL-Agent-OS-Type": "linux"]
        let response = try await HTTPS.cloud(["host": region == "china" ? "api.bambulab.cn" : "api.bambulab.com",
                                               "path": "/v1/iot-service/api/user/bind", "method": "GET", "headers": headers])
        guard response["status"] as? Int == 200, let text = response["text"] as? String,
              let result = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
              let devices = result["devices"] as? [[String: Any]],
              let device = devices.first(where: { $0["dev_id"] as? String == relay.serial }),
              let code = device["dev_access_code"] as? String else { throw VaultError.unavailable }
        return try key(relay: relay, access: code)
    }
}
