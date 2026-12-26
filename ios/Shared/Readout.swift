import SwiftUI

let cyan = Color(red: 0.36, green: 0.81, blue: 0.98)
let peach = Color(red: 1, green: 0.62, blue: 0.45)
let lavender = Color(red: 0.71, green: 0.76, blue: 0.9)
let ink = Color(red: 0.018, green: 0.03, blue: 0.06)

// The same readout is used on the Lock Screen and in the expanded island.
// The elbow aligns the layer line to the progress rail; it is not part of the percentage.
private struct Elbow: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: 0, y: r.height))
        p.addLine(to: CGPoint(x: 0, y: 13))
        p.addQuadCurve(to: CGPoint(x: 13, y: 0), control: .zero)
        p.addLine(to: CGPoint(x: r.width, y: 0))
        p.addLine(to: CGPoint(x: r.width, y: 6))
        p.addLine(to: CGPoint(x: 16, y: 6))
        p.addQuadCurve(to: CGPoint(x: 10, y: 12), control: CGPoint(x: 10, y: 6))
        p.addLine(to: CGPoint(x: 10, y: r.height))
        p.closeSubpath()
        return p
    }
}

struct Gauge: View {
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
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(stale ? "打印进度已过期" : "打印进度")
            .accessibilityValue("\(value)%")
    }
}

struct TimeLeft: View {
    let s: PrintActivity.ContentState
    let stale: Bool
    var body: some View {
        Group {
            if s.phase == "RUNNING", let end = s.estimate, end > s.measured, end > Date() {
                HStack(spacing: 4) {
                    Text(stale ? "上次预计" : "预计剩余")
                    Text(timerInterval: s.measured...end, countsDown: true, showsHours: true)
                        .monospacedDigit().multilineTextAlignment(.leading).frame(maxWidth: 92)
                }.foregroundStyle(stale ? peach : lavender)
            } else if stale {
                Label("待刷新", systemImage: "clock").foregroundStyle(peach)
            } else {
                Text(s.status).foregroundStyle(peach)
            }
        }.font(.system(size: 14, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.68)
    }
}

struct ProgressStrip: View {
    let s: PrintActivity.ContentState
    let stale: Bool
    var body: some View {
        let accent = stale || s.phase == "PAUSE" ? peach : cyan
        ZStack(alignment: .topLeading) {
            Elbow().fill(stale ? peach : lavender.opacity(0.74)).frame(width: 26)
            VStack(spacing: 6) {
                GeometryReader { proxy in
                    ZStack(alignment: .leading) {
                        Rectangle().fill(lavender.opacity(0.24))
                        Rectangle().fill(accent)
                            .frame(width: proxy.size.width * CGFloat(s.percent) / 100)
                    }.mask(HStack(spacing: 2) {
                        ForEach(0..<10, id: \.self) { _ in Rectangle() }
                    })
                }.frame(height: 6).padding(.leading, 29)
                HStack(spacing: 4) {
                    Text(s.layers > 0 ? "层 \(s.layer) / \(s.layers)" : s.status).monospacedDigit().bold()
                    Spacer(minLength: 6)
                    if stale { Text("上次更新").foregroundStyle(peach) }
                    Text(s.measured, style: .time).monospacedDigit()
                }.foregroundStyle(lavender).font(.caption).padding(.leading, 20)
                    .lineLimit(1).minimumScaleFactor(0.74)
            }
        }.fixedSize(horizontal: false, vertical: true)
    }
}

struct LockReadout: View {
    let s: PrintActivity.ContentState
    let stale: Bool
    var body: some View {
        VStack(spacing: 12) {
            HStack(spacing: 10) {
                Gauge(value: s.percent, stale: stale)
                Text("P1S").font(.system(size: 16, weight: .heavy)).foregroundStyle(peach)
                Text("\(s.percent)%").font(.title2.bold().monospacedDigit()).foregroundStyle(stale ? peach : cyan)
                Spacer(minLength: 4)
                TimeLeft(s: s, stale: stale)
            }.lineLimit(1).minimumScaleFactor(0.7)
            ProgressStrip(s: s, stale: stale)
        }.padding(16)
    }
}
