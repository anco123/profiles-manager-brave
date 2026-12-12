// Extension cho profile: kiểm tra (lộ / vô hình / lỗi), tạo bản sạch nạp được, chia "extension ngẫu nhiên" cố định theo profile.
//
// Web KHÔNG có API nào liệt kê extension đã cài -- chỉ biết từng extension qua dấu vết nó để lại:
//   - file mở cho mọi trang (web_accessible_resources, use_dynamic_url=false) -> dò fetch chrome-extension://<ID>/<file> là biết có cài
//   - chèn script vào mọi trang (content_scripts / scripting + quyền mọi trang) -> biến / DOM lạ
//   - chặn / sửa request (declarativeNetRequest) -> trang bị đổi (chặn quảng cáo...)
// Extension không có dấu vết nào ở trên = vô hình với web, cài bao nhiêu cũng không vào fingerprint.
// Đây là đọc TĨNH manifest -- gần đúng, chưa phải 100% (extension có thể làm gì đó lúc chạy mà manifest không nói hết).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALL_URLS = /<all_urls>|^\*:\/\/\*\/\*|^https?:\/\/\*\/\*/;
const broad = (list) => (list || []).some((m) => ALL_URLS.test(String(m)));

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
}

// ID extension từ "key" trong manifest (giống hệt cách Chrome tính) -- giữ key = cùng ID với bản trên store
function idFromKey(key) {
  const hex = crypto.createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

function resolveName(dir, m, field = 'name') {
  const raw = m[field] || '';
  const mm = /^__MSG_(.+)__$/.exec(raw);
  if (!mm) return raw;
  for (const loc of [m.default_locale, 'en', 'en_US'].filter(Boolean)) {
    try {
      const msgs = readJson(path.join(dir, '_locales', loc, 'messages.json'));
      const hit = Object.entries(msgs).find(([k]) => k.toLowerCase() === mm[1].toLowerCase());
      if (hit) return hit[1].message;
    } catch { /* thử locale khác */ }
  }
  return raw;
}

// Brave/Chrome từ chối nạp bản giải nén có file/thư mục bắt đầu bằng "_" (trừ _locales) -- thường là _metadata của bản tải từ store
function reservedEntries(dir) {
  try {
    return fs.readdirSync(dir).filter((n) => n.startsWith('_') && n !== '_locales');
  } catch {
    return [];
  }
}

// Bản sạch (bỏ _metadata...) đặt trong <DATA_DIR>/ext-clean/<tên thư mục>-<hash đường dẫn>. Tạo lại khi bản gốc đổi phiên bản.
function cleanCopyFor(dir, dataDir, version) {
  const base = path.basename(dir).replace(/[^\w.-]+/g, '_');
  const tag = crypto.createHash('sha1').update(path.resolve(dir).toLowerCase()).digest('hex').slice(0, 6);
  const dst = path.join(dataDir, 'ext-clean', `${base}-${tag}`);
  let ok = false;
  try {
    ok = readJson(path.join(dst, 'manifest.json')).version === version && reservedEntries(dst).length === 0;
  } catch { /* chưa có */ }
  if (!ok) {
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(dir, dst, { recursive: true, filter: (src) => !(path.dirname(src) === dir && path.basename(src).startsWith('_') && path.basename(src) !== '_locales') });
  }
  return dst;
}

// Đọc 1 thư mục extension. Trả về: { path, ok, loadPath, name, version, id, hasKey, exposure, traces[], warnings[], errors[] }
//   exposure: 'probe' (dò được theo ID) | 'inject' (chèn script / sửa trang) | 'hidden' (không thấy dấu vết) | null (lỗi)
function inspectExtension(dir, dataDir, { makeClean = false } = {}) {
  const r = { path: dir, ok: false, loadPath: null, name: '', version: '', id: '', hasKey: false, exposure: null, traces: [], warnings: [], errors: [] };
  if (!dir || !fs.existsSync(dir)) { r.errors.push('không tìm thấy thư mục'); return r; }
  const mf = path.join(dir, 'manifest.json');
  if (!fs.existsSync(mf)) {
    // Hay gặp: chép nguyên <ID>\<phiên bản>\ từ profile -> manifest nằm ở thư mục con
    let sub = [];
    try { sub = fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'manifest.json'))); } catch { /* bỏ qua */ }
    r.errors.push(sub.length ? `manifest.json nằm trong thư mục con -- dùng đường dẫn: ${path.join(dir, sub[sub.length - 1])}` : 'không có manifest.json (chưa giải nén đúng thư mục?)');
    return r;
  }
  let m;
  try { m = readJson(mf); } catch (e) { r.errors.push('manifest.json hỏng: ' + e.message); return r; }
  if (/,/.test(dir)) { r.errors.push('đường dẫn có dấu phẩy -- app tách danh sách theo dấu phẩy, đổi tên thư mục'); return r; }

  r.name = resolveName(dir, m);
  r.version = m.version || '';
  if (m.key) { r.hasKey = true; r.id = idFromKey(m.key); }
  else r.warnings.push('không có "key" -- ID sẽ khác bản trên store (ID lạ, không người thật nào có)');
  if ((m.manifest_version || 2) < 3) r.warnings.push('Manifest V2 -- Brave/Chrome mới có thể không chạy');

  // Dấu vết web thấy được
  const war = (m.web_accessible_resources || []).filter((w) => typeof w === 'string' || broad(w.matches));
  const warStatic = war.some((w) => typeof w === 'string' || !w.use_dynamic_url);
  if (warStatic) r.traces.push('file dò được theo ID');
  else if (war.length) r.traces.push('file mở cho trang (URL ngẫu nhiên, khó dò)');
  const perms = [...(m.permissions || []), ...(m.host_permissions || [])];
  if ((m.content_scripts || []).some((c) => broad(c.matches))) r.traces.push('chèn script vào mọi trang');
  else if (perms.includes('scripting') && broad(perms)) r.traces.push('có thể chèn script vào mọi trang lúc chạy');
  if (m.declarative_net_request || perms.includes('declarativeNetRequest')) r.traces.push('chặn / sửa request');
  r.exposure = warStatic ? 'probe' : r.traces.length ? 'inject' : 'hidden';

  // Cảnh báo theo loại
  if (/captcha/i.test(`${r.name} ${m.description || ''}`)) r.warnings.push('extension giải captcha -- tự nó là dấu hiệu bot, chỉ nên bật khi cần');
  if ((m.permissions || []).includes('proxy')) r.warnings.push('có quyền đổi proxy -- nếu bật proxy trong extension sẽ ĐÈ proxy của profile');
  if (/\bmod\b/i.test(r.name)) r.warnings.push('bản "mod" / ít người dùng -- dễ thành dấu vân tay riêng');

  const reserved = reservedEntries(dir);
  r.loadPath = dir;
  if (reserved.length) {
    if (makeClean) {
      try {
        r.loadPath = cleanCopyFor(dir, dataDir, r.version);
        r.warnings.push(`có ${reserved.join(', ')} (Brave từ chối nạp) -- đã tự tạo bản sạch để nạp`);
      } catch (e) {
        r.errors.push(`có ${reserved.join(', ')} và không tạo được bản sạch: ${e.message}`);
        return r;
      }
    } else r.warnings.push(`có ${reserved.join(', ')} -- sẽ tự tạo bản sạch lúc mở profile`);
  }
  r.ok = true;
  return r;
}

// ---- Extension ngẫu nhiên: mỗi profile bốc 1 tổ hợp MỘT LẦN rồi giữ cố định ----
// Tỉ lệ số extension ngẫu nhiên / profile, giống người thật: phần lớn 0-1 cái, ít người 2, hiếm 3+
const COUNT_WEIGHTS = [0.3, 0.45, 0.2, 0.05];
const ADD_LATER_PROB = 0.15; // extension mới thêm vào danh sách -> profile cũ có 15% "cài thêm"

const randInt = (n) => crypto.randomInt(n);
function pickCount(max) {
  const w = COUNT_WEIGHTS.slice(0, max + 1);
  const total = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (let i = 0; i < w.length; i++) { if ((x -= w[i]) < 0) return i; }
  return w.length - 1;
}

// Khoá nhận diện 1 extension trong danh sách ngẫu nhiên: ID (giữ nguyên khi đổi phiên bản) hoặc đường dẫn nếu không có key
const keyOf = (info) => info.id || path.resolve(info.path).toLowerCase();

// state = { assign: { [profileId]: { keys: [...], seen: [...] } } } -- trả về { keys, changed }
function assignRandom(state, profileId, poolInfos) {
  state.assign = state.assign || {};
  const poolKeys = poolInfos.map(keyOf);
  let a = state.assign[profileId];
  let changed = false;
  if (!a) {
    const bag = [...poolKeys];
    const keys = [];
    for (let n = pickCount(bag.length); n > 0; n--) keys.push(bag.splice(randInt(bag.length), 1)[0]);
    a = state.assign[profileId] = { keys, seen: poolKeys, at: new Date().toISOString() };
    changed = true;
  } else {
    for (const k of poolKeys) {
      if (a.seen.includes(k)) continue;
      a.seen.push(k);
      if (Math.random() < ADD_LATER_PROB) a.keys.push(k);
      changed = true;
    }
  }
  return { keys: a.keys.filter((k) => poolKeys.includes(k)), changed };
}

module.exports = { inspectExtension, assignRandom, keyOf, idFromKey };
