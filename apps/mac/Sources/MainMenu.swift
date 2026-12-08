import AppKit

/// The menu bar. Items with a nil target travel the responder chain: the key window's
/// BrowserWindowController handles page actions; the AppDelegate handles them when no window is open.
@MainActor
enum MainMenu {
    /// Go menu entries: the site's main pages.
    private static let pages: [(title: String, path: String, key: String)] = [
        ("Platform", "/platform", "1"),
        ("Hardware Explorer", "/hardware", "2"),
        ("Keynote", "/keynote", "3"),
        ("Research", "/research", "4"),
        ("Eclipse Survival Experiment", "/experiment/eclipse-survival", "5"),
        ("Documentation", "/docs", "6"),
        ("Battery Digital Twin", "/subsystems/battery", "7"),
    ]

    static func build() -> NSMenu {
        let bar = NSMenu()
        let name = AppConfig.current.name

        let app = submenu(in: bar, name)
        app.addItem(item("About \(name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))))
        app.addItem(.separator())
        let services = submenu(in: app, "Services")
        NSApp.servicesMenu = services
        app.addItem(.separator())
        app.addItem(item("Hide \(name)", #selector(NSApplication.hide(_:)), "h"))
        app.addItem(item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]))
        app.addItem(item("Show All", #selector(NSApplication.unhideAllApplications(_:))))
        app.addItem(.separator())
        app.addItem(item("Quit \(name)", #selector(NSApplication.terminate(_:)), "q"))

        let file = submenu(in: bar, "File")
        file.addItem(item("New Window", #selector(AppDelegate.newWindow(_:)), "n"))
        file.addItem(.separator())
        file.addItem(item("Close Window", #selector(NSWindow.performClose(_:)), "w"))

        let edit = submenu(in: bar, "Edit")
        edit.addItem(item("Undo", Selector(("undo:")), "z"))
        edit.addItem(item("Redo", Selector(("redo:")), "z", [.command, .shift]))
        edit.addItem(.separator())
        edit.addItem(item("Cut", #selector(NSText.cut(_:)), "x"))
        edit.addItem(item("Copy", #selector(NSText.copy(_:)), "c"))
        edit.addItem(item("Paste", #selector(NSText.paste(_:)), "v"))
        edit.addItem(item("Select All", #selector(NSText.selectAll(_:)), "a"))

        let view = submenu(in: bar, "View")
        view.addItem(item("Reload Page", #selector(BrowserWindowController.reloadPage(_:)), "r"))
        view.addItem(.separator())
        view.addItem(item("Actual Size", #selector(BrowserWindowController.resetPageZoom(_:)), "0"))
        view.addItem(item("Zoom In", #selector(BrowserWindowController.zoomInPage(_:)), "+"))
        let zoomInEquals = item("Zoom In", #selector(BrowserWindowController.zoomInPage(_:)), "=")
        zoomInEquals.isHidden = true // ⌘= as well as ⌘+, as in Safari
        zoomInEquals.allowsKeyEquivalentWhenHidden = true
        view.addItem(zoomInEquals)
        view.addItem(item("Zoom Out", #selector(BrowserWindowController.zoomOutPage(_:)), "-"))
        view.addItem(.separator())
        view.addItem(item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]))

        let go = submenu(in: bar, "Go")
        go.addItem(item("Back", #selector(BrowserWindowController.navigateBack(_:)), "["))
        go.addItem(item("Forward", #selector(BrowserWindowController.navigateForward(_:)), "]"))
        go.addItem(.separator())
        go.addItem(page("Home", "/", "h", [.command, .shift]))
        for p in pages { go.addItem(page(p.title, p.path, p.key)) }
        go.addItem(.separator())
        go.addItem(page("About", "/about"))
        go.addItem(page("Contact", "/contact"))

        let window = submenu(in: bar, "Window")
        window.addItem(item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"))
        window.addItem(item("Zoom", #selector(NSWindow.performZoom(_:))))
        window.addItem(.separator())
        window.addItem(item("Bring All to Front", #selector(NSApplication.arrangeInFront(_:))))
        NSApp.windowsMenu = window

        let help = submenu(in: bar, "Help")
        help.addItem(page("\(name) Documentation", "/docs"))
        NSApp.helpMenu = help

        return bar
    }

    private static func submenu(in parent: NSMenu, _ title: String) -> NSMenu {
        let menu = NSMenu(title: title)
        let holder = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        holder.submenu = menu
        parent.addItem(holder)
        return menu
    }

    private static func item(_ title: String, _ action: Selector, _ key: String = "",
                             _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
        item.keyEquivalentModifierMask = modifiers
        return item
    }

    private static func page(_ title: String, _ path: String, _ key: String = "",
                             _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
        let item = item(title, #selector(BrowserWindowController.openSitePath(_:)), key, modifiers)
        item.representedObject = path
        return item
    }
}
