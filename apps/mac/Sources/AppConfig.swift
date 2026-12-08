import AppKit

/// Settings from app.config.json, written into Info.plist by scripts/package.mjs (keys starting with "CT").
/// Every value has a default, so a bundle without them still runs.
struct AppConfig {
    let name: String
    let port: UInt16
    let startPath: String
    let windowSize: NSSize
    let minWindowSize: NSSize
    let background: NSColor
    let devTools: Bool

    static let current = AppConfig(info: Bundle.main.infoDictionary ?? [:])

    init(info: [String: Any]) {
        func int(_ key: String, _ fallback: Int) -> Int { (info[key] as? NSNumber)?.intValue ?? fallback }
        name = info["CFBundleName"] as? String ?? "CubeTwin"
        port = UInt16(clamping: int("CTServerPort", 47180))
        let path = info["CTStartPath"] as? String ?? "/"
        startPath = path.hasPrefix("/") ? path : "/" + path
        windowSize = NSSize(width: int("CTWindowWidth", 1440), height: int("CTWindowHeight", 900))
        minWindowSize = NSSize(width: int("CTWindowMinWidth", 640), height: int("CTWindowMinHeight", 420))
        background = Self.color(hex: info["CTBackgroundColor"] as? String) ?? NSColor(srgbRed: 3 / 255, green: 6 / 255, blue: 11 / 255, alpha: 1)
        devTools = (info["CTDevTools"] as? Bool) ?? true
    }

    /// The configured port first, then the next four, then any free port.
    var ports: [UInt16] {
        var out: [UInt16] = []
        for offset in 0..<5 where Int(port) + offset <= 65535 { out.append(UInt16(Int(port) + offset)) }
        out.append(0)
        return out
    }

    private static func color(hex: String?) -> NSColor? {
        guard let hex, hex.count == 7, hex.hasPrefix("#"), let v = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        return NSColor(srgbRed: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1)
    }
}
