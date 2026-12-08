// The CubeTwin Windows app: one portable .exe that carries the standalone web build, serves it on
// 127.0.0.1 and shows it in a WebView2 window (the Microsoft Edge engine that ships with Windows 10 and 11).
// Built by scripts/package.mjs from app.config.json; see README.md "Apps and packaging".
//
// On macOS and Linux the same program serves the site and opens it in the default browser (development
// and testing); --no-browser only serves it.
package main

import (
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strings"
)

// bundle/ is filled by scripts/package.mjs: app.json (settings), vercel.json (routing rules) and site/.
//
//go:embed all:bundle
var bundle embed.FS

type appConfig struct {
	Name      string `json:"name"`
	ID        string `json:"id"`
	Port      int    `json:"port"`
	StartPath string `json:"startPath"`
	DevTools  bool   `json:"devTools"`
	Window    struct {
		Width      int    `json:"width"`
		Height     int    `json:"height"`
		MinWidth   int    `json:"minWidth"`
		MinHeight  int    `json:"minHeight"`
		Background string `json:"background"`
	} `json:"window"`
}

func loadConfig() (appConfig, error) {
	cfg := appConfig{Name: "CubeTwin", ID: "app.cubetwin", Port: 47180, StartPath: "/"}
	cfg.Window.Width, cfg.Window.Height, cfg.Window.MinWidth, cfg.Window.MinHeight = 1440, 900, 640, 420
	cfg.Window.Background = "#03060b"
	data, err := bundle.ReadFile("bundle/app.json")
	if err != nil {
		return cfg, errors.New("this build has no bundled site: build it with `node scripts/package.mjs windows`")
	}
	if err := json.Unmarshal(data, &cfg); err != nil {
		return cfg, fmt.Errorf("app.json: %w", err)
	}
	if !strings.HasPrefix(cfg.StartPath, "/") {
		cfg.StartPath = "/" + cfg.StartPath
	}
	return cfg, nil
}

func main() {
	cfg, err := loadConfig()
	if err != nil {
		showError(cfg.Name, err.Error())
		os.Exit(1)
	}
	if err := run(cfg); err != nil {
		showError(cfg.Name, err.Error())
		os.Exit(1)
	}
}

func run(cfg appConfig) error {
	site, err := fs.Sub(bundle, "bundle/site")
	if err != nil {
		return err
	}
	rulesJSON, err := bundle.ReadFile("bundle/vercel.json")
	if err != nil {
		return err
	}
	rules, err := parseRules(rulesJSON)
	if err != nil {
		return err
	}
	ln, port, err := listen(cfg.Port)
	if err != nil {
		return fmt.Errorf("%s could not start its local site server: %w", cfg.Name, err)
	}
	go serve(ln, newSiteServer(site, rules, port))
	origin := fmt.Sprintf("http://127.0.0.1:%d", port)
	return runWindow(cfg, origin, origin+cfg.StartPath)
}
