import Foundation

/// 本机记录文件(划线 highlights.json、时长 readDays.json)的读盘护栏(走查 U-8)。
///
/// 此前一次读不出就当成空的,下一次写入把整份记录覆盖掉。现在分三种情形:
/// - 文件不在:真是空的,照常写。
/// - 文件在、读得出字节、却解不开(格式坏了):原文件改名留底(`highlights.unreadable-<时刻>.json`),
///   能逐条救的救回来,再照常写——改名在先,所以坏文件永远不会被覆盖。
/// - 文件在、读不出字节(设备锁着、数据保护没放开之类的一时读不了):先不写盘(`held`),
///   内存里照常记;下次要写时再读一次,读到了就把这段时间的改动并进去再写。
/// 文件格式不变,老用户的文件原样读。
enum RecordFile {
    enum Read {
        case missing
        case data(Data)
        case failed(Error)
    }

    nonisolated static func read(_ url: URL) -> Read {
        do { return .data(try Data(contentsOf: url)) }
        catch {
            if (error as? CocoaError)?.code == .fileReadNoSuchFile || !FileManager.default.fileExists(atPath: url.path) { return .missing }
            return .failed(error)
        }
    }

    /// 解不开的文件改名留底,返回留底的路径(同一秒里再坏一次就加序号,不盖掉前一份)。
    @discardableResult
    nonisolated static func quarantine(_ url: URL, now: Date = Date()) -> URL? {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyyMMdd-HHmmss"
        let base = url.deletingPathExtension().lastPathComponent + ".unreadable-" + f.string(from: now)
        let dir = url.deletingLastPathComponent()
        var dst = dir.appendingPathComponent(base + ".json")
        var k = 2
        while FileManager.default.fileExists(atPath: dst.path) { dst = dir.appendingPathComponent("\(base)-\(k).json"); k += 1 }
        do { try FileManager.default.moveItem(at: url, to: dst) } catch {
            NSLog("DESKRECORD 留底失败 %@: %@", url.lastPathComponent, String(describing: error))
            return nil
        }
        NSLog("DESKRECORD %@ 解不开,已改名留底为 %@", url.lastPathComponent, dst.lastPathComponent)
        return dst
    }

    /// 本目录下某个记录文件的留底份(测试与「关于」里查看用)。
    nonisolated static func backups(of url: URL) -> [URL] {
        let stem = url.deletingPathExtension().lastPathComponent + ".unreadable-"
        let dir = url.deletingLastPathComponent()
        return ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? [])
            .filter { $0.hasPrefix(stem) }.sorted().map { dir.appendingPathComponent($0) }
    }
}

/// 逐条解:一条坏了只丢这一条(救坏文件用)。
struct Lossy<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}
