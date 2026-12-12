// Sinh "thư viện action" của project từ CHÍNH code: fncatalog.js (action chuẩn), module.exports của các module (hàm + tham số +
// chú thích ngay trên hàm), selector ổn định đang dùng. Chạy: npm run actions  (ra tools/action-library/out/: library.json, tabs.json, ACTIONS.md)
// Đồng bộ lên Google Sheet "Brave PJ Action": hiện nhờ Claude (nói "đồng bộ thư viện action") -- Claude chạy lệnh này rồi ghi out/tabs.json lên sheet.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const OUT_DIR = path.join(__dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });
const OUT = process.argv[3] || path.join(OUT_DIR, 'library.json');
const SCRIPTS = path.join(ROOT, 'scripts');

// Module được quét (đường dẫn require tính từ scripts/, đúng như script trong project require)
const MODULE_DIRS = ['common', 'xlv', 'telv', 'dislv'];
const TOP_LEVEL = ['writeExcelCell.js', 'readGoogleSheetCell.js', 'loginTask.js', 'datapaths.js', 'mailtm.js'];
const SKIP_EXPORT = new Set(['_gate', '__test']);

const rel = (f) => path.relative(ROOT, f).replace(/\\/g, '/');
const clean = (s, n = 400) => String(s || '').replace(/[-=*]{5,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

function exportedNames(src) {
  const at = src.search(/module\.exports\s*=\s*\{/);
  if (at < 0) return [];
  let body = '', depth = 0;
  for (let i = src.indexOf('{', at); i < src.length; i++) { // chỉ lấy tên ở cấp ngoài cùng (bỏ object lồng như _gate: {...})
    const c = src[i];
    if (c === '{') { depth++; if (depth === 1) continue; }
    if (c === '}') { depth--; if (depth === 0) break; continue; }
    if (depth === 1) body += c;
  }
  return body.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    .split(',').map((s) => s.trim()).filter(Boolean)
    .map((s) => s.split(':')[0].trim()).filter((s) => /^[A-Za-z_$][\w$]*$/.test(s) && !SKIP_EXPORT.has(s));
}

// Tìm định nghĩa + chú thích ngay phía trên
function describe(lines, name) {
  const defRe = [
    new RegExp(`^\\s*(?:async\\s+)?function\\s*\\*?\\s*${name}\\s*\\(`),
    new RegExp(`^\\s*(?:const|let|var)\\s+${name}\\s*=\\s*(?:async\\s*)?(?:function\\b|\\(|[A-Za-z_$][\\w$]*\\s*=>)`),
    new RegExp(`^\\s*(?:const|let|var)\\s+${name}\\s*=`),
  ];
  let idx = -1;
  for (const re of defRe) { idx = lines.findIndex((l) => re.test(l)); if (idx >= 0) break; }
  if (idx < 0) return { line: 0, params: '', doc: '', kind: 'không tìm thấy định nghĩa (re-export?)' };
  // tham số: gom dòng cho tới dấu ')' cân bằng đầu tiên
  let sig = '';
  for (let k = idx; k < Math.min(lines.length, idx + 8); k++) { sig += lines[k] + ' '; if (/\)\s*(=>|\{)/.test(sig)) break; }
  let params = '';
  const open = sig.indexOf('(');
  if (open >= 0) {
    let depth = 0, j = open;
    for (; j < sig.length; j++) { if ('({['.includes(sig[j])) depth++; else if (')}]'.includes(sig[j])) { depth--; if (depth === 0) break; } }
    params = clean(sig.slice(open + 1, j), 300);
  }
  const isAsync = /async/.test(lines[idx]);
  const kind = /function|=>/.test(sig) ? (isAsync ? 'async function' : 'function') : 'hằng / object';
  // chú thích: các dòng // liền phía trên, hoặc khối /** */ / /* */
  const doc = [];
  let k = idx - 1;
  if (k >= 0 && /\*\/\s*$/.test(lines[k])) {
    const block = [];
    for (; k >= 0; k--) { block.unshift(lines[k]); if (/\/\*/.test(lines[k])) break; }
    doc.push(...block.map((l) => l.replace(/^\s*\/?\*+\/?\s?/, '').replace(/\*\/\s*$/, '')));
  } else {
    for (; k >= 0 && /^\s*\/\//.test(lines[k]); k--) doc.unshift(lines[k].replace(/^\s*\/\/\s?/, ''));
  }
  // chú thích cuối dòng định nghĩa
  const tail = (lines[idx].match(/\/\/\s?(.*)$/) || [])[1];
  if (!doc.length && tail) doc.push(tail);
  return { line: idx + 1, params, doc: clean(doc.join(' '), 600), kind: isAsync ? 'async' : kind === 'function' ? 'sync' : kind };
}

function headerOf(src) { // đoạn đầu file: tiêu đề + 2-3 dòng mô tả
  const m = src.match(/^\s*\/\*\*?([\s\S]*?)\*\//) || src.match(/^((?:\s*\/\/.*\n)+)/);
  if (!m) return '';
  const lines = m[1].split('\n').map((l) => l.replace(/^\s*(\*|\/\/)\s?/, '').trim()).filter((l) => l && !/^-{5,}$/.test(l) && !/^={5,}$/.test(l) && !/^scripts?\//.test(l));
  return clean(lines.slice(0, 4).join(' '), 400);
}
function usageOf(src) { // khối "Usage" trong đầu file (nếu có)
  const m = src.match(/Usage[^\n]*\n([\s\S]*?)(?:\n\s*\*\s*-{5,}|\*\/)/);
  if (!m) return '';
  return m[1].split('\n').map((l) => l.replace(/^\s*\*\s?/, '')).join('\n').trim().slice(0, 900);
}

const levelOf = (file) => { const b = path.basename(file); const m = b.match(/^(xl|tel|dis)v(\d)/); return m ? `${m[1]}v${m[2]}` : 'khác'; };
const LEVEL_TEXT = { 1: 'cấp 1 -- thao tác cơ bản', 2: 'cấp 2 -- ghép vài thao tác', 3: 'cấp 3 -- nghiệp vụ trọn gói' };

// ---------------------------------------------------------------- 1) hàm của module
const files = [];
for (const d of MODULE_DIRS) {
  const dir = path.join(SCRIPTS, d);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.js')) files.push(path.join(dir, f));
}
for (const f of TOP_LEVEL) if (fs.existsSync(path.join(SCRIPTS, f))) files.push(path.join(SCRIPTS, f));

const functions = [], modules = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const names = exportedNames(src);
  const reqPath = path.relative(SCRIPTS, file).replace(/\\/g, '/').replace(/\.js$/, '');
  const requirePath = reqPath.includes('/') ? reqPath : `./${reqPath}`;
  const lv = levelOf(file);
  const lvNum = (lv.match(/\d/) || [])[0];
  const usage = usageOf(src);
  // Ví dụ Usage trong code đã lệch so với code thật: gọi tên hàm không còn export / require sai đường dẫn
  const warn = [];
  for (const m of usage.matchAll(/const\s*\{([^}]+)\}\s*=\s*require\(\s*'([^']+)'\s*\)/g)) {
    const used = m[1].split(',').map((s) => s.trim()).filter(Boolean);
    const missing = used.filter((u) => !names.includes(u));
    if (missing.length && m[2].replace(/^\.\//, '').split('/').pop() === path.basename(file, '.js')) warn.push(`Usage gọi ${missing.join(', ')} -- không có trong export`);
    else if (missing.length && used.every((u) => !names.includes(u)) && !/helpers/.test(m[2])) warn.push(`Usage gọi ${missing.join(', ')} -- không có trong export`);
    if (!missing.length && m[2] !== requirePath) warn.push(`Usage require('${m[2]}') -- đúng ra là require('${requirePath}')`);
  }
  if (!names.length) warn.push('file không export gì (trống / chưa xong)');
  if (/BẢN CŨ -- KHÔNG DÙNG|KHÔNG DÙNG FILE NÀY/i.test(headerOf(src))) warn.push('đầu file ghi: bản cũ / không dùng');
  modules.push({ module: requirePath, file: rel(file), level: lvNum ? LEVEL_TEXT[lvNum] : 'tiện ích', exports: names.join(', '), header: headerOf(src), usage, warn: [...new Set(warn)].join(' · ') });
  const lines = src.split('\n');
  const head = headerOf(src);
  for (const n of names) {
    const d = describe(lines, n);
    const doc = d.doc || (names.length <= 2 && head ? `[đầu file] ${head}` : '(chưa có chú thích trong code)');
    const call = d.kind === 'hằng / object' ? n : `${d.kind === 'async' ? 'await ' : ''}${n}(${d.params})`;
    functions.push({ module: requirePath, name: n, call, kind: d.kind, doc, require: `const { ${n} } = require('${requirePath}');`, where: `${rel(file)}:${d.line}`, level: lvNum ? LEVEL_TEXT[lvNum] : 'tiện ích' });
  }
}

// ---------------------------------------------------------------- 2) action chuẩn (fncatalog.js -- editor + recorder dùng chung)
delete require.cache[require.resolve(path.join(ROOT, 'public', 'fncatalog.js'))];
const { CATALOG } = require(path.join(ROOT, 'public', 'fncatalog.js'));
const actions = CATALOG.map((c) => ({
  group: c.group, id: c.id, name: c.name, desc: c.desc, code: c.code,
  require: Object.entries(c.req || {}).map(([m, ns]) => `const { ${ns.join(', ')} } = require('${m}');`).join('\n'),
  keys: c.keys || '', recorder: c.act || '',
}));

// ---------------------------------------------------------------- 3) selector ổn định đang dùng
const selFiles = [...files, path.join(SCRIPTS, 'main.js')].filter((f) => !/needToSet|Copy/.test(f));
const sel = new Map();
const add = (kind, s, file) => { const k = `${kind}\u0000${s}`; const v = sel.get(k) || { kind, selector: s, count: 0, files: new Set() }; v.count++; v.files.add(path.basename(file)); sel.set(k, v); };
for (const file of selFiles) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/data-testid\s*=\s*["']?([\w-]+)/g)) add('data-testid', `[data-testid="${m[1]}"]`, file);
  for (const m of src.matchAll(/getByRole\(\s*'(\w+)'\s*,\s*\{\s*name:\s*(\/[^/\n]+\/[a-z]*|'[^'\n]+')/g)) add('getByRole', `getByRole('${m[1]}', { name: ${m[2]} })`, file);
  for (const m of src.matchAll(/getByTestId\(\s*'([\w-]+)'\s*\)/g)) add('getByTestId', `getByTestId('${m[1]}')`, file);
  for (const m of src.matchAll(/locator\(\s*'((?:input|textarea|button|a|div|span)?\[(?:name|aria-label|role|type|autocomplete|href\^?)=[^\]]+\][^']*)'\s*\)/g)) add('thuộc tính', m[1], file);
}
const selectors = [...sel.values()].sort((a, b) => b.count - a.count || a.selector.localeCompare(b.selector))
  .map((v) => ({ kind: v.kind, selector: v.selector, count: v.count, files: [...v.files].sort().join(', ') }));

// ---------------------------------------------------------------- dấu phiên bản: commit + hash nội dung nguồn
let commit = '';
try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(); const dirty = execSync('git status --porcelain -- scripts public/fncatalog.js', { cwd: ROOT }).toString().trim(); if (dirty) commit += ' (+ thay đổi chưa commit)'; } catch (_) {}
const hash = require('crypto').createHash('sha1');
for (const f of [...files, path.join(ROOT, 'public', 'fncatalog.js')]) hash.update(fs.readFileSync(f));
const out = { generatedAt: new Date().toISOString(), commit, sourceHash: hash.digest('hex').slice(0, 12), actions, functions, modules, selectors };
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(`actions ${actions.length} · functions ${functions.length} · modules ${modules.length} · selectors ${selectors.length} · ${out.sourceHash} · ${commit}`);

// ---- Bảng cho Google Sheet (mỗi tab 1 mảng 2 chiều) + ACTIONS.md để đưa thẳng cho cuộc trò chuyện khác ----
const tabs = {
  'Action chuẩn': [['Nhóm', 'ID', 'Tên', 'Làm gì', 'Code chuẩn (SELECTOR / TEXT là chỗ cần sửa)', 'Require', 'Từ khoá tìm']]
    .concat(actions.map((a) => [a.group, a.id, a.name, a.desc, a.code, a.require, a.keys])),
  'Hàm module': [['Cấp', 'Module (require)', 'Hàm', 'Cách gọi (tham số)', 'Mô tả (lấy từ chú thích trong code)', 'Require', 'Vị trí trong code']]
    .concat(functions.map((f) => [f.level, f.module, f.name, f.call, f.doc, f.require, f.where])),
  'Module': [['Cấp', 'Module (require)', 'File', 'Hàm export', 'Mô tả (đầu file)', 'Ví dụ dùng (Usage trong code)', 'Cảnh báo: code / chú thích đang lệch']]
    .concat(modules.map((m) => [m.level, m.module, m.file, m.exports, m.header, m.usage, m.warn])),
  'Selector': [['Loại', 'Selector', 'Số lần dùng', 'Dùng ở file']]
    .concat(selectors.map((s) => [s.kind, s.selector, s.count, s.files])),
};
fs.writeFileSync(path.join(OUT_DIR, 'tabs.json'), JSON.stringify(tabs, null, 1));

const md = [`# Thư viện action -- profiles-manager-brave`, '',
  `Sinh tự động từ code (${out.generatedAt}, commit ${commit}, mã nguồn ${out.sourceHash}). ĐỪNG sửa tay -- sửa chú thích trong code rồi chạy \`npm run actions\`.`,
  'Quy tắc viết script: xem tab "Hướng dẫn" của Google Sheet "Brave PJ Action".', ''];
md.push('## Action chuẩn', '');
for (const a of actions) md.push(`### ${a.id} -- ${a.name}`, a.desc || '', '', '```js', (a.require ? a.require + '\n' : '') + a.code, '```', '');
md.push('## Hàm module', '');
let lastMod = '';
for (const f of functions) {
  if (f.module !== lastMod) { md.push(`### ${f.module}  (${f.level})`, '', '```js', f.require, '```', ''); lastMod = f.module; }
  md.push(`- \`${f.call}\` -- ${String(f.doc || '').replace(/\s+/g, ' ')}  _(${f.where})_`);
}
md.push('', '## Cảnh báo (code / chú thích đang lệch)', '');
for (const m of modules.filter((x) => x.warn)) md.push(`- **${m.module}**: ${m.warn}`);
md.push('', '## Selector đang dùng', '', '| Loại | Selector | Số lần |', '|---|---|---|');
for (const s of selectors) md.push(`| ${s.kind} | \`${String(s.selector).replace(/\|/g, '\|')}\` | ${s.count} |`);
fs.writeFileSync(path.join(OUT_DIR, 'ACTIONS.md'), md.join('\n') + '\n');
console.log(`-> ${path.relative(ROOT, OUT_DIR)}: library.json, tabs.json, ACTIONS.md`);
