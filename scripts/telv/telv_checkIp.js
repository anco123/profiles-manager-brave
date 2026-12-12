/**
 * scripts/telv/telv_checkIp.js
 * -----------------------------------------------------------------------
 * Đo IP ra ngoài THẬT của Telegram Portable: mở 1 kết nối đi đúng đường Telegram đang đi
 *   - qua cầu nối:  SOCKS5 127.0.0.1:<cổng cầu nối> (đăng nhập đúng user/pass Telegram dùng) -> cầu nối -> proxy HTTP thật
 *   - không cầu nối: thẳng tới proxy SOCKS5 / HTTP ghi trong Telegram
 * rồi hỏi trang tra IP (ipinfo.io, hỏng thì api.ipify.org) qua kết nối đó -> IP mà mọi máy chủ ngoài (kể cả Telegram) nhìn thấy.
 *
 * Telegram Desktop không có chỗ hiện IP (Active sessions chỉ ghi quốc gia), bot Telegram cũng không bao giờ nhận được IP người dùng.
 * Đo kiểu này KHÔNG đụng vào Telegram (không đọc bộ nhớ, không gọi API Telegram) -- chỉ đi cùng đường mạng.
 *
 * API:
 *   checkIp(px, { timeoutMs }) -> Promise<{ ip, country, city, org, source }>
 *     px = { type: 'socks5' | 'http', host, port, user, pass }
 * -----------------------------------------------------------------------
 */
'use strict';
const net = require('net');
const tls = require('tls');
const { httpConnect } = require('./telv_bridge');

const LOOKUPS = [
  { host: 'ipinfo.io', path: '/json', parse: (b) => { const j = JSON.parse(b); return { ip: j.ip, country: j.country || '', city: j.city || '', org: j.org || '' }; } },
  { host: 'api.ipify.org', path: '/', parse: (b) => ({ ip: b.trim(), country: '', city: '', org: '' }) },
];

const readN = (s, n) => new Promise((resolve, reject) => {
  let b = Buffer.alloc(0);
  const onData = (d) => { b = Buffer.concat([b, d]); if (b.length >= n) { cleanup(); resolve(b); } };
  const onEnd = () => { cleanup(); reject(new Error('proxy đóng kết nối giữa chừng')); };
  const cleanup = () => { s.off('data', onData); s.off('end', onEnd); s.off('close', onEnd); };
  s.on('data', onData); s.once('end', onEnd); s.once('close', onEnd);
});

// Đường hầm SOCKS5 (RFC 1928 + user/pass RFC 1929) tới host:443
async function socks5Connect(px, host, port, timeoutMs) {
  const s = net.connect(px.port, px.host);
  s.setTimeout(timeoutMs, () => s.destroy(new Error(`quá ${timeoutMs / 1000}s không phản hồi`)));
  await new Promise((resolve, reject) => { s.once('connect', resolve); s.once('error', reject); });
  s.on('error', () => {});
  const hasAuth = !!(px.user || px.pass);
  s.write(Buffer.from(hasAuth ? [5, 1, 2] : [5, 1, 0]));
  const hello = await readN(s, 2);
  if (hello[1] === 2) {
    const u = Buffer.from(String(px.user || '')), p = Buffer.from(String(px.pass || ''));
    s.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
    const a = await readN(s, 2);
    if (a[1] !== 0) { s.destroy(); throw new Error('proxy SOCKS5 từ chối user/pass'); }
  } else if (hello[1] !== 0) { s.destroy(); throw new Error('proxy SOCKS5 không nhận cách đăng nhập'); }
  const h = Buffer.from(host);
  s.write(Buffer.concat([Buffer.from([5, 1, 0, 3, h.length]), h, Buffer.from([port >> 8, port & 255])]));
  const r = await readN(s, 10);
  if (r[1] !== 0) { s.destroy(); throw new Error(`proxy từ chối mở kết nối (mã SOCKS ${r[1]}${r[1] === 5 ? ' -- proxy phía sau không nối được' : r[1] === 2 ? ' -- cầu nối chưa có proxy phía sau' : ''})`); }
  s.setTimeout(0);
  return s;
}

async function tunnel(px, host, port, timeoutMs) {
  if (px.type === 'socks5') return socks5Connect(px, host, port, timeoutMs);
  const { socket } = await httpConnect(px, host, port, timeoutMs);
  return socket;
}

async function lookupOnce(px, lk, timeoutMs) {
  const raw = await tunnel(px, lk.host, 443, timeoutMs);
  return new Promise((resolve, reject) => {
    const t = tls.connect({ socket: raw, servername: lk.host });
    const timer = setTimeout(() => { t.destroy(); reject(new Error(`quá ${timeoutMs / 1000}s không nhận được trả lời`)); }, timeoutMs);
    t.on('error', (e) => { clearTimeout(timer); reject(e); });
    t.once('secureConnect', () => t.write(`GET ${lk.path} HTTP/1.1\r\nHost: ${lk.host}\r\nUser-Agent: curl/8.4.0\r\nAccept: */*\r\nConnection: close\r\n\r\n`));
    let buf = '';
    t.on('data', (d) => (buf += d));
    t.on('end', () => {
      clearTimeout(timer);
      const [head, ...rest] = buf.split('\r\n\r\n');
      let body = rest.join('\r\n\r\n');
      if (/transfer-encoding:\s*chunked/i.test(head)) body = body.replace(/^[0-9a-f]+\r\n/im, '').replace(/\r\n0\r\n[\s\S]*$/, '');
      if (!/^HTTP\/1\.\d 200/.test(head)) return reject(new Error(`${lk.host} trả ${head.split('\r\n')[0]}`));
      try {
        const r = lk.parse(body);
        if (!net.isIP(r.ip)) throw new Error('không thấy IP trong trả lời');
        resolve({ ...r, source: lk.host });
      } catch (e) { reject(new Error(`${lk.host}: ${e.message}`)); }
    });
  });
}

async function checkIp(px, { timeoutMs = 20000 } = {}) {
  if (!px || !px.host || !px.port) throw new Error('không có proxy để đo');
  const errs = [];
  for (const lk of LOOKUPS) {
    try { return await lookupOnce(px, lk, timeoutMs); } catch (e) { errs.push(e.message); }
  }
  throw new Error(errs.join(' | '));
}

module.exports = { checkIp };
