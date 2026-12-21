import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private let cyan = Color(red: 0.36, green: 0.81, blue: 0.98)
private let peach = Color(red: 1, green: 0.62, blue: 0.45)
private let lavender = Color(red: 0.71, green: 0.76, blue: 0.9)
private let ink = Color(red: 0.018, green: 0.03, blue: 0.06)

private struct Gauge: View {
    let value: Int
    let stale: Bool
    var body: some View {
        ZStack {
            Circle().stroke(lavender.opacity(0.32), lineWidth: 2.5)
            Circle().trim(from: 0, to: CGFloat(value) / 100)
                .stroke(stale ? peach : cyan, style: .init(lineWidth: 2.5, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Image(systemName: stale ? "clock" : "cube.transparent").font(.system(size: 12, weight: .bold))
                .foregroundStyle(stale ? peach : cyan)
        }.padding(2).frame(width: 24, height: 24)
    }
}

private struct TimeLeft: View {
    let s: PrintActivity.ContentState
    let stale: Bool
    var body: some View {
        Group {
            if stale {
                Label("待刷新", systemImage: "clock").foregroundStyle(peach)
            } else if s.phase == "RUNNING", let end = s.estimate, end > s.measured {
                HStack(spacing: 4) {
                    Text("预计")
                    Text(timerInterval: s.measured...end, countsDown: true, showsHours: true)
                        .monospacedDigit().multilineTextAlignment(.leading).frame(maxWidth: 92)
                }.foregroundStyle(lavender)
            } else {
                Text(s.status).foregroundStyle(peach)
            }
        }.font(.system(size: 14, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.68)
    }
}

private struct ProgressStrip: View {
    let s: PrintActivity.ContentState
    let stale: Bool
    var body: some View {
        VStack(spacing: 7) {
            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule().fill(lavender.opacity(0.28))
                    Capsule().fill(stale ? peach : cyan)
                        .frame(width: proxy.size.width * CGFloat(s.percent) / 100)
                }
            }.frame(height: 6)
            HStack {
                Text(s.layers > 0 ? "层 \(s.layer) / \(s.layers)" : "P1S").monospacedDigit()
                Spacer()
                if stale { Text("上次更新").foregroundStyle(peach) }
                Text(s.measured, style: .time).monospacedDigit()
            }.foregroundStyle(lavender).font(.caption)
        }
    }
}

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: PrintActivity.self) { ctx in
            let s = ctx.state
            let stale = ctx.isStale || s.phase == "OFFLINE"
            VStack(spacing: 12) {
                HStack(spacing: 10) {
                    Gauge(value: s.percent, stale: stale)
                    Text("P1S").bold().foregroundStyle(peach)
                    Text("\(s.percent)%").font(.title2.bold().monospacedDigit()).foregroundStyle(stale ? peach : cyan)
                    Spacer()
                    TimeLeft(s: s, stale: stale)
                }
                ProgressStrip(s: s, stale: stale)
            }.padding(16).activityBackgroundTint(ink).activitySystemActionForegroundColor(cyan)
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
                Text(stale ? "旧" : s.phase == "PAUSE" ? "暂停" : "\(s.percent)%")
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
                Label("P1S 仓温设置", systemImage: "thermometer.medium").font(.headline)
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 5) {
                        Capsule().fill(peach).frame(width: 32,height: 8)
                        Text("P1S").font(.caption.bold()).foregroundStyle(peach)
                        Rectangle().fill(lavender).frame(height: 5)
                    }
                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 5) {
                            Label("仓温设置", systemImage: "thermometer.medium")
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
            .configurationDisplayName("P1S 快捷入口").description("打开仓温设置。中号组件另含画面和进度。")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

@available(iOS 18.0, *)
struct ChamberControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LCARS.Chamber") {
            ControlWidgetButton(action: OpenConsole(.chamber)) {
                Label("仓温设置", systemImage: "thermometer.medium")
            }
        }.displayName("P1S 仓温设置").description("打开仓温设置，不改变温度。")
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
