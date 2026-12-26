import UIKit
import WebKit
import UniformTypeIdentifiers

private let rootPage = URL(string: "lcars://localhost/index.html")!
private func isLocal(_ url: URL?) -> Bool {
    url?.scheme == "lcars" && url?.host == "localhost" && url?.port == nil && url?.user == nil && url?.password == nil
}

// Nothing listens on a TCP port. Only files inside the signed web bundle can load as local content.
@MainActor final class Assets: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.bundleURL.appendingPathComponent("Web", isDirectory: true).standardizedFileURL
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, isLocal(url), task.request.httpMethod == "GET",
              !url.path.contains(".."), !url.path.contains("\\") else {
            task.didFailWithError(URLError(.unsupportedURL)); return
        }
        let file = root.appendingPathComponent(url.path == "/" ? "index.html" : url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let ext = file.pathExtension.lowercased()
        let types = ["html":"text/html", "js":"text/javascript", "json":"application/json", "css":"text/css",
                     "svg":"image/svg+xml", "woff2":"font/woff2", "mp3":"audio/mpeg", "wasm":"application/wasm"]
        let mime = types[ext] ?? UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        let response = URLResponse(url: url, mimeType: mime, expectedContentLength: data.count,
                                   textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil)
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

@MainActor final class NativeAPI: NSObject, WKScriptMessageHandlerWithReply {
    let brokers = BrokerLinks()
    let reporter = ProgressReporter()
    let chamber = ChamberPairing()
    let cues = Cues()
    let frames = InteractionFrames()
    var onReady: (() -> Void)?
    var relay: Relay?
    var authEpoch = 0
    var frameRequests = 0

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, isLocal(message.frameInfo.request.url),
              let object = message.body as? [String: Any], let op = object["op"] as? String else {
            replyHandler(nil, "Origin not allowed"); return
        }
        Task { @MainActor in
            do { replyHandler(try await self.perform(op, object), nil) }
            catch {
                #if targetEnvironment(simulator) && LCARS_SIMULATOR_TEST
                if ProcessInfo.processInfo.arguments.contains("-lcars-smoke"), ["g7Pair","testShared","g7"].contains(op) {
                    let path = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                        .appendingPathComponent(op + "-failure.txt")
                    try? String(describing: error).write(to: path, atomically: true, encoding: .utf8)
                    replyHandler(nil, op + " " + String(describing: error))
                    return
                }
                #endif
                switch error {
                case VaultError.invalid: replyHandler(nil, "Invalid request")
                case VaultError.unavailable: replyHandler(nil, "Keychain unavailable")
                default: replyHandler(nil, "Connection failed")
                }
            }
        }
    }

    private func perform(_ op: String, _ m: [String: Any]) async throws -> Any {
        switch op {
        case "bootstrap":
            relay = try Relay.load()
            return ["chamberHost": try chamber.load(), "user": try Vault.read("cloud"), "serial": relay?.serial ?? "", "origin": relay?.origin ?? "",
                    "supported": reporter.supported, "enabled": reporter.enabled] as [String: Any]
        case "g7": return try await chamber.request(m, relay: relay)
        case "g7Select":
            guard let serial = m["serial"] as? String, serial.utf8.count <= 64 else { throw VaultError.invalid }
            if JobTracking.shared.running && serial != relay?.serial { JobTracking.shared.stop() }
            return try chamber.select(serial, relay: relay, retry: m["retry"] as? Bool == true)
        case "g7Pair":
            let host = try await chamber.pair(m, relay: relay)
            JobTracking.shared.stop()
            return host
        case "g7Forget":
            JobTracking.shared.stop()
            try chamber.forget()
        case "sound": return try cues.handle(m)
        case "interaction": frames.boost()
        case "ready": onReady?(); frames.boost()
        case "user":
            guard let user = m["user"] as? String else { throw VaultError.invalid }
            try Vault.put("cloud", user)
            JobTracking.shared.stop()
            chamber.invalidateSession()
            authEpoch += 1
            if user.isEmpty {
                brokers.reset()
                relay = nil
                try Vault.put("viewer", "")
                await reporter.clear()
            }
        case "http": return try await HTTPS.cloud(m)
        case "open":
            guard let id = m["id"] as? Int, let host = m["host"] as? String else { throw VaultError.invalid }
            try brokers.open(id,host)
        case "write":
            guard let id = m["id"] as? Int, let data = m["bytes"] as? String else { throw VaultError.invalid }
            try brokers.write(id,data)
        case "close": if let id = m["id"] as? Int { brokers.finish(id) }
        case "relay":
            guard let serial = m["serial"] as? String, let origin = m["origin"] as? String,
                  let token = m["token"] as? String else { throw VaultError.invalid }
            let item = try Relay(serial: serial, origin: origin, token: token)
            let mine = authEpoch
            let result = try await HTTPS.picture(item, probe: true)
            guard mine == authEpoch else { throw VaultError.invalid }
            if result["status"] as? Int == 200 {
                try item.save()
                JobTracking.shared.stop()
                chamber.invalidateSession()
                relay = item
                authEpoch += 1
            }
            return result
        case "forget":
            JobTracking.shared.stop()
            chamber.invalidateSession()
            try Vault.put("viewer", "")
            authEpoch += 1
            relay = nil
        case "frame":
            guard let relay, let serial = m["serial"] as? String, serial == relay.serial,
                  UIApplication.shared.applicationState == .active, frameRequests < 2 else { throw VaultError.invalid }
            frameRequests += 1
            defer { frameRequests -= 1 }
            let mine = authEpoch
            let picture = try await HTTPS.picture(relay, probe: false, last: m["last"] as? String ?? "")
            guard mine == authEpoch, UIApplication.shared.applicationState == .active else { throw VaultError.invalid }
            return picture
        case "activity":
            if m["enabled"] as? Bool != true { JobTracking.shared.stop() }
            await reporter.setEnabled(m["enabled"] as? Bool == true)
            return reporter.enabled
        case "followJob":
            if m["enabled"] as? Bool == false {
                JobTracking.shared.stop()
                return true
            }
            guard m["enabled"] as? Bool == true, let report = m["report"] as? [String: Any],
                  let job = report["job"] as? String, let phase = report["phase"] as? String,
                  ["PREPARE", "RUNNING", "PAUSE"].contains(phase), reporter.supported else { throw VaultError.invalid }
            try JobTracking.shared.start(chamber.progressSource(), reporter: reporter, job: job)
            await reporter.setEnabled(true)
            _ = await reporter.accept(report)
            return true
        case "status":
            JobTracking.shared.observe(m)
            return await reporter.accept(m)
        case "end":
            JobTracking.shared.stop()
            await reporter.clear()
        case "availability":
            return ["supported": reporter.supported, "enabled": reporter.enabled,
                    "tracking": JobTracking.shared.running, "trackingState": JobTracking.shared.state,
                    "canTrack": JobTracking.shared.available] as [String: Any]
        #if targetEnvironment(simulator)
        #if LCARS_SIMULATOR_TEST
        case "testShared":
            guard ProcessInfo.processInfo.arguments.contains("-lcars-smoke") else { throw VaultError.invalid }
            let proof = ChamberPairing()
            let stub = try Relay(serial: "TEST00000000001", origin: "https://loopback.invalid",
                token: String(repeating: "a", count: 64))
            guard try proof.select("OTHER", relay: stub, retry: false) == "",
                  try proof.select(stub.serial, relay: stub, retry: false) == "G7" else { throw VaultError.invalid }
            guard let snapshot = try await proof.request(["request":["op":"state"]], relay: stub) as? [String: Any],
                  snapshot["route"] as? String == "relay", snapshot["revision"] as? String == "lab-1" else {
                throw VaultError.invalid
            }
            let readOnly = try proof.progressSource()
            proof.suspend()
            // Cancelling old reads also invalidates stale writes. A new page
            // must reacquire its own proof before exposing any controls.
            let restored = ChamberPairing()
            guard try restored.select(stub.serial, relay: stub, retry: false) == "G7",
                  let next = try await restored.request(["request":["op":"state"]], relay: stub) as? [String:Any],
                  next["revision"] as? String == "lab-1" else { throw VaultError.invalid }
            restored.suspend()
            let actual = try await readOnly.sample()
            let job = stub.serial + "|77|101"
            guard case .active = JobReading.classify(actual, job: job),
                  case .ended = JobReading.classify(["phase":"FINISH", "job":job], job: job),
                  case .other = JobReading.classify(actual, job: "different") else { throw VaultError.invalid }
            return actual["percent"] as? Int == 72 && actual["job"] as? String == job
        case "testActivity":
            guard ProcessInfo.processInfo.arguments.contains("-lcars-smoke") else { throw VaultError.invalid }
            return try await ActivityProbe.run()
        #endif
        case "testNavigate":
            guard ProcessInfo.processInfo.arguments.contains("-lcars-smoke"),
                  let target = m["target"] as? String, let link = URL(string: target),
                  let page = ConsolePage(link: link) else { throw VaultError.invalid }
            if #available(iOS 18.0, *) { _ = try await OpenConsole(page).perform() }
            else { Navigation.open(page) }
        case "testScreen":
            guard ProcessInfo.processInfo.arguments.contains("-lcars-smoke"), let page = brokers.page,
                  let name = m["name"] as? String, ["connection","chamber","login","home"].contains(name) else {
                throw VaultError.invalid
            }
            let image = try await page.takeSnapshot(configuration: nil)
            guard let png = image.pngData() else { throw VaultError.invalid }
            let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                .appendingPathComponent(name + ".png")
            try png.write(to: file, options: .atomic)
        case "testResult":
            if ProcessInfo.processInfo.arguments.contains("-lcars-smoke"), let result = m["result"] as? String {
                let path = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                    .appendingPathComponent("smoke.txt")
                try result.write(to: path, atomically: true, encoding: .utf8)
            }
        #endif
        default: throw VaultError.invalid
        }
        return true
    }
}

@MainActor final class Console: UIViewController, WKNavigationDelegate {
    private let api = NativeAPI()
    private var page: WKWebView!
    private var ready = false
    private var backgrounded = false
    private var needsReload = false
    private var loadGeneration = 0
    private var pending: ConsolePage?
    private let problem = UIButton(type: .system)
    override var prefersStatusBarHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.bottom] }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(Assets(), forURLScheme: "lcars")
        let bridge = config.userContentController
        bridge.addScriptMessageHandler(api, contentWorld: .page, name: "lcars")
        #if targetEnvironment(simulator)
        if ProcessInfo.processInfo.arguments.contains("-lcars-smoke"),
           let url = Bundle.main.url(forResource: "Smoke", withExtension: "js"),
           let source = try? String(contentsOf: url, encoding: .utf8) {
            bridge.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        #endif
        page = WKWebView(frame: .zero, configuration: config)
        api.brokers.page = page
        api.chamber.presenter = self
        api.onReady = { [weak self] in
            guard let self, !self.needsReload else { return }
            self.ready = true
            self.updateEdges(force: true)
            self.problem.isHidden = true
            if self.backgrounded { self.notifyLifecycle("background") }
            if let p = self.pending { self.route(p) }
        }
        page.navigationDelegate = self
        page.isOpaque = false
        page.backgroundColor = .black
        page.scrollView.contentInsetAdjustmentBehavior = .never
        page.scrollView.bounces = false
        page.scrollView.automaticallyAdjustsScrollIndicatorInsets = false
        page.scrollView.isScrollEnabled = false
        page.scrollView.pinchGestureRecognizer?.isEnabled = false
        page.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(page)
        // The LCARS frame uses the whole glass. The web stage protects controls at the cutout.
        NSLayoutConstraint.activate([
            page.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            page.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            page.topAnchor.constraint(equalTo: view.topAnchor),
            page.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        problem.setTitle("LCARS  ·  轻触重试", for: .normal)
        problem.tintColor = .systemOrange
        problem.backgroundColor = .black
        problem.frame = view.bounds
        problem.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        problem.addTarget(self, action: #selector(loadConsole), for: .touchUpInside)
        view.addSubview(problem)
        loadConsole()
    }
    @objc private func loadConsole() {
        needsReload = false
        loadGeneration += 1
        let generation = loadGeneration
        problem.isHidden = true
        ready = false
        api.brokers.reset()
        api.chamber.suspend()
        page.load(URLRequest(url: rootPage))
        DispatchQueue.main.asyncAfter(deadline: .now()+14) { [weak self] in
            guard let self, generation == self.loadGeneration, !self.ready, !self.needsReload else { return }
            self.problem.isHidden = false
        }
    }
    private var lastEdge = ""
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        updateEdges()
    }
    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        updateEdges()
    }
    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in self?.updateEdges() }
    }
    private func updateEdges(force: Bool = false) {
        guard ready, let scene = view.window?.windowScene else { return }
        // Landscape safe insets are symmetric even when only one end has the camera.
        let side = scene.interfaceOrientation == .landscapeLeft ? "right" : "left"
        let margin = UIDevice.current.userInterfaceIdiom == .phone
            ? Int(max(view.safeAreaInsets.left, view.safeAreaInsets.right).rounded(.up)) : 0
        let key = side + String(margin)
        if !force && lastEdge == key { return }
        lastEdge = key
        page.callAsyncJavaScript("""
            window.lcarsIOS.cutout = { side, margin }
            window.dispatchEvent(new Event('resize'))
            """, arguments: ["side":side, "margin":margin], in: nil, in: .page, completionHandler: nil)
    }
    func route(_ target: ConsolePage) {
        guard ready else { pending = target; return }
        pending = nil
        api.frames.boost()
        page.callAsyncJavaScript("window.lcarsIOS.navigate(target)", arguments: ["target": target.rawValue],
                                 in: nil, in: .page, completionHandler: nil)
    }
    func lifecycle(_ state: String) {
        backgrounded = state == "background"
        if backgrounded { api.cues.stop(); api.frames.stop(); api.chamber.suspend() }
        if state == "foreground" {
            api.reporter.didResume()
            if needsReload { loadConsole(); return }
            updateEdges(); api.frames.boost()
        }
        notifyLifecycle(state)
    }
    private func notifyLifecycle(_ state: String) {
        guard ready else { return }
        page.callAsyncJavaScript("window.__P1ScreenOnAppLifecycle?.(state)", arguments: ["state":state],
                                 in: nil, in: .page, completionHandler: nil)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        decisionHandler(action.targetFrame?.isMainFrame == true && isLocal(url) &&
                         ["/","/index.html"].contains(url?.path ?? "") ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // A suspended scene cannot reliably finish bootstrapping a replacement document.
        ready = false
        needsReload = true
        api.brokers.reset()
        if !backgrounded && view.window?.windowScene?.activationState == .foregroundActive {
            loadConsole()
        }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { problem.isHidden = false }
    }
}
