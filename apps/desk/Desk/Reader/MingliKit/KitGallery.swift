import SwiftUI

#if DEBUG
/// 调试:底座件库样张(截图、走查用;只在调试版)。DESK_DEMO=kit 直接打开,不等内容包:
///   DESK_KIT=<wuxing|shishen|zhi|ganhe|changsheng|wangxiang|jiazi|jieqi|canggan|qizhu>(不给 = 九件依次排一页)
///   DESK_KIT_PICK=<初值:干 / 支 / 五行 / 干支>   DESK_KIT_OTHER=<第二个初值:十神盘点亮的干、长生轮点亮的支……>
///   DESK_KIT_RULE=<0|1>(两说拨到第几说;藏干柱 1 = 开人元司令)   DESK_KIT_SRC=<0|1>(司令表)
///   DESK_KIT_SHOW=chong,sanhe,…(支环先开哪几类)   DESK_KIT_COMPARE=1(长生轮两说并排)   DESK_KIT_DAY=<日主>(五行环接日主)
///   DESK_KIT_POS=<数>(节气年轮指针位置,立春 = 0)   DESK_KIT_STEP=<n>(甲子轮走到第 n 位)
///   DESK_KIT_AUTO=<值>:打开 1.5 秒后把参数拨到这个值(看动画关键帧用,配 DESK_KIT_SLOW=8 放慢、DESK_KIT_REDUCE=1 当作减弱动态效果)
enum KitDebug {
    static let env = ProcessInfo.processInfo.environment
    static func s(_ k: String) -> String? { env[k].flatMap { $0.isEmpty ? nil : $0 } }
    static let auto = Notification.Name("KitDebugAuto")
}

struct KitGallery: View {
    let name: String?
    private let accent = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: "#3F4577").lifted(0.32) : UIColor(hex: "#3F4577") })
    private let accent2 = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: "#876045").lifted(0.25) : UIColor(hex: "#876045") })
    static let all = ["wuxing", "shishen", "zhi", "changsheng", "wangxiang", "jiazi", "jieqi", "canggan", "qizhu"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("底座件库 · " + (name.map(Self.title) ?? "九件")).font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text)
                ForEach(name.map { [$0] } ?? Self.all, id: \.self) { n in
                    VStack(alignment: .leading, spacing: 12) {
                        Text(Self.title(n)).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                        widget(n)
                        KitFoot()
                    }
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 20).padding(.vertical, 16)
            .frame(maxWidth: .infinity)
        }
        .background(Ink.paper.ignoresSafeArea())
        .environment(\.kitOpenConcept, KitConceptLinker(can: { _ in true }, open: { print("[kit] 看概念卡 \($0)") }))
        .task {
            guard let v = KitDebug.s("DESK_KIT_AUTO") else { return }
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            NotificationCenter.default.post(name: KitDebug.auto, object: v)
        }
    }

    static func title(_ n: String) -> String {
        ["wuxing": "五行环", "shishen": "十神盘", "zhi": "支环", "ganhe": "天干五合", "changsheng": "长生轮", "wangxiang": "旺相轮",
         "jiazi": "甲子轮", "jieqi": "节气年轮", "canggan": "藏干柱", "qizhu": "起柱演示"][n] ?? n
    }

    @ViewBuilder private func widget(_ n: String) -> some View {
        let pick = KitDebug.s("DESK_KIT_PICK"), other = KitDebug.s("DESK_KIT_OTHER")
        let rule = KitDebug.s("DESK_KIT_RULE").flatMap(Int.init)
        switch n {
        case "wuxing": WuxingRing(selected: pick, accent: accent, dayGan: KitDebug.s("DESK_KIT_DAY"))
        case "shishen": ShishenDial(day: pick, picked: other, accent: accent)
        case "zhi":
            let show = KitDebug.s("DESK_KIT_SHOW").map { Set($0.split(separator: ",").compactMap { MingliTables.ZhiRel(rawValue: String($0)) }) }
            ZhiRing(show: show, focus: Set((KitDebug.s("DESK_KIT_FOCUS") ?? "").map(String.init)), selected: pick, accent: accent, accent2: accent2)
        case "ganhe": GanHeRing(selected: pick, accent: accent)
        case "changsheng": ChangshengWheel(gan: pick, rule: rule, compare: KitDebug.s("DESK_KIT_COMPARE") == "1", selected: other, accent: accent)
        case "wangxiang": WangxiangWheel(month: pick, rule: rule, selected: other, accent: accent)
        case "jiazi": JiaziWheel(selected: pick, filter: other, accent: accent, highlight: Set((KitDebug.s("DESK_KIT_HL") ?? "").split(separator: ",").map(String.init)))
        case "jieqi": JieqiWheel(yearPillar: pick ?? "甲辰", position: KitDebug.s("DESK_KIT_POS").flatMap(Double.init) ?? -1.5,
                                 selected: other.flatMap(Int.init), accent: accent)
        case "canggan": CangganBars(siling: rule == 1, source: KitDebug.s("DESK_KIT_SRC").flatMap(Int.init) ?? 0, selected: pick, dayGan: other, accent: accent)
        case "qizhu": QizhuDemo(hour: rule == 1, gan: pick, selected: other.flatMap(Int.init), accent: accent)
        default: Text("没有这一件:" + n)
        }
    }
}

extension View {
    /// 调试:收到 DESK_KIT_AUTO 的值就交给 f(各件把参数拨过去,看动画)。正式版不挂。
    func kitDebugAuto(_ f: @escaping (String) -> Void) -> some View {
        onReceive(NotificationCenter.default.publisher(for: KitDebug.auto)) { n in if let v = n.object as? String { f(v) } }
    }
}
#else
extension View {
    func kitDebugAuto(_ f: @escaping (String) -> Void) -> some View { self }
}
#endif
