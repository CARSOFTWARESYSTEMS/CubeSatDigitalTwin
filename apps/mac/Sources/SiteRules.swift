import Foundation

/// The deployment's routing rules from vercel.json, applied in the same order as scripts/serve-dist.mjs
/// (and Vercel): trailing-slash redirect, redirects, the filesystem, rewrites, directory index, clean 404.
struct SiteRules {
    enum Outcome {
        case redirect(location: String, status: Int)
        case file(URL, status: Int)
        case missing
    }

    private struct Route {
        let regex: NSRegularExpression
        let destination: String
        let status: Int
    }

    private struct HeaderRule {
        let regex: NSRegularExpression
        let headers: [(name: String, value: String)]
    }

    private let stripTrailingSlash: Bool
    private let redirects: [Route]
    private let rewrites: [Route]
    private let headerRules: [HeaderRule]

    init(vercelJSON data: Data) throws {
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
        stripTrailingSlash = (json["trailingSlash"] as? Bool) == false
        redirects = try (json["redirects"] as? [[String: Any]] ?? []).map {
            Route(regex: try Self.pattern($0["source"] as? String ?? ""),
                  destination: $0["destination"] as? String ?? "/",
                  status: ($0["permanent"] as? Bool) == true ? 308 : 307)
        }
        rewrites = try (json["rewrites"] as? [[String: Any]] ?? []).map {
            Route(regex: try Self.pattern($0["source"] as? String ?? ""), destination: $0["destination"] as? String ?? "/", status: 200)
        }
        headerRules = try (json["headers"] as? [[String: Any]] ?? []).map { rule in
            let headers = (rule["headers"] as? [[String: String]] ?? []).compactMap { h -> (name: String, value: String)? in
                guard let key = h["key"], let value = h["value"] else { return nil }
                return (key, value)
            }
            return HeaderRule(regex: try Self.pattern(rule["source"] as? String ?? ""), headers: headers)
        }
    }

    /// Routes a request path (still percent-encoded, without the query). `fileAt` maps a site path to a
    /// regular file inside the site folder, or nil.
    func resolve(path: String, query: String?, fileAt: (String) -> URL?) -> Outcome {
        let suffix = query.map { "?\($0)" } ?? ""
        if stripTrailingSlash && path.count > 1 && path.hasSuffix("/") {
            var trimmed = path
            while trimmed.count > 1 && trimmed.hasSuffix("/") { trimmed.removeLast() }
            return .redirect(location: trimmed + suffix, status: 308)
        }
        for r in redirects {
            if let m = Self.match(r.regex, path) {
                return .redirect(location: Self.substitute(r.destination, m, path) + suffix, status: r.status)
            }
        }
        // 1. A file at exactly this path (Vercel checks the filesystem before rewrites).
        if let file = fileAt(path) { return .file(file, status: 200) }
        // 2. Rewrites, first match wins; a rewrite to a missing file is a 404.
        var resolved: URL?
        var rewritten = false
        for r in rewrites {
            if let m = Self.match(r.regex, path) {
                resolved = fileAt(Self.substitute(r.destination, m, path))
                rewritten = true
                break
            }
        }
        // 3. Directory index for a trailing slash.
        if !rewritten && path.hasSuffix("/") { resolved = fileAt(path + "index.html") }
        if let resolved { return .file(resolved, status: 200) }
        if let page = fileAt("/404.html") { return .file(page, status: 404) }
        return .missing
    }

    /// Headers from the matching header rules; Cache-Control defaults to revalidating, as on the hosted site.
    func headers(for path: String) -> [(name: String, value: String)] {
        var out: [(name: String, value: String)] = []
        for rule in headerRules where Self.match(rule.regex, path) != nil {
            for h in rule.headers {
                out.removeAll { $0.name.caseInsensitiveCompare(h.name) == .orderedSame }
                out.append(h)
            }
        }
        if !out.contains(where: { $0.name.caseInsensitiveCompare("Cache-Control") == .orderedSame }) {
            out.append(("Cache-Control", "public, max-age=0, must-revalidate"))
        }
        return out
    }

    // MARK: - vercel.json patterns

    /// "/research/:slug" → ^/research/(?<slug>[^/]+)$ ; "(.*)" stays a positional group.
    private static func pattern(_ source: String) throws -> NSRegularExpression {
        let param = try NSRegularExpression(pattern: ":([a-zA-Z]+)")
        let parts = source.components(separatedBy: "(.*)").map { part -> String in
            let escaped = NSRegularExpression.escapedPattern(for: part)
            return param.stringByReplacingMatches(in: escaped, range: NSRange(escaped.startIndex..., in: escaped), withTemplate: "(?<$1>[^/]+)")
        }
        return try NSRegularExpression(pattern: "^" + parts.joined(separator: "(.*)") + "$")
    }

    private static func match(_ regex: NSRegularExpression, _ path: String) -> NSTextCheckingResult? {
        regex.firstMatch(in: path, range: NSRange(path.startIndex..., in: path))
    }

    /// Replaces ":name" in a destination with the named group captured from the request path.
    private static func substitute(_ destination: String, _ match: NSTextCheckingResult, _ path: String) -> String {
        var out = ""
        var rest = Substring(destination)
        while let colon = rest.firstIndex(of: ":") {
            out += rest[..<colon]
            let name = rest[rest.index(after: colon)...].prefix { $0.isASCII && $0.isLetter }
            if name.isEmpty {
                out.append(":")
                rest = rest[rest.index(after: colon)...]
                continue
            }
            let range = match.range(withName: String(name))
            if range.location != NSNotFound, let r = Range(range, in: path) { out += path[r] }
            rest = rest[rest.index(colon, offsetBy: name.count + 1)...]
        }
        return out + rest
    }
}
