import ActivityKit
import CryptoKit
import UIKit

@MainActor final class ProgressReporter {
    private var lastKey: String?
    private var lastStart: Date?
    private var resumeAt = Date.distantPast
    func didResume() { resumeAt = Date() }
    var needsSample: Bool {
        guard let previous else { return true }
        return Date().timeIntervalSince(previous.measured) > 30
    }

    private func fingerprint(_ raw: String) -> String {
        SHA256.hash(data: Data(raw.utf8)).prefix(12).map { String(format: "%02x", $0) }.joined()
    }

    func endJob(_ raw: String) async {
        let key = fingerprint(raw)
        if key == lastKey { lastKey = nil; previous = nil; lastStart = nil }
        for a in Activity<PrintActivity>.activities where a.attributes.key == key {
            await a.end(nil, dismissalPolicy: .immediate)
        }
    }
    private var previous: PrintActivity.ContentState?
    private let allowed = Set(["RUNNING", "PREPARE", "PAUSE", "FINISH", "FAILED", "IDLE", "OFFLINE"])
    private let enabledKey = "lcars.follow.v1"
    var supported: Bool {
        guard Bundle.main.object(forInfoDictionaryKey: "NSSupportsLiveActivities") as? Bool == true else { return false }
        return ActivityAuthorizationInfo().areActivitiesEnabled
    }
    var enabled: Bool { supported && UserDefaults.standard.bool(forKey: enabledKey) }

    func setEnabled(_ on: Bool) async {
        UserDefaults.standard.set(on, forKey: enabledKey)
        if !on { await clear() }
    }
    func clear() async {
        lastKey = nil
        previous = nil
        lastStart = nil
        for a in Activity<PrintActivity>.activities { await a.end(nil, dismissalPolicy: .immediate) }
    }
    // Stale means no fresh MQTT report, never predicted completion.
    func accept(_ p: [String: Any]) async -> Bool {
        guard enabled else { return false }
        guard let phase = p["phase"] as? String, allowed.contains(phase) else { return false }
        let age = p["age"] as? Int ?? 0
        guard (0..<45000).contains(age) else { return false }
        let now = Date().addingTimeInterval(-Double(age) / 1000)
        if phase == "OFFLINE" {
            // Reconnecting the foreground MQTT socket isn't evidence the G7 lost the printer.
            let recentlyResumed = Date().timeIntervalSince(resumeAt) < 8
            if JobTracking.shared.running && !needsSample { return true }
            for a in Activity<PrintActivity>.activities {
                let s = a.content.state
                if recentlyResumed && now.timeIntervalSince(s.measured) < 90 { continue }
                let stale = PrintActivity.ContentState(phase: "OFFLINE", percent: s.percent, layer: s.layer,
                    layers: s.layers, estimate: nil, measured: s.measured)
                await a.update(ActivityContent(state: stale, staleDate: now))
            }
            if !recentlyResumed { previous = nil }
            return true
        }
        guard let raw = p["job"] as? String, !raw.isEmpty, raw.utf8.count <= 512 else { return false }
        let key = fingerprint(raw)
        let terminal = ["FINISH","FAILED","IDLE"].contains(phase)
        let active = Activity<PrintActivity>.activities
        if terminal {
            for a in active { await a.end(nil, dismissalPolicy: .immediate) }
            lastKey = nil
            previous = nil
            lastStart = nil
            return true
        }
        guard let percent = p["percent"] as? Int, (0...100).contains(percent) else { return false }
        let matching = active.first { $0.attributes.key == key }
        if let old = matching?.content.state, old.phase != "OFFLINE", old.measured > now, age > 0 { return true }
        for a in active where a.id != matching?.id { await a.end(nil, dismissalPolicy: .immediate) }
        let remaining = p["minutes"] as? Int ?? 0
        let until = (phase == "RUNNING" && (1...43200).contains(remaining)) ? now.addingTimeInterval(60 * Double(remaining)) : nil
        let layer = min(100000, max(0, p["layer"] as? Int ?? 0))
        let layers = min(100000, max(layer, p["layers"] as? Int ?? 0))
        var estimate = until
        if let old = previous?.estimate, lastKey == key, let until, abs(until.timeIntervalSince(old)) < 58 {
            estimate = old
        }
        let state = PrintActivity.ContentState(phase: phase, percent: percent, layer: layer, layers: layers,
            estimate: estimate, measured: now)
        let content = ActivityContent(state: state, staleDate: now.addingTimeInterval(90))
        if let a = matching {
            if lastKey == key, let old = previous, old.phase == state.phase, old.percent == percent,
               old.layer == layer, old.estimate == estimate, now.timeIntervalSince(old.measured) < 30 { return true }
            await a.update(content)
        } else {
            guard UIApplication.shared.applicationState == .active else { return false }
            // A dismissal by the user must not reopen the same activity every MQTT tick.
            if lastKey == key, let lastStart, now.timeIntervalSince(lastStart) < 8*3600 { return false }
            do {
                _ = try Activity.request(attributes: PrintActivity(key: key), content: content, pushType: nil)
                lastStart = now
            } catch { return false }
        }
        lastKey = key
        if lastStart == nil { lastStart = now }
        previous = state
        return true
    }
}
