import Darwin
import Foundation

/// Serves the bundled production build on 127.0.0.1 only. A real http:// origin keeps module workers,
/// localStorage, BroadcastChannel and fetch behaving exactly as on the web. The listening port should stay the
/// same from launch to launch, because localStorage (research progress) is stored per origin.
final class SiteServer {
    private let root: URL
    private let rootPrefix: String
    private let rules: SiteRules
    private var listenFD: Int32 = -1
    private(set) var port: UInt16 = 0

    init(root: URL, rules: SiteRules) {
        self.root = root.standardizedFileURL
        self.rootPrefix = self.root.path.hasSuffix("/") ? self.root.path : self.root.path + "/"
        self.rules = rules
    }

    /// Listens on the first free port of `ports` (0 = any free port) and returns it.
    func start(ports: [UInt16]) throws -> UInt16 {
        var lastError: Error = POSIXError(.EADDRINUSE)
        for candidate in ports {
            do {
                let (fd, bound) = try Self.listen(on: candidate)
                listenFD = fd
                port = bound
                let thread = Thread { [unowned self] in self.acceptLoop(fd) }
                thread.name = "CubeTwin site server"
                thread.start()
                return bound
            } catch {
                lastError = error
            }
        }
        throw lastError
    }

    private static func listen(on port: UInt16) throws -> (Int32, UInt16) {
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        // SO_REUSEADDR (not SO_REUSEPORT): rebind straight after a relaunch, but never share a port that is in use.
        var one: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, socklen_t(MemoryLayout<Int32>.size))
        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = port.bigEndian
        addr.sin_addr.s_addr = in_addr_t(INADDR_LOOPBACK).bigEndian
        let bound = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
        }
        guard bound == 0, Darwin.listen(fd, 64) == 0 else {
            let code = errno
            close(fd)
            throw POSIXError(POSIXErrorCode(rawValue: code) ?? .EIO)
        }
        var actual = sockaddr_in()
        var length = socklen_t(MemoryLayout<sockaddr_in>.size)
        _ = withUnsafeMutablePointer(to: &actual) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(fd, $0, &length) }
        }
        return (fd, UInt16(bigEndian: actual.sin_port))
    }

    private func acceptLoop(_ fd: Int32) {
        while true {
            let client = accept(fd, nil, nil)
            if client < 0 {
                if errno == EINTR || errno == ECONNABORTED { continue }
                return
            }
            var one: Int32 = 1
            setsockopt(client, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
            setsockopt(client, IPPROTO_TCP, TCP_NODELAY, &one, socklen_t(MemoryLayout<Int32>.size))
            // An idle keep-alive connection is closed after two minutes; the browser reconnects as needed.
            var idle = timeval(tv_sec: 120, tv_usec: 0)
            setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, &idle, socklen_t(MemoryLayout<timeval>.size))
            let thread = Thread { [unowned self] in self.serve(client) }
            thread.name = "CubeTwin connection"
            thread.start()
        }
    }

    // MARK: - HTTP/1.1

    private struct Request {
        let method: String
        let path: String
        let query: String?
        let headers: [String: String]
        let wantsClose: Bool
    }

    private struct Response {
        var status: Int
        var headers: [(name: String, value: String)] = []
        var body = Data()
        var sendBody = true
        var close = false
    }

    private static let headerEnd = Data("\r\n\r\n".utf8)

    private func serve(_ fd: Int32) {
        defer { close(fd) }
        var buffer = Data()
        var chunk = [UInt8](repeating: 0, count: 16 * 1024)
        while true {
            var end = buffer.range(of: Self.headerEnd)
            while end == nil {
                if buffer.count > 32 * 1024 {
                    _ = write(fd, Self.encode(Response(status: 431, close: true)))
                    return
                }
                let n = read(fd, &chunk, chunk.count)
                if n <= 0 { return } // closed by the client, an error, or the idle timeout
                buffer.append(contentsOf: chunk[0..<n])
                end = buffer.range(of: Self.headerEnd)
            }
            guard let headerEnd = end else { return }
            let head = String(decoding: buffer[buffer.startIndex..<headerEnd.lowerBound], as: UTF8.self)
            buffer = Data(buffer[headerEnd.upperBound...])

            guard let request = Self.parse(head) else {
                _ = write(fd, Self.encode(Response(status: 400, close: true)))
                return
            }
            var response = handle(request)
            // The site only reads; a request body is never expected, so a request carrying one ends the connection.
            if let length = request.headers["content-length"], length != "0" { response.close = true }
            if request.headers["transfer-encoding"] != nil { response.close = true }
            if request.wantsClose { response.close = true }
            guard write(fd, Self.encode(response)) else { return }
            if response.close { return }
        }
    }

    private static func parse(_ head: String) -> Request? {
        var lines = head.components(separatedBy: "\r\n")
        let parts = lines.removeFirst().split(separator: " ", omittingEmptySubsequences: true)
        guard parts.count == 3, parts[2].hasPrefix("HTTP/1.") else { return nil }
        var headers: [String: String] = [:]
        for line in lines {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let name = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
            headers[name] = line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
        }
        var target = String(parts[1])
        if target.hasPrefix("http://"), let slash = target.dropFirst(7).firstIndex(of: "/") { target = String(target[slash...]) }
        guard target.hasPrefix("/") else { return nil }
        let pieces = target.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        let connection = headers["connection"]?.lowercased() ?? ""
        let wantsClose = connection.contains("close") || (parts[2] == "HTTP/1.0" && !connection.contains("keep-alive"))
        return Request(method: String(parts[0]), path: String(pieces[0]), query: pieces.count > 1 ? String(pieces[1]) : nil,
                       headers: headers, wantsClose: wantsClose)
    }

    private func handle(_ request: Request) -> Response {
        // Only this app's own origin: a page elsewhere that rebinds a hostname to 127.0.0.1 is refused.
        let host = request.headers["host"] ?? ""
        guard host == "127.0.0.1:\(port)" || host == "localhost:\(port)" else {
            return Response(status: 421, close: true)
        }
        guard request.method == "GET" || request.method == "HEAD" else {
            var r = Response(status: 405, close: true)
            r.headers.append(("Allow", "GET, HEAD"))
            return r
        }
        let isHead = request.method == "HEAD"

        switch rules.resolve(path: request.path, query: request.query, fileAt: fileAt) {
        case .redirect(let location, let status):
            var r = Response(status: status)
            r.headers.append(("Location", location))
            r.sendBody = !isHead
            return r
        case .missing:
            var r = Response(status: 404, body: Data("The page could not be found.\n\nNOT_FOUND\n".utf8))
            r.headers = rules.headers(for: request.path) + [("Content-Type", "text/plain; charset=utf-8")]
            r.sendBody = !isHead
            return r
        case .file(let url, let status):
            guard let data = try? Data(contentsOf: url, options: .mappedIfSafe) else {
                return Response(status: 500, close: true)
            }
            var r = Response(status: status)
            r.headers = rules.headers(for: request.path)
            r.headers.append(("Content-Type", Self.contentType(url.pathExtension)))
            r.headers.append(("X-Content-Type-Options", "nosniff"))
            r.headers.append(("Accept-Ranges", "bytes"))
            r.sendBody = !isHead
            r.body = data
            // Media elements in WebKit play only from servers that answer byte-range requests.
            if status == 200, let header = request.headers["range"] {
                switch Self.byteRange(header, size: data.count) {
                case .whole:
                    break
                case .part(let range):
                    r.status = 206
                    r.body = data.subdata(in: range)
                    r.headers.append(("Content-Range", "bytes \(range.lowerBound)-\(range.upperBound - 1)/\(data.count)"))
                case .unsatisfiable:
                    r.status = 416
                    r.body = Data()
                    r.headers.append(("Content-Range", "bytes */\(data.count)"))
                }
            }
            return r
        }
    }

    /// Maps a site path to a regular file inside the site folder; nothing outside it is ever served.
    private func fileAt(_ sitePath: String) -> URL? {
        guard let decoded = sitePath.removingPercentEncoding, !decoded.contains("\0") else { return nil }
        let relative = decoded.drop { $0 == "/" }
        let url = root.appendingPathComponent(String(relative)).standardizedFileURL
        guard url.path.hasPrefix(rootPrefix) else { return nil }
        var isDirectory: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory), !isDirectory.boolValue else { return nil }
        return url
    }

    private enum ByteRange { case whole, part(Range<Int>), unsatisfiable }

    /// A single "bytes=" range; anything else is ignored and the whole file is sent, as HTTP allows.
    private static func byteRange(_ header: String, size: Int) -> ByteRange {
        let spec = header.trimmingCharacters(in: .whitespaces)
        guard spec.lowercased().hasPrefix("bytes="), !spec.contains(",") else { return .whole }
        let bounds = spec.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard bounds.count == 2 else { return .whole }
        let first = bounds[0].trimmingCharacters(in: .whitespaces)
        let last = bounds[1].trimmingCharacters(in: .whitespaces)
        if first.isEmpty {
            guard let suffix = Int(last), suffix > 0 else { return .whole }
            return size == 0 ? .unsatisfiable : .part(max(0, size - suffix)..<size)
        }
        guard let start = Int(first), start >= 0 else { return .whole }
        guard start < size else { return .unsatisfiable }
        if last.isEmpty { return .part(start..<size) }
        guard let end = Int(last), end >= start else { return .whole }
        return .part(start..<min(end + 1, size))
    }

    private static let statusText: [Int: String] = [
        200: "OK", 206: "Partial Content", 307: "Temporary Redirect", 308: "Permanent Redirect", 400: "Bad Request",
        404: "Not Found", 405: "Method Not Allowed", 416: "Range Not Satisfiable", 421: "Misdirected Request",
        431: "Request Header Fields Too Large", 500: "Internal Server Error",
    ]

    private static func encode(_ r: Response) -> Data {
        var head = "HTTP/1.1 \(r.status) \(statusText[r.status] ?? "Status")\r\n"
        for h in r.headers { head += "\(h.name): \(h.value)\r\n" }
        head += "Content-Length: \(r.body.count)\r\n"
        head += "Connection: \(r.close ? "close" : "keep-alive")\r\n\r\n"
        var out = Data(head.utf8)
        if r.sendBody { out.append(r.body) }
        return out
    }

    /// Writes everything, across partial writes; false when the client has gone.
    private func write(_ fd: Int32, _ data: Data) -> Bool {
        data.withUnsafeBytes { (raw: UnsafeRawBufferPointer) -> Bool in
            guard var p = raw.baseAddress else { return true }
            var left = raw.count
            while left > 0 {
                let n = Darwin.write(fd, p, left)
                if n < 0 {
                    if errno == EINTR { continue }
                    return false
                }
                p += n
                left -= n
            }
            return true
        }
    }

    private static func contentType(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "txt", "sha256": return "text/plain; charset=utf-8"
        case "xml": return "application/xml; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "webmanifest": return "application/manifest+json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "avif": return "image/avif"
        case "ico": return "image/x-icon"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "wasm": return "application/wasm"
        case "zip": return "application/zip"
        default: return "application/octet-stream"
        }
    }
}
