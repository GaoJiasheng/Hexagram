import SwiftUI

// 一级导航(设计稿 docs/desk-notes-review-design.md §二「底栏 / 侧栏」,owner 2026-12-07 定做):
// 书桌 · 温故 · 我的书房 三项(第三项原是「统计」,2027-01-01 与书房并成一页)。iPhone(紧凑宽度)用系统底栏 TabView;iPad(常规宽度,横竖都是)用自绘左栏——
// 系统 iPad 侧栏(TabView .sidebarAdaptable)要 iOS 18,书桌部署目标 17,不为它抬版本。
// 阅读页、书首页照旧全屏盖在上面,不受导航影响。原来的入口都还在:首页「温故」卡与顶栏钮、「本周目标」卡、
// 深链 guanxiangdesk://wengu[/review]——在这里都改成切到对应那一项,不再往书桌的栈里 push 一份。

enum DeskTab: String, CaseIterable, Identifiable {
    case desk, wengu, stats
    var id: String { rawValue }
    var title: String {
        switch self { case .desk: "书桌"; case .wengu: "温故"; case .stats: "我的书房" }
    }
    var icon: String {
        switch self { case .desk: "books.vertical"; case .wengu: "text.book.closed"; case .stats: "lamp.desk" }
    }
}

/// 一级导航的状态:哪一项、温故开在哪一面。首页卡片、深链、调试开关都经它切。
@MainActor
@Observable
final class DeskNav {
    static let shared = DeskNav()
    var tab: DeskTab = .desk
    /// 每次「去温故的某一面」加一,温故页看到就换面(同一面连点两次也要生效)。
    private(set) var faceTick = 0
    private(set) var face: WenguFace = .notes

    /// 每次「去看读了多久」加一;书房页还没建出来时先记着,建出来再滚过去。
    private(set) var timeTick = 0
    private var wantsTime = false

    func open(_ t: DeskTab) { tab = t }
    func openTime() { wantsTime = true; timeTick += 1; tab = .stats }
    func takeTime() -> Bool { defer { wantsTime = false }; return wantsTime }
    func openWengu(_ f: WenguFace) {
        face = f; faceTick += 1
        tab = .wengu
    }
}

/// 书桌首页知不知道自己在一级导航里(在的话,卡片与按钮切导航,不在自己的栈里 push)。
private struct InDeskTabsKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var inDeskTabs: Bool {
        get { self[InDeskTabsKey.self] }
        set { self[InDeskTabsKey.self] = newValue }
    }
}

struct DeskTabs: View {
    @State private var nav = DeskNav.shared
    @State private var router = WenguRouter.shared
    @Environment(\.horizontalSizeClass) private var hSize

    var body: some View {
        Group {
            if hSize == .regular { rail } else { bar }
        }
        .environment(\.inDeskTabs, true)
        // 深链:切到温故、换到要的那一面(书桌首页那边负责先收起它开着的面板)
        .onChange(of: router.request) { _, r in
            guard let r else { return }
            router.request = nil
            nav.openWengu(r)
        }
    }

    private var dueCount: Int { ReviewStore.shared.queue(HighlightStore.shared.items).count }

    // MARK: iPhone 底栏

    private var bar: some View {
        TabView(selection: $nav.tab) {
            DeskHome()
                .tabItem { Label(DeskTab.desk.title, systemImage: DeskTab.desk.icon) }
                .tag(DeskTab.desk)
            NavigationStack { WenguTabRoot() }
                .tabItem { Label(DeskTab.wengu.title, systemImage: DeskTab.wengu.icon) }
                .badge(dueCount)
                .tag(DeskTab.wengu)
            NavigationStack { ShufangScreen() }
                .tabItem { Label(DeskTab.stats.title, systemImage: DeskTab.stats.icon) }
                .tag(DeskTab.stats)
        }
        .tint(Ink.cinnabar)
    }

    // MARK: iPad 左栏

    /// 三项都常驻(切走不丢滚动位置与各自的栈),只显示当前那一项。
    private var rail: some View {
        HStack(spacing: 0) {
            DeskRail(tab: $nav.tab, due: dueCount)
            Rectangle().fill(Ink.line).frame(width: 1).ignoresSafeArea()
            ZStack {
                pane(.desk) { DeskHome() }
                pane(.wengu) { NavigationStack { WenguTabRoot() } }
                pane(.stats) { NavigationStack { ShufangScreen() } }
            }
        }
        .background(Ink.paper.ignoresSafeArea())
    }

    private func pane<C: View>(_ t: DeskTab, @ViewBuilder _ c: () -> C) -> some View {
        let on = nav.tab == t
        return c()
            .opacity(on ? 1 : 0)
            .allowsHitTesting(on)
            .accessibilityHidden(!on)
    }
}

/// 温故作为一级页:换面跟着 DeskNav 走。
private struct WenguTabRoot: View {
    @State private var nav = DeskNav.shared
    var body: some View {
        WenguScreen(face: nav.face)
            .id(nav.faceTick)       // 首页卡上点「开始温习」:温故重建在温习那一面(已在温故页时同样换面)
    }
}

/// iPad 的左栏:一列图标 + 字,当前那一项朱色底。宽 84,横竖屏都一样。
private struct DeskRail: View {
    @Binding var tab: DeskTab
    var due: Int

    var body: some View {
        VStack(spacing: 6) {
            ForEach(DeskTab.allCases) { t in
                let on = tab == t
                Button {
                    tab = t
                    UISelectionFeedbackGenerator().selectionChanged()
                } label: {
                    VStack(spacing: 5) {
                        Image(systemName: t.icon).font(Fonts.sys(21, weight: on ? .semibold : .regular))
                            .overlay(alignment: .topTrailing) {
                                if t == .wengu, due > 0 {
                                    Text("\(due)").font(Fonts.num(10, weight: .bold)).foregroundStyle(.white)
                                        .padding(.horizontal, 5).padding(.vertical, 1)
                                        .background(Ink.cinnabar, in: Capsule())
                                        .offset(x: 12, y: -8)
                                }
                            }
                        Text(t.title).font(Fonts.sys(12, weight: on ? .semibold : .medium)).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .frame(width: 72).frame(minHeight: 64).padding(.vertical, 2)     // 系统大字号下随字长高,不挤成一团
                    .foregroundStyle(on ? Ink.cinnabar : Ink.soft)
                    .background(on ? Ink.cinnabar.opacity(0.12) : .clear, in: RoundedRectangle(cornerRadius: 14))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(t == .wengu && due > 0 ? "\(t.title)，今日待温 \(due) 条" : t.title)
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
            }
            Spacer(minLength: 0)
        }
        .padding(.top, 64)
        .frame(width: 84)
        .frame(maxHeight: .infinity)
        .background(Ink.card.ignoresSafeArea())
    }
}
