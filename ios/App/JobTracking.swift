import BackgroundTasks
import Foundation
import UIKit

/// Single-job background work. Only a tap in the foreground may submit it.
/// A normal resume, push, restored preference or widget link cannot start it.
@MainActor final class JobTracking {
    static let shared = JobTracking()
    private var identifier = ""
    private var source: JobSource?
    private weak var reporter: ProgressReporter?
    private var runner: Task<Void, Never>?
    private var job: String?
    private var session = UUID()
    private var osTask: BGTask?
    private(set) var state = "idle"
    private(set) var available = false
    var running: Bool { source != nil }

    func register() {
        guard #available(iOS 26.0, *), identifier.isEmpty, let bundle = Bundle.main.bundleIdentifier else { return }
        let ids = Bundle.main.object(forInfoDictionaryKey: "BGTaskSchedulerPermittedIdentifiers") as? [String] ?? []
        // Signers which change the app id should rewrite these two entries too.
        // Never submit an unregistered identifier (iOS may terminate the app).
        let prefix = bundle + ".tracking."
        guard ids.contains(prefix + "*") || ids.contains(prefix + "active") else { return }
        identifier = prefix + "active"
        available = BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) { task in
            Task { @MainActor in
                guard let task = task as? BGContinuedProcessingTask else {
                    task.setTaskCompleted(success: false)
                    return
                }
                JobTracking.shared.launch(task)
            }
        }
    }

    func start(_ source: JobSource, reporter: ProgressReporter, job: String) throws {
        guard #available(iOS 26.0, *), available, !running,
              UIApplication.shared.applicationState == .active,
              job.hasPrefix(source.serial + "|"), job.utf8.count <= 512,
              job != source.serial + "||" else { throw VaultError.unavailable }
        let request = BGContinuedProcessingTaskRequest(identifier: identifier, title: "P1S · 本单进度",
                                                       subtitle: "正在同步 G7")
        request.strategy = .fail
        self.source = source
        self.reporter = reporter
        self.job = job
        state = "starting"
        let mine = UUID()
        session = mine
        do { try BGTaskScheduler.shared.submit(request) }
        catch {
            finish("denied")
            throw VaultError.unavailable
        }
        // A late grant can't bring a cancelled or abandoned session back.
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 12_000_000_000)
            if let self, self.session == mine, self.osTask == nil { self.finish("denied") }
        }
    }

    @available(iOS 26.0, *)
    private func launch(_ task: BGContinuedProcessingTask) {
        guard osTask == nil, let source, let job, let reporter else {
            task.setTaskCompleted(success: false)
            return
        }
        osTask = task
        task.progress.totalUnitCount = 100
        let mine = session
        task.expirationHandler = {
            Task { @MainActor in
                if JobTracking.shared.session == mine { JobTracking.shared.finish("expired") }
            }
        }
        runner = Task { [weak self] in
            var failures = 0
            while let self, !Task.isCancelled, self.session == mine {
                do {
                    let sample = try await source.sample()
                    guard self.session == mine, !Task.isCancelled else { return }
                    switch JobReading.classify(sample, job: job) {
                    case .other:
                        self.finish("changed")
                        await reporter.endJob(job)
                        return
                    case .ended:
                        self.finish("done")
                        await reporter.endJob(job)
                        return
                    case .active: break
                    }
                    failures = 0
                    self.state = "tracking"
                    let percent = sample["percent"] as? Int ?? 0
                    let phase = sample["phase"] as? String
                    let minutes = sample["minutes"] as? Int ?? 0
                    let detail = phase == "PAUSE" ? "暂停" : phase == "PREPARE" ? "准备中" :
                        (minutes > 0 ? "预计剩余 \(minutes) 分钟" : "打印中")
                    task.progress.completedUnitCount = Int64(min(99, percent))
                    task.updateTitle("P1S · \(percent)%", subtitle: detail)
                    // The native sample is also the fallback when foreground MQTT is reconnecting.
                    if UIApplication.shared.applicationState != .active || reporter.needsSample {
                        _ = await reporter.accept(sample)
                    }
                } catch {
                    guard self.session == mine, !Task.isCancelled else { return }
                    failures += 1
                    self.state = "reconnecting"
                    task.updateTitle("P1S · 等待刷新", subtitle: "正在重连 G7")
                    if failures >= 5 {
                        self.finish("offline")
                        return
                    }
                }
                do { try await Task.sleep(nanoseconds: 12_000_000_000) }
                catch { return }
            }
        }
    }

    func stop() { if running { finish("idle") } }

    func observe(_ status: [String: Any]) {
        guard let job, let phase = status["phase"] as? String, phase != "OFFLINE",
              let identifier = status["job"] as? String, !identifier.isEmpty else { return }
        switch JobReading.classify(status, job: job) {
        case .other: finish("changed")
        case .ended: finish("done")
        case .active: break
        }
    }

    private func finish(_ reason: String) {
        session = UUID()
        state = reason
        source = nil
        job = nil
        reporter = nil
        runner?.cancel()
        runner = nil
        if let task = osTask {
            osTask = nil
            task.expirationHandler = nil
            task.setTaskCompleted(success: reason == "done")
        } else if !identifier.isEmpty {
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: identifier)
        }
    }
}

enum JobReading {
    enum Disposition { case other, ended, active }
    static func classify(_ report: [String: Any], job: String) -> Disposition {
        let phase = report["phase"] as? String
        if phase == "IDLE" { return .ended }
        guard report["job"] as? String == job else { return .other }
        if phase == "FINISH" || phase == "FAILED" { return .ended }
        return .active
    }
}
