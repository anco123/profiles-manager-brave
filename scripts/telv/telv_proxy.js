/**
 * scripts/telv/telv_proxy.js
 * -----------------------------------------------------------------------
 * Đọc / đổi proxy của 1 Telegram Desktop Portable -- sửa file config cục bộ <folder Portable>\Telegram\tdata\settingss
 * lúc app ĐANG ĐÓNG (như bấm Settings -> Proxy rồi lưu, nhưng làm offline). KHÔNG gọi mạng, KHÔNG gọi API Telegram,
 * KHÔNG đụng session. Chép từ tele_portable_data_2PF\_Base_Code\tg-proxy.js (phần đọc/ghi file giữ nguyên), đổi thành module
 * để server (nút "Change Tele proxy…", nút ✈) và script telv dùng chung.
 *
 * An toàn:
 *   - Từ chối ghi khi Telegram của đúng folder đó đang chạy (khớp -workdir) -- app đang chạy sẽ ghi đè config khi thoát.
 *   - Sao lưu settingss -> settingss.bak-<thời gian> trước khi ghi (giữ 5 bản mới nhất), đọc lại kiểm tra, sai thì khôi phục.
 *
 * API (dir = folder Portable, VD C:\PROJECT_MAIN\tele_portable_data_2PF\2):
 *   readTgProxy(dir)            -> { settings: 0 System | 1 Bật | 2 Tắt, selected: {type,host,port,user,pass}, list: [...] }
 *   writeTgProxy(dir, px|null)  -> px: { type: 'http'|'socks5', host, port, user, pass } = bật đúng proxy này; null = TẮT proxy
 *   matches(blk, px|null)       -> config đang có đã đúng như px chưa (null = phải đang tắt)
 *   readTgOptions(dir)          -> { autoUpdate: bool, tray: bool }  (Settings > Advanced: Update automatically / Show tray icon)
 *   ensureTgOptionsOff(dir)     -> { checked, fixed: [...] } : cả 2 phải TẮT, cái nào đang bật thì tắt trong file. Không đọc / ghi được -> throw
 *   describe(blk)               -> chuỗi ngắn để hiện (che user/pass)
 * -----------------------------------------------------------------------
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const TYPE_NAME = { 0: 'None', 1: 'SOCKS5', 2: 'HTTP', 3: 'MTProto' };
const TYPE_CODE = { socks5: 1, http: 2 };
const KEEP_BACKUPS = 5;

// ---------- QDataStream helpers (Qt dùng big-endian) ----------
function readU32BE(b, o) { return b.readUInt32BE(o); }
function readI32BE(b, o) { return b.readInt32BE(o); }
function qbaRead(b, o) { // QByteArray: u32 len + bytes ; 0xFFFFFFFF = null
  const n = readU32BE(b, o);
  if (n === 0xffffffff) return [null, o + 4];
  return [b.subarray(o + 4, o + 4 + n), o + 4 + n];
}
function qstrRead(b, o) { // QString: u32 byteLen + UTF-16BE ; 0xFFFFFFFF = null
  const n = readU32BE(b, o);
  if (n === 0xffffffff) return ['', o + 4];
  const s = Buffer.from(b.subarray(o + 4, o + 4 + n)).swap16().toString('utf16le');
  return [s, o + 4 + n];
}
function i32BE(v) { const b = Buffer.alloc(4); b.writeInt32BE(v | 0); return b; }
function qbaWrite(buf) { // buf may be null
  if (buf === null) { const b = Buffer.alloc(4); b.writeUInt32BE(0xffffffff); return b; }
  const len = Buffer.alloc(4); len.writeUInt32BE(buf.length); return Buffer.concat([len, buf]);
}
function qstrWrite(s) { // '' -> empty (len 0), null -> QString null (0xFFFFFFFF)
  if (s === null) { const b = Buffer.alloc(4); b.writeUInt32BE(0xffffffff); return b; }
  const u = Buffer.from(String(s), 'utf16le').swap16();
  const len = Buffer.alloc(4); len.writeUInt32BE(u.length); return Buffer.concat([len, u]);
}

// ---------- crypto TDF$ (AES-256-IGE, key từ salt + passcode rỗng) ----------
function sha1(...parts) { return crypto.createHash('sha1').update(Buffer.concat(parts)).digest(); }
function md5(...parts) { return crypto.createHash('md5').update(Buffer.concat(parts)).digest(); }

function prepareAES(auth, msgKey) { // prepareAES_oldmtp, x=8 (local storage)
  const x = 8;
  const a = sha1(msgKey, auth.subarray(x, x + 32));
  const b = sha1(auth.subarray(32 + x, 48 + x), msgKey, auth.subarray(48 + x, 64 + x));
  const c = sha1(auth.subarray(64 + x, 96 + x), msgKey);
  const d = sha1(msgKey, auth.subarray(96 + x, 128 + x));
  return {
    key: Buffer.concat([a.subarray(0, 8), b.subarray(8, 20), c.subarray(4, 16)]),
    iv: Buffer.concat([a.subarray(8, 20), b.subarray(0, 8), c.subarray(16, 20), d.subarray(0, 8)]),
  };
}
function igeDecrypt(src, key, iv) {
  const dec = crypto.createDecipheriv('aes-256-ecb', key, null); dec.setAutoPadding(false);
  let x = iv.subarray(16, 32), y = iv.subarray(0, 16);
  const out = Buffer.alloc(src.length);
  for (let i = 0; i < src.length; i += 16) {
    const c = src.subarray(i, i + 16);
    const t = Buffer.alloc(16); for (let j = 0; j < 16; j++) t[j] = c[j] ^ x[j];
    const p = dec.update(t); for (let j = 0; j < 16; j++) p[j] ^= y[j];
    p.copy(out, i); x = p; y = c;
  }
  return out;
}
function igeEncrypt(src, key, iv) {
  const enc = crypto.createCipheriv('aes-256-ecb', key, null); enc.setAutoPadding(false);
  let x = iv.subarray(16, 32), y = iv.subarray(0, 16); // x=prev plain, y=prev cipher
  const out = Buffer.alloc(src.length);
  for (let i = 0; i < src.length; i += 16) {
    const p = src.subarray(i, i + 16);
    const t = Buffer.alloc(16); for (let j = 0; j < 16; j++) t[j] = p[j] ^ y[j];
    const c = enc.update(t); for (let j = 0; j < 16; j++) c[j] ^= x[j];
    c.copy(out, i); x = p; y = c;
  }
  return out;
}

function decryptSettings(buf) {
  if (buf.toString('latin1', 0, 4) !== 'TDF$') throw new Error('Không phải file TDF$');
  const version = buf.readInt32LE(4);
  const dataSection = buf.subarray(8, buf.length - 16);
  const mac = buf.subarray(buf.length - 16);
  const calc = md5(dataSection, i32LE(dataSection.length), i32LE(version), Buffer.from('TDF$'));
  if (!calc.equals(mac)) throw new Error('md5 không khớp — file hỏng');
  let o = 0;
  let salt, enc;
  [salt, o] = qbaRead(dataSection, o);
  [enc, o] = qbaRead(dataSection, o);
  const key = crypto.pbkdf2Sync(Buffer.alloc(0), salt, 4, 256, 'sha1');
  const msgKey = enc.subarray(0, 16);
  const { key: k, iv } = prepareAES(key, msgKey);
  const plain = igeDecrypt(enc.subarray(16), k, iv);
  if (!sha1(plain).subarray(0, 16).equals(msgKey)) throw new Error('sha1 không khớp — giải mã sai');
  const fullLen = plain.readUInt32LE(0);
  const body = plain.subarray(4, fullLen);
  return { version, salt, key, body: Buffer.from(body) };
}
function i32LE(v) { const b = Buffer.alloc(4); b.writeInt32LE(v | 0); return b; }

function encryptSettings({ version, salt, key, body }) {
  const fullLen = 4 + body.length;
  const padLen = (16 - (fullLen % 16)) % 16;
  const pad = crypto.randomBytes(padLen);
  const plain = Buffer.concat([i32LE(fullLen), body, pad]);
  const msgKey = sha1(plain).subarray(0, 16);
  const { key: k, iv } = prepareAES(key, msgKey);
  const cipher = igeEncrypt(plain, k, iv);
  const enc = Buffer.concat([msgKey, cipher]);
  const dataSection = Buffer.concat([qbaWrite(salt), qbaWrite(enc)]);
  const head = Buffer.concat([Buffer.from('TDF$'), i32LE(version), dataSection]);
  const mac = md5(dataSection, i32LE(dataSection.length), i32LE(version), Buffer.from('TDF$'));
  return Buffer.concat([head, mac]);
}

// ---------- tìm & parse khối proxy trong body đã giải mã ----------
function readProxy(b, o) {
  const type = readI32BE(b, o); let p = o + 4;
  let host, user, pass, port;
  [host, p] = qstrRead(b, p);
  port = readI32BE(b, p); p += 4;
  [user, p] = qstrRead(b, p);
  [pass, p] = qstrRead(b, p);
  return [{ type, host, port, user, pass }, p];
}
function writeProxy(px) {
  return Buffer.concat([
    i32BE(px.type),
    qstrWrite(px.host),
    i32BE(px.port),
    qstrWrite(px.user),
    qstrWrite(px.pass),
  ]);
}
const NONE_PROXY = { type: 0, host: null, port: 0, user: null, pass: null };

// Quét body, trả về { start, len, block } của khối proxy (QByteArray độc lập).
// Yêu cầu DUY NHẤT một khối hợp lệ, nếu 0 hoặc >1 thì báo lỗi (tránh ghi nhầm).
function findProxyBlock(body) {
  const hits = [];
  for (let o = 0; o + 24 < body.length; o++) {
    const L = readU32BE(body, o);
    if (L < 16 || L > 5000 || o + 4 + L > body.length) continue;
    try {
      let p = o + 4;
      const tryIPv6 = readI32BE(body, p);
      const forCalls = readI32BE(body, p + 4);
      const settings = readI32BE(body, p + 8);
      if (tryIPv6 < 0 || tryIPv6 > 1) continue;
      if (forCalls < 0 || forCalls > 1) continue;
      if (settings < 0 || settings > 2) continue;
      p += 12;
      const sl = readU32BE(body, p); p += 4;
      let selected = NONE_PROXY;
      if (sl !== 0 && sl !== 0xffffffff) {
        const [px, end] = readProxy(body, p);
        if (end !== p + sl) continue;
        if (!(px.type >= 0 && px.type <= 3)) continue;
        selected = px; p += sl;
      }
      const n = readI32BE(body, p); p += 4;
      if (n < 0 || n > 500) continue;
      const list = [];
      let ok = true;
      for (let i = 0; i < n; i++) {
        const l = readU32BE(body, p);
        const [px, end] = readProxy(body, p + 4);
        if (end !== p + 4 + l || !(px.type >= 0 && px.type <= 3)) { ok = false; break; }
        list.push(px); p += 4 + l;
      }
      if (!ok || p !== o + 4 + L) continue;
      hits.push({ start: o, len: L, block: { tryIPv6, forCalls, settings, selected, list } });
    } catch (_) { /* không khớp, bỏ qua */ }
  }
  if (hits.length === 0) throw new Error('Không tìm thấy khối proxy trong settingss');
  if (hits.length > 1) throw new Error('Tìm thấy nhiều hơn 1 khối proxy khả nghi (' + hits.length + ') — dừng để an toàn');
  return hits[0];
}

function serializeBlock(blk) {
  const head = Buffer.concat([i32BE(blk.tryIPv6), i32BE(blk.forCalls), i32BE(blk.settings)]);
  const sel = qbaWrite(writeProxy(blk.selected));
  const count = i32BE(blk.list.length);
  const items = blk.list.map(px => qbaWrite(writeProxy(px)));
  return Buffer.concat([head, sel, count, ...items]);
}

// Thay khối proxy trong body bằng block mới (cập nhật lại độ dài QByteArray).
function spliceBlock(body, found, newBlk) {
  const content = serializeBlock(newBlk);
  const prefix = Buffer.alloc(4); prefix.writeUInt32BE(content.length);
  return Buffer.concat([
    body.subarray(0, found.start),
    prefix, content,
    body.subarray(found.start + 4 + found.len),
  ]);
}

// ---------- API ----------
const settingsPath = (dir) => path.join(dir, 'Telegram', 'tdata', 'settingss');

// Telegram.exe đang chạy ĐÚNG folder này? (so -workdir, \1\Telegram không khớp nhầm \10\Telegram)
function isTgRunning(dir) {
  let out = '';
  try {
    out = execFileSync('powershell', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='Telegram.exe'\" | ForEach-Object { $_.CommandLine }"],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 15000 }) || '';
  } catch (_) { throw new Error('Không kiểm tra được Telegram có đang chạy không'); }
  const want = path.resolve(dir, 'Telegram').toLowerCase();
  return out.split(/\r?\n/).some((line) => {
    // -workdir có thể KHÔNG nằm cuối: Telegram tự mở lại sau khi đổi cài đặt dùng `-workdir "C:/.../Telegram/" -noupdate -tosettings`
    const m = /-workdir\s+(?:"([^"]+)"|(\S+))/i.exec(line);
    return !!m && path.resolve(m[1] || m[2]).toLowerCase() === want;
  });
}

function readTgProxy(dir) {
  const file = settingsPath(dir);
  if (!fs.existsSync(file)) throw new Error('Không thấy file config Telegram: ' + file);
  return findProxyBlock(decryptSettings(fs.readFileSync(file)).body).block;
}

function toRaw(px) {
  const type = TYPE_CODE[String(px.type || 'http').toLowerCase()];
  if (!type) throw new Error('Loại proxy phải là http hoặc socks5');
  const port = parseInt(px.port, 10);
  if (!px.host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Proxy thiếu host hoặc port sai');
  return { type, host: String(px.host), port, user: String(px.user || ''), pass: String(px.pass || '') };
}
const norm = (px) => JSON.stringify({ type: px.type, host: (px.host || '').toLowerCase(), port: px.port, user: px.user || '', pass: px.pass || '' });

function matches(blk, px) {
  if (!px) return blk.settings !== 1;                       // cần tắt: System / Tắt đều là không dùng proxy đã lưu
  return blk.settings === 1 && norm(blk.selected) === norm(toRaw(px));
}

function describe(blk) {
  const m = (s) => (s ? '***' : '');
  const px = blk.selected;
  const name = !px || px.type === 0 ? '(không có)' : `${TYPE_NAME[px.type]} ${px.host}:${px.port}${px.user ? ` ${m(px.user)}:${m(px.pass)}` : ''}`;
  return `${blk.settings === 1 ? 'BẬT' : blk.settings === 2 ? 'TẮT' : 'System'} -- ${name}`;
}

function pruneBackups(file) {
  const dirName = path.dirname(file), base = path.basename(file) + '.bak-';
  const baks = fs.readdirSync(dirName).filter((f) => f.startsWith(base)).sort();   // tên có thời gian ISO -> sort = cũ -> mới
  for (const f of baks.slice(0, Math.max(0, baks.length - KEEP_BACKUPS))) fs.rmSync(path.join(dirName, f), { force: true });
}

function writeTgProxy(dir, px) {
  const file = settingsPath(dir);
  if (!fs.existsSync(file)) throw new Error('Không thấy file config Telegram: ' + file);
  if (isTgRunning(dir)) throw new Error('Telegram Portable này đang mở -- phải đóng trước khi đổi proxy');
  const orig = fs.readFileSync(file);
  const dec = decryptSettings(orig);
  const found = findProxyBlock(dec.body);
  const blk = JSON.parse(JSON.stringify(found.block));
  if (px) { const raw = toRaw(px); blk.selected = raw; blk.list = [raw]; blk.settings = 1; }
  else blk.settings = 2;                                      // tắt, giữ danh sách cũ
  const newFile = encryptSettings({ version: dec.version, salt: dec.salt, key: dec.key, body: spliceBlock(dec.body, found, blk) });

  const bak = file + '.bak-' + new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(file, bak);
  fs.writeFileSync(file, newFile);
  try {
    const got = readTgProxy(dir);
    if (got.settings !== blk.settings || norm(got.selected) !== norm(blk.selected) || JSON.stringify(got.list.map(norm)) !== JSON.stringify(blk.list.map(norm))) throw new Error('đọc lại không khớp');
  } catch (e) {
    fs.copyFileSync(bak, file);
    throw new Error('Ghi xong nhưng kiểm tra lỗi (' + e.message + ') -- đã khôi phục bản sao lưu');
  }
  try { pruneBackups(file); } catch (_) { /* dọn bản cũ lỗi thì thôi */ }
  return readTgProxy(dir);
}

// ---------- Settings > Advanced: "Update automatically" + "Show tray icon" ----------
// Vị trí (đo ở Telegram Desktop 6.0.2, 12/2026 -- so bản trống với Portable đã tắt 2 mục): đầu body là các cặp [mã][giá trị] int32 theo thứ tự cố
// định, mã 0x0c = tự cập nhật (0 / 1); chế độ cửa sổ là int32 nằm NGAY TRƯỚC khối proxy: 0 = taskbar + khay, 1 = chỉ khay, 2 = chỉ taskbar (tắt
// tray icon). Bản Telegram khác xếp khác -> không khớp các mốc này thì báo lỗi, KHÔNG ghi bừa.
const HEAD_TAGS = [0x06, 0x07, 0x1d, 0x0a, 0x0c];
const TRAY_OFF = 2;
function findOptions(body) {
  HEAD_TAGS.forEach((t, i) => { if (readI32BE(body, i * 8) !== t) throw new Error('file config Telegram xếp khác bản đã biết -- không đọc được mục tự cập nhật'); });
  const autoAt = (HEAD_TAGS.length - 1) * 8 + 4, trayAt = findProxyBlock(body).start - 4;
  const auto = readI32BE(body, autoAt), mode = readI32BE(body, trayAt);
  if (auto < 0 || auto > 1) throw new Error(`giá trị tự cập nhật lạ (${auto})`);
  if (mode < 0 || mode > 2) throw new Error(`giá trị Show tray icon lạ (${mode})`);
  return { autoAt, trayAt, autoUpdate: auto === 1, tray: mode !== TRAY_OFF };
}
function readTgOptions(dir) {
  const { autoUpdate, tray } = findOptions(decryptSettings(fs.readFileSync(settingsPath(dir))).body);
  return { autoUpdate, tray };
}
function ensureTgOptionsOff(dir) {
  const file = settingsPath(dir);
  if (!fs.existsSync(file)) return { checked: false, fixed: [] };   // Portable chưa chạy lần nào -> chưa có file để chỉnh, lần mở sau mới kiểm tra được
  const dec = decryptSettings(fs.readFileSync(file)), o = findOptions(dec.body);
  const fixed = [...(o.autoUpdate ? ['Update automatically'] : []), ...(o.tray ? ['Show tray icon'] : [])];
  if (!fixed.length) return { checked: true, fixed };
  if (isTgRunning(dir)) throw new Error('Telegram Portable này đang mở -- phải đóng trước khi chỉnh cài đặt');
  const body = Buffer.from(dec.body);
  body.writeInt32BE(0, o.autoAt); body.writeInt32BE(TRAY_OFF, o.trayAt);
  const bak = file + '.bak-' + new Date().toISOString().replace(/[:.]/g, '-');
  fs.copyFileSync(file, bak);
  try {
    fs.writeFileSync(file, encryptSettings({ version: dec.version, salt: dec.salt, key: dec.key, body }));
    if (!decryptSettings(fs.readFileSync(file)).body.equals(body)) throw new Error('đọc lại không khớp');
  } catch (e) {
    fs.copyFileSync(bak, file);
    throw new Error('Không tắt được ' + fixed.join(', ') + ' (' + e.message + ') -- đã khôi phục bản sao lưu');
  }
  try { pruneBackups(file); } catch (_) { /* dọn bản cũ lỗi thì thôi */ }
  return { checked: true, fixed };
}

module.exports = { readTgOptions, ensureTgOptionsOff, readTgProxy, writeTgProxy, matches, describe, isTgRunning };
