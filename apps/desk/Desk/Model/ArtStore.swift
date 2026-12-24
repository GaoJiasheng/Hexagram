import Foundation
import Observation
import UIKit
import ImageIO

enum ArtKind: Hashable {
    case cover          // 竖版封面(书目列表、「我的书」小卡)
    case banner         // 横版题图(书桌大卡片、学完页)
    case head(Int)      // 某章题头图(阅读页底部)
    case tu(String)     // 原文旁的手绘插图

    /// 不指明显示尺寸时解到多大(长边像素)。原图封面 1024×1536、题图与章题头 1536×1024;
    /// 封面最大也就显示到三百来点高,解到 900 足够(一张从 6.3 MB 降到 2.2 MB),题图与章题头铺满屏宽,照原尺寸。
    var defaultMaxPixel: CGFloat {
        switch self {
        case .cover: 900
        case .banner, .head: 1600
        case .tu: 1200
        }
    }

    var fileName: String {
        switch self {
        case .cover: "cover.jpg"
        case .banner: "banner.jpg"
        case .head(let n): "head-\(n).jpg"
        case .tu(let k): "tu-\(k).jpg"
        }
    }
}

/// 插画:随清单下发(BookInfo.art 说哪些图存在),按需下载、落盘缓存。
/// 取图顺序:内存 → 磁盘(Application Support/art/<书>/)→ 清单说有才起后台下载,下完 version += 1 让界面重画。
/// 下载失败静默,下次取图时再试。清单里该书的 art.v 变了就清掉该书的磁盘缓存。
@MainActor
@Observable
final class ArtStore {
    static let shared = ArtStore()

    /// 每下完一张图加一;界面读它即可在图到了以后自动刷新。
    private(set) var version = 0

    @ObservationIgnored private let memory = NSCache<NSString, UIImage>()
    @ObservationIgnored private var inflight: Set<String> = []
    @ObservationIgnored private var checkedV: [String: String] = [:]   // 本次运行已核过指纹的书 → v

    private let root: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("art", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    /// 走查 P-9:此前按原尺寸解码、只按张数限 24 张(书目一滚 219 MB 不回落)。现在按显示尺寸降采样解码,内存缓存按字节封顶。
    static let memoryBytes = 64 * 1024 * 1024

    init() {
        memory.countLimit = 120
        memory.totalCostLimit = Self.memoryBytes
    }

    private func keep(_ img: UIImage, _ key: NSString) {
        let cost = img.cgImage.map { $0.bytesPerRow * $0.height } ?? 0
        memory.setObject(img, forKey: key, cost: cost)
    }

    /// 清单里有没有这张图(不管下没下到本机)。
    func has(_ book: BookInfo, _ kind: ArtKind) -> Bool {
        guard let a = book.art else { return false }
        switch kind {
        case .cover: return a.cover
        case .banner: return a.banner
        case .head(let n): return a.heads.contains(n)
        case .tu(let k): return a.tu?.contains(k) == true
        }
    }

    /// maxPixel:显示处要的长边像素(书目小缩略图给 240 之类);不给按 kind 的默认。
    func image(_ book: BookInfo, _ kind: ArtKind, maxPixel: CGFloat? = nil) -> UIImage? {
        _ = version   // 让调用方的视图观察到 version
        guard has(book, kind), let art = book.art else { return nil }
        let px = min(maxPixel ?? kind.defaultMaxPixel, kind.defaultMaxPixel)
        if book.isDeskbook { return local(book, kind, maxPixel: px) }
        let dir = bookDir(book.id, v: art.v)
        let key = "\(book.id)/\(art.v)/\(kind.fileName)@\(Int(px))" as NSString
        if let img = memory.object(forKey: key) { return img }
        let file = dir.appendingPathComponent(kind.fileName)
        if FileManager.default.fileExists(atPath: file.path), let img = Downsample.image(file, maxPixel: px) {
            keep(img, key)
            return img
        }
        fetch(book.id, v: art.v, kind: kind, to: file)      // 没下过、或本机那张解不开:(重新)下
        return nil
    }

    /// 书包的图在本机包里:封面 / 题图 / 章题头图按包内路径取,缩到 1600 像素以内再进内存(包里的图长边可到 4096)。
    private func local(_ book: BookInfo, _ kind: ArtKind, maxPixel px: CGFloat) -> UIImage? {
        let path: String?
        switch kind {
        case .cover: path = book.cover ?? book.banner
        case .banner: path = book.banner ?? book.cover
        case .head(let n): path = DeskbookStore.shared.pack(book.id)?.chapter(n)?.meta?.head
        case .tu: path = nil
        }
        guard let url = DeskbookStore.shared.media(book.id, path) else { return nil }
        let key = "db/\(book.id)/\(book.version)/\(kind.fileName)@\(Int(px))" as NSString
        if let img = memory.object(forKey: key) { return img }
        guard let img = Downsample.image(url, maxPixel: px) else { return nil }
        keep(img, key)
        return img
    }

    /// 书包删了 / 换了新版:内存里它的图丢掉。
    func forget(_ id: String) {
        memory.removeAllObjects()
        version += 1
    }

    /// 提前拉这些章的题头图(清单里没有的跳过,已在本机的不再下)。
    func prefetch(_ book: BookInfo, chapters: [Int]) {
        guard !book.isDeskbook, let art = book.art else { return }
        let dir = bookDir(book.id, v: art.v)
        for n in chapters where art.heads.contains(n) {
            let kind = ArtKind.head(n)
            let file = dir.appendingPathComponent(kind.fileName)
            if !FileManager.default.fileExists(atPath: file.path) { fetch(book.id, v: art.v, kind: kind, to: file) }
        }
    }

    /// 该书的缓存目录;目录里 .v 记的指纹与清单不同就整目录清掉重建。
    private func bookDir(_ id: String, v: String) -> URL {
        let dir = root.appendingPathComponent(id, isDirectory: true)
        if checkedV[id] == v { return dir }
        let mark = dir.appendingPathComponent(".v")
        let old = try? String(contentsOf: mark, encoding: .utf8)
        if old != v {
            try? FileManager.default.removeItem(at: dir)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try? v.write(to: mark, atomically: true, encoding: .utf8)
        }
        checkedV[id] = v
        return dir
    }

    private func fetch(_ id: String, v: String, kind: ArtKind, to file: URL) {
        let tag = "\(id)/\(v)/\(kind.fileName)"
        guard !inflight.contains(tag) else { return }
        inflight.insert(tag)
        let url = Library.base.appendingPathComponent("art/\(id)/\(kind.fileName)")
        Task {
            defer { inflight.remove(tag) }
            guard let (data, resp) = try? await Library.session.data(from: url),
                  (resp as? HTTPURLResponse)?.statusCode == 200,
                  UIImage(data: data) != nil else { return }          // 失败静默,下次再试
            guard checkedV[id] == v else { return }                  // 下载途中清单换了批图,丢掉
            try? data.write(to: file, options: .atomic)
            version += 1
            if case .tu = kind { NotificationCenter.default.post(name: Self.tuArrived, object: nil) }   // 排进正文的那张要重画
        }
    }
    /// 一张原文旁的插图下到了本机。
    static let tuArrived = Notification.Name("desk.art.tu")

    /// 这几章原文旁的插图提前拉下来。
    func prefetchTu(_ book: BookInfo, keys: [String]) {
        guard !book.isDeskbook, let art = book.art else { return }
        let dir = bookDir(book.id, v: art.v)
        for k in keys where art.tu?.contains(k) == true {
            let file = dir.appendingPathComponent(ArtKind.tu(k).fileName)
            if !FileManager.default.fileExists(atPath: file.path) { fetch(book.id, v: art.v, kind: .tu(k), to: file) }
        }
    }
}

/// 按需缩小读图(ImageIO 直接出缩略图,不先解出整张大图)。
enum Downsample {
    nonisolated static func image(_ url: URL, maxPixel: CGFloat) -> UIImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
                                     kCGImageSourceShouldCacheImmediately: true, kCGImageSourceThumbnailMaxPixelSize: maxPixel]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        return UIImage(cgImage: cg)
    }
}
