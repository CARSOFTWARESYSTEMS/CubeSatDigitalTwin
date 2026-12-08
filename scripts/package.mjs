// Builds the CubeTwin apps from one configuration file (app.config.json, schema: scripts/app.config.schema.json):
//   mac      CubeTwin.app, .zip and .dmg (apps/mac, Swift + WebKit) — needs macOS with the Xcode command line tools
//   windows  one portable .exe per architecture (apps/windows, Go + WebView2) — needs Go, on any OS
//   web      the static site for any web host (Mac, Windows, iOS and Android browsers), folder and .zip
// One web build (`npm run build`, with the configured default brand) feeds every target; the apps carry it
// and serve it themselves on 127.0.0.1, so they need no network or browser at run time.
//
// Usage: node scripts/package.mjs [mac] [windows] [web] [--config <file>] [--skip-web-build] [--open] [--install]
//   No target named: every target the configuration enables. A named target is built even if disabled.
//   --config <file>    another configuration (e.g. a differently branded build); default app.config.json
//   --skip-web-build   package the existing apps/web/dist (it must carry the configured brand)
//   --open             launch the Mac app once built          --install   copy it to ~/Applications
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const TARGETS = ["mac", "windows", "web"];
const isWindowsHost = process.platform === "win32";

function fail(message) {
  console.error(`\npackage: ${message}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------------------------- arguments

const opts = { config: "app.config.json", skipWebBuild: false, open: false, install: false, targets: [] };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (TARGETS.includes(a)) opts.targets.push(a);
  else if (a === "all") opts.targets.push(...TARGETS);
  else if (a === "--config") opts.config = argv[++i] ?? fail("--config needs a file");
  else if (a.startsWith("--config=")) opts.config = a.slice("--config=".length);
  else if (a === "--skip-web-build") opts.skipWebBuild = true;
  else if (a === "--open") opts.open = true;
  else if (a === "--install") opts.install = true;
  else if (a === "--help" || a === "-h") {
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n"));
    process.exit(0);
  } else fail(`unknown argument "${a}" (targets: ${TARGETS.join(", ")}; options: --config, --skip-web-build, --open, --install)`);
}

// ---------------------------------------------------------------------------------------------- configuration

const configPath = resolve(root, opts.config);
if (!existsSync(configPath)) fail(`no configuration at ${configPath}`);
let config;
try {
  config = JSON.parse(readFileSync(configPath, "utf8"));
} catch (e) {
  fail(`${opts.config} is not valid JSON: ${e.message}`);
}
const schema = JSON.parse(readFileSync(join(root, "scripts/app.config.schema.json"), "utf8"));
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
if (!validate(config)) {
  fail(`${opts.config} does not match scripts/app.config.schema.json:\n${validate.errors.map((e) => `  ${e.instancePath || "(top level)"} ${e.message}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(", ")})` : ""}`).join("\n")}`);
}
if (config.window.minWidth > config.window.width || config.window.minHeight > config.window.height) fail("window.minWidth/minHeight must not exceed width/height");
for (const f of [config.icon.svg, config.icon.png]) if (!existsSync(join(root, f))) fail(`icon file ${f} does not exist`);

const version = config.version ?? JSON.parse(readFileSync(join(root, "apps/web/package.json"), "utf8")).version;
const exeName = config.name.replace(/[^A-Za-z0-9.-]/g, "") || "App";
const fileBase = `${config.name.replace(/\s+/g, "-")}-${version}`;
const outDir = resolve(root, config.outDir);
const dist = join(root, "apps/web/dist");
const targets = [...new Set(opts.targets.length ? opts.targets : TARGETS.filter((t) => config.targets[t]?.enabled))];
if (!targets.length) fail("no target to build: name one (mac, windows, web) or enable one in the configuration");
for (const t of targets) if (!config.targets[t]) fail(`the configuration has no targets.${t} section`);

// ---------------------------------------------------------------------------------------------- helpers

function run(cmd, args, { cwd = root, env } = {}) {
  const r = spawnSync(cmd, args, { cwd, env: env ? { ...process.env, ...env } : process.env, stdio: "inherit", shell: isWindowsHost && cmd === "npm" });
  if (r.error) fail(`${cmd} could not run: ${r.error.message}`);
  if (r.status !== 0) fail(`${cmd} ${args.join(" ")} exited with ${r.status}`);
}

const has = (cmd, args = ["--version"]) => spawnSync(cmd, args, { stdio: "ignore" }).status === 0;

/** Go on PATH, or a project-local toolchain in .tools/go (kept out of the user's own Go setup). */
function findGo() {
  const local = join(root, ".tools/go/bin", isWindowsHost ? "go.exe" : "go");
  if (existsSync(local)) {
    return { bin: local, env: { GOTOOLCHAIN: "local", GOTELEMETRY: "off", GOPATH: join(root, ".tools/gopath"), GOCACHE: join(root, ".tools/gocache") } };
  }
  return has("go", ["version"]) ? { bin: "go", env: {} } : null;
}

const copySite = (to, { maps }) => cpSync(dist, to, { recursive: true, filter: (src) => maps || !src.endsWith(".map") });

/** Only the routing parts of vercel.json: build settings (install and build commands) do not apply to a package. */
function routingRules() {
  const v = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
  return JSON.stringify({ trailingSlash: v.trailingSlash, redirects: v.redirects ?? [], rewrites: v.rewrites ?? [], headers: v.headers ?? [] }, null, 2) + "\n";
}

function zipFolder(folder, zipPath, { keepParent = false } = {}) {
  rmSync(zipPath, { force: true });
  if (process.platform === "darwin") return run("ditto", ["-c", "-k", "--sequesterRsrc", ...(keepParent ? ["--keepParent"] : []), folder, zipPath]);
  if (isWindowsHost) {
    const src = keepParent ? folder : join(folder, "*");
    return run("powershell", ["-NoProfile", "-Command", `Compress-Archive -Path '${src}' -DestinationPath '${zipPath}'`]);
  }
  if (!has("zip", ["-v"])) fail("the zip command is needed for .zip packages");
  if (keepParent) return run("zip", ["-qry", zipPath, relative(resolve(folder, ".."), folder)], { cwd: resolve(folder, "..") });
  run("zip", ["-qry", zipPath, "."], { cwd: folder });
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function plistValue(v, indent) {
  if (typeof v === "boolean") return `${indent}<${v}/>`;
  if (Number.isInteger(v)) return `${indent}<integer>${v}</integer>`;
  if (typeof v === "string") return `${indent}<string>${xml(v)}</string>`;
  const entries = Object.entries(v).map(([k, x]) => `${indent}\t<key>${xml(k)}</key>\n${plistValue(x, `${indent}\t`)}`);
  return `${indent}<dict>\n${entries.join("\n")}\n${indent}</dict>`;
}
const plist = (obj) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plistValue(obj, "")}\n</plist>\n`;

const artifacts = [];
const produced = (path, note) => artifacts.push({ path, note });

// ---------------------------------------------------------------------------------------------- preflight

if (targets.includes("mac")) {
  if (process.platform !== "darwin") fail("the mac target builds only on macOS");
  if (!has("swiftc", ["--version"])) fail("the mac target needs the Xcode command line tools: xcode-select --install");
}
const go = targets.includes("windows") ? findGo() : null;
if (targets.includes("windows") && !go) {
  fail("the windows target needs Go 1.24 or later: `brew install go` (macOS), `winget install GoLang.Go` (Windows),\n" +
    "or unpack it from https://go.dev/dl/ into .tools/go (used only by this project)");
}

console.log(`Packaging ${config.name} ${version} (${targets.join(", ")}) from ${relative(root, configPath)} → ${relative(root, outDir) || "."}/`);

// ---------------------------------------------------------------------------------------------- web build

if (!opts.skipWebBuild) {
  console.log(`\n==> Web build (default brand: ${config.brand})`);
  run("npm", ["run", "build"], { env: { VITE_CUBETWIN_BRAND: config.brand } });
}
if (!existsSync(join(dist, "index.html"))) fail("there is no web build in apps/web/dist: run without --skip-web-build");
const brandClass = config.brand === "cubetwin" ? `class="ct-nav-brand"` : `class="ct-nav-brand ${config.brand}"`;
if (!readFileSync(join(dist, "index.html"), "utf8").includes(brandClass)) {
  fail(`the web build in apps/web/dist does not carry the configured brand "${config.brand}": run without --skip-web-build`);
}
mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------------------------------------- mac

function packageMac() {
  const t = config.targets.mac;
  console.log(`\n==> Mac app (${t.architectures.join(" + ")}, macOS ${t.minimumSystemVersion}+)`);
  const stage = join(outDir, "mac");
  const app = join(stage, `${config.name}.app`);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(app, "Contents/MacOS"), { recursive: true });
  mkdirSync(join(app, "Contents/Resources"), { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "cubetwin-mac-"));
  try {
    const sources = readdirSync(join(root, "apps/mac/Sources")).filter((f) => f.endsWith(".swift")).map((f) => join(root, "apps/mac/Sources", f));
    const binaries = t.architectures.map((arch) => {
      const out = join(work, `bin-${arch}`);
      run("swiftc", ["-O", "-swift-version", "5", "-parse-as-library", "-target", `${arch}-apple-macos${t.minimumSystemVersion}`, "-module-name", "CubeTwin", "-o", out, ...sources]);
      return out;
    });
    const executable = join(app, "Contents/MacOS", exeName);
    if (binaries.length === 1) copyFileSync(binaries[0], executable);
    else run("lipo", ["-create", "-output", executable, ...binaries]);

    const infoPlist = join(app, "Contents/Info.plist");
    writeFileSync(infoPlist, plist({
      CFBundleDevelopmentRegion: "en",
      CFBundleDisplayName: config.name,
      CFBundleExecutable: exeName,
      CFBundleIconFile: "AppIcon",
      CFBundleIdentifier: `${config.id}.mac`,
      CFBundleInfoDictionaryVersion: "6.0",
      CFBundleName: config.name,
      CFBundlePackageType: "APPL",
      CFBundleShortVersionString: version,
      // A new build number on every build makes the app empty its browser cache once (AppDelegate).
      CFBundleVersion: new Date().toISOString().replace(/\D/g, "").slice(0, 14),
      ...(t.category ? { LSApplicationCategoryType: t.category } : {}),
      LSMinimumSystemVersion: t.minimumSystemVersion,
      NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
      NSHighResolutionCapable: true,
      NSHumanReadableCopyright: config.copyright,
      NSPrincipalClass: "NSApplication",
      NSSupportsAutomaticGraphicsSwitching: true,
      // Read by apps/mac/Sources/AppConfig.swift.
      CTServerPort: config.port,
      CTStartPath: config.startPath,
      CTWindowWidth: config.window.width,
      CTWindowHeight: config.window.height,
      CTWindowMinWidth: config.window.minWidth,
      CTWindowMinHeight: config.window.minHeight,
      CTBackgroundColor: config.window.background,
      CTDevTools: config.devTools ?? false,
    }));
    run("plutil", ["-lint", "-s", infoPlist]);

    const makeIcon = join(work, "make-icon");
    run("swiftc", ["-O", "-swift-version", "5", "-o", makeIcon, join(root, "apps/mac/make-icon.swift")]);
    const icon1024 = join(work, "icon-1024.png");
    run(makeIcon, [join(root, config.icon.svg), icon1024, "--size", "1024", "--inset", "100", "--shadow"]);
    const iconset = join(work, "AppIcon.iconset");
    mkdirSync(iconset);
    for (const size of [16, 32, 128, 256, 512]) {
      for (const [scale, suffix] of [[1, ""], [2, "@2x"]]) {
        const px = String(size * scale);
        const r = spawnSync("sips", ["-z", px, px, icon1024, "--out", join(iconset, `icon_${size}x${size}${suffix}.png`)], { stdio: "ignore" });
        if (r.status !== 0) fail("sips could not resize the icon");
      }
    }
    run("iconutil", ["-c", "icns", "-o", join(app, "Contents/Resources/AppIcon.icns"), iconset]);

    copySite(join(app, "Contents/Resources/site"), { maps: false });
    writeFileSync(join(app, "Contents/Resources/vercel.json"), routingRules());

    // Ad hoc signature: runs on this Mac; on another Mac it opens with right-click → Open (or sign it with a Developer ID).
    run("codesign", ["--force", "--sign", "-", "--timestamp=none", app]);
    run("codesign", ["--verify", "--strict", app]);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  if (t.formats.includes("zip")) {
    const zip = join(outDir, `${fileBase}-mac.zip`);
    zipFolder(app, zip, { keepParent: true });
    produced(zip, "Mac app, zipped");
  }
  if (t.formats.includes("dmg")) {
    const dmg = join(outDir, `${fileBase}-mac.dmg`);
    const dmgStage = mkdtempSync(join(tmpdir(), "cubetwin-dmg-"));
    try {
      run("ditto", [app, join(dmgStage, `${config.name}.app`)]);
      symlinkSync("/Applications", join(dmgStage, "Applications")); // drag the app onto it to install
      rmSync(dmg, { force: true });
      run("hdiutil", ["create", "-quiet", "-volname", config.name, "-srcfolder", dmgStage, "-fs", "HFS+", "-format", "UDZO", "-ov", dmg]);
    } finally {
      rmSync(dmgStage, { recursive: true, force: true });
    }
    produced(dmg, "Mac disk image (drag to Applications)");
  }
  if (t.formats.includes("app")) produced(app, "Mac app");

  let launch = app;
  if (opts.install) {
    const installed = join(homedir(), "Applications", `${config.name}.app`);
    mkdirSync(join(homedir(), "Applications"), { recursive: true });
    rmSync(installed, { recursive: true, force: true });
    run("ditto", [app, installed]);
    produced(installed, "installed");
    launch = installed;
  }
  if (!t.formats.includes("app")) rmSync(stage, { recursive: true, force: true });
  if (opts.open) {
    // Stop a running copy first, so the new build is the one that opens.
    if (spawnSync("pkill", ["-x", exeName]).status === 0) {
      for (let i = 0; i < 50 && spawnSync("pgrep", ["-x", exeName]).status === 0; i++) spawnSync("sleep", ["0.1"]);
    }
    if (existsSync(launch)) run("open", [launch]);
  }
}

// ---------------------------------------------------------------------------------------------- windows

function packageWindows() {
  const t = config.targets.windows;
  console.log(`\n==> Windows app (${t.architectures.join(" + ")}, Windows 10/11 with WebView2)`);
  const dir = join(root, "apps/windows");
  const env = { ...go.env, CGO_ENABLED: "0" };

  // 1. What the .exe carries (go:embed all:bundle).
  const bundle = join(dir, "bundle");
  for (const f of readdirSync(bundle)) if (f !== ".gitkeep") rmSync(join(bundle, f), { recursive: true, force: true });
  copySite(join(bundle, "site"), { maps: false });
  writeFileSync(join(bundle, "vercel.json"), routingRules());
  const { name, id, port, startPath, window } = config;
  writeFileSync(join(bundle, "app.json"), JSON.stringify({ name, id, port, startPath, devTools: config.devTools ?? false, window }, null, 2) + "\n");

  // 2. Icon, version information and manifest (DPI awareness) as Windows resources (.syso files the linker picks up).
  const winres = join(dir, "winres");
  rmSync(winres, { recursive: true, force: true });
  mkdirSync(winres);
  copyFileSync(join(root, config.icon.png), join(winres, "icon.png"));
  const v4 = `${version}.0`;
  const oneLine = (s) => (s ?? "").replace(/\s*\n\s*/g, " ");
  writeFileSync(join(winres, "winres.json"), JSON.stringify({
    RT_GROUP_ICON: { "#1": { "0000": "icon.png" } },
    RT_MANIFEST: { "#1": { "0409": {
      identity: { name: config.id, version: v4 },
      description: oneLine(config.description),
      "minimum-os": "win10",
      "execution-level": "as invoker",
      "dpi-awareness": "per monitor v2",
      "use-common-controls-v6": true,
      "long-path-aware": true,
    } } },
    RT_VERSION: { "#1": { "0000": {
      fixed: { file_version: v4, product_version: v4 },
      info: { "0409": {
        CompanyName: oneLine(config.publisher),
        FileDescription: config.name,
        FileVersion: version,
        InternalName: exeName,
        LegalCopyright: oneLine(config.copyright),
        OriginalFilename: `${exeName}.exe`,
        ProductName: config.name,
        ProductVersion: version,
      } },
    } } },
  }, null, 2) + "\n");
  const goArch = (a) => (a === "x64" ? "amd64" : "arm64");
  for (const f of readdirSync(dir)) if (f.endsWith(".syso")) rmSync(join(dir, f));
  run(go.bin, ["tool", "go-winres", "make", "--in", "winres/winres.json", "--out", "rsrc", "--arch", t.architectures.map(goArch).join(",")], { cwd: dir, env });

  // 3. One portable executable per architecture; -H windowsgui: no console window.
  for (const arch of t.architectures) {
    const exe = join(outDir, `${fileBase}-windows-${arch}.exe`);
    run(go.bin, ["build", "-trimpath", "-ldflags", "-s -w -H windowsgui", "-o", exe, "."], { cwd: dir, env: { ...env, GOOS: "windows", GOARCH: goArch(arch) } });
    if (t.formats.includes("zip")) {
      const zipStage = mkdtempSync(join(tmpdir(), "cubetwin-win-"));
      try {
        copyFileSync(exe, join(zipStage, `${exeName}.exe`));
        const zip = join(outDir, `${fileBase}-windows-${arch}.zip`);
        zipFolder(zipStage, zip);
        produced(zip, `Windows app (${arch}), zipped`);
      } finally {
        rmSync(zipStage, { recursive: true, force: true });
      }
    }
    if (t.formats.includes("exe")) produced(exe, `Windows app (${arch}), portable`);
    else rmSync(exe, { force: true });
  }
}

// ---------------------------------------------------------------------------------------------- web

function packageWeb() {
  const t = config.targets.web;
  console.log("\n==> Web package (any static host; routing rules in vercel.json)");
  const folder = join(outDir, "web");
  rmSync(folder, { recursive: true, force: true });
  copySite(folder, { maps: true });
  writeFileSync(join(folder, "vercel.json"), routingRules()); // `vercel deploy release/web` applies it as is
  if (t.formats.includes("zip")) {
    const zip = join(outDir, `${fileBase}-web.zip`);
    zipFolder(folder, zip);
    produced(zip, "web site, zipped");
  }
  if (t.formats.includes("folder")) produced(folder, "web site folder");
  else rmSync(folder, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------------------------- run

for (const t of targets) ({ mac: packageMac, windows: packageWindows, web: packageWeb })[t]();

const files = artifacts.filter((a) => statSync(a.path).isFile() && a.path.startsWith(outDir));
if (files.length) {
  const sums = files.map((a) => `${createHash("sha256").update(readFileSync(a.path)).digest("hex")}  ${relative(outDir, a.path)}`);
  writeFileSync(join(outDir, "SHA256SUMS.txt"), sums.join("\n") + "\n");
}
const sizeOf = (p) => {
  const s = statSync(p);
  if (s.isFile()) return s.size;
  return readdirSync(p, { recursive: true }).reduce((n, f) => { const st = statSync(join(p, f)); return st.isFile() ? n + st.size : n; }, 0);
};
console.log(`\nDone: ${config.name} ${version}`);
for (const a of artifacts) console.log(`  ${relative(root, a.path).padEnd(52)} ${(sizeOf(a.path) / 1048576).toFixed(1).padStart(6)} MB  ${a.note}`);
if (files.length) console.log(`  ${relative(root, join(outDir, "SHA256SUMS.txt"))}`);
