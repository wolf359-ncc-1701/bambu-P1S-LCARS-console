import Foundation
import Network
import WebKit

// One bounded, cookie-less HTTPS exchange. Never follow redirects with a bearer token.
private final class Exchange: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private let limit: Int
    private var bytes = Data()
    private var completion: CheckedContinuation<(HTTPURLResponse, Data), Error>?
    init(limit: Int) { self.limit = limit }

    func read(_ request: URLRequest) async throws -> (HTTPURLResponse, Data) {
        try await withCheckedThrowingContinuation { reply in
            completion = reply
            let config = URLSessionConfiguration.ephemeral
            config.httpShouldSetCookies = false
            config.httpCookieStorage = nil
            config.urlCredentialStorage = nil
            config.urlCache = nil
            config.timeoutIntervalForResource = request.timeoutInterval
            let session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
            session.dataTask(with: request).resume()
            session.finishTasksAndInvalidate()
        }
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        completionHandler(response.expectedContentLength <= limit ? .allow : .cancel)
    }
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard bytes.count + data.count <= limit else { dataTask.cancel(); return }
        bytes.append(data)
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        defer { completion = nil }
        if error == nil, let response = task.response as? HTTPURLResponse, !(300...399).contains(response.statusCode) {
            completion?.resume(returning: (response, bytes))
        } else { completion?.resume(throwing: VaultError.network) }
    }
}

enum HTTPS {
    private static let routes = [
        "/v1/user-service/user/login": "POST",
        "/v1/user-service/user/sendemail/code": "POST",
        "/v1/user-service/user/sendsmscode": "POST",
        "/v1/iot-service/api/user/bind": "GET",
        "/v1/iot-service/api/slicer/setting?version=1.10.0.89": "GET",
        "/v1/user-service/my/tasks": "GET",
        "/v1/iot-service/api/user/project": "GET",
        "/v1/design-user-service/my/preference": "GET"
    ]
    static func cloud(_ m: [String: Any]) async throws -> [String: Any] {
        guard let host = m["host"] as? String, ["api.bambulab.cn","api.bambulab.com"].contains(host),
              let path = m["path"] as? String, let method = m["method"] as? String,
              routes[path] == method, let url = URL(string: "https://" + host + path),
              let headers = m["headers"] as? [String: String] else { throw VaultError.invalid }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 25)
        req.httpMethod = method
        for (key, value) in headers {
            let lower = key.lowercased()
            guard lower.hasPrefix("x-bbl-") || ["accept","content-type","authorization"].contains(lower),
                  key.range(of: "^[A-Za-z0-9-]+$", options: .regularExpression) != nil,
                  value.utf8.count < 16384, value.rangeOfCharacter(from: .newlines) == nil else { throw VaultError.invalid }
            req.setValue(value, forHTTPHeaderField: key)
        }
        if method == "POST" {
            guard let text = m["body"] as? String, text.utf8.count <= 8192 else { throw VaultError.invalid }
            req.httpBody = Data(text.utf8)
        }
        let (r, data) = try await Exchange(limit: 8 * 1024 * 1024).read(req)
        return ["status": r.statusCode, "text": String(decoding: data, as: UTF8.self)]
    }

    static func picture(_ relay: Relay, probe: Bool, last: String = "") async throws -> [String: Any] {
        let path = probe ? "/v1/status" : "/v1/frame.jpg"
        guard let url = URL(string: relay.origin + path) else { throw VaultError.invalid }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        req.setValue("Bearer " + relay.token, forHTTPHeaderField: "Authorization")
        if !last.isEmpty && last.range(of: #"^[0-9a-f-]{36}$"#, options: .regularExpression) != nil {
            req.setValue(last, forHTTPHeaderField: "X-Last-Frame")
        }
        let (r, data) = try await Exchange(limit: probe ? 2048 : 4*1024*1024).read(req)
        guard r.statusCode == 200 else { return ["status": r.statusCode] }
        if probe {
            guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  json["service"] as? String == "lcars-camera-v1", let online = json["publisher"] as? Bool else {
                throw VaultError.invalid
            }
            return ["status": 200, "online": online]
        }
        guard r.mimeType == "image/jpeg", data.count > 4, data.starts(with: [0xff, 0xd8]),
              data.suffix(2) == Data([0xff, 0xd9]), let id = r.value(forHTTPHeaderField: "X-Frame-Id"),
              UUID(uuidString: id) != nil, let ageString = r.value(forHTTPHeaderField: "X-Frame-Age"),
              let age = Int(ageString), (0...5000).contains(age) else { throw VaultError.invalid }
        return ["status": 200, "data": data.base64EncodedString(), "id": id, "age": age]
    }
}

// mqtt.js handles MQTT itself. Only the two Bambu brokers have a byte stream, with platform TLS trust.
@MainActor final class BrokerLinks {
    weak var page: WKWebView?
    private var connections: [Int: NWConnection] = [:]
    func open(_ id: Int, _ host: String) throws {
        guard id > 0, connections[id] == nil, connections.count < 3,
              ["cn.mqtt.bambulab.com","us.mqtt.bambulab.com"].contains(host) else { throw VaultError.invalid }
        let link = NWConnection(host: NWEndpoint.Host(host), port: 8883, using: .tls)
        connections[id] = link
        link.stateUpdateHandler = { [weak self, weak link] state in
            DispatchQueue.main.async {
                guard let self, let link, self.connections[id] === link else { return }
                switch state {
                case .ready:
                    self.emit(id, "open")
                    self.receive(id, link)
                case .waiting, .failed, .cancelled: self.finish(id, error: true)
                default: break
                }
            }
        }
        link.start(queue: .main)
    }
    func write(_ id: Int, _ text: String) throws {
        guard let link = connections[id], text.utf8.count <= 512 * 1024,
              let chunk = Data(base64Encoded: text) else { throw VaultError.invalid }
        link.send(content: chunk, completion: .contentProcessed { [weak self, weak link] error in
            if error != nil { DispatchQueue.main.async {
                guard let self, let link, self.connections[id] === link else { return }
                self.finish(id, error: true)
            }}
        })
    }
    private func receive(_ id: Int, _ link: NWConnection) {
        link.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self, weak link] data, _, eof, error in
            DispatchQueue.main.async {
                guard let self, let link, self.connections[id] === link else { return }
                if let data, !data.isEmpty { self.emit(id, "message", data.base64EncodedString()) }
                if eof || error != nil { self.finish(id, error: error != nil) }
                else { self.receive(id, link) }
            }
        }
    }
    func finish(_ id: Int, error: Bool = false) {
        guard let link = connections.removeValue(forKey: id) else { return }
        link.stateUpdateHandler = nil
        link.cancel()
        emit(id, error ? "error" : "close")
    }
    func reset() { for id in Array(connections.keys) { finish(id) } }
    private func emit(_ id: Int, _ event: String, _ payload: String = "") {
        page?.callAsyncJavaScript("window.lcarsIOS?.socketEvent(id,event,bytes)",
            arguments: ["id": id, "event": event, "bytes": payload], in: nil, contentWorld: .page, completionHandler: nil)
    }
}
