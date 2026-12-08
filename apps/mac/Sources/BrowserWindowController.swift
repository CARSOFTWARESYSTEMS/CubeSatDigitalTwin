import AppKit
import WebKit

/// One CubeTwin window: a WKWebView on the bundled site. Pages of the site stay in the app (window.open and
/// target=_blank to the site open another app window, which keeps the Keynote presenter view working);
/// every other link opens in the default browser.
@MainActor
final class BrowserWindowController: NSWindowController, NSWindowDelegate, NSMenuItemValidation,
    WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate
{
    private static let zoomKey = "PageZoom"

    let webView: WKWebView
    private let origin: URL
    private var titleObservation: NSKeyValueObservation?
    private var downloadDestinations: [ObjectIdentifier: URL] = [:]
    var onClose: ((BrowserWindowController) -> Void)?

    /// The configuration for a new top-level window. Pop-ups must instead use the one WebKit passes in.
    static func makeConfiguration() -> WKWebViewConfiguration {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default() // keeps localStorage (research progress) between launches
        configuration.preferences.isElementFullscreenEnabled = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.applicationNameForUserAgent = "CubeTwin"
        return configuration
    }

    init(origin: URL, configuration: WKWebViewConfiguration, contentSize: NSSize? = nil, restoresFrame: Bool = false) {
        self.origin = origin
        webView = WKWebView(frame: .zero, configuration: configuration)

        let config = AppConfig.current
        let visible = NSScreen.main?.visibleFrame.size ?? config.windowSize
        let size = contentSize ?? NSSize(width: min(config.windowSize.width, visible.width * 0.9),
                                         height: min(config.windowSize.height, visible.height * 0.9))
        let window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        window.title = config.name
        window.backgroundColor = config.background
        window.contentMinSize = config.minWindowSize
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.isReleasedWhenClosed = false
        window.contentView = webView
        super.init(window: window)
        window.delegate = self

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.underPageBackgroundColor = config.background
        webView.setValue(false, forKey: "drawsBackground") // no white flash before the dark site paints
        if #available(macOS 13.3, *) { webView.isInspectable = config.devTools } // right-click → Inspect Element
        let zoom = UserDefaults.standard.double(forKey: Self.zoomKey)
        if zoom > 0 { webView.pageZoom = zoom }

        titleObservation = webView.observe(\.title, options: [.new]) { [weak self] webView, _ in
            MainActor.assumeIsolated {
                let title = webView.title ?? ""
                self?.window?.title = title.isEmpty ? AppConfig.current.name : title
            }
        }

        if !(restoresFrame && window.setFrameUsingName("CubeTwinMainWindow")) { window.center() }
        if restoresFrame { window.setFrameAutosaveName("CubeTwinMainWindow") }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func load(_ url: URL) {
        webView.load(URLRequest(url: url))
    }

    func present() {
        showWindow(nil)
        window?.makeFirstResponder(webView) // keyboard shortcuts (Keynote arrows) work at once
    }

    private func isSite(_ url: URL) -> Bool {
        url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port
    }

    // MARK: - Menu actions (sent along the responder chain to the key window's controller)

    @objc func navigateBack(_ sender: Any?) { webView.goBack() }
    @objc func navigateForward(_ sender: Any?) { webView.goForward() }
    @objc func reloadPage(_ sender: Any?) { webView.reload() }
    @objc func zoomInPage(_ sender: Any?) { setZoom(webView.pageZoom * 1.1) }
    @objc func zoomOutPage(_ sender: Any?) { setZoom(webView.pageZoom / 1.1) }
    @objc func resetPageZoom(_ sender: Any?) { setZoom(1) }

    @objc func openSitePath(_ sender: Any?) {
        guard let path = (sender as? NSMenuItem)?.representedObject as? String,
              let url = URL(string: path, relativeTo: origin) else { return }
        load(url)
    }

    private func setZoom(_ value: CGFloat) {
        let zoom = min(3, max(0.5, value))
        webView.pageZoom = abs(zoom - 1) < 0.01 ? 1 : zoom
        UserDefaults.standard.set(Double(webView.pageZoom), forKey: Self.zoomKey)
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        switch item.action {
        case #selector(navigateBack(_:)): return webView.canGoBack
        case #selector(navigateForward(_:)): return webView.canGoForward
        case #selector(resetPageZoom(_:)): return webView.pageZoom != 1
        default: return true
        }
    }

    // MARK: - NSWindowDelegate

    func windowWillClose(_ notification: Notification) {
        titleObservation = nil
        webView.stopLoading()
        onClose?(self)
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) } // <a download>, e.g. "Download configuration"
        let inSubframe = action.targetFrame.map { !$0.isMainFrame } ?? false
        if isSite(url) || inSubframe || ["about", "blob", "data"].contains(url.scheme ?? "") {
            return decisionHandler(.allow)
        }
        NSWorkspace.shared.open(url) // https, mailto:, WhatsApp … belong to the user's own apps
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        if !response.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") {
            return decisionHandler(.download) // the lab ZIP
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload() // the page's renderer crashed or was reclaimed: bring the page back
    }

    // MARK: - WKUIDelegate

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url else { return nil }
        guard isSite(url) || url.absoluteString.isEmpty || url.scheme == "about" else {
            NSWorkspace.shared.open(url)
            return nil
        }
        var size: NSSize?
        if let w = windowFeatures.width?.doubleValue, let h = windowFeatures.height?.doubleValue { size = NSSize(width: w, height: h) }
        let controller = BrowserWindowController(origin: origin, configuration: configuration, contentSize: size)
        (NSApp.delegate as? AppDelegate)?.adopt(controller)
        controller.present()
        return controller.webView // WebKit loads the request into it and links the two pages (window.opener)
    }

    func webViewDidClose(_ webView: WKWebView) {
        window?.close() // window.close() from the page, e.g. the presenter view
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping @MainActor @Sendable () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        present(alert) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping @MainActor @Sendable (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        present(alert) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        present(alert) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }

    /// <input type="file">, e.g. "Import configuration (JSON)" in the experiment.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        guard let window else { return completionHandler(panel.runModal() == .OK ? panel.urls : nil) }
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    private func present(_ alert: NSAlert, then done: @escaping (NSApplication.ModalResponse) -> Void) {
        if let window { alert.beginSheetModal(for: window, completionHandler: done) } else { done(alert.runModal()) }
    }

    // MARK: - WKDownloadDelegate

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping @MainActor @Sendable (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        let finish: (NSApplication.ModalResponse) -> Void = { [weak self] result in
            guard result == .OK, let url = panel.url else { return completionHandler(nil) }
            try? FileManager.default.removeItem(at: url) // the panel already asked before replacing; WebKit will not overwrite
            self?.downloadDestinations[ObjectIdentifier(download)] = url
            completionHandler(url)
        }
        if let window { panel.beginSheetModal(for: window, completionHandler: finish) } else { finish(panel.runModal()) }
    }

    func downloadDidFinish(_ download: WKDownload) {
        if let url = downloadDestinations.removeValue(forKey: ObjectIdentifier(download)) {
            // Bounces the Downloads stack in the Dock, as Safari does.
            DistributedNotificationCenter.default().post(name: .init("com.apple.DownloadFileFinished"), object: url.path)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloadDestinations.removeValue(forKey: ObjectIdentifier(download))
        let alert = NSAlert(error: error)
        alert.messageText = "The download could not be completed."
        present(alert) { _ in }
    }
}
