import CryptoKit
import Foundation
import Network
import Security

protocol ChamberExchange: Sendable {
    func exchange(_ data: Data) async throws -> Data
    func cancel()
}

/// A single LAN transaction. No HTTP server, redirects, DNS names, user-selected ports,
/// general-purpose network transport or background retries. Each request must receive a
/// fresh server challenge before sending an authenticated frame.
// All mutable connection state lives on the single request queue.
final class ChamberTransport: ChamberExchange, @unchecked Sendable {
    private let queue = DispatchQueue(label: "LCARS.G7.request", qos: .userInitiated)
    private let connection: NWConnection
    private let secret: SymmetricKey
    private let started = DispatchTime.now()
    private let mutation: Bool
    private let timeout: Int
    private let fastProbe: Bool
    private var pending: CheckedContinuation<Data, Error>?
    private var sent = false
    private var cancelled = false

    static func valid(_ host: String) -> Bool {
        #if (targetEnvironment(simulator) && LCARS_SIMULATOR_TEST) || (os(macOS) && LCARS_MAC_TEST)
        if host == "127.0.0.1", ProcessInfo.processInfo.arguments.contains("-lcars-smoke") { return true }
        #endif
        let fields = host.split(separator: ".", omittingEmptySubsequences: false)
        guard fields.count == 4, fields.allSatisfy({ part in
            guard let i = UInt8(part) else { return false }
            return String(i) == String(part)
        }) else { return false }
        let ip = fields.compactMap { Int($0) }
        return ip[0] == 10 || (ip[0] == 192 && ip[1] == 168) ||
            (ip[0] == 172 && (16...31).contains(ip[1]))
    }

    init(host: String, key: Data, operation: String, fastProbe: Bool = false) throws {
        self.fastProbe = fastProbe
        guard Self.valid(host), let address = IPv4Address(host), key.count == 32 else { throw VaultError.invalid }
        let config = NWParameters.tcp
        config.prohibitedInterfaceTypes = [.cellular]
        config.preferNoProxies = true
        connection = NWConnection(host: .ipv4(address), port: 8891, using: config)
        secret = SymmetricKey(data: key)
        mutation = operation == "control"
        let seconds = (operation == "history" || operation == "files") ? 15 : (operation == "pair" ? 12 : 4)
        #if targetEnvironment(simulator) && LCARS_SIMULATOR_TEST
        // Cold boot of Network.framework in a virtual iPhone can stall for seconds.
        // The macOS preflight runs both transports with the device deadlines.
        timeout = host == "127.0.0.1" && operation != "control" ? 32 : seconds
        #else
        timeout = seconds
        #endif
    }

    func exchange(_ data: Data) async throws -> Data {
        guard data.count <= 8192 - 28 else { throw VaultError.invalid }
        return try await withCheckedThrowingContinuation { callback in
            queue.async { [self] in
                if cancelled { callback.resume(throwing: VaultError.network); return }
                pending = callback
                queue.asyncAfter(deadline: .now() + .seconds(timeout)) { [weak self] in self?.finish(nil) }
                connection.stateUpdateHandler = { [weak self] state in
                    guard let self else { return }
                    switch state {
                    case .ready:
                        if self.sent { return }
                        self.sent = true
                        self.read(16) { question in self.send(data, question) }
                    case .failed, .cancelled: self.finish(nil)
                    default: break
                    }
                }
                // A remembered LAN address may not exist on the current Wi-Fi.
                // Only abandon a read when no TCP connection has been made yet.
                if fastProbe && !mutation {
                    queue.asyncAfter(deadline: .now() + .milliseconds(850)) { [weak self] in
                        if let self, !self.sent { self.finish(nil) }
                    }
                }
                connection.start(queue: queue)
            }
        }
    }

    func cancel() {
        queue.async { [self] in cancelled = true; finish(nil) }
    }

    private func finish(_ data: Data?) {
        guard let callback = pending else { return }
        pending = nil
        connection.stateUpdateHandler = nil
        connection.cancel()
        if let data { callback.resume(returning: data) }
        else { callback.resume(throwing: VaultError.network) }
    }

    private func read(_ count: Int, _ next: @escaping (Data) -> Void) {
        connection.receive(minimumIncompleteLength: count, maximumLength: count) { [weak self] data, _, _, error in
            guard let self, self.pending != nil else { return }
            guard error == nil, let data, data.count == count else { self.finish(nil); return }
            next(data)
        }
    }

    private func send(_ data: Data, _ question: Data) {
        if mutation && DispatchTime.now().uptimeNanoseconds - started.uptimeNanoseconds > 1_500_000_000 {
            finish(nil)
            return
        }
        guard let message = try? AES.GCM.seal(data, using: secret,
            authenticating: Data("LCARS-G7/1/request".utf8) + question).combined else { finish(nil); return }
        var size = UInt32(message.count).bigEndian
        let bytes = withUnsafeBytes(of: &size) { Data($0) } + message
        let aad = Data("LCARS-G7/1/reply".utf8) + question + message.prefix(12)
        connection.send(content: bytes, completion: .contentProcessed { [weak self] error in
            guard let self, self.pending != nil else { return }
            if error != nil { self.finish(nil); return }
            self.read(4) { header in
                let length = header.reduce(0) { ($0 << 8) | Int($1) }
                guard (28...2_097_152).contains(length) else { self.finish(nil); return }
                self.read(length) { response in
                    guard let box = try? AES.GCM.SealedBox(combined: response),
                          let result = try? AES.GCM.open(box, using: self.secret, authenticating: aad) else {
                        self.finish(nil); return
                    }
                    self.finish(result)
                }
            }
        })
    }
}

// Never forward a viewer bearer credential to another origin, including on an upgrade.
private final class NoRedirect: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// One bounded transaction. The relay only sees the request id, the fresh challenge
/// and opaque boxes. Control requests are never retried after a lost acknowledgement.
final class RemoteChamberTransport: ChamberExchange, @unchecked Sendable {
    private let session: URLSession
    private let task: URLSessionWebSocketTask
    private let secret: SymmetricKey
    private let started = DispatchTime.now()
    private let mutation: Bool
    private let limit: TimeInterval

    init(relay: Relay, key: Data, operation: String) throws {
        guard key.count == 32, var components = URLComponents(string: relay.origin),
              components.scheme == "https", components.host != nil else { throw VaultError.invalid }
        components.scheme = "wss"
        components.path = "/v1/control"
        #if (targetEnvironment(simulator) && LCARS_SIMULATOR_TEST) || (os(macOS) && LCARS_MAC_TEST)
        if relay.origin == "https://loopback.invalid", ProcessInfo.processInfo.arguments.contains("-lcars-smoke") {
            components.scheme = "ws"
            components.host = "127.0.0.1"
            components.port = 18891
        }
        #endif
        guard let url = components.url else { throw VaultError.invalid }
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpAdditionalHeaders = ["Authorization": "Bearer " + relay.token]
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        let seconds: TimeInterval = ["history", "files"].contains(operation) ? 20 : (operation == "control" ? 7 : 9)
        #if targetEnvironment(simulator) && LCARS_SIMULATOR_TEST
        limit = url.host == "127.0.0.1" && operation != "control" ? 32 : seconds
        #else
        limit = seconds
        #endif
        config.timeoutIntervalForRequest = limit
        config.timeoutIntervalForResource = limit
        session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: limit)
        request.setValue("Bearer " + relay.token, forHTTPHeaderField: "Authorization")
        task = session.webSocketTask(with: request)
        task.maximumMessageSize = 17 + 2_097_152
        secret = SymmetricKey(data: key)
        mutation = operation == "control"
    }

    func exchange(_ data: Data) async throws -> Data {
        // WebSocket timeouts do not enforce a deadline after the HTTP upgrade.
        let deadline = DispatchWorkItem { [weak self] in self?.cancel() }
        DispatchQueue.global().asyncAfter(deadline: .now() + limit, execute: deadline)
        defer { deadline.cancel(); cancel() }
        return try await withTaskCancellationHandler(operation: { try await transact(data) },
                                                     onCancel: { self.cancel() })
    }

    private func transact(_ data: Data) async throws -> Data {
        try Task.checkCancellation()
        guard data.count <= 8192 - 28 else { throw VaultError.invalid }
        var identifier = [UInt8](repeating: 0, count: 16)
        guard SecRandomCopyBytes(kSecRandomDefault, 16, &identifier) == errSecSuccess else { throw VaultError.invalid }
        let id = Data(identifier)
        task.resume()
        try await task.send(.data(Data([1]) + id))
        let question = try await receive(kind: 1, id: id, length: 16...16)
        try Task.checkCancellation()
        if mutation && DispatchTime.now().uptimeNanoseconds - started.uptimeNanoseconds > 2_500_000_000 {
            throw VaultError.network
        }
        guard let sealed = try AES.GCM.seal(data, using: secret,
            authenticating: Data("LCARS-G7/1/request".utf8) + question).combined else { throw VaultError.invalid }
        try await task.send(.data(Data([2]) + id + sealed))
        let response = try await receive(kind: 2, id: id, length: 28...2_097_152)
        let aad = Data("LCARS-G7/1/reply".utf8) + question + sealed.prefix(12)
        return try AES.GCM.open(AES.GCM.SealedBox(combined: response), using: secret, authenticating: aad)
    }

    func cancel() {
        task.cancel(with: .goingAway, reason: nil)
        session.invalidateAndCancel()
    }

    private func receive(kind: UInt8, id: Data, length: ClosedRange<Int>) async throws -> Data {
        guard case .data(let message) = try await task.receive(),
              length.contains(message.count - 17), message.first == kind,
              message.dropFirst().prefix(16) == id else { throw VaultError.network }
        return Data(message.dropFirst(17))
    }
}
