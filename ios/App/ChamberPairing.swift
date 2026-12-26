import AVFoundation
import CryptoKit
import UIKit
import UniformTypeIdentifiers
import VisionKit

/// Configurations are imported and validated natively. The web view gets the IP
/// and authenticated telemetry, never the saved key, the QR payload or a file URL.
@MainActor final class ChamberPairing: NSObject, UIDocumentPickerDelegate,
        UIAdaptivePresentationControllerDelegate, DataScannerViewControllerDelegate {
    weak var presenter: UIViewController?
    private weak var sheet: UIViewController?
    private weak var scanner: DataScannerViewController?
    private var callback: CheckedContinuation<Data, Error>?
    private var epoch = 0
    private var links: [UUID: ChamberExchange] = [:]
    private var pairing = false
    private var writing = false

    private struct Peer: Codable {
        let host: String
        let key: Data
        init(_ ip: String, _ secret: Data) throws {
            guard (ip.isEmpty || ChamberTransport.valid(ip)), secret.count == 32 else { throw VaultError.invalid }
            host = ip
            key = secret
        }
    }
    private var peer: Peer?
    private let name = "chamber-lan-v1"

    // A saved LAN peer is an optional fallback. The implicit peer only exists
    // in this login session, and is bound to the selected relay and printer.
    private var automatic: Peer?
    private var chosen: Peer?
    private var selected = ""
    private var source: Relay?
    private var fallbackRelay: Relay?
    private var useRelay = false
    private var nextLocalTry = Date.distantPast
    private var nextAuthentication = Date.distantPast
    private var sessionExpires = Date.distantPast
    private var identity: Data?
    private let cache = "chamber-shared-v2"
    private struct SavedSession: Codable {
        let identity: Data
        let expires: Date
        let peer: Peer
    }
    // Bounded Keychain cache. A fresh process can use the last verified LAN
    // route even while outside services are unavailable. Never store the code.
    private func saveVerifiedSession(_ p: Peer) {
        guard let identity, automatic?.key == p.key, Date() < sessionExpires else { return }
        let session = SavedSession(identity: identity, expires: sessionExpires, peer: p)
        if let data = try? JSONEncoder().encode(session) {
            try? Vault.put(cache, String(decoding: data, as: UTF8.self))
        }
    }

    func invalidateSession() {
        resetSource()
        try? Vault.put(cache, "")
    }
    private var recentRevision = ""
    private var verifiedAt = Date.distantPast
    private let disabled = "lcars.shared.off"

    func load() throws -> String {
        let raw = try Vault.read(name)
        if raw.isEmpty { peer = nil; return "" }
        guard let saved = try? JSONDecoder().decode(Peer.self, from: Data(raw.utf8)) else { peer = nil; return "" }
        guard ChamberTransport.valid(saved.host), saved.key.count == 32 else { peer = nil; return "" }
        peer = try Peer(saved.host, saved.key)
        return saved.host
    }

    func suspend() {
        epoch += 1
        recentRevision = ""
        links.values.forEach { $0.cancel() }
        links.removeAll()
    }

    func resetSource() {
        suspend()
        chosen = nil
        automatic = nil
        identity = nil
        source = nil
        fallbackRelay = nil
        selected = ""
        nextLocalTry = .distantPast
        nextAuthentication = .distantPast
        sessionExpires = .distantPast
    }

    func select(_ serial: String, relay: Relay?, retry: Bool) throws -> String {
        guard !writing, !pairing else { throw VaultError.invalid }
        resetSource()
        selected = serial
        fallbackRelay = relay?.serial == serial ? relay : nil
        if retry {
            UserDefaults.standard.removeObject(forKey: disabled)
            try? Vault.put(cache, "")
        }
        if let relay, relay.serial == serial, !UserDefaults.standard.bool(forKey: disabled),
           !(try Vault.read("cloud")).isEmpty {
            source = relay
            // A different login, viewer, origin or printer cannot reuse this entry.
            let account = try Vault.read("cloud")
            let mark = Data(SHA256.hash(data: Data("\(serial)\n\(relay.origin)\n\(relay.token)\n\(account)".utf8)))
            identity = mark
            if !retry, let saved = try? Vault.read(cache),
               let item = try? JSONDecoder().decode(SavedSession.self, from: Data(saved.utf8)),
               item.identity == mark, (0.0...21600.0).contains(item.expires.timeIntervalSinceNow),
               let verified = try? Peer(item.peer.host, item.peer.key) {
                automatic = verified
                sessionExpires = item.expires
            }
            return "G7"
        }
        return peer?.host ?? ""
    }

    func forget() throws {
        invalidateSession()
        try Vault.put(name, "")
        peer = nil
        UserDefaults.standard.set(true, forKey: disabled)
    }

    private func query(_ p: Peer, _ request: [String: Any], relay: Relay? = nil) async throws -> [String: Any] {
        guard let op = request["op"] as? String, links.count < 4,
              UIApplication.shared.applicationState == .active else { throw VaultError.invalid }
        let id = UUID()
        let client: ChamberExchange
        if let relay {
            client = try RemoteChamberTransport(relay: relay, key: p.key, operation: op)
        } else {
            guard !p.host.isEmpty else { throw VaultError.invalid }
            client = try ChamberTransport(host: p.host, key: p.key, operation: op, fastProbe: fallbackRelay != nil)
        }
        let mine = epoch
        links[id] = client
        defer { links.removeValue(forKey: id) }
        let bytes = try await client.exchange(JSONSerialization.data(withJSONObject: request))
        guard mine == epoch, UIApplication.shared.applicationState == .active,
              let value = try JSONSerialization.jsonObject(with: bytes) as? [String: Any] else {
            throw VaultError.network
        }
        return value
    }

    private func authenticate(_ relay: Relay) async throws -> Peer {
        if let automatic, Date() < sessionExpires { return automatic }
        guard Date() >= nextAuthentication else { throw VaultError.network }
        let mine = epoch
        nextAuthentication = Date().addingTimeInterval(12)
        let key = try await SharedPrinter.authenticate(relay, account: Vault.read("cloud"))
        guard mine == epoch else { throw VaultError.network }
        let candidate = try Peer(automatic?.host ?? "", key)
        automatic = candidate
        sessionExpires = Date().addingTimeInterval(6 * 3600)
        return candidate
    }

    // Reads can change transport. A write uses the exact peer and route that
    // returned the current revision, once. Lost acknowledgements are never replayed.
    private func read(_ p: Peer, _ request: [String: Any], via relay: Relay?) async throws -> ([String: Any], Bool) {
        let mine = epoch
        let localFirst = !p.host.isEmpty && (relay == nil || Date() >= nextLocalTry)
        if localFirst {
            do { return (try await query(p, request), false) }
            catch {
                guard mine == epoch, relay != nil else { throw error }
                nextLocalTry = Date().addingTimeInterval(90)
            }
        }
        guard let relay else { throw VaultError.network }
        do { return (try await query(p, request, relay: relay), true) }
        catch {
            guard mine == epoch, !p.host.isEmpty, !localFirst else { throw error }
            let result = try await query(p, request)
            nextLocalTry = .distantPast
            return (result, false)
        }
    }

    private func take(_ response: [String: Any], from p: Peer, remote: Bool) throws -> [String: Any] {
        guard let revision = response["revision"] as? String, !revision.isEmpty,
              let serial = response["serial"] as? String, (selected.isEmpty || selected == serial),
              response["state"] is [String: Any] else { throw VaultError.network }
        var answer = response
        answer["route"] = remote ? "relay" : "lan"
        answer.removeValue(forKey: "address")
        var verified = p
        if let ip = response["address"] as? String, ChamberTransport.valid(ip) {
            verified = try Peer(ip, p.key)
            if automatic?.key == p.key { automatic = verified }
        }
        if chosen?.key != verified.key || chosen?.host != verified.host {
            saveVerifiedSession(verified)
        }
        chosen = verified
        useRelay = remote
        verifiedAt = Date()
        recentRevision = revision
        return answer
    }

    func request(_ message: [String: Any], relay: Relay?) async throws -> Any {
        guard var request = message["request"] as? [String: Any],
              let op = request["op"] as? String, ["state", "control", "history", "files"].contains(op)
            else { throw VaultError.invalid }
        let remote = relay?.serial == selected ? relay : nil
        if op == "control" {
            let age = Date().timeIntervalSince(verifiedAt)
            guard !writing, !pairing, let chosen, !recentRevision.isEmpty, age >= 0, age < 6.5,
                  recentRevision == request["revision"] as? String, !useRelay || remote != nil else { throw VaultError.invalid }
            // A pre-command state read must never restore its old revision.
            suspend()
            writing = true
            defer { writing = false }
            let response = try await query(chosen, request, relay: useRelay ? remote : nil)
            return try take(response, from: chosen, remote: useRelay)
        }
        if op != "state" {
            guard let chosen else { throw VaultError.network }
            return try await query(chosen, request, relay: useRelay ? remote : nil)
        }
        guard !writing, !pairing else { throw VaultError.invalid }
        let mine = epoch
        if let source {
            do {
                var p = try await authenticate(source)
                if p.host.isEmpty && chosen?.key != p.key {
                    // Discover the private route only inside an authenticated response.
                    let proof = try await query(p, ["op":"state","probe":true], relay: source)
                    guard proof["serial"] as? String == selected, proof["revision"] is String else {
                        throw VaultError.network
                    }
                    if let ip = proof["address"] as? String, ChamberTransport.valid(ip) {
                        p = try Peer(ip, p.key)
                        automatic = p
                    }
                    // Present the first sample immediately. The next poll fetches the chart.
                    if mine == epoch, !writing { return try take(proof, from: p, remote: true) }
                    throw VaultError.network
                }
                let (response, remote) = try await read(p, request, via: source)
                guard mine == epoch, !writing else { throw VaultError.network }
                return try take(response, from: p, remote: remote)
            } catch {
                guard mine == epoch, !writing, peer != nil else { throw error }
            }
        }
        guard let peer else { throw VaultError.invalid }
        request.removeValue(forKey: "binding")
        let (response, routed) = try await read(peer, request, via: remote)
        guard mine == epoch, !writing else { throw VaultError.network }
        return try take(response, from: peer, remote: routed)
    }

    // Frozen credentials for a user-started, read-only job. No WebKit or Keychain
    // access while locked, and no ability to construct a command from the widget.
    func progressSource() throws -> JobSource {
        guard let chosen, !selected.isEmpty, !recentRevision.isEmpty,
              (0..<15.0).contains(Date().timeIntervalSince(verifiedAt)) else { throw VaultError.unavailable }
        return JobSource(serial: selected, host: chosen.host, key: chosen.key,
                         relay: fallbackRelay, preferRemote: useRelay)
    }

    func pair(_ m: [String: Any], relay: Relay?) async throws -> String {
        guard !pairing, !writing, let source = m["source"] as? String else { throw VaultError.invalid }
        pairing = true
        defer { pairing = false }
        let candidate: Peer
        if source == "host", let peer, let host = m["host"] as? String {
            candidate = try Peer(host, peer.key)
        } else {
            let qr = source == "qr"
            guard qr || source == "file" else { throw VaultError.invalid }
            let data = try await choose(qr: qr)
            guard data.count <= 2048, let object = try JSONSerialization.jsonObject(with: data) as? [String: String],
                  object.count == 3, object["type"] == "LCARS-G7/1", let host = object["host"],
                  ChamberTransport.valid(host), let encoded = object[qr ? "pair" : "key"],
                  let secret = Data(base64Encoded: encoded) else { throw VaultError.invalid }
            guard ChamberTransport.valid(host) else { throw VaultError.invalid }
            let offered = try Peer(host, secret)
            if qr {
                let reply = try await query(offered, ["op":"pair"])
                guard let raw = reply["key"] as? String, let issued = Data(base64Encoded: raw) else { throw VaultError.invalid }
                candidate = try Peer(host, issued)
            } else { candidate = offered }
        }
        let remote = source == "file" && relay?.serial == selected ? relay : nil
        let (proof, _) = try await read(candidate, ["op":"state", "probe":true], via: remote)
        guard proof["revision"] is String, proof["state"] is [String: Any],
              selected.isEmpty || proof["serial"] as? String == selected else { throw VaultError.network }
        try Vault.put(name, String(decoding: JSONEncoder().encode(candidate), as: UTF8.self))
        let printer = selected
        invalidateSession()
        selected = printer
        fallbackRelay = relay?.serial == printer ? relay : nil
        peer = candidate
        UserDefaults.standard.set(true, forKey: disabled)
        return candidate.host
    }

    private func choose(qr: Bool) async throws -> Data {
        #if targetEnvironment(simulator) && LCARS_SIMULATOR_TEST
        if !qr, ProcessInfo.processInfo.arguments.contains("-lcars-smoke") {
            let testFile = ["type": "LCARS-G7/1", "host": "127.0.0.1",
                            "key": Data(repeating: 0, count: 32).base64EncodedString()]
            return try JSONSerialization.data(withJSONObject: testFile)
        }
        #endif
        guard callback == nil, let presenter, presenter.presentedViewController == nil else { throw VaultError.invalid }
        if qr {
            guard DataScannerViewController.isSupported,
                  await AVCaptureDevice.requestAccess(for: .video), DataScannerViewController.isAvailable else {
                throw VaultError.unavailable
            }
        }
        return try await withCheckedThrowingContinuation { pending in
            callback = pending
            let panel: UIViewController
            if qr {
                let view = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])],
                    qualityLevel: .balanced, recognizesMultipleItems: false, isHighFrameRateTrackingEnabled: false)
                scanner = view
                view.delegate = self
                view.title = "扫描 G7 的仓温配对码"
                view.navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel,
                    target: self, action: #selector(cancel))
                panel = UINavigationController(rootViewController: view)
                panel.modalPresentationStyle = .fullScreen
            } else {
                let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: false)
                picker.delegate = self
                picker.allowsMultipleSelection = false
                panel = picker
            }
            sheet = panel
            panel.presentationController?.delegate = self
            presenter.present(panel, animated: true) { [weak self] in
                do { try self?.scanner?.startScanning() } catch { self?.cancel() }
            }
        }
    }

    private func complete(_ data: Data?) {
        guard let pending = callback else { return }
        callback = nil
        scanner?.stopScanning()
        scanner = nil
        let finish = {
            if let data { pending.resume(returning: data) }
            else { pending.resume(throwing: VaultError.invalid) }
        }
        if let sheet, sheet.presentingViewController != nil && !sheet.isBeingDismissed {
            sheet.dismiss(animated: true, completion: finish)
        } else { finish() }
    }
    @objc private func cancel() { complete(nil) }
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { cancel() }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { cancel() }
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard urls.count == 1, let url = urls.first, url.isFileURL else { cancel(); return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            let handle = try FileHandle(forReadingFrom: url)
            defer { try? handle.close() }
            complete(try handle.read(upToCount: 2049))
        } catch { cancel() }
    }
    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem],
                     allItems: [RecognizedItem]) {
        for case .barcode(let barcode) in addedItems {
            if let text = barcode.payloadStringValue, text.utf8.count <= 2048, text.contains("LCARS-G7") {
                complete(Data(text.utf8))
                return
            }
        }
    }
    func dataScanner(_ dataScanner: DataScannerViewController,
                     becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) { cancel() }
}
