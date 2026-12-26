#if targetEnvironment(simulator)
import ActivityKit
import SwiftUI
import UIKit

// Standalone diagnostics, compiled only for the simulator smoke run. Never uses a printer.
@MainActor enum ActivityProbe {
    static func run() async throws -> String {
        let now = Date()
        let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        for phase in ["RUNNING", "PAUSE", "OFFLINE"] {
            let state = PrintActivity.ContentState(phase: phase, percent: 74, layer: 352, layers: 480,
                estimate: phase == "RUNNING" ? now.addingTimeInterval(3240) : nil, measured: now)
            let view = LockReadout(s: state, stale: phase == "OFFLINE")
                .frame(width: 354).background(ink)
                .environment(\.locale, Locale(identifier: "zh_CN"))
                .environment(\.colorScheme, .dark)
            let renderer = ImageRenderer(content: view)
            renderer.scale = 3
            guard let image = renderer.uiImage, image.size.height >= 64, image.size.height < 158,
                  let data = image.pngData() else { throw VaultError.invalid }
            try data.write(to: folder.appendingPathComponent("activity-" + phase.lowercased() + ".png"), options: .atomic)
        }
        let reporter = ProgressReporter()
        guard reporter.supported else { return "rendered, simulator authorization unavailable" }
        let saved = reporter.enabled
        await reporter.setEnabled(true)
        await reporter.clear()
        let result = await exercise(reporter)
        await reporter.clear()
        await reporter.setEnabled(saved)
        return "rendered, " + result
    }

    private static func exercise(_ reporter: ProgressReporter) async -> String {
        var msg: [String: Any] = ["phase":"RUNNING","job":"simulated-job","percent":74,
                                  "layer":352,"layers":480,"minutes":54]
        guard await reporter.accept(msg) else { return "Activity.request unavailable" }
        guard await received(phase:"RUNNING", percent:74, countdown:true) else { return "missing running state" }
        // A foreground transition should keep a recent reading on screen.
        reporter.didResume()
        guard await reporter.accept(["phase":"OFFLINE"]),
              await received(phase:"RUNNING",percent:74,countdown:true) else { return "missing resume" }
        msg["phase"] = "PAUSE"
        msg["percent"] = 75
        guard await reporter.accept(msg),
              await received(phase:"PAUSE",percent:75,countdown:false) else { return "missing pause" }
        // A newly attached reporter with no pending resume should show a real disconnect.
        let disconnected = ProgressReporter()
        guard await disconnected.accept(["phase":"OFFLINE"]),
              await received(phase:"OFFLINE",percent:75,countdown:false) else { return "missing offline" }
        msg["phase"] = "FINISH"
        guard await reporter.accept(msg) else { return "missing finish" }
        for _ in 0..<30 {
            if Activity<PrintActivity>.activities.isEmpty { return "PASS ActivityKit start, pause, offline, finish" }
            try? await Task.sleep(nanoseconds: 100_000_000)
        }
        return "missing dismissal"
    }

    private static func received(phase: String, percent: Int, countdown: Bool) async -> Bool {
        for _ in 0..<30 {
            if let activity = Activity<PrintActivity>.activities.first {
                let s = activity.content.state
                if s.phase == phase && s.percent == percent && (s.estimate != nil) == countdown &&
                    s.layer == 352 && s.layers == 480 && activity.attributes.key.count == 24 {
                    return true
                }
            }
            try? await Task.sleep(nanoseconds: 100_000_000)
        }
        return false
    }
}
#endif
