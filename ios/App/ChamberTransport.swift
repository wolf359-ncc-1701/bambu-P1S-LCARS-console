import CryptoKit
import Foundation
import Network
import Security

protocol ChamberExchange {
    func exchange(_ data: Data) async throws -> Data
    func cancel()
}

/// A single LAN transaction. No HTTP server, redirects, DNS names, user-selected ports,
/// general-purpose network transport or background retries. Each request must receive a
/// fresh server challenge before sending an authenticated frame.
final class ChamberTransport: ChamberExchange {
    private let queue = DispatchQueue(label: "LCARS.G7.request", qos: .userInitiated)
    private let connection: NWConnection
    private let secret: SymmetricKey
    private let started = DispatchTime.now()
    private let mutation: Bool
    private let timeout: Int
    private var pending: CheckedContinuation<Data, Error>?
    private var sent = false
    private var cancelled = false

    static func valid(_ host: String) -> Bool {
        #if targetEnvironment(simulator) && LCARS_SIMULATOR_TEST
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

    init(host: String, key: Data, operation: String) throws {
        guard Self.valid(host), let address = IPv4Address(host), key.count == 32 else { throw VaultError.invalid }
        let config = NWParameters.tcp
        config.prohibitedInterfaceTypes = [.cellular]
        config.preferNoProxies = true
        connection = NWConnection(host: .ipv4(address), port: 8891, using: config)
        secret = SymmetricKey(data: key)
        mutation = operation == "control"
        timeout = (operation == "history" || operation == "files") ? 15 : (operation == "pair" ? 12 : 4)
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

/// One authenticated transaction over the personal Cloudflare relay. The relay carries
/// only the G7 challenge and sealed request; the chamber key remains in the Keychain.
final class RemoteChamberTransport: ChamberExchange {
    private let session: URLSession
    private let task: URLSessionWebSocketTask
    private let secret: SymmetricKey
    private let started = DispatchTime.now()
    private let mutation: Bool

    init(relay: Relay, key: Data, operation: String) throws {
        guard key.count == 32, let url = URL(string: relay.origin + "/v1/control") else { throw VaultError.invalid }
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = operation == "history" || operation == "files" ? 20 : 12
        session = URLSession(configuration: config)
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData,
                                 timeoutInterval: config.timeoutIntervalForRequest)
        request.setValue("Bearer " + relay.token, forHTTPHeaderField: "Authorization")
        task = session.webSocketTask(with: request)
        secret = SymmetricKey(data: key)
        mutation = operation == "control"
    }

    func exchange(_ data: Data) async throws -> Data {
        guard data.count <= 8192 - 28 else { throw VaultError.invalid }
        var identifier = [UInt8](repeating: 0, count: 16)
        guard SecRandomCopyBytes(kSecRandomDefault, 16, &identifier) == errSecSuccess else { throw VaultError.invalid }
        let id = Data(identifier)
        task.resume()
        let challengeMessage = try await receive()
        guard challengeMessage.count == 33, challengeMessage.first == 1,
              challengeMessage.dropFirst().prefix(16) == id else { throw VaultError.network }
        let question = Data(challengeMessage.suffix(16))
        if mutation && DispatchTime.now().uptimeNanoseconds - started.uptimeNanoseconds > 2_500_000_000 {
            throw VaultError.network
        }
        guard let sealed = try? AES.GCM.seal(data, using: secret,
            authenticating: Data("LCARS-G7/1/request".utf8) + question).combined else { throw VaultError.invalid }
        try await send(Data([2]) + id + sealed)
        let responseMessage = try await receive()
        guard responseMessage.count >= 45, responseMessage.first == 2,
              responseMessage.dropFirst().prefix(16) == id else { throw VaultError.network }
        let response = Data(responseMessage.suffix(from: 17))
        let aad = Data("LCARS-G7/1/reply".utf8) + question + response.prefix(12)
        guard let box = try? AES.GCM.SealedBox(combined: response),
              let result = try? AES.GCM.open(box, using: secret, authenticating: aad) else {
            throw VaultError.network
        }
        task.cancel(with: .goingAway, reason: nil)
        return result
    }

    func cancel() {
        task.cancel(with: .goingAway, reason: nil)
        session.finishTasksAndInvalidate()
    }

    private func receive() async throws -> Data {
        try await withCheckedThrowingContinuation { callback in
            task.receive { result in
                switch result {
                case .success(.data(let data)): callback.resume(returning: data)
                case .success(.string): callback.resume(throwing: VaultError.invalid)
                case .failure: callback.resume(throwing: VaultError.network)
                @unknown default: callback.resume(throwing: VaultError.invalid)
                }
            }
        }
    }

    private func send(_ data: Data) async throws {
        try await withCheckedThrowingContinuation { (callback: CheckedContinuation<Void, Error>) in
            task.send(.data(data)) { error in
                if let error { callback.resume(throwing: error) }
                else { callback.resume() }
            }
        }
    }
}
