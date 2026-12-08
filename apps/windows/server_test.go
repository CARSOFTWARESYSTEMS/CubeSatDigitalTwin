package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"testing/fstest"
)

// The repository's own vercel.json against a small site, so a change to the rules is tested here too.
func testServer(t *testing.T) *siteServer {
	t.Helper()
	data, err := os.ReadFile("../../vercel.json")
	if err != nil {
		t.Fatal(err)
	}
	rules, err := parseRules(data)
	if err != nil {
		t.Fatal(err)
	}
	site := fstest.MapFS{
		"index.html":                    {Data: []byte("<h1>home</h1>")},
		"404.html":                      {Data: []byte("<h1>not found</h1>")},
		"platform/index.html":           {Data: []byte("<h1>platform</h1>")},
		"research/index.html":           {Data: []byte("<h1>research</h1>")},
		"research/some-study/index.html": {Data: []byte("<h1>study</h1>")},
		"assets/app-1234.js":            {Data: []byte("export {};")},
		"landing/loop.mp4":              {Data: []byte("0123456789")},
		"earth/day.webp":                {Data: []byte("RIFF")},
	}
	return newSiteServer(site, rules, 47180)
}

func get(s *siteServer, method, target string, headers ...string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://127.0.0.1:47180"+target, nil)
	r.Host = "127.0.0.1:47180"
	for i := 0; i+1 < len(headers); i += 2 {
		if headers[i] == "Host" {
			r.Host = headers[i+1]
		} else {
			r.Header.Set(headers[i], headers[i+1])
		}
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	return w
}

func TestRoutes(t *testing.T) {
	s := testServer(t)
	cases := []struct {
		target, location string
		status           int
		body             string
	}{
		{"/", "", 200, "home"},
		{"/platform", "", 200, "platform"},
		{"/research", "", 200, "research"},
		{"/research/some-study", "", 200, "study"},
		{"/research/missing", "", 404, "not found"}, // a rewrite to a missing file is a 404
		{"/platform/", "/platform", 308, ""},
		{"/tutorial", "/research", 308, ""},
		{"/lesson/abc?x=1", "/research/abc?x=1", 308, ""},
		{"/nope", "", 404, "not found"},
		{"/earth", "", 404, "not found"}, // a folder without a rule
		{"/../../etc/passwd", "", 404, "not found"},
		{"/%2e%2e/%2e%2e/vercel.json", "", 404, "not found"},
	}
	for _, c := range cases {
		w := get(s, "GET", c.target)
		if w.Code != c.status || w.Header().Get("Location") != c.location || !strings.Contains(w.Body.String(), c.body) {
			t.Errorf("%s: got %d %q %q, want %d %q %q", c.target, w.Code, w.Header().Get("Location"), w.Body.String(), c.status, c.location, c.body)
		}
	}
}

func TestHeadersAndTypes(t *testing.T) {
	s := testServer(t)
	w := get(s, "GET", "/assets/app-1234.js")
	if ct := w.Header().Get("Content-Type"); ct != "text/javascript; charset=utf-8" {
		t.Errorf("js content type %q", ct)
	}
	if cc := w.Header().Get("Cache-Control"); cc != "public, max-age=31536000, immutable" {
		t.Errorf("assets cache-control %q", cc)
	}
	if cc := get(s, "GET", "/").Header().Get("Cache-Control"); cc != "public, max-age=0, must-revalidate" {
		t.Errorf("default cache-control %q", cc)
	}
	if w := get(s, "HEAD", "/platform"); w.Code != 200 || w.Body.Len() != 0 {
		t.Errorf("HEAD: %d with %d bytes", w.Code, w.Body.Len())
	}
}

func TestRanges(t *testing.T) {
	s := testServer(t)
	if w := get(s, "GET", "/landing/loop.mp4", "Range", "bytes=2-4"); w.Code != 206 || w.Body.String() != "234" || w.Header().Get("Content-Range") != "bytes 2-4/10" {
		t.Errorf("range: %d %q %q", w.Code, w.Body.String(), w.Header().Get("Content-Range"))
	}
	if w := get(s, "GET", "/landing/loop.mp4", "Range", "bytes=-3"); w.Code != 206 || w.Body.String() != "789" {
		t.Errorf("suffix range: %d %q", w.Code, w.Body.String())
	}
	if w := get(s, "GET", "/landing/loop.mp4", "Range", "bytes=50-"); w.Code != 416 {
		t.Errorf("unsatisfiable range: %d", w.Code)
	}
}

func TestRefusals(t *testing.T) {
	s := testServer(t)
	if w := get(s, "GET", "/", "Host", "evil.example"); w.Code != http.StatusMisdirectedRequest {
		t.Errorf("foreign host: %d", w.Code)
	}
	if w := get(s, "POST", "/"); w.Code != http.StatusMethodNotAllowed {
		t.Errorf("POST: %d", w.Code)
	}
}
