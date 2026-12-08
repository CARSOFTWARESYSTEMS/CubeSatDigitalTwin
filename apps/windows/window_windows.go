//go:build windows

package main

import (
	_ "embed"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

// external.js sends links and window.open calls to other sites to the default browser.
//
//go:embed external.js
var externalLinksJS string

const webView2Download = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"

var (
	user32               = windows.NewLazySystemDLL("user32.dll")
	procGetDpiForSystem  = user32.NewProc("GetDpiForSystem")
	procSystemParamsInfo = user32.NewProc("SystemParametersInfoW")
)

func runWindow(cfg appConfig, origin, start string) error {
	// The window colour before the page paints (read by WebView2; ARGB).
	_ = os.Setenv("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF"+strings.TrimPrefix(cfg.Window.Background, "#"))

	width, height := fitToScreen(cfg.Window.Width, cfg.Window.Height)
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     cfg.DevTools,
		AutoFocus: true,
		// localStorage (research progress) and the browser cache live here, per user.
		DataPath: filepath.Join(os.Getenv("LOCALAPPDATA"), cfg.ID),
		WindowOptions: webview2.WindowOptions{
			Title:  cfg.Name,
			Width:  uint(width),
			Height: uint(height),
			IconId: 1, // the icon resource scripts/package.mjs embeds (go-winres, #1)
			Center: true,
		},
	})
	if w == nil {
		return webView2Missing(cfg.Name)
	}
	defer w.Destroy()
	minW, minH := scaled(cfg.Window.MinWidth), scaled(cfg.Window.MinHeight)
	w.SetSize(minW, minH, webview2.HintMin)
	if err := w.Bind("__appOpenExternal", openExternal); err != nil {
		return err
	}
	w.Init(externalLinksJS)
	w.Navigate(start)
	w.Run()
	return nil
}

// openExternal hands a link to the default browser or mail app. Only web, mail and phone links are opened.
func openExternal(raw string) {
	u, err := url.Parse(raw)
	if err != nil {
		return
	}
	switch u.Scheme {
	case "http", "https", "mailto", "tel":
	default:
		return
	}
	verb, _ := windows.UTF16PtrFromString("open")
	target, err := windows.UTF16PtrFromString(u.String())
	if err != nil {
		return
	}
	_ = windows.ShellExecute(0, verb, target, nil, nil, windows.SW_SHOWNORMAL)
}

// scaled converts a size in device-independent pixels to physical pixels (the app is per-monitor DPI aware).
func scaled(v int) int {
	if procGetDpiForSystem.Find() != nil {
		return v
	}
	dpi, _, _ := procGetDpiForSystem.Call()
	if dpi == 0 {
		return v
	}
	return v * int(dpi) / 96
}

// fitToScreen scales the configured size for the display and keeps it within 90% of the work area.
func fitToScreen(width, height int) (int, int) {
	w, h := scaled(width), scaled(height)
	var area struct{ Left, Top, Right, Bottom int32 }
	const spiGetWorkArea = 0x0030
	if procSystemParamsInfo.Find() == nil {
		if ok, _, _ := procSystemParamsInfo.Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&area)), 0); ok != 0 {
			if maxW := int(area.Right-area.Left) * 9 / 10; maxW > 0 && w > maxW {
				w = maxW
			}
			if maxH := int(area.Bottom-area.Top) * 9 / 10; maxH > 0 && h > maxH {
				h = maxH
			}
		}
	}
	return w, h
}

func webView2Missing(name string) error {
	const mbYesNo, mbIconWarning, idYes = 0x4, 0x30, 6
	text, _ := windows.UTF16PtrFromString(name + " needs the Microsoft Edge WebView2 Runtime, which is part of Windows 11 " +
		"and of up-to-date Windows 10.\n\nOpen Microsoft's download page now?")
	title, _ := windows.UTF16PtrFromString(name)
	if ret, _ := windows.MessageBox(0, text, title, mbYesNo|mbIconWarning); ret == idYes {
		openExternal(webView2Download)
	}
	return errors.New("the Microsoft Edge WebView2 Runtime is not installed")
}

func showError(title, message string) {
	const mbIconError = 0x10
	t, _ := windows.UTF16PtrFromString(title)
	m, _ := windows.UTF16PtrFromString(message)
	_, _ = windows.MessageBox(0, m, t, mbIconError)
}
