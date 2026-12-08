//go:build !windows

package main

// On macOS and Linux the program serves the site and opens it in the default browser, for development and
// for testing the server; --no-browser only serves it. The Mac app itself is apps/mac.

import (
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"slices"
	"syscall"
)

func runWindow(cfg appConfig, origin, start string) error {
	fmt.Printf("%s: serving the site on %s (Ctrl+C quits)\n", cfg.Name, origin)
	if !slices.Contains(os.Args[1:], "--no-browser") {
		opener := "xdg-open"
		if runtime.GOOS == "darwin" {
			opener = "open"
		}
		if err := exec.Command(opener, start).Start(); err != nil {
			fmt.Fprintf(os.Stderr, "could not open a browser (%v); open %s yourself\n", err, start)
		}
	}
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop
	return nil
}

func showError(title, message string) {
	fmt.Fprintf(os.Stderr, "%s: %s\n", title, message)
}
