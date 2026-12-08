import AppKit
import WebKit

@main
@MainActor
enum CubeTwinApp {
    static func main() {
        signal(SIGPIPE, SIG_IGN) // a browser closing a connection mid-response must not end the app
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private static let buildKey = "LastLaunchedBuild"

    private var server: SiteServer?
    private var origin: URL?
    private var controllers: [BrowserWindowController] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = MainMenu.build()
        do {
            guard let resources = Bundle.main.resourceURL else { throw CocoaError(.fileNoSuchFile) }
            let site = resources.appendingPathComponent("site", isDirectory: true)
            let rules = try SiteRules(vercelJSON: Data(contentsOf: resources.appendingPathComponent("vercel.json")))
            let server = SiteServer(root: site, rules: rules)
            // A fixed port keeps the page origin, and with it localStorage, the same from launch to launch.
            let port = try server.start(ports: AppConfig.current.ports)
            self.server = server
            origin = URL(string: "http://127.0.0.1:\(port)")
        } catch {
            let alert = NSAlert(error: error)
            alert.messageText = "\(AppConfig.current.name) could not start its local site server."
            alert.runModal()
            NSApp.terminate(nil)
            return
        }
        clearCachesAfterRebuild { [weak self] in
            self?.openWindow(path: AppConfig.current.startPath, restoresFrame: true)
            NSApp.activate(ignoringOtherApps: true)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    /// Keeps a window (including a page's pop-up) alive until it closes.
    func adopt(_ controller: BrowserWindowController) {
        controller.onClose = { [weak self] closed in self?.controllers.removeAll { $0 === closed } }
        controllers.append(controller)
    }

    private func openWindow(path: String, restoresFrame: Bool = false) {
        guard let origin, let url = URL(string: path, relativeTo: origin) else { return }
        let controller = BrowserWindowController(origin: origin, configuration: BrowserWindowController.makeConfiguration(),
                                                 restoresFrame: restoresFrame)
        if !restoresFrame, let key = NSApp.keyWindow {
            controller.window?.setFrameTopLeftPoint(key.cascadeTopLeft(from: NSPoint(x: key.frame.minX, y: key.frame.maxY)))
        }
        adopt(controller)
        controller.load(url)
        controller.present()
    }

    /// The site's hashed assets never go stale, but images and other files keep their names between builds
    /// and are cached for a day. After the app is rebuilt the browser cache is emptied once; stored data
    /// (localStorage) is kept.
    private func clearCachesAfterRebuild(then done: @escaping () -> Void) {
        let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
        guard UserDefaults.standard.string(forKey: Self.buildKey) != build else { return done() }
        let types: Set<String> = [WKWebsiteDataTypeDiskCache, WKWebsiteDataTypeMemoryCache]
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) {
            UserDefaults.standard.set(build, forKey: Self.buildKey)
            done()
        }
    }

    // MARK: - Actions that need no window (the end of the responder chain)

    @objc func newWindow(_ sender: Any?) { openWindow(path: AppConfig.current.startPath) }

    @objc func openSitePath(_ sender: Any?) {
        guard let path = (sender as? NSMenuItem)?.representedObject as? String else { return }
        openWindow(path: path)
    }
}
