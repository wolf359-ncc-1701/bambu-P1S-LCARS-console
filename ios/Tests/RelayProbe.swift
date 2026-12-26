// This command runs separately from the app on the build host. It exercises
// the actual transport deadlines, Java framing, and common progress reader.
import Foundation

enum HTTPS {
    static func cloud(_ request: [String: Any]) async throws -> [String: Any] {
        throw VaultError.invalid
    }
}

@main struct RelayProbe {
    static func main() async {
        var stage = "identity"
        do {
            let relay = try Relay(serial: "TEST00000000001", origin: "https://loopback.invalid",
                                  token: String(repeating: "a", count: 64))
            let key = try SharedPrinter.key(relay: relay, access: "TEST1234")
            for remote in [false, true] {
                stage = remote ? "websocket" : "lan"
                let client: ChamberExchange
                if remote {
                    client = try RemoteChamberTransport(relay: relay, key: key, operation: "state")
                } else {
                    client = try ChamberTransport(host: "127.0.0.1", key: key, operation: "state")
                }
                let bytes = try await client.exchange(Data(#"{"op":"state","probe":true}"#.utf8))
                guard let record = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
                      record["serial"] as? String == relay.serial, record["revision"] as? String == "lab-1"
                      else { throw VaultError.network }
                stage += " progress"
                let source = JobSource(serial: relay.serial, host: remote ? "" : "127.0.0.1",
                                       key: key, relay: remote ? relay : nil, preferRemote: remote)
                let result = try await source.sample()
                guard result["percent"] as? Int == 72,
                      result["job"] as? String == relay.serial + "|77|101" else { throw VaultError.network }
                print("Native preflight passed", stage)
            }
        } catch {
            print("Native probe failed", stage, error)
            exit(1)
        }
    }
}
