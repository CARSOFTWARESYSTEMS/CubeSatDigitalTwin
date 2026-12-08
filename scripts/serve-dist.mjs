// A small static server that follows the deployment's vercel.json (redirects, rewrites, headers, clean 404s),
// so status codes, content types and caching can be tested locally against a production build.
// `vite preview` falls back to index.html for every unknown path, which hides real 404s.
//
// Usage: node scripts/serve-dist.mjs [distDir=apps/web/dist] [port=4180]
// Text responses are gzip-compressed when the client accepts it, as on the hosted site.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = resolve(process.argv[2] ?? join(root, "apps/web/dist"));
const port = Number(process.argv[3] ?? 4180);
const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
   
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webm": "video/webm",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".zip": "application/zip", ".sha256": "text/plain; charset=utf-8",
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest\+json)|image\/svg)/;

/** vercel.json source pattern → RegExp with named groups for :params; "(.*)" groups stay positional. */
function pattern(source) {
  const re = source.split("(.*)").map((part) => part.replace(/[.+?^${}|[\]\\()*]/g, "\\$&").replace(/:([a-zA-Z]+)/g, "(?<$1>[^/]+)")).join("(.*)");
  return new RegExp(`^${re}$`);
}
const rewrites = (vercel.rewrites ?? []).map((r) => ({ re: pattern(r.source), destination: r.destination }));
// Redirects run before the filesystem and rewrites, as on Vercel; the query string is kept.
const redirects = (vercel.redirects ?? []).map((r) => ({ re: pattern(r.source), destination: r.destination, status: r.permanent ? 308 : 307 }));
const headerRules = (vercel.headers ?? []).map((h) => ({ re: pattern(h.source), headers: h.headers }));

const fileAt = (p) => {
  const f = normalize(join(dist, decodeURIComponent(p)));
  if (!f.startsWith(dist)) return null;
  return existsSync(f) && statSync(f).isFile() ? f : null;
};

function resolvePath(pathname) {
  // 1. A static file at exactly this path (Vercel checks the filesystem before rewrites).
  const direct = fileAt(pathname);
  if (direct) return direct;
  // 2. Rewrites, first match wins; a rewrite to a missing file is a 404.
  for (const { re, destination } of rewrites) {
    const m = pathname.match(re);
    if (m) {
      const dest = destination.replace(/:([a-zA-Z]+)/g, (_, k) => m.groups?.[k] ?? "");
      return fileAt(dest);
    }
  }
  // 3. Directory index for a trailing slash.
  if (pathname.endsWith("/")) return fileAt(`${pathname}index.html`);
  return null;
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  // trailingSlash: false → 308 to the path without the slash (not for "/").
  if (vercel.trailingSlash === false && url.pathname.length > 1 && url.pathname.endsWith("/")) {
    res.writeHead(308, { location: url.pathname.replace(/\/+$/, "") + url.search });
    res.end();
    return;
  }
  for (const r of redirects) {
    const m = url.pathname.match(r.re);
    if (!m) continue;
    res.writeHead(r.status, { location: r.destination.replace(/:([a-zA-Z]+)/g, (_, k) => m.groups?.[k] ?? "") + url.search });
    res.end();
    return;
  }
  let file = resolvePath(url.pathname);
  let status = 200;
  if (!file) { status = 404; file = fileAt("/404.html"); }
  const headers = {};
  for (const rule of headerRules) if (rule.re.test(url.pathname)) for (const h of rule.headers) headers[h.key.toLowerCase()] = h.value;
  if (!headers["cache-control"]) headers["cache-control"] = "public, max-age=0, must-revalidate";
  if (!file) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8", ...headers });
    res.end("The page could not be found.\n\nNOT_FOUND\n");
    return;
  }
  const type = TYPES[extname(file).toLowerCase()] ?? "application/octet-stream";
  let body = readFileSync(file);
  const out = { ...headers, "content-type": type, vary: "Accept-Encoding" };
  if (COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "") && body.length > 512) {
    body = gzipSync(body);
    out["content-encoding"] = "gzip";
  }
  out["content-length"] = String(body.length);
  res.writeHead(status, out);
  res.end(req.method === "HEAD" ? undefined : body);
}).listen(port, () => console.log(`serving ${dist} on http://localhost:${port} (vercel.json rules)`));
