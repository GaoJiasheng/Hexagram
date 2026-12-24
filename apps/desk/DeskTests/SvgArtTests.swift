import SwiftUI
import XCTest
@testable import Desk

/// 照原图画的白话图(绘图指令由 scripts/desk/svg-art.mjs 出,docs/desk-baihua-spec.md §2.1):解码、解释、字的位置、配色、放大。
/// 夹具 Fixtures/svg-art-fixtures.json 是内容包里的八张真图(带字数)。
final class SvgArtTests: XCTestCase {
    private func block(_ json: String) throws -> BHBlock? {
        BHBlock(try JSONDecoder().decode(JSONValue.self, from: Data(json.utf8)))
    }
    private func program(_ d: String, _ x: String = "", w: CGFloat = 100, h: CGFloat = 100) -> SvgProgram { SvgProgram(SvgDraw(w: w, h: h, d: d, x: x)) }
    private func chunks(_ p: SvgProgram) -> [SvgProgram.Chunk] { p.steps.compactMap { if case .text(let c) = $0 { return c } else { return nil } } }

    // MARK: 解码

    func testBlockDecodesOldAndNewPacks() throws {
        guard case .fig(let cap, let fig, let draw)? = try block(#"{"t":"fig","cap":"图注"}"#) else { return XCTFail("旧包读不了") }
        XCTAssertEqual(cap, "图注"); XCTAssertNil(fig); XCTAssertNil(draw)
        guard case .fig(_, nil, let d?)? = try block(#"{"t":"fig","cap":"图注","draw":{"w":640,"h":300,"d":"a1T320 28","x":"题"}}"#) else { return XCTFail("draw 没读出来") }
        XCTAssertEqual(d, SvgDraw(w: 640, h: 300, d: "a1T320 28", x: "题"))
        guard case .fig(_, _, nil)? = try block(#"{"t":"fig","cap":"图注","draw":{"w":0,"h":300,"d":"T1 2","x":"题"}}"#) else { return XCTFail("写坏的 draw 该当没有") }
        XCTAssertNil(try block(#"{"t":"fig","cap":"","draw":"坏"}"#))
        let info = try JSONDecoder().decode(BaihuaInfo.self, from: Data(#"{"file":"a","bytes":1,"chapters":2,"figs":9,"figsDone":3}"#.utf8))
        XCTAssertEqual(info.figsShown, 3, "旧清单没有 figsDrawn")
    }

    func testRealFiguresReadToTheEnd() throws {
        struct Fixture: Decodable { struct D: Decodable { var w: CGFloat, h: CGFloat, d: String, x: String }; var name: String; var texts: Int; var draw: D }
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/svg-art-fixtures.json")
        let all = try JSONDecoder().decode([Fixture].self, from: Data(contentsOf: url))
        XCTAssertEqual(all.count, 8)
        for f in all {
            let p = program(f.draw.d, f.draw.x, w: f.draw.w, h: f.draw.h)
            XCTAssertTrue(p.complete, f.name)
            XCTAssertEqual(chunks(p).reduce(0) { $0 + $1.runs.count }, f.texts, f.name)
            XCTAssertEqual(p.texts.joined(), f.draw.x.replacingOccurrences(of: "\n", with: ""), "\(f.name):字一个不少、先后不乱")
        }
    }

    // MARK: 解释

    func testUnknownOpKeepsWhatCameBefore() {
        let p = program("R0 0 10 10?1 2C5 5 3")
        XCTAssertFalse(p.complete)
        XCTAssertEqual(p.steps.count, 1)
        XCTAssertFalse(program("{.5C5 5 3").complete, "层没收完")
        XCTAssertFalse(program("T1 2").complete, "字不够")
        XCTAssertFalse(program("T1 2", "一\n二").complete, "字有剩")
    }

    func testNumbersAndPenState() {
        let p = program("fnsow1.5d4 3k1j2L.5-.5 10-3G0 0 5 0 5 5")
        XCTAssertTrue(p.complete)
        guard case .shape(let line, nil, let s?) = p.steps[0] else { return XCTFail("线没有描边") }
        XCTAssertEqual(line.boundingBox, CGRect(x: 0.5, y: -3, width: 9.5, height: 2.5))
        XCTAssertEqual(s.paint.ink, .ochre); XCTAssertEqual(s.width, 1.5); XCTAssertEqual(s.dash, [4, 3])
        XCTAssertEqual(s.cap, .round); XCTAssertEqual(s.join, .bevel)
        guard case .shape(_, nil, .some) = p.steps[1] else { return XCTFail("画笔该留到下一笔") }
    }

    func testAnchorsAndLetterSpacing() throws {
        let c = chunks(program("z20T50 30a1T50 30a2T50 30a0e4T50 30", "天地\n天地\n天地\n天地"))
        XCTAssertEqual(c.map(\.y), [30, 30, 30, 30])
        XCTAssertEqual(c[0].width, 40, accuracy: 0.01)
        XCTAssertEqual(c[0].left, 50); XCTAssertEqual(c[1].left, 30, accuracy: 0.01); XCTAssertEqual(c[2].left, 10, accuracy: 0.01)
        XCTAssertEqual(c[3].width, 48, accuracy: 0.01, "字距加在每个字后面,末字也算(浏览器如此)")
    }

    func testStyledRunsShareOneLine() {
        let c = chunks(program("z20a1T50 30fcb1tfib0t", "人\n遗\n子"))
        XCTAssertEqual(c.count, 1)
        XCTAssertEqual(c[0].runs.map { $0.paint?.ink }, [.ink, .accent, .ink])
        XCTAssertEqual(c[0].left, 20, accuracy: 0.01, "居中按整行算")
    }

    func testAdjacentPunctuationSqueezes() {
        XCTAssertEqual(chunks(program("z20T0 0", "「一」，「二」")).first?.width ?? 0, 120, accuracy: 0.01)   // 8 字,两处各收半字宽再收半字宽
        let u = { (s: String) in Array(s.utf16) }
        XCTAssertTrue(SvgProgram.squeeze(u("」")[0], u("，")[0]))
        XCTAssertFalse(SvgProgram.squeeze(u("一")[0], u("「")[0]))
        XCTAssertFalse(SvgProgram.squeeze(u("「")[0], u("一")[0]))
    }

    // MARK: 画出来

    /// 画成 1:1 位图取点
    @MainActor private func pixel(_ p: SvgProgram, _ at: CGPoint, dark: Bool = false) -> [Int] {
        var env = EnvironmentValues(); env.colorScheme = dark ? .dark : .light
        let pal = SvgPalette(accent: Color(red: 1, green: 0, blue: 0), paper: Color(red: 0, green: 1, blue: 0), env: env)
        let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true; f.preferredRange = .standard
        let img = UIGraphicsImageRenderer(size: p.size, format: f).image { c in
            UIColor.white.setFill(); c.fill(CGRect(origin: .zero, size: p.size))
            p.draw(in: c.cgContext, rect: CGRect(origin: .zero, size: p.size), palette: pal)
        }
        return rgb(img, at)
    }
    private func rgb(_ img: UIImage, _ at: CGPoint) -> [Int] {
        var px = [UInt8](repeating: 0, count: 4)
        let cg = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        cg.draw(img.cgImage!, in: CGRect(x: -at.x, y: at.y - img.size.height + 1, width: img.size.width, height: img.size.height))
        return px.prefix(3).map(Int.init)
    }

    @MainActor func testLayersClipsAndTransforms() {
        XCTAssertEqual(pixel(program("fcR10 10 30 30"), CGPoint(x: 20, y: 20)), [255, 0, 0])
        XCTAssertEqual(pixel(program("fpR10 10 30 30"), CGPoint(x: 20, y: 20)), [0, 255, 0], "纸色随书")
        // 半透明层里两块叠着,重叠处不加深
        let p = pixel(program("{.5fcR0 0 50 50R20 20 50 50}"), CGPoint(x: 30, y: 30))
        XCTAssertEqual(p[0], 255); XCTAssertEqual(p[1], 128, accuracy: 2)
        // 收层以后画笔的坐标回到外面
        XCTAssertEqual(pixel(program("M1 0 0 1 50 50fcR0 0 10 10}R0 0 10 10"), CGPoint(x: 5, y: 5)), [255, 0, 0])
        XCTAssertEqual(pixel(program("M1 0 0 1 50 50fcR0 0 10 10}"), CGPoint(x: 55, y: 55)), [255, 0, 0])
        XCTAssertEqual(pixel(program("Km0 0l20 0l20 20l0 20z;fcR0 0 90 90}"), CGPoint(x: 40, y: 40)), [255, 255, 255], "剪掉的不画")
    }

    @MainActor func testColorsFollowLightAndDark() {
        for ink in ["i", "s", "f", "r", "l", "o", "a"] {
            let p = program("f\(ink)R0 0 100 100")
            XCTAssertNotEqual(pixel(p, CGPoint(x: 50, y: 50)), pixel(p, CGPoint(x: 50, y: 50), dark: true), "颜色 \(ink) 明暗该不同")
        }
    }

    // MARK: 放大与旁白

    func testOpenZoomMakesSmallTextReadable() {
        XCTAssertEqual(SvgArtZoom.openZoom(fitted: 0.6, minFont: 13), 15 / 7.8, accuracy: 0.001)
        XCTAssertEqual(SvgArtZoom.openZoom(fitted: 1.6, minFont: 13), 1, "iPad 上够大就不放")
        XCTAssertEqual(SvgArtZoom.openZoom(fitted: 0.3, minFont: 9), 2.4)
        XCTAssertEqual(SvgArtZoom.openZoom(fitted: 0.6, minFont: nil), 1)
        XCTAssertEqual(program("z18T0 0z13T0 0", "一\n二").minFont, 13)
    }

    /// 真把全屏页架进一个窗口:手机宽的先看全、随即放到看得清;iPad 宽的不动。瓦片层真的画出东西来。
    @MainActor func testZoomScreenOpensAtReadableSize() async throws {
        let draw = SvgDraw(w: 640, h: 300, d: "fcR0 0 640 300z13fiT20 40", x: "小字")
        func open(_ size: CGSize) async throws -> UIScrollView {
            let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let win = UIWindow(windowScene: scene)
            win.frame = CGRect(origin: .zero, size: size)
            win.rootViewController = UIHostingController(rootView: SvgArtZoom(cap: "图注", draw: draw, accent: .red, paper: .white))
            win.isHidden = false
            win.layoutIfNeeded()
            addTeardownBlock { @MainActor in win.isHidden = true }
            try await Task.sleep(for: .seconds(1.2))
            func find(_ v: UIView) -> UIScrollView? { (v as? UIScrollView) ?? v.subviews.lazy.compactMap(find).first }
            return try XCTUnwrap(find(win), "没有可缩放的视图")
        }
        let phone = try await open(CGSize(width: 390, height: 800))
        XCTAssertEqual(phone.zoomScale, 15 / (13 * 390 / 640), accuracy: 0.02)
        XCTAssertEqual(phone.maximumZoomScale, 6)
        let tile = try XCTUnwrap(phone.delegate?.viewForZooming?(in: phone) as? SvgTileView)
        XCTAssertEqual(tile.bounds.width / tile.bounds.height, 640 / 300, accuracy: 0.01)
        XCTAssertEqual(phone.contentOffset.x, (phone.contentSize.width - 390) / 2, accuracy: 1, "左右居中")
        let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.preferredRange = .standard
        let img = UIGraphicsImageRenderer(size: tile.bounds.size, format: f).image { tile.layer.draw(in: $0.cgContext) }
        XCTAssertGreaterThan(rgb(img, CGPoint(x: 100, y: 100))[0], 200, "瓦片是空的")
        let pad = try await open(CGSize(width: 1024, height: 1300))
        XCTAssertEqual(pad.zoomScale, 1, accuracy: 0.001)
    }

    func testSpokenValueReadsEveryText() {
        XCTAssertEqual(SvgArtSpeech.value(SvgDraw(w: 9, h: 9, d: "T1 2T1 2fct", x: "甲\n乙\n丙")), "图内文字：甲，乙丙")
        XCTAssertEqual(SvgArtSpeech.value(SvgDraw(w: 9, h: 9, d: "C1 2 3", x: "")), "")
    }

    /// 图注写着「朱色 / 红框」的图用真朱红,不跟书的主色;「眼红的」一类不算。
    func testCaptionNamingRed() {
        for s in ["朱红那一截，就是「多了这分意思」", "红框两处就是「两原」", "标红的是与识字有关的步骤"] { XCTAssertTrue(FigContext.namesRed(s), s) }
        for s in ["两人对照", "眼红的那一样", ""] { XCTAssertFalse(FigContext.namesRed(s), s) }
    }
}
