import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: PrintActivity.self) { ctx in
            let s = ctx.state
            let stale = ctx.isStale || s.phase == "OFFLINE"
            LockReadout(s: s, stale: stale).activityBackgroundTint(ink).activitySystemActionForegroundColor(cyan)
             .widgetURL(ConsolePage.home.url)
        } dynamicIsland: { ctx in
            let s = ctx.state
            let stale = ctx.isStale || s.phase == "OFFLINE"
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack { Gauge(value: s.percent, stale: stale); Text("P1S").foregroundStyle(peach).bold() }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text("\(s.percent)%").font(.title2.bold().monospacedDigit()).foregroundStyle(stale ? peach : cyan)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 9) {
                        ProgressStrip(s: s, stale: stale)
                        HStack(spacing: 15) {
                            TimeLeft(s: s, stale: stale)
                            Spacer()
                            Link(destination: ConsolePage.camera.url) { Label("画面", systemImage: "video") }
                            Link(destination: ConsolePage.chamber.url) { Label("仓温", systemImage: "thermometer.medium") }
                        }.font(.caption.bold()).foregroundStyle(cyan)
                    }.padding(.horizontal, 6)
                }
            } compactLeading: {
                Gauge(value: s.percent, stale: stale)
            } compactTrailing: {
                Text(stale ? "旧\(s.percent)%" : s.phase == "PAUSE" ? "暂停" : "\(s.percent)%")
                    .font(.caption.bold().monospacedDigit()).foregroundStyle(stale || s.phase == "PAUSE" ? peach : cyan)
            } minimal: {
                Gauge(value: s.percent, stale: stale)
            }.widgetURL(ConsolePage.home.url).keylineTint(stale ? peach : cyan)
        }
    }
}

private struct ShortcutEntry: TimelineEntry { let date = Date() }
private struct ShortcutProvider: TimelineProvider {
    func placeholder(in context: Context) -> ShortcutEntry { ShortcutEntry() }
    func getSnapshot(in context: Context, completion: @escaping (ShortcutEntry) -> Void) { completion(ShortcutEntry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ShortcutEntry>) -> Void) {
        completion(Timeline(entries: [ShortcutEntry()], policy: .never))
    }
}

private struct Shortcuts: View {
    @Environment(\.widgetFamily) var family
    var content: some View {
        Group {
            if family == .accessoryCircular {
                Image(systemName: "thermometer.medium").font(.title2)
            } else if family == .accessoryRectangular {
                Label("P1S 仓温控制", systemImage: "thermometer.medium").font(.headline)
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 5) {
                        Capsule().fill(peach).frame(width: 32,height: 8)
                        Text("P1S").font(.caption.bold()).foregroundStyle(peach)
                        Rectangle().fill(lavender).frame(height: 5)
                    }
                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 5) {
                            Label("仓温控制", systemImage: "thermometer.medium")
                                .font(.headline).minimumScaleFactor(0.7)
                            Text("LCARS").font(.caption.bold()).foregroundStyle(lavender)
                        }.foregroundStyle(cyan)
                        if family == .systemMedium {
                            Spacer()
                            VStack(alignment: .leading, spacing: 12) {
                                Link(destination: ConsolePage.camera.url) { Label("打印仓画面", systemImage: "video") }
                                Link(destination: ConsolePage.home.url) { Label("打印进度", systemImage: "cube") }
                            }.font(.subheadline.bold()).foregroundStyle(lavender)
                        }
                    }
                    Capsule().fill(cyan).frame(height: 6)
                }.padding(13).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }.widgetURL(ConsolePage.chamber.url)
    }
    var body: some View {
        if #available(iOS 17, *) { content.containerBackground(for: .widget) { ink } }
        else { content.background(ink) }
    }
}
struct ShortcutWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "LCARS.Quick", provider: ShortcutProvider()) { _ in Shortcuts() }
            .configurationDisplayName("P1S 快捷入口").description("打开仓温控制。中号组件另含画面和进度。")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

@available(iOS 18.0, *)
struct ChamberControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LCARS.Chamber") {
            ControlWidgetButton(action: OpenConsole(.chamber)) {
                Label("仓温控制", systemImage: "thermometer.medium")
            }
        }.displayName("P1S 仓温控制").description("打开仓温控制，不改变温度。")
    }
}
@available(iOS 18.0, *)
struct CameraControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LCARS.Camera") {
            ControlWidgetButton(action: OpenConsole(.camera)) {
                Label("打印仓画面", systemImage: "video")
            }
        }.displayName("P1S 摄像头").description("查看 G7 转发的打印仓画面。")
    }
}

@main struct LCARSWidgets: WidgetBundle {
    var body: some Widget {
        ShortcutWidget()
        StatusWidget()
        if #available(iOS 18.0, *) { ChamberControl(); CameraControl() }
    }
}
