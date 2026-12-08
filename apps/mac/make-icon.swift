// Renders a square SVG tile (the site's favicon.svg) into a PNG icon.
// Usage: make-icon <tile.svg> <out.png> [--size N] [--inset N] [--background #rrggbb] [--shadow]
//   Mac app icon:       --size 1024 --inset 100 --shadow   (the tile on Apple's icon grid, 824 of 1024 px)
//   Maskable web icon:  --size 512 --inset 102 --background #03060b   (the tile inside the 80% safe circle)
import AppKit

var args = Array(CommandLine.arguments.dropFirst())
func option(_ name: String) -> String? {
    guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
    defer { args.removeSubrange(i...(i + 1)) }
    return args[i + 1]
}
func flag(_ name: String) -> Bool {
    guard let i = args.firstIndex(of: name) else { return false }
    args.remove(at: i)
    return true
}
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(2)
}

let size = Int(option("--size") ?? "1024") ?? 0
let inset = CGFloat(Double(option("--inset") ?? "0") ?? -1)
let backgroundHex = option("--background")
let shadowed = flag("--shadow")
guard args.count == 2, size >= 16, inset >= 0, inset * 2 < CGFloat(size) else {
    fail("usage: make-icon <tile.svg> <out.png> [--size N] [--inset N] [--background #rrggbb] [--shadow]")
}
guard let tile = NSImage(contentsOf: URL(fileURLWithPath: args[0])) else { fail("cannot read \(args[0])") }
guard let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
                                    samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                                    bytesPerRow: 0, bitsPerPixel: 0) else { fail("cannot allocate the image") }
bitmap.size = NSSize(width: size, height: size)
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
NSGraphicsContext.current?.imageInterpolation = .high
let canvas = NSRect(x: 0, y: 0, width: size, height: size)
if let hex = backgroundHex {
    guard hex.count == 7, hex.hasPrefix("#"), let v = UInt32(hex.dropFirst(), radix: 16) else { fail("bad colour \(hex)") }
    NSColor(srgbRed: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255, blue: CGFloat(v & 0xff) / 255, alpha: 1).setFill()
    canvas.fill()
}
if shadowed {
    let shadow = NSShadow()
    shadow.shadowColor = NSColor.black.withAlphaComponent(0.3)
    shadow.shadowBlurRadius = CGFloat(size) * 0.0234
    shadow.shadowOffset = NSSize(width: 0, height: -CGFloat(size) * 0.0117)
    shadow.set()
}
tile.draw(in: canvas.insetBy(dx: inset, dy: inset))
NSGraphicsContext.restoreGraphicsState()
guard let png = bitmap.representation(using: .png, properties: [:]) else { fail("cannot encode PNG") }
do { try png.write(to: URL(fileURLWithPath: args[1])) } catch { fail("\(error)") }
