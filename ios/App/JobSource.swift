import Foundation

/// A native, read-only view of the same G7. It doesn't load WebKit, retain the
/// Bambu session, stream video, or have a generic action parameter.
struct JobSource {
    let serial: String
    let host: String
    let key: Data
    let relay: Relay?
    let preferRemote: Bool

    private func read(remote: Bool) async throws -> [String: Any] {
        let transport: ChamberExchange
        if remote {
            guard let relay, relay.serial == serial else { throw VaultError.invalid }
            transport = try RemoteChamberTransport(relay: relay, key: key, operation: "progress")
        } else {
            transport = try ChamberTransport(host: host, key: key, operation: "progress", fastProbe: relay != nil)
        }
        let beginning = DispatchTime.now().uptimeNanoseconds
        let bytes = try await withTaskCancellationHandler(operation: {
            try Task.checkCancellation()
            return try await transport.exchange(Data(#"{"op":"progress"}"#.utf8))
        }, onCancel: { transport.cancel() })
        try Task.checkCancellation()
        let lag = Int((DispatchTime.now().uptimeNanoseconds - beginning) / 1_000_000)
        guard bytes.count < 4096, let root = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              root["serial"] as? String == serial, var report = root["print"] as? [String: Any],
              let job = report["job"] as? String, job.hasPrefix(serial + "|"),
              let phase = report["phase"] as? String,
              ["RUNNING", "PAUSE", "PREPARE", "FINISH", "FAILED", "IDLE"].contains(phase),
              let age = report["age"] as? Int, (0..<45000).contains(age), age + lag < 45000,
              let percent = report["percent"] as? Int, (0...100).contains(percent) else { throw VaultError.network }
        report["age"] = age + lag
        return report
    }

    func sample() async throws -> [String: Any] {
        let remote = (preferRemote || host.isEmpty) && relay != nil
        do { return try await read(remote: remote) }
        catch {
            try Task.checkCancellation()
            guard relay != nil, !host.isEmpty else { throw error }
            return try await read(remote: !remote)
        }
    }
}
