package main

// The app's built-in site server: the bundled production build on 127.0.0.1 only, with the routing rules of
// vercel.json applied in the same order as scripts/serve-dist.mjs and apps/mac/Sources/SiteRules.swift:
// trailing-slash redirect, redirects, the filesystem, rewrites, directory index, clean 404.
// A real http:// origin keeps module workers, localStorage, BroadcastChannel and fetch working as on the web.

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strings"
	"time"
)

type route struct {
	re          *regexp.Regexp
	destination string
	status      int
}

type headerRule struct {
	re      *regexp.Regexp
	headers [][2]string
}

type siteRules struct {
	stripTrailingSlash bool
	redirects          []route
	rewrites           []route
	headerRules        []headerRule
}

var paramRE = regexp.MustCompile(`:([a-zA-Z]+)`)

// pattern turns a vercel.json source into a regular expression: "/research/:slug" → ^/research/(?P<slug>[^/]+)$;
// "(.*)" stays a positional group.
func pattern(source string) (*regexp.Regexp, error) {
	parts := strings.Split(source, "(.*)")
	for i, p := range parts {
		parts[i] = paramRE.ReplaceAllString(regexp.QuoteMeta(p), `(?P<$1>[^/]+)`)
	}
	return regexp.Compile("^" + strings.Join(parts, "(.*)") + "$")
}

// substitute replaces ":name" in a destination with the named group captured from the request path.
func substitute(destination string, re *regexp.Regexp, match []string) string {
	return paramRE.ReplaceAllStringFunc(destination, func(token string) string {
		if i := re.SubexpIndex(token[1:]); i >= 0 && i < len(match) {
			return match[i]
		}
		return ""
	})
}

func parseRules(data []byte) (*siteRules, error) {
	var v struct {
		TrailingSlash *bool `json:"trailingSlash"`
		Redirects     []struct {
			Source      string `json:"source"`
			Destination string `json:"destination"`
			Permanent   bool   `json:"permanent"`
		} `json:"redirects"`
		Rewrites []struct {
			Source      string `json:"source"`
			Destination string `json:"destination"`
		} `json:"rewrites"`
		Headers []struct {
			Source  string `json:"source"`
			Headers []struct {
				Key   string `json:"key"`
				Value string `json:"value"`
			} `json:"headers"`
		} `json:"headers"`
	}
	if err := json.Unmarshal(data, &v); err != nil {
		return nil, fmt.Errorf("vercel.json: %w", err)
	}
	rules := &siteRules{stripTrailingSlash: v.TrailingSlash != nil && !*v.TrailingSlash}
	for _, r := range v.Redirects {
		re, err := pattern(r.Source)
		if err != nil {
			return nil, err
		}
		status := http.StatusTemporaryRedirect
		if r.Permanent {
			status = http.StatusPermanentRedirect
		}
		rules.redirects = append(rules.redirects, route{re, r.Destination, status})
	}
	for _, r := range v.Rewrites {
		re, err := pattern(r.Source)
		if err != nil {
			return nil, err
		}
		rules.rewrites = append(rules.rewrites, route{re, r.Destination, http.StatusOK})
	}
	for _, h := range v.Headers {
		re, err := pattern(h.Source)
		if err != nil {
			return nil, err
		}
		rule := headerRule{re: re}
		for _, kv := range h.Headers {
			rule.headers = append(rule.headers, [2]string{kv.Key, kv.Value})
		}
		rules.headerRules = append(rules.headerRules, rule)
	}
	return rules, nil
}

type siteServer struct {
	site  fs.FS
	rules *siteRules
	hosts map[string]bool
}

func newSiteServer(site fs.FS, rules *siteRules, port int) *siteServer {
	return &siteServer{site: site, rules: rules, hosts: map[string]bool{
		fmt.Sprintf("127.0.0.1:%d", port): true,
		fmt.Sprintf("localhost:%d", port): true,
	}}
}

// fileAt maps a site path to a regular file of the site; nothing outside it is ever served.
func (s *siteServer) fileAt(sitePath string) (string, bool) {
	decoded, err := url.PathUnescape(sitePath)
	if err != nil || strings.ContainsRune(decoded, 0) {
		return "", false
	}
	name := strings.TrimPrefix(path.Clean("/"+decoded), "/")
	if name == "" || !fs.ValidPath(name) {
		return "", false
	}
	info, err := fs.Stat(s.site, name)
	if err != nil || info.IsDir() {
		return "", false
	}
	return name, true
}

func (s *siteServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Only this app's own origin: a page elsewhere that rebinds a hostname to 127.0.0.1 is refused.
	if !s.hosts[r.Host] {
		http.Error(w, "Misdirected Request", http.StatusMisdirectedRequest)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}
	p := r.URL.EscapedPath()
	if strings.Contains(p, "/.") { // dot segments, removed as a browser's URL parser does
		clean := path.Clean(p)
		if strings.HasSuffix(p, "/") && clean != "/" {
			clean += "/"
		}
		p = clean
	}
	suffix := ""
	if r.URL.RawQuery != "" {
		suffix = "?" + r.URL.RawQuery
	}

	if s.rules.stripTrailingSlash && len(p) > 1 && strings.HasSuffix(p, "/") {
		redirect(w, strings.TrimRight(p, "/")+suffix, http.StatusPermanentRedirect)
		return
	}
	for _, rd := range s.rules.redirects {
		if m := rd.re.FindStringSubmatch(p); m != nil {
			redirect(w, substitute(rd.destination, rd.re, m)+suffix, rd.status)
			return
		}
	}

	headers := w.Header()
	for _, rule := range s.rules.headerRules {
		if rule.re.MatchString(p) {
			for _, kv := range rule.headers {
				headers.Set(kv[0], kv[1])
			}
		}
	}
	if headers.Get("Cache-Control") == "" {
		headers.Set("Cache-Control", "public, max-age=0, must-revalidate")
	}

	// 1. A file at exactly this path (Vercel checks the filesystem before rewrites).
	name, ok := s.fileAt(p)
	if !ok {
		// 2. Rewrites, first match wins; a rewrite to a missing file is a 404.
		rewritten := false
		for _, rw := range s.rules.rewrites {
			if m := rw.re.FindStringSubmatch(p); m != nil {
				name, ok = s.fileAt(substitute(rw.destination, rw.re, m))
				rewritten = true
				break
			}
		}
		// 3. Directory index for a trailing slash.
		if !rewritten && strings.HasSuffix(p, "/") {
			name, ok = s.fileAt(p + "index.html")
		}
	}
	if !ok {
		s.notFound(w, r)
		return
	}
	s.serveFile(w, r, name)
}

// redirect answers with an empty body, as the hosted site does (http.Redirect would add an HTML page).
func redirect(w http.ResponseWriter, location string, status int) {
	w.Header().Set("Location", location)
	w.Header().Set("Content-Length", "0")
	w.WriteHeader(status)
}

func (s *siteServer) notFound(w http.ResponseWriter, r *http.Request) {
	body := []byte("The page could not be found.\n\nNOT_FOUND\n")
	contentType := "text/plain; charset=utf-8"
	if name, ok := s.fileAt("/404.html"); ok {
		if data, err := fs.ReadFile(s.site, name); err == nil {
			body, contentType = data, contentTypeFor(name)
		}
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Length", fmt.Sprint(len(body)))
	w.WriteHeader(http.StatusNotFound)
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

// serveFile answers byte ranges (media elements need them), HEAD and conditional requests through ServeContent.
func (s *siteServer) serveFile(w http.ResponseWriter, r *http.Request, name string) {
	f, err := s.site.Open(name)
	if err != nil {
		http.Error(w, "Internal Server Error", http.StatusInternalServerError)
		return
	}
	defer f.Close()
	var content io.ReadSeeker
	if rs, ok := f.(io.ReadSeeker); ok {
		content = rs
	} else {
		data, err := io.ReadAll(f)
		if err != nil {
			http.Error(w, "Internal Server Error", http.StatusInternalServerError)
			return
		}
		content = bytes.NewReader(data)
	}
	w.Header().Set("Content-Type", contentTypeFor(name)) // set first: ServeContent then never sniffs
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, r, name, time.Time{}, content)
}

// contentTypeFor uses a fixed table: Windows' own MIME registry can map .js to text/plain, which breaks module scripts.
func contentTypeFor(name string) string {
	switch strings.ToLower(path.Ext(name)) {
	case ".html":
		return "text/html; charset=utf-8"
	case ".js", ".mjs":
		return "text/javascript; charset=utf-8"
	case ".css":
		return "text/css; charset=utf-8"
	case ".json", ".map":
		return "application/json; charset=utf-8"
	case ".txt", ".sha256":
		return "text/plain; charset=utf-8"
	case ".xml":
		return "application/xml; charset=utf-8"
	case ".svg":
		return "image/svg+xml"
	case ".webmanifest":
		return "application/manifest+json; charset=utf-8"
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	case ".avif":
		return "image/avif"
	case ".ico":
		return "image/x-icon"
	case ".mp4":
		return "video/mp4"
	case ".webm":
		return "video/webm"
	case ".woff2":
		return "font/woff2"
	case ".woff":
		return "font/woff"
	case ".ttf":
		return "font/ttf"
	case ".wasm":
		return "application/wasm"
	case ".zip":
		return "application/zip"
	}
	return "application/octet-stream"
}

// listen binds 127.0.0.1 on the configured port, then the next four, then any free port. A fixed port keeps
// the page origin, and with it localStorage (research progress), the same from launch to launch.
func listen(port int) (net.Listener, int, error) {
	var lastErr error
	for _, p := range []int{port, port + 1, port + 2, port + 3, port + 4, 0} {
		if p > 65535 {
			continue
		}
		ln, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", p))
		if err == nil {
			return ln, ln.Addr().(*net.TCPAddr).Port, nil
		}
		lastErr = err
	}
	return nil, 0, lastErr
}

func serve(ln net.Listener, handler http.Handler) {
	srv := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 2 * time.Minute}
	_ = srv.Serve(ln)
}
