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
            guard ChamberTransport.valid(ip), secret.count == 32 else { throw VaultError.invalid }
            host = ip
            key = secret
        }
    }
    private var peer: Peer?
    private let name = "chamber-lan-v1"

    func load() throws -> String {
        let raw = try Vault.read(name)
        if raw.isEmpty { peer = nil; return "" }
        let saved = try JSONDecoder().decode(Peer.self, from: Data(raw.utf8))
        peer = try Peer(saved.host, saved.key)
        return saved.host
    }

    func suspend() {
        epoch += 1
        links.values.forEach { $0.cancel() }
        links.removeAll()
    }

    func forget() throws {
        suspend()
        try Vault.put(name, "")
        peer = nil
    }

    private func query(_ p: Peer, _ request: [String: Any], relay: Relay? = nil) async throws -> [String: Any] {
        guard let op = request["op"] as? String, links.count < 4,
              UIApplication.shared.applicationState == .active else { throw VaultError.invalid }
        let id = UUID()
        let client: ChamberExchange
        if let relay {
            client = try RemoteChamberTransport(relay: relay, key: p.key, operation: op)
        } else {
            client = try ChamberTransport(host: p.host, key: p.key, operation: op)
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

    func request(_ message: [String: Any], relay: Relay?) async throws -> Any {
        guard let peer, let request = message["request"] as? [String: Any],
              let op = request["op"] as? String, ["state", "control", "history", "files"].contains(op)
            else { throw VaultError.invalid }
        if op == "control" {
            guard !writing, !pairing else { throw VaultError.invalid }
            writing = true
        }
        defer { if op == "control" { writing = false } }
        return try await query(peer, request, relay: relay)
    }

    func pair(_ m: [String: Any]) async throws -> String {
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
                  let encoded = object[qr ? "pair" : "key"], let secret = Data(base64Encoded: encoded) else {
                throw VaultError.invalid
            }
            let offered = try Peer(host, secret)
            if qr {
                let reply = try await query(offered, ["op":"pair"])
                guard let raw = reply["key"] as? String, let issued = Data(base64Encoded: raw) else { throw VaultError.invalid }
                candidate = try Peer(host, issued)
            } else { candidate = offered }
        }
        // A failed import, wrong subnet, or changed DHCP lease must not lose the working key.
        let proof = try await query(candidate, ["op":"state", "probe":true])
        guard proof["revision"] is String, proof["state"] is [String: Any] else { throw VaultError.network }
        try Vault.put(name, String(decoding: JSONEncoder().encode(candidate), as: UTF8.self))
        suspend()
        peer = candidate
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
