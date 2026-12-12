/**
 * trace.js -- CHẾ ĐỘ TRACE: chạy 1 lần, ra 1 báo cáo "code đã đi qua đâu, chậm ở đâu, lỗi ở đâu".
 * -----------------------------------------------------------------------
 * BẬT : tạo file rỗng data/TRACE (trong thư mục dự án). TẮT: xoá file đó. Không cần khởi động lại server.
 * Tắt thì không làm gì cả -- server chạy y như cũ.
 *
 * Mỗi lần chạy script trên 1 profile (Queue hoặc Run) khi đang bật, ghi vào data/trace-runs/<giờ>_<profile>/:
 *   calls.log   -- cây gọi hàm theo thời gian thực: vào hàm nào (→), ra lúc nào (←) mất bao lâu, lỗi (✗).
 *                  Ghi mọi hàm async được export từ file trong scripts/ (trừ needToSet/), kèm "gọi từ file:dòng".
 *                  Đọc được NGAY trong lúc đang chạy -- code đang đứng ở đâu thì dòng cuối file là chỗ đó.
 *   report.txt  -- báo cáo khi chạy xong: hàm tốn thời gian nhất, lỗi ném ra khỏi hàm, lệnh Playwright lỗi
 *                  (KỂ CẢ lỗi bị `.catch(() => {})` nuốt im lặng), lệnh Playwright chậm -- mỗi mục kèm file:dòng.
 *   playwright.zip -- trace của Playwright (ảnh + DOM từng bước): npx playwright show-trace "<file>"
 *
 * Lưu ý: playwright.zip có cả các phím đã gõ (kể cả mật khẩu khi login). report.txt / calls.log KHÔNG ghi
 * tham số nào -- chỉ tên hàm, file:dòng, thời gian, nội dung lỗi. Thư mục data/ không đưa lên git.
 * -----------------------------------------------------------------------
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { AsyncLocalStorage } = require('async_hooks');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const SCRIPTS_DIR = path.join(ROOT, 'scripts');
const DATA = path.join(ROOT, 'data');
const FLAG = path.join(DATA, 'TRACE');
const OUT = path.join(DATA, 'trace-runs'); // KHÔNG đặt 'trace': Windows không phân biệt hoa/thường -> trùng tên file bật data/TRACE
const KEEP_RUNS = 30;
const SLOW_FN_MS = 1500; // hàm tốn > 1.5s (thời gian của riêng nó, không tính hàm con) -> vào báo cáo
const SLOW_PW_MS = 2000; // lệnh Playwright > 2s -> vào báo cáo (trừ waitForTimeout -- nghỉ cố ý)
const HANG_MS = 8000; // lệnh Playwright chạy quá 8s chưa xong -> ghi "⏳ ĐANG TREO" vào calls.log

const enabled = () => process.env.TRACE === '1' || (() => { try { return fs.statSync(FLAG).isFile(); } catch (_) { return false; } })();
const als = new AsyncLocalStorage();
const rel = (f) => path.relative(SCRIPTS_DIR, f).split(path.sep).join('/');
const clock = () => { const d = new Date(); return d.toLocaleTimeString('en-GB') + '.' + String(d.getMilliseconds()).padStart(3, '0'); };
const fmtMs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);

// file:dòng của chỗ GỌI hàm (frame đầu tiên nằm trong scripts/ hoặc là script đang chạy, bỏ qua chính trace.js)
function callerLoc(scriptName) {
  const lines = (new Error().stack || '').split('\n').slice(2);
  for (const l of lines) {
    const m = l.match(/\(?([^()\s]+):(\d+):\d+\)?\s*$/);
    if (!m || m[1] === __filename) continue;
    if (m[1].startsWith(SCRIPTS_DIR + path.sep)) return `${rel(m[1])}:${m[2]}`;
    if (scriptName && (m[1] === scriptName || m[1].endsWith('/' + scriptName))) return `${scriptName}:${Math.max(1, m[2] - 2)}`; // -2: dòng do AsyncFunction chèn
  }
  return '?';
}

// ---------- 1) Ghi vết hàm: bọc các hàm async export từ file trong scripts/ ----------
const wrappedCache = new WeakMap();
function wrapFn(fn, name, mod) {
  if (typeof fn !== 'function' || fn.constructor.name !== 'AsyncFunction' || fn.__traced) return fn;
  const w = async function (...args) {
    const st = als.getStore();
    if (!st) return fn.apply(this, args);
    const full = `${mod}:${name}`;
    const frame = { childMs: 0 };
    const t0 = Date.now();
    st.write(`${clock()} ${'  '.repeat(st.depth)}→ ${full}   (gọi từ ${callerLoc(st.scriptName)})`);
    try {
      const r = await als.run({ ...st, depth: st.depth + 1, frame }, () => fn.apply(this, args));
      const ms = Date.now() - t0;
      if (st.frame) st.frame.childMs += ms;
      st.calls.push({ full, ms, self: ms - frame.childMs });
      st.write(`${clock()} ${'  '.repeat(st.depth)}✓ PASS ${full}   ${fmtMs(ms)}`);
      return r;
    } catch (e) {
      const ms = Date.now() - t0;
      if (st.frame) st.frame.childMs += ms;
      st.calls.push({ full, ms, self: ms - frame.childMs });
      const msg = String((e && e.message) || e).split('\n')[0].slice(0, 200);
      if (!e || !e.__tracedAt) { st.errors.push({ full, msg, at: errLoc(e, st.scriptName) }); try { e.__tracedAt = full; } catch (_) {} }
      st.write(`${clock()} ${'  '.repeat(st.depth)}✗ ${full}   ${fmtMs(ms)}   LỖI: ${msg}`);
      throw e;
    }
  };
  Object.defineProperty(w, 'name', { value: fn.name });
  w.__traced = true;
  return w;
}
function errLoc(e, scriptName) {
  for (const l of String((e && e.stack) || '').split('\n')) {
    const m = l.match(/\(?([^()\s]+):(\d+):\d+\)?\s*$/);
    if (m && m[1].startsWith(SCRIPTS_DIR + path.sep)) return `${rel(m[1])}:${m[2]}`;
    if (m && scriptName && m[1].endsWith(scriptName)) return `${scriptName}:${Math.max(1, m[2] - 2)}`;
  }
  return '?';
}
function wrapExports(exp, mod) {
  if (!exp || (typeof exp !== 'object' && typeof exp !== 'function')) return exp;
  if (wrappedCache.has(exp)) return wrappedCache.get(exp);
  let out;
  if (typeof exp === 'function') {
    out = wrapFn(exp, exp.name || 'default', mod);
    if (out !== exp) for (const k of Object.keys(exp)) out[k] = typeof exp[k] === 'function' ? wrapFn(exp[k], k, mod) : exp[k];
  } else {
    out = Object.create(Object.getPrototypeOf(exp));
    for (const k of Object.keys(exp)) {
      const d = Object.getOwnPropertyDescriptor(exp, k);
      if (d && 'value' in d) out[k] = wrapFn(d.value, k, mod);
      else Object.defineProperty(out, k, d);
    }
  }
  wrappedCache.set(exp, out);
  return out;
}

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    const exp = origLoad.apply(this, arguments);
    if (!als.getStore()) return exp; // chỉ bọc khi require xảy ra BÊN TRONG 1 lần chạy đang trace
    try {
      const file = Module._resolveFilename(request, parent, isMain);
      if (!file.startsWith(SCRIPTS_DIR + path.sep) || file.includes(`${path.sep}needToSet${path.sep}`)) return exp;
      return wrapExports(exp, rel(file).replace(/\.js$/, ''));
    } catch (_) { return exp; }
  };
}

// ---------- Bắt đầu / kết thúc 1 lần chạy ----------
function startRun(profileName, scriptName) {
  const n = new Date(), p2 = (x) => String(x).padStart(2, '0');
  const stamp = `${n.getFullYear()}-${p2(n.getMonth() + 1)}-${p2(n.getDate())}_${p2(n.getHours())}-${p2(n.getMinutes())}-${p2(n.getSeconds())}`; // giờ máy
  const dir = path.join(OUT, `${stamp}_${String(profileName || 'profile').replace(/[^\w.-]+/g, '_')}`);
  fs.mkdirSync(dir, { recursive: true });
  const logFile = path.join(dir, 'calls.log');
  fs.writeFileSync(logFile, `TRACE ${profileName} -- ${scriptName} -- bắt đầu ${new Date().toLocaleString('en-GB')}\n\n`);
  const st = { depth: 0, frame: null, scriptName, calls: [], errors: [], dir, t0: Date.now(),
    pending: new Map(), seq: { n: 0 }, // lệnh Playwright đang chạy (chưa xong) -- để báo treo
    write: (line) => { try { fs.appendFileSync(logFile, line + '\n'); } catch (_) {} } };
  // Báo TREO: 2s kiểm 1 lần, lệnh Playwright nào chạy quá HANG_MS mà chưa xong -> ghi "⏳ ĐANG TREO" + file:dòng (nhắc lại mỗi 15s)
  st.heartbeat = setInterval(() => {
    const now = Date.now();
    for (const p of st.pending.values()) {
      const age = now - p.t0;
      if (age < HANG_MS || now - (p.warned || 0) < 15000) continue;
      p.warned = now;
      st.write(`${clock()} ${'  '.repeat(p.depth)}⏳ ĐANG TREO ${fmtMs(age)}: ${p.label}   tại ${p.loc}${p.intentional ? '   (nghỉ cố ý)' : ''}`);
    }
  }, 2000);
  st.heartbeat.unref();
  // giữ KEEP_RUNS lần chạy mới nhất
  try {
    const old = fs.readdirSync(OUT).map((f) => ({ f, t: fs.statSync(path.join(OUT, f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(KEEP_RUNS);
    for (const o of old) fs.rmSync(path.join(OUT, o.f), { recursive: true, force: true });
  } catch (_) {}
  return st;
}

// Đọc trace Playwright (.zip): lệnh nào lỗi (kể cả bị nuốt), lệnh nào chậm -- theo file:dòng trong scripts/
function playwrightSection(zipPath, scriptName) {
  const tmp = path.join(path.dirname(zipPath), '_pw');
  fs.mkdirSync(tmp, { recursive: true });
  try {
    // tar.exe của Windows (bsdtar) đọc được .zip -- KHÔNG gọi 'tar' trơn: trong Git Bash đó là GNU tar, không đọc zip
    const win = process.platform === 'win32';
    const tarExe = win ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'unzip';
    execFileSync(tarExe, win ? ['-xf', zipPath, '-C', tmp] : ['-q', zipPath, '-d', tmp], { stdio: 'ignore', windowsHide: true });
    const names = fs.readdirSync(tmp);
    const traceFile = names.find((n) => n.endsWith('.trace'));
    const stacksFile = names.find((n) => n.endsWith('.stacks'));
    const before = new Map(), after = new Map();
    for (const line of fs.readFileSync(path.join(tmp, traceFile), 'utf8').split('\n')) {
      if (!line.startsWith('{"type":"before"') && !line.startsWith('{"type":"after"')) continue;
      const ev = JSON.parse(line);
      (ev.type === 'before' ? before : after).set(ev.callId, ev);
    }
    let stacks = { files: [], stacks: [] };
    try { if (stacksFile) stacks = JSON.parse(fs.readFileSync(path.join(tmp, stacksFile), 'utf8')); } catch (_) {}
    const locOf = new Map();
    for (const [id, frames] of stacks.stacks) {
      let loc = '?';
      for (const [fi, line, , fn] of frames) {
        const f = stacks.files[fi] || '';
        if (f.startsWith(SCRIPTS_DIR + path.sep)) { loc = `${rel(f)}:${line}${fn ? ` (${fn})` : ''}`; break; }
        if (scriptName && (f === scriptName || f.endsWith('/' + scriptName))) { loc = `${scriptName}:${Math.max(1, line - 2)}`; break; }
      }
      locOf.set(`call@${id}`, loc);
    }
    const errs = new Map(), slow = new Map();
    for (const [id, b] of before) {
      const a = after.get(id);
      if (!a) continue;
      const api = `${b.class}.${b.method}`;
      const loc = locOf.get(id) || '?';
      const ms = a.endTime - b.startTime;
      if (a.error) {
        const msg = String(a.error.message || '').split('\n')[0].slice(0, 140);
        const k = `${loc} | ${api} | ${msg}`;
        const o = errs.get(k) || { loc, api, msg, n: 0, ms: 0 };
        o.n++; o.ms += ms; errs.set(k, o);
      } else if (ms >= SLOW_PW_MS && b.method !== 'waitForTimeout') {
        const k = `${loc} | ${api}`;
        const o = slow.get(k) || { loc, api, n: 0, ms: 0, max: 0 };
        o.n++; o.ms += ms; o.max = Math.max(o.max, ms); slow.set(k, o);
      }
    }
    const out = [];
    const E = [...errs.values()].sort((x, y) => y.ms - x.ms);
    out.push(`\n== 3. LỆNH PLAYWRIGHT BỊ LỖI (kể cả lỗi bị .catch nuốt im lặng) -- ${E.length} chỗ`);
    out.push('   (nhiều chỗ là CỐ Ý: "chờ 4s không thấy thì thôi". Đáng xem là chỗ lặp nhiều lần hoặc tốn nhiều thời gian)');
    for (const e of E.slice(0, 40)) out.push(`   ${String(e.n).padStart(3)} lần  tốn ${fmtMs(e.ms).padStart(7)}  ${e.loc}  ${e.api}: ${e.msg}`);
    const S = [...slow.values()].sort((x, y) => y.ms - x.ms);
    out.push(`\n== 4. LỆNH PLAYWRIGHT CHẬM (> ${SLOW_PW_MS / 1000}s, không tính waitForTimeout) -- ${S.length} chỗ`);
    for (const s of S.slice(0, 30)) out.push(`   ${String(s.n).padStart(3)} lần  tổng ${fmtMs(s.ms).padStart(7)}  lâu nhất ${fmtMs(s.max).padStart(7)}  ${s.loc}  ${s.api}`);
    return out.join('\n');
  } catch (e) {
    return `\n== 3-4. Không đọc được trace Playwright: ${e.message}`;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------- 2) Ghi từng lệnh Playwright (page / locator / bàn phím / chuột) kèm file:dòng gọi nó ----------
// Vá prototype 1 lần; lệnh chỉ được ghi khi đang ở TRONG 1 lần chạy có TRACE (als có store), ngoài ra chạy y như cũ.
// KHÔNG ghi tham số gõ phím / điền chữ (có thể là mật khẩu) -- chỉ ghi tên lệnh + selector.
const PW_METHODS = {
  Page: ['goto', 'reload', 'goBack', 'waitForURL', 'waitForLoadState', 'waitForSelector', 'waitForTimeout', 'screenshot', 'evaluate', 'bringToFront', 'close'],
  Locator: ['click', 'dblclick', 'fill', 'type', 'press', 'pressSequentially', 'waitFor', 'isVisible', 'isEnabled', 'isChecked', 'count', 'boundingBox', 'evaluate', 'evaluateAll', 'hover', 'focus', 'scrollIntoViewIfNeeded', 'innerText', 'textContent', 'getAttribute', 'inputValue', 'check', 'selectOption'],
  Keyboard: ['press', 'type', 'insertText'],
  Mouse: ['click', 'dblclick', 'wheel'],
};
const patched = new WeakSet();
function patchProto(proto, cls) {
  if (!proto || patched.has(proto)) return;
  patched.add(proto);
  for (const m of PW_METHODS[cls]) {
    const orig = proto[m];
    if (typeof orig !== 'function') continue;
    proto[m] = function (...args) {
      const st = als.getStore();
      if (!st) return orig.apply(this, args);
      let label = `${cls.toLowerCase()}.${m}`;
      if (cls === 'Locator') { try { label += ` ${String(this).slice(0, 110)}`; } catch (_) {} }
      if (cls === 'Page' && (m === 'goto' || m === 'waitForSelector')) label += ` ${String(args[0]).slice(0, 90)}`;
      if (m === 'waitForTimeout') label += ` ${args[0]}ms`;
      const quiet = m === 'waitForTimeout' && Number(args[0]) < 1000; // nghỉ ngắn -- không ghi cho đỡ rối
      const loc = callerLoc(st.scriptName);
      const id = ++st.seq.n, t0 = Date.now();
      const p = { label, loc, t0, depth: st.depth, intentional: m === 'waitForTimeout' };
      st.pending.set(id, p);
      if (!quiet) st.write(`${clock()} ${'  '.repeat(st.depth)}· ${label}   (${loc})`);
      const done = (err) => {
        st.pending.delete(id);
        const ms = Date.now() - t0;
        if (err) st.write(`${clock()} ${'  '.repeat(st.depth)}  ✗ ${label} ${fmtMs(ms)} LỖI: ${String(err.message || err).split('\n')[0].slice(0, 120)}   (${loc})`);
        else if (ms >= HANG_MS && !quiet) st.write(`${clock()} ${'  '.repeat(st.depth)}  … xong sau ${fmtMs(ms)}: ${label}`);
      };
      let r;
      try { r = orig.apply(this, args); } catch (e) { done(e); throw e; }
      if (r && typeof r.then === 'function') r.then(() => done(), (e) => done(e));
      else done();
      return r;
    };
  }
}
function instrument(page) {
  try {
    patchProto(Object.getPrototypeOf(page), 'Page');
    patchProto(Object.getPrototypeOf(page.locator('body')), 'Locator');
    patchProto(Object.getPrototypeOf(page.keyboard), 'Keyboard');
    patchProto(Object.getPrototypeOf(page.mouse), 'Mouse');
  } catch (_) {}
}

function finishRun(st, { zipPath, error } = {}) {
  clearInterval(st.heartbeat);
  for (const p of st.pending.values()) st.write(`${clock()} ⏳ Kết thúc khi lệnh vẫn đang chạy dở: ${p.label}   tại ${p.loc}   (${fmtMs(Date.now() - p.t0)})`);
  st.write(`${clock()} ${error ? '✗ KẾT THÚC VỚI LỖI: ' + String(error.message || error).split('\n')[0].slice(0, 200) : '✓ KẾT THÚC -- chạy xong không lỗi'}`);
  const total = Date.now() - st.t0;
  const out = [];
  out.push(`BÁO CÁO TRACE -- ${path.basename(st.dir)}`);
  out.push(`Tổng thời gian: ${fmtMs(total)}   Kết quả: ${error ? 'LỖI -- ' + String(error.message || error).split('\n')[0].slice(0, 200) : 'chạy xong không lỗi'}`);

  const agg = new Map();
  for (const c of st.calls) { const o = agg.get(c.full) || { full: c.full, n: 0, ms: 0, self: 0, max: 0 }; o.n++; o.ms += c.ms; o.self += c.self; o.max = Math.max(o.max, c.ms); agg.set(c.full, o); }
  const A = [...agg.values()].filter((o) => o.self >= SLOW_FN_MS).sort((x, y) => y.self - x.self);
  out.push(`\n== 1. HÀM TỐN THỜI GIAN NHẤT (thời gian của RIÊNG hàm đó, không tính hàm con nó gọi) -- ${A.length} hàm > ${SLOW_FN_MS / 1000}s`);
  for (const o of A.slice(0, 25)) out.push(`   riêng ${fmtMs(o.self).padStart(7)}  (gồm cả hàm con ${fmtMs(o.ms).padStart(7)}, ${o.n} lần, lâu nhất ${fmtMs(o.max)})  ${o.full}`);

  out.push(`\n== 2. LỖI NÉM RA KHỎI HÀM -- ${st.errors.length} lỗi`);
  for (const e of st.errors) out.push(`   ${e.full}  (lỗi tại ${e.at}): ${e.msg}`);

  if (zipPath && fs.existsSync(zipPath)) {
    out.push(playwrightSection(zipPath, st.scriptName));
    out.push(`\nXem từng bước bằng hình (ảnh + DOM): npx playwright show-trace "${zipPath}"`);
  }
  out.push(`Cây gọi hàm đầy đủ: ${path.join(st.dir, 'calls.log')}`);
  const file = path.join(st.dir, 'report.txt');
  fs.writeFileSync(file, out.join('\n') + '\n');
  return file;
}

module.exports = { enabled, install, instrument, als, startRun, finishRun, OUT };
