// Assemble "CubeTwin — Battery Digital Twin" (standalone/battery) as a versioned, reproducible source package and a
// deterministic ZIP: release/battery/CubeTwin-Battery-Digital-Twin-v<version>.zip and battery-twin-release.json.
//
//   node scripts/build-battery-release.mjs           build the package and the ZIP, copy both to assets/downloads
//   node scripts/build-battery-release.mjs --verify  then unpack the ZIP in an empty temporary folder and run
//                                                    npm ci, typecheck, test, build and a preview request there
//   node scripts/build-battery-release.mjs --update-notices   rewrite the npm table of the package's
//                                                    THIRD_PARTY_NOTICES.md from its package-lock.json, then build
//
// What goes in: the import closure of the package's entry (standalone/battery/src/main.tsx), of its tests
// (package-files.json) and of every source file the guide names, at the same repository paths, unchanged; the battery
// documentation and the optional PyBaMM service; the package's own files (standalone/battery/*: its licence, notices,
// README, citation and sources) at the top; the repository's own licence, unchanged, under licenses/. Generated for the package: tsconfig.json and the two package barrels
// (packages/core/src/index.ts, packages/three/src/index.ts), which re-export only the names the package uses, so no
// other subsystem's files are needed. Nothing else: no node_modules, virtual environments, build output, secrets,
// Firebase or sign-in code, analytics configuration, other subsystems' pages, or images other than the favicon.
// Same inputs give the same bytes: sorted entries, fixed timestamps (the base commit's date), fixed permissions.
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const ts = createRequire(join(root, "package.json"))("typescript");
const SA = "standalone/battery";
const abs = (rel) => join(root, ...rel.split("/"));
const read = (rel) => readFileSync(abs(rel));
const isFile = (rel) => existsSync(abs(rel)) && statSync(abs(rel)).isFile();
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const VERIFY = process.argv.includes("--verify");
const UPDATE_NOTICES = process.argv.includes("--update-notices");

const pkg = JSON.parse(read(`${SA}/package.json`));
const plan = JSON.parse(read(`${SA}/package-files.json`));
const NAME = `CubeTwin-Battery-Digital-Twin-v${pkg.version}`;
const OUT = join(root, "release", "battery");
const ZIP = `${NAME}.zip`;
const DOCS = "battery-twin"; // /downloads/battery-twin/: the licence documents the download dialog shows
// The requirement in words for the Download dialog; it must say what package.json's "engines" says.
const REQUIRES = "Node.js 22 LTS (22.12 or later) with npm";
if (pkg.engines?.node !== "^22.12.0 || >=24.0.0") throw new Error(`${SA}/package.json engines changed: update REQUIRES in this script`);
const toPkg = (rel) => (rel.startsWith(`${SA}/`) ? rel.slice(SA.length + 1) : rel);
// The licence and its status (draft until the owner approves it; see the package's LICENSE-NOTICE.md).
const LICENCE = pkg.cubetwin?.licence;
if (!LICENCE?.name || !LICENCE.version || !LICENCE.status) throw new Error(`${SA}/package.json: cubetwin.licence is missing`);
if (pkg.license !== `SEE LICENSE IN ${LICENCE.file}`) throw new Error(`${SA}/package.json "license" must be "SEE LICENSE IN ${LICENCE.file}"`);
if (!read(`${SA}/${LICENCE.file}`).toString().startsWith(`${LICENCE.name}\nVersion ${LICENCE.version}\n`)) throw new Error(`${SA}/${LICENCE.file} does not start with the licence name and version in package.json`);
const lock = JSON.parse(read(`${SA}/package-lock.json`));
if (lock.version !== pkg.version || lock.packages[""].version !== pkg.version || lock.packages[""].license !== pkg.license) throw new Error(`${SA}/package-lock.json: root version or licence differs from package.json`);

// The npm table of THIRD_PARTY_NOTICES.md is the lockfile's packages with their declared licences.
const LICENCE_FROM_FILE = { "webgl-constants": "MIT (LICENSE file; none declared in package.json)" };
const npmTable = () => {
  const rows = Object.entries(lock.packages).filter(([k]) => k).map(([k, v]) => {
    const name = k.slice(k.lastIndexOf("node_modules/") + 13);
    const licence = v.license ?? LICENCE_FROM_FILE[name];
    if (!licence) throw new Error(`no licence known for ${name}@${v.version}: read its LICENSE and add it to LICENCE_FROM_FILE`);
    return `| ${name} | ${v.version} | ${licence} | ${v.dev ? "development" : "runtime"}${v.optional ? ", optional" : ""} |`;
  }).sort();
  return ["| Package | Version | Licence | Used for |", "| --- | --- | --- | --- |", ...[...new Set(rows)]].join("\n");
};
{
  const path = `${SA}/THIRD_PARTY_NOTICES.md`, text = read(path).toString();
  const m = /(<!-- npm-packages:begin -->\n)([\s\S]*?)(<!-- npm-packages:end -->)/.exec(text);
  if (!m) throw new Error(`${path}: npm-packages markers missing`);
  const want = `${npmTable()}\n`;
  if (m[2] !== want) {
    if (!UPDATE_NOTICES) throw new Error(`${path}: the npm table differs from package-lock.json; run node scripts/build-battery-release.mjs --update-notices`);
    writeFileSync(abs(path), text.replace(m[0], `${m[1]}${want}${m[3]}`));
  }
}

/** Package path → { rel (repository file) | data (generated) }. */
const files = new Map();
const add = (rel) => { if (!isFile(rel)) throw new Error(`missing file: ${rel}`); files.set(toPkg(rel), { rel }); };
const put = (path, data) => files.set(path, { data: Buffer.from(data) });
const walk = (rel, skip = () => false) => {
  const out = [];
  for (const e of readdirSync(abs(rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = `${rel}/${e.name}`;
    if (skip(p, e)) continue;
    if (e.isDirectory()) out.push(...walk(p, skip)); else if (e.isFile()) out.push(p);
  }
  return out;
};
const JUNK = /(^|\/)(node_modules|dist|\.venv[^/]*|__pycache__|\.pytest_cache|\.DS_Store|\.vite)(\/|$)/;

// ------------------------------------------------------------------ 1. import closure
const BARREL = { "@cubetwin/core": "packages/core/src/index.ts", "@cubetwin/three": "packages/three/src/index.ts" };
const BARRELS = new Set(Object.values(BARREL));
const EXTS = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"];
const builtin = (s) => s.startsWith("node:");
const pkgName = (s) => (s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0]);

function resolveSpec(from, specifier) {
  const spec = specifier.replace(/\?(raw|url)$/, ""); // Vite imports a file's text or address: the file itself goes in
  if (BARREL[spec]) return BARREL[spec];
  let base;
  if (spec.startsWith("@repo/")) base = spec.slice("@repo/".length);
  else if (spec.startsWith("@cubetwin/spec/")) base = `spec/${spec.slice("@cubetwin/spec/".length)}`;
  else if (spec.startsWith(".")) base = posix.normalize(posix.join(posix.dirname(from), spec));
  else return null;
  for (const e of EXTS) if (isFile(base + e)) return base + e;
  throw new Error(`${from}: cannot resolve "${spec}"`);
}

const closure = new Set(), external = new Set(), barrelNames = { [BARREL["@cubetwin/core"]]: new Set(), [BARREL["@cubetwin/three"]]: new Set() };
function trace(entries, virtual = {}) {
  const stack = [...entries];
  while (stack.length) {
    const f = stack.pop();
    if (closure.has(f) && !virtual[f]) continue;
    if (!virtual[f]) closure.add(f);
    const text = virtual[f] ?? read(f).toString("utf8");
    const visitSpec = (spec, names) => {
      if (builtin(spec)) return;
      const r = resolveSpec(f, spec);
      if (r === null) { external.add(pkgName(spec)); return; }
      if (BARRELS.has(r) && !virtual[f]) { names.forEach((n) => barrelNames[r].add(n)); return; }
      stack.push(r);
    };
    if (/\.css$/.test(f)) {
      for (const m of text.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)) visitSpec(m[1], []);
      for (const m of text.matchAll(/url\(\s*["']?(?!data:|https?:|#)([^"')]+)["']?\s*\)/g)) if (m[1].startsWith(".")) stack.push(resolveSpec(f, m[1]));
      continue;
    }
    if (!/\.(tsx?|mjs|js)$/.test(f)) continue;
    if (/import\.meta\.glob/.test(text)) throw new Error(`${f}: import.meta.glob is not traced`);
    const src = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (n) => {
      if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
        let names = [];
        const c = ts.isImportDeclaration(n) ? n.importClause : null;
        if (c?.namedBindings && ts.isNamedImports(c.namedBindings)) names = c.namedBindings.elements.map((e) => (e.propertyName ?? e.name).text);
        if (c?.namedBindings && ts.isNamespaceImport(c.namedBindings)) names = ["*"];
        if (ts.isExportDeclaration(n)) names = n.exportClause && ts.isNamedExports(n.exportClause) ? n.exportClause.elements.map((e) => (e.propertyName ?? e.name).text) : ["*"];
        visitSpec(n.moduleSpecifier.text, names);
      } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
        visitSpec(n.arguments[0].text, ["*"]);
      } else if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "URL" && n.arguments?.[0] && ts.isStringLiteral(n.arguments[0])
        && n.arguments[1]?.getText(src) === "import.meta.url") {
        const target = posix.normalize(posix.join(posix.dirname(f), n.arguments[0].text));
        if (isFile(target)) stack.push(target);
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
}

// The barrels: only the names the package imports, each re-exported from the module that declares it.
const compilerOptions = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX,
  allowImportingTsExtensions: true, resolveJsonModule: true, noEmit: true, skipLibCheck: true, types: [] };
const programs = {};
function filteredBarrel(barrel) {
  const names = [...barrelNames[barrel]];
  if (names.includes("*")) throw new Error(`${barrel}: a namespace or star import of the barrel cannot be filtered`);
  const program = (programs[barrel] ??= ts.createProgram([abs(barrel)], compilerOptions));
  const checker = program.getTypeChecker();
  const mod = checker.getSymbolAtLocation(program.getSourceFile(abs(barrel)));
  const exported = new Map(checker.getExportsOfModule(mod).map((s) => [s.getName(), s]));
  const by = new Map();
  for (const name of names.sort()) {
    let s = exported.get(name);
    if (!s) throw new Error(`${barrel} does not export ${name}`);
    if (s.flags & ts.SymbolFlags.Alias) s = checker.getAliasedSymbol(s);
    const decl = s.declarations?.[0];
    if (!decl) throw new Error(`${barrel}: no declaration for ${name}`);
    const file = posix.relative(posix.dirname(barrel), decl.getSourceFile().fileName.slice(root.length).split(sep).join("/").replace(/^\//, ""));
    const spec = `./${file.replace(/\.tsx?$/, "")}`;
    const value = !!(s.flags & ts.SymbolFlags.Value);
    const e = by.get(spec) ?? { values: [], types: [] };
    (value ? e.values : e.types).push(s.getName() === name ? name : `${s.getName()} as ${name}`);
    by.set(spec, e);
  }
  const lines = [...by.keys()].sort().flatMap((spec) => {
    const e = by.get(spec);
    return [e.values.length ? `export { ${e.values.join(", ")} } from "${spec}";` : null, e.types.length ? `export type { ${e.types.join(", ")} } from "${spec}";` : null].filter(Boolean);
  });
  return `// Generated by scripts/build-battery-release.mjs for the standalone Battery Digital Twin. The CubeTwin repository's
// ${barrel} re-exports every subsystem; this one re-exports only the ${names.length} names the package's files import,
// each from the module that declares it, so the other subsystems' files are not needed. The modules are unchanged.
${lines.join("\n")}
`;
}

// The package's entry, datasets and tests, and every file the guide names as a source or in a code reference.
const { LESSONS } = await import(pathToFileURL(abs("packages/experience/src/battery-guide/curriculum.ts")).href);
const lessonFiles = readdirSync(abs("packages/experience/src/battery-guide/lessons")).filter((f) => f.endsWith(".tsx"));
const named = new Set([...LESSONS.flatMap((l) => l.sources), ...lessonFiles.flatMap((f) => [...read(`packages/experience/src/battery-guide/lessons/${f}`).toString().matchAll(/<SrcRef path="([^"]+)"/g)].map((m) => m[1]))]);
const entries = [`${SA}/src/main.tsx`, `${SA}/src/datasets.ts`, ...plan.tests];
for (const n of named) {
  if (!isFile(n)) throw new Error(`the guide names ${n}, which does not exist`);
  if (/\.(tsx?)$/.test(n)) entries.push(n); else add(n);
}
let virtual = {};
for (let pass = 0; ; pass++) {
  const before = JSON.stringify(Object.values(barrelNames).map((s) => [...s].sort()));
  trace(pass === 0 ? entries : Object.keys(virtual), virtual);
  if (JSON.stringify(Object.values(barrelNames).map((s) => [...s].sort())) === before && pass > 0) break;
  virtual = Object.fromEntries([...BARRELS].map((b) => [b, filteredBarrel(b)]));
  if (pass > 8) throw new Error("barrel closure does not settle");
}
for (const f of closure) add(f);
for (const [b, text] of Object.entries(virtual)) put(b, text);

const declared = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
const undeclared = [...external].filter((x) => !declared.has(x));
if (undeclared.length) throw new Error(`imports not in ${SA}/package.json: ${undeclared.join(", ")}`);

// ------------------------------------------------------------------ 2. documentation, service, package files
for (const d of plan.docs) add(d);
for (const f of plan.data ?? []) add(f);
for (const f of plan.root) add(f);
for (const [from, to] of Object.entries(plan.preserve ?? {})) put(to, read(from)); // unchanged bytes, new path
for (const f of walk(plan.python, (p) => JUNK.test(p))) add(f);
const OWN_SKIP = new Set([`${SA}/tsconfig.json`]);
for (const f of walk(SA, (p) => JUNK.test(p) || OWN_SKIP.has(p))) add(f);
add("scripts/build-battery-release.mjs");

const rootTs = JSON.parse(read("tsconfig.json"));
const { baseUrl: _b, paths: _p, types: _t, ...base } = rootTs.compilerOptions;
put("tsconfig.json", JSON.stringify({
  compilerOptions: { ...base, types: ["vite/client", "node"], baseUrl: ".", paths: {
    "@repo/*": ["./*"], "@cubetwin/core": ["packages/core/src/index.ts"], "@cubetwin/core/*": ["packages/core/src/*"],
    "@cubetwin/three": ["packages/three/src/index.ts"], "@cubetwin/spec/*": ["spec/*"] } },
  include: ["src", "packages", "spec/**/*.json", "vite.config.ts", "vitest.config.ts"],
}, null, 2) + "\n");
put(".gitignore", "node_modules/\ndist/\npython/.venv-solvers/\n__pycache__/\n");

// ------------------------------------------------------------------ 3. what must not be in it
const FORBIDDEN_PATH = /(^|\/)(\.env[^/]*|.*firebase.*|.*secret.*|.*credential.*|.*\.pem|.*\.p12|id_rsa.*|node_modules|\.venv[^/]*|__pycache__|\.DS_Store)(\/|$)/i;
// Built from pieces so this file, which is in the package, does not match its own patterns.
const FORBIDDEN_TEXT = [["AI", "za[0-9A-Za-z_-]{35}"], ["-----BEGIN [A-Z ]*PRIV", "ATE KEY-----"], ["fire", "baseConfig|fire", "base/app|initialize", "App\\("], ["\\bsk", "-[A-Za-z0-9]{32,}"], ["xo", "x[bp]-[A-Za-z0-9-]{10,}"]]
  .map((p) => new RegExp(p.join("")));
const OTHER_PAGES = /^(apps\/|packages\/experience\/src\/(flagship|keynote|lesson|lessons)\/|packages\/experience\/src\/learn\/(LessonShell|ContinueLearning|LessonErrorBoundary)|assets\/(earth|landing|brand|og|images)\/)/;
const problems = [];
for (const [path, f] of files) {
  if (FORBIDDEN_PATH.test(path)) problems.push(`forbidden path: ${path}`);
  if (OTHER_PAGES.test(path)) problems.push(`not part of the battery package: ${path}`);
  const text = (f.data ?? read(f.rel)).toString("utf8");
  for (const re of FORBIDDEN_TEXT) if (re.test(text)) problems.push(`${path} matches ${re}`);
}
if (problems.length) throw new Error(`release refused:\n${problems.join("\n")}`);

// ------------------------------------------------------------------ 4. manifest
const status = git("status", "--porcelain");
const commit = git("rev-parse", "HEAD");
const sourceDate = new Date(git("log", "-1", "--format=%cI"));
const bytesOf = (f) => f.data ?? read(f.rel);
const list = [...files.keys()].sort();
const fileEntries = list.map((p) => { const b = bytesOf(files.get(p)); return { path: p, bytes: b.length, sha256: sha(b) }; });
const area = (p) => (p.startsWith("packages/") ? p.split("/").slice(0, 3).join("/") : p.includes("/") ? p.split("/")[0] : "(top)");
const areas = Object.entries(fileEntries.reduce((a, e) => ((a[area(e.path)] = (a[area(e.path)] ?? 0) + 1), a), {})).sort();
put("RELEASE-MANIFEST.json", JSON.stringify({
  schema: "cubetwin.battery-package-manifest/1", name: "CubeTwin — Battery Digital Twin", package: pkg.name, version: pkg.version,
  source: {
    repository: "CubeTwin (CubeSatDigitalTwin)", baseCommit: commit, sourceDate: sourceDate.toISOString(),
    workingTree: status ? "dirty" : "clean", changedPaths: status ? status.split("\n").length : 0,
    note: status ? "Built from the base commit plus uncommitted changes in the working tree; not a tagged release." : "Built from a clean checkout of the base commit.",
  },
  licence: { name: LICENCE.name, version: LICENCE.version, file: LICENCE.file, status: LICENCE.status, copyrightVerified: !!LICENCE.copyrightVerified, publicDistribution: !!LICENCE.publicDistribution },
  engines: pkg.engines, dependencies: pkg.dependencies, devDependencies: pkg.devDependencies,
  generatedFiles: ["tsconfig.json", ".gitignore", ...Object.keys(virtual).sort(), "RELEASE-MANIFEST.json"],
  datasets: "datasets/README.md (provenance of each file; checked by src/examples.test.ts)",
  excluded: "node_modules, build output, virtual environments, secrets, Firebase and sign-in code, analytics configuration, other subsystems' pages and assets, images other than the favicon",
  areas: Object.fromEntries(areas), treeDigestSha256: sha(fileEntries.map((e) => `${e.path}\0${e.sha256}\n`).join("")), files: fileEntries,
  generated: { by: "scripts/build-battery-release.mjs", node: process.versions.node.split(".")[0], note: "No build time is recorded, so the same inputs give the same bytes." },
}, null, 2) + "\n");

// ------------------------------------------------------------------ 5. deterministic ZIP
function zip(items, date) {
  const t = ((date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1)) & 0xffff;
  const d = (((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate()) & 0xffff;
  const parts = [], central = [];
  let offset = 0;
  for (const { name, data } of items) {
    const nm = Buffer.from(name, "utf8"), crc = crc32(data) >>> 0, packed = deflateRawSync(data, { level: 9 });
    const deflate = packed.length < data.length, body = deflate ? packed : data, method = deflate ? 8 : 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(method, 8); lh.writeUInt16LE(t, 10); lh.writeUInt16LE(d, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nm, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE((3 << 8) | 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(method, 10); ch.writeUInt16LE(t, 12); ch.writeUInt16LE(d, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE((0o100644 << 16) >>> 0, 38); ch.writeUInt32LE(offset, 42);
    central.push(ch, nm);
    offset += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(items.length, 8); end.writeUInt16LE(items.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}
function unzip(buf, dest) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a ZIP");
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nl);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const raw = buf.subarray(start, start + size), data = method === 8 ? inflateRawSync(raw) : raw;
    if ((crc32(data) >>> 0) !== crc) throw new Error(`CRC mismatch: ${name}`);
    const target = resolve(dest, name);
    if (!target.startsWith(resolve(dest) + sep)) throw new Error(`unsafe path: ${name}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
    p += 46 + nl + xl + cl;
  }
  return n;
}

const items = [...files.keys()].sort().map((p) => ({ name: `${NAME}/${p}`, data: bytesOf(files.get(p)) }));
const zipBuf = zip(items, sourceDate);
const zipSha = sha(zipBuf);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, ZIP), zipBuf);
unzip(zipBuf, OUT); // the unpacked tree, for inspection (release/ is not committed)

const release = {
  schema: "cubetwin.battery-release/1", name: "CubeTwin — Battery Digital Twin", version: pkg.version, file: ZIP, bytes: zipBuf.length, sha256: zipSha,
  files: items.length, commit, sourceDate: sourceDate.toISOString(), workingTree: status ? "dirty" : "clean", node: pkg.engines.node, requires: REQUIRES,
  platforms: ["macOS", "Windows", "Linux"], treeDigestSha256: JSON.parse(bytesOf(files.get("RELEASE-MANIFEST.json"))).treeDigestSha256,
  licence: { name: LICENCE.name, version: LICENCE.version, status: LICENCE.status, copyrightVerified: !!LICENCE.copyrightVerified, publicDistribution: !!LICENCE.publicDistribution, commercialEnquiries: LICENCE.commercialEnquiries },
  // The documents the download dialog shows before the licence is accepted (copied next to the ZIP).
  documents: { licence: `${DOCS}/licence.txt`, thirdParty: `${DOCS}/third-party-notices.md`, disclaimer: `${DOCS}/disclaimer.md` },
};
// A verification record describes bytes, not a build: keep the last one when this build produced the same ZIP.
try {
  const last = JSON.parse(readFileSync(join(root, "assets/downloads/battery-twin-release.json"), "utf8"));
  if (!VERIFY && last.sha256 === zipSha && last.verified) release.verified = last.verified;
} catch { /* no earlier manifest */ }
const DOC_FILES = { "licence.txt": LICENCE.file, "third-party-notices.md": "THIRD_PARTY_NOTICES.md", "disclaimer.md": "DISCLAIMER.md" };
const publish = () => {
  writeFileSync(join(OUT, "battery-twin-release.json"), JSON.stringify(release, null, 2) + "\n");
  mkdirSync(join(root, "assets/downloads"), { recursive: true });
  // One release next to the download: an earlier version's ZIP and checksum go. release/ is ignored by git; the
  // battery files in assets/downloads are committed, because the live site is built from git and serves them.
  for (const dir of [OUT, join(root, "assets/downloads")]) {
    for (const f of readdirSync(dir)) if (/^CubeTwin-Battery-Digital-Twin-v[\d.]+\.zip(\.sha256)?$/.test(f) && !f.startsWith(ZIP)) rmSync(join(dir, f));
  }
  writeFileSync(join(root, "assets/downloads", ZIP), zipBuf);
  writeFileSync(join(root, "assets/downloads", `${ZIP}.sha256`), `${zipSha}  ${ZIP}\n`);
  writeFileSync(join(root, "assets/downloads/battery-twin-release.json"), JSON.stringify(release, null, 2) + "\n");
  mkdirSync(join(root, "assets/downloads", DOCS), { recursive: true });
  for (const [to, from] of Object.entries(DOC_FILES)) writeFileSync(join(root, "assets/downloads", DOCS, to), bytesOf(files.get(from)));
};
publish();
if (!LICENCE.publicDistribution) console.warn(`Public distribution: BLOCKED (licence ${LICENCE.status}, copyright ${LICENCE.copyrightVerified ? "verified" : "not verified"}; see ${SA}/LICENSE-NOTICE.md). The ZIP is for review only.`);
console.log(JSON.stringify({ zip: `release/battery/${ZIP}`, bytes: zipBuf.length, sha256: zipSha, files: items.length, external: [...external].sort(), barrels: Object.fromEntries(Object.entries(barrelNames).map(([k, v]) => [k, v.size])), areas: Object.fromEntries(areas) }, null, 1));

// ------------------------------------------------------------------ 6. clean-folder verification
if (VERIFY) {
  const dir = mkdtempSync(join(tmpdir(), "cubetwin-battery-verify-"));
  unzip(readFileSync(join(OUT, ZIP)), dir);
  const cwd = join(dir, NAME);
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const steps = [];
  const run = (label, args) => {
    const t0 = Date.now();
    const r = spawnSync(npm, args, { cwd, encoding: "utf8", shell: process.platform === "win32", env: { ...process.env, CI: "1", npm_config_update_notifier: "false" } });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    const tests = /Tests\s+(\d+) passed(?: \| (\d+) skipped)?/.exec(out.replace(/\u001b\[[0-9;]*m/g, ""));
    steps.push({ step: label, command: `npm ${args.join(" ")}`, ok: r.status === 0, seconds: Math.round((Date.now() - t0) / 100) / 10, ...(tests ? { testsPassed: Number(tests[1]), testsSkipped: Number(tests[2] ?? 0) } : {}) });
    if (r.status !== 0) { console.error(out.slice(-4000)); throw new Error(`verification failed at: npm ${args.join(" ")} (in ${cwd})`); }
    return out;
  };
  run("install", ["ci", "--no-audit", "--no-fund"]);
  run("typecheck", ["run", "typecheck"]);
  run("test", ["test"]);
  run("build", ["run", "build"]);
  if (!existsSync(join(cwd, "dist/index.html"))) throw new Error("build produced no dist/index.html");
  // Serve the build and request every page (a static server must fall back to index.html for them).
  const port = 4300 + Math.floor(Math.random() * 500);
  const preview = (await import("node:child_process")).spawn(process.execPath, [join(cwd, "node_modules/vite/bin/vite.js"), "preview", "--port", String(port), "--strictPort"], { cwd, stdio: "ignore" });
  const pages = {};
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/`); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    for (const p of ["/", "/subsystems/battery", "/subsystems/battery/build", "/subsystems/battery/build/battery-cell-anatomy", "/about", "/licence"]) {
      const r = await fetch(`http://localhost:${port}${p}`);
      const html = await r.text();
      pages[p] = r.status === 200 && html.includes('<div id="root">') ? "ok" : `HTTP ${r.status}`;
    }
  } finally { preview.kill(); }
  steps.push({ step: "preview", command: "npm run preview", ok: Object.values(pages).every((v) => v === "ok"), pages });
  if (!steps.at(-1).ok) throw new Error(`preview failed: ${JSON.stringify(pages)}`);
  const npmVersion = spawnSync(npm, ["-v"], { encoding: "utf8", shell: process.platform === "win32" }).stdout.trim();
  release.verified = { platform: `${process.platform} ${process.arch}`, node: process.version, npm: npmVersion, date: new Date().toISOString().slice(0, 10), from: "the ZIP, unpacked into an empty temporary folder", steps };
  publish();
  rmSync(dir, { recursive: true, force: true });
  console.log(JSON.stringify(release.verified, null, 1));
}
