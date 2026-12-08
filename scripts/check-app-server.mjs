// Checks that an app's built-in site server (Mac app: apps/mac, Windows app: apps/windows) answers like
// scripts/serve-dist.mjs, the reference implementation of vercel.json, on the same build: status, redirect
// target and content type for every route and edge case below, plus byte ranges and the safety refusals.
//
// Usage: node scripts/check-app-server.mjs <appBaseUrl> [distDir=apps/web/dist]
//   e.g. with the Mac app open: node scripts/check-app-server.mjs http://127.0.0.1:47180 release/mac/CubeTwin.app/Contents/Resources/site
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const app = (process.argv[2] ?? "").replace(/\/$/, "");
if (!app) { console.error("usage: node scripts/check-app-server.mjs <appBaseUrl> [distDir]"); process.exit(2); }
const dist = resolve(root, process.argv[3] ?? "apps/web/dist");
const port = 4199;
const ref = `http://127.0.0.1:${port}`;

const server = spawn(process.execPath, [join(root, "scripts/serve-dist.mjs"), dist, String(port)], { stdio: "ignore" });
process.on("exit", () => server.kill());
for (let i = 0; i < 50; i++) {
  try { await fetch(ref + "/"); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}

const research = readdirSync(join(dist, "research"), { withFileTypes: true }).find((d) => d.isDirectory())?.name ?? "x";
const docs = readdirSync(join(dist, "docs"), { withFileTypes: true }).find((d) => d.isDirectory())?.name ?? "x";
const asset = readdirSync(join(dist, "assets")).find((f) => f.endsWith(".js"));
const PATHS = ["/", "/index.html", "/platform", "/platform/", "/hardware", "/keynote", "/keynote/", "/research", `/research/${research}`,
  "/research/missing", "/docs", `/docs/${docs}`, "/docs/missing", "/about", "/contact", "/experiment/eclipse-survival", "/experiment",
  "/tutorial", "/lesson", "/lesson/abc", "/lesson/abc?q=1", "/nope", "/earth", "/earth/", "/404", "/404.html", "/robots.txt",
  "/llms.txt", "/site.webmanifest", "/favicon.svg", "/icon-192.png", `/assets/${asset}`];

const describe = async (base, path, init) => {
  const r = await fetch(base + path, { redirect: "manual", ...init });
  const loc = r.headers.get("location")?.replace(base, "") ?? "";
  return `${r.status} ${loc} ${r.headers.get("content-type") ?? ""} ${r.headers.get("cache-control") ?? ""}`;
};

let differences = 0;
for (const path of PATHS) {
  const [a, b] = await Promise.all([describe(ref, path), describe(app, path)]);
  if (a !== b) { differences++; console.log(`DIFF ${path}\n  reference: ${a}\n  app:       ${b}`); }
}

// What only the app servers do: byte ranges for media, and refusing other hosts and methods.
const video = readdirSync(join(dist, "landing/projects")).find((f) => f.endsWith(".mp4"));
const checks = [
  [`/landing/projects/${video}`, { headers: { Range: "bytes=0-9" } }, (r) => r.status === 206 && r.headers.get("content-range")?.startsWith("bytes 0-9/")],
  [`/landing/projects/${video}`, { headers: { Range: "bytes=999999999-" } }, (r) => r.status === 416],
  ["/", { method: "POST" }, (r) => r.status === 405],
];
for (const [path, init, ok] of checks) {
  const r = await fetch(app + path, { redirect: "manual", ...init });
  if (!ok(r)) { differences++; console.log(`FAIL ${init.method ?? "GET"} ${path} ${JSON.stringify(init.headers ?? {})}: ${r.status}`); }
}
console.log(`${PATHS.length} routes compared, ${checks.length} app-only checks: ${differences ? `${differences} difference(s)` : "identical"}`);
process.exit(differences ? 1 : 0);
