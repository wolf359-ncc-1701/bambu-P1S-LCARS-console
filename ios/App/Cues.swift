import AVFoundation
import UIKit

/// Only the bundled LCARS samples. Keep the system output level and other players intact.
@MainActor final class Cues {
    private var players: [String: AVAudioPlayer] = [:]
    private var playingAlert: AVAudioPlayer?
    private var lastUsed: [String] = []

    func stop() {
        players.values.forEach { $0.stop() }
        playingAlert = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    func handle(_ message: [String: Any]) throws -> Bool {
        if message["stop"] as? Bool == true { stop(); return true }
        if message["endAlert"] as? Bool == true {
            playingAlert?.stop()
            playingAlert = nil
            return true
        }
        guard UIApplication.shared.applicationState == .active,
              let file = message["file"] as? String, file.count < 80,
              file.range(of: "^[a-z0-9_]+$", options: .regularExpression) != nil,
              let volume = message["volume"] as? Double, volume.isFinite,
              let rate = message["rate"] as? Double, rate.isFinite,
              let url = Bundle.main.url(forResource: file, withExtension: "mp3", subdirectory: "Web/sfx")
        else { throw VaultError.invalid }
        let session = AVAudioSession.sharedInstance()
        if session.category != .playback || !session.categoryOptions.contains(.mixWithOthers) {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try session.setActive(true)
        let player: AVAudioPlayer
        if let cached = players[file] { player = cached }
        else {
            player = try AVAudioPlayer(contentsOf: url)
            player.enableRate = true
            player.prepareToPlay()
            players[file] = player
        }
        lastUsed.removeAll { $0 == file }
        lastUsed.append(file)
        if lastUsed.count > 16 { players.removeValue(forKey: lastUsed.removeFirst()) }
        let alarm = file == "voy_redalert" && message["alert"] as? Bool == true
        if alarm { playingAlert = player }
        player.currentTime = 0
        player.volume = Float(min(0.65, max(0, volume)))
        player.rate = Float(min(1.2, max(0.8, rate)))
        player.numberOfLoops = alarm ? 2 : 0
        return player.play()
    }
}

/// Ask for high refresh only during an interaction or a page reveal. WebKit still schedules
/// its own frames, and iOS may reduce the refresh rate for thermal or power reasons.
@MainActor final class InteractionFrames: NSObject {
    private var link: CADisplayLink?
    private var until: CFTimeInterval = 0

    func boost() {
        let maxRate = Float(UIScreen.main.maximumFramesPerSecond)
        guard maxRate > 60, !UIAccessibility.isReduceMotionEnabled,
              !ProcessInfo.processInfo.isLowPowerModeEnabled,
              UIApplication.shared.applicationState == .active else { return }
        until = CACurrentMediaTime() + 1.35
        if link != nil { return }
        let display = CADisplayLink(target: self, selector: #selector(tick(_:)))
        display.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: maxRate, preferred: maxRate)
        display.add(to: .main, forMode: .common)
        link = display
    }

    @objc private func tick(_ display: CADisplayLink) {
        if display.targetTimestamp >= until { stop() }
    }

    func stop() {
        link?.invalidate()
        link = nil
    }
}
