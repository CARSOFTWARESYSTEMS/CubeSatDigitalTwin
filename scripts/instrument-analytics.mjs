// One-time annotation helper and repeatable coverage audit. --write annotates missing native
// controls with stable, source-owned identifiers. Runtime never reads labels or field values.
import ts from 'typescript';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
const roots = ['apps/web/src', 'packages/experience/src'];
const walk = p => readdirSync(p, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(p, e.name)) : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name) ? [join(p, e.name)] : []);
const rows = [];
for (const file of roots.flatMap(walk)) {
  const source = readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = []; const counters = {};
  const visit = n => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName.getText(ast);
      const attr = name => n.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(ast) === name);
      const literal = name => { const a = attr(name); return a?.initializer && ts.isStringLiteral(a.initializer) ? a.initializer.text : ''; };
      const type = literal('type');
      const control = ['button', 'select', 'summary'].includes(tag) || tag === 'input' && ['range', 'number', 'checkbox', 'radio', 'search', 'file'].includes(type);
      const section = tag === 'section';
      if (control || section) {
        counters[tag] = (counters[tag] ?? 0) + 1;
        const key = section ? 'data-analytics-section' : 'data-analytics-id';
        const id = literal(key) || `${basename(file, '.tsx').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}-${tag}-${counters[tag]}`;
        const label = literal('aria-label') || literal('title') || (ts.isJsxOpeningElement(n) && ts.isJsxElement(n.parent) ? n.parent.children.filter(ts.isJsxText).map(x => x.text.trim()).filter(Boolean).join(' ') : '');
        const handler = attr('onClick')?.getText(ast) ?? '';
        let event = section ? 'section_view' : tag === 'input' && type === 'search' ? 'search' : tag === 'input' && type === 'file' ? 'feature_use' : ['input', 'select'].includes(tag) ? 'parameter_change' : literal('role') === 'tab' ? 'tab_select' : tag === 'summary' ? 'feature_open' : 'feature_use';
        if (/set(View|StageView|Ws|ViewPreset|Camera)/.test(handler)) event = 'view_mode_change';
        if (/setTab\(/.test(handler)) event = 'tab_select';
        if (/progress\.complete/.test(handler)) event = 'study_complete';
        if (/setScenario\(/.test(attr('onChange')?.getText(ast) ?? '')) event = 'fault_scenario_select';
        event = literal('data-analytics-event') || event;
        rows.push({ id, event, file, line: ast.getLineAndCharacterOfPosition(n.getStart(ast)).line + 1, tag, label, annotated: !!attr(key) || process.argv.includes('--write') });
        if (!attr(key) && process.argv.includes('--write')) edits.push({ at: n.tagName.end, text: ` ${key}="${id}"${section ? '' : ` data-analytics-event="${event}"`}` });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(ast);
  if (edits.length) { let result = source; for (const e of edits.reverse()) result = result.slice(0, e.at) + e.text + result.slice(e.at); writeFileSync(file, result); }
}
mkdirSync('documentation/analytics', { recursive: true });
writeFileSync('documentation/analytics/control-coverage.json', JSON.stringify(rows, null, 2) + '\n');
console.log(`${rows.length} source control/section definitions; ${rows.filter(r => r.annotated).length} annotated across ${new Set(rows.map(r => r.file)).size} files`);
