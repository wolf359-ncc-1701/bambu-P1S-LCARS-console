import ActivityKit
import AppIntents
import Foundation

struct PrintActivity: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let phase: String
        let percent: Int
        let layer: Int
        let layers: Int
        let estimate: Date?
        let measured: Date

        var status: String {
            switch phase {
            case "PAUSE": return "已暂停"
            case "PREPARE": return "准备中"
            case "FINISH": return "打印完成"
            case "FAILED": return "打印失败"
            case "OFFLINE": return "连接中断"
            case "IDLE": return "打印结束"
            default: return "打印中"
            }
        }
    }
    // Never send the part name, printer serial, camera or account to the Lock Screen.
    let key: String
}

enum ConsolePage: String, AppEnum, CaseIterable {
    case home, chamber, temperature, camera, connection
    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "控制台页面")
    static var caseDisplayRepresentations: [ConsolePage: DisplayRepresentation] = [
        .home: "打印进度", .chamber: "仓温设置", .temperature: "仓温曲线", .camera: "打印仓画面", .connection: "iPhone 连接"
    ]

    var url: URL { URL(string: "p1slcars://\(rawValue)")! }

    init?(link: URL) {
        guard link.scheme == "p1slcars", link.path.isEmpty, link.port == nil, link.query == nil,
              link.fragment == nil, link.user == nil, link.password == nil, let host = link.host else { return nil }
        self.init(rawValue: host)
    }
}

// The same intent is compiled in both targets. Only navigation is allowed, never a machine command.
@MainActor enum Navigation {
    static var pending: ConsolePage?
    static var deliver: ((ConsolePage) -> Void)?
    static func open(_ page: ConsolePage) {
        if let deliver { deliver(page) } else { pending = page }
    }
}

@available(iOS 18.0, *)
struct OpenConsole: OpenIntent {
    static var title: LocalizedStringResource = "打开 LCARS 页面"
    static var openAppWhenRun: Bool = true
    @Parameter(title: "前往") var target: ConsolePage

    init() {}
    init(_ page: ConsolePage) { target = page }

    @MainActor
    func perform() async throws -> some IntentResult {
        Navigation.open(target)
        return .result()
    }
}
