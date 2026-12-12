/**
 * scripts/telv/telv_bridge.js
 * -----------------------------------------------------------------------
 * Cầu nối cục bộ cho Telegram Portable: SOCKS5 (127.0.0.1) -> đường hầm HTTP CONNECT qua proxy HTTP thật.
 *
 * Vì sao cần: proxy HTTP đang dùng (Squid) CHẶN request HTTP thường tới máy chủ Telegram (403 ERR_ACCESS_DENIED), chỉ cho
 * đường hầm CONNECT. Telegram Desktop ở chế độ proxy "HTTP" có lúc gửi HTTP thường -> bị chặn -> "Reconnect in ..." mãi.
 * Ở chế độ SOCKS5 thì Telegram chỉ mở kết nối TCP -> cầu nối đổi mỗi kết nối thành 1 CONNECT qua proxy HTTP (đường này
 * proxy cho đi) -> Telegram vẫn ra ĐÚNG IP của proxy HTTP, không lộ IP thật.
 *
 * - Chỉ nghe trên 127.0.0.1 (máy khác trong mạng không dùng được). Mỗi Portable 1 cổng cố định (lưu trong config Telegram).
 * - Proxy HTTP phía sau lấy MỖI LẦN có kết nối mới (getUpstream) -> đổi proxy ở bảng là có hiệu lực ngay, không phải mở lại cầu.
 * - Không có proxy phía sau / proxy lỗi -> từ chối kết nối (Telegram mất mạng chứ KHÔNG đi thẳng bằng IP thật).
 * - Cầu nối chạy trong process server profile manager: tắt server = Telegram mất mạng tới khi server chạy lại.
 *
 * API:
 *   startBridge(port, getUpstream, log, auth) -> Promise<void>   getUpstream() -> { host, port, user, pass } | null
 *                                       auth = { user, pass }: Telegram phải đăng nhập SOCKS5 đúng user/pass này (null = không cần)
 *   stopBridge(port)
 *   bridgePortFor(folderName, basePort) -> số cổng cố định cho 1 folder Portable
 * -----------------------------------------------------------------------
 */
'use strict';
const net = require('net');

const bridges = new Map(); // port -> { server, getUpstream }

// Cổng cố định theo tên folder: folder số N -> basePort + N ; tên khác -> basePort + 1000 + (băm tên % 1000)
function bridgePortFor(folderName, basePort = 47100) {
  const name = String(folderName);
  if (/^\d{1,4}$/.test(name)) return basePort + parseInt(name, 10);
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return basePort + 1000 + (h % 1000);
}

// Mở đường hầm CONNECT host:port qua proxy HTTP -> socket đã thông (cùng phần dữ liệu thừa đọc lố sau header)
function httpConnect(up, host, port, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const target = `${host.includes(':') ? `[${host}]` : host}:${port}`;
    const s = net.connect(up.port, up.host);
    let buf = Buffer.alloc(0), done = false;
    const fail = (e) => { if (done) return; done = true; s.destroy(); reject(e); };
    s.setTimeout(timeoutMs, () => fail(new Error('proxy HTTP không trả lời')));
    s.on('error', fail);
    s.on('connect', () => {
      const auth = up.user || up.pass ? `Proxy-Authorization: Basic ${Buffer.from(`${up.user || ''}:${up.pass || ''}`).toString('base64')}\r\n` : '';
      s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n${auth}Proxy-Connection: keep-alive\r\n\r\n`);
    });
    const onData = (d) => {
      buf = Buffer.concat([buf, d]);
      const end = buf.indexOf('\r\n\r\n');
      if (end < 0) { if (buf.length > 16384) fail(new Error('header proxy quá dài')); return; }
      s.removeListener('data', onData);
      const status = /^HTTP\/1\.[01] (\d{3})/.exec(buf.slice(0, end).toString('latin1'));
      if (!status || status[1] !== '200') return fail(new Error(`proxy HTTP từ chối CONNECT (${status ? status[1] : '?'})`));
      done = true;
      s.setTimeout(0);
      resolve({ socket: s, rest: buf.slice(end + 4) });
    };
    s.on('data', onData);
  });
}

// 1 kết nối SOCKS5 từ Telegram: chào (không mật khẩu) -> lệnh CONNECT -> mở đường hầm qua proxy HTTP -> nối 2 đầu
function handleClient(client, getUpstream, log, authFor, health = null) {
  let stage = 0, buf = Buffer.alloc(0);
  client.setTimeout(30000, () => client.destroy());
  client.on('error', () => {});
  const reply = (code) => client.end(Buffer.from([5, code, 0, 1, 0, 0, 0, 0, 0, 0]));
  const onData = async (d) => {
    buf = Buffer.concat([buf, d]);
    if (stage === 0) {
      if (buf.length < 2 || buf.length < 2 + buf[1]) return;
      if (buf[0] !== 5) return client.destroy();
      const methods = buf.slice(2, 2 + buf[1]);
      buf = buf.slice(2 + buf[1]);
      if (methods.includes(2)) { client.write(Buffer.from([5, 2])); stage = 0.5; }   // user/pass (RFC 1929) -- Telegram gửi kèm user/pass đã lưu
      else if (methods.includes(0)) { client.write(Buffer.from([5, 0])); stage = 1; }
      else { client.end(Buffer.from([5, 0xff])); return; }
    }
    if (stage === 0.5) {
      if (buf.length < 2 || buf.length < 2 + buf[1] + 1 || buf.length < 3 + buf[1] + buf[2 + buf[1]]) return;
      const ulen = buf[1], plen = buf[2 + ulen];
      const user = buf.slice(2, 2 + ulen).toString('latin1'), pass = buf.slice(3 + ulen, 3 + ulen + plen).toString('latin1');
      buf = buf.slice(3 + ulen + plen);
      const want = authFor && authFor();
      if (want && (user !== want.user || pass !== want.pass)) { client.end(Buffer.from([1, 1])); return; }
      client.write(Buffer.from([1, 0]));
      stage = 1;
    }
    if (stage === 1) {
      if (buf.length < 5) return;
      if (buf[0] !== 5 || buf[1] !== 1) return reply(7); // chỉ hỗ trợ CONNECT
      let host, off;
      if (buf[3] === 1) { if (buf.length < 10) return; host = [...buf.slice(4, 8)].join('.'); off = 8; }
      else if (buf[3] === 3) { const n = buf[4]; if (buf.length < 5 + n + 2) return; host = buf.slice(5, 5 + n).toString('latin1'); off = 5 + n; }
      else if (buf[3] === 4) { if (buf.length < 22) return; host = buf.slice(4, 20).toString('hex').match(/.{4}/g).join(':'); off = 20; }
      else return reply(8);
      const port = buf.readUInt16BE(off);
      const early = buf.slice(off + 2);
      stage = 2;
      client.removeListener('data', onData);
      client.pause();
      const up = getUpstream();
      if (!up) { log && log(`[tg-bridge] chưa có proxy HTTP phía sau -- từ chối ${host}:${port}`); return reply(2); }
      try {
        const { socket, rest } = await httpConnect(up, host, port);
        client.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
        if (health) health(true);
        if (rest.length) client.write(rest);
        if (early.length) socket.write(early);
        client.setTimeout(0);
        socket.on('error', () => client.destroy());
        client.on('close', () => socket.destroy());
        socket.on('close', () => client.destroy());
        client.pipe(socket); socket.pipe(client);
        client.resume();
      } catch (e) {
        log && log(`[tg-bridge] ${host}:${port} -> ${e.message}`);
        reply(5);
        if (health) health(false, e.message, `${up.host}:${up.port}`);
      }
    }
  };
  client.on('data', onData);
}

function startBridge(port, getUpstream, log, auth = null) {
  const cur = bridges.get(port);
  if (cur) { cur.getUpstream = getUpstream; cur.auth = auth; return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const entry = { getUpstream, auth, server: null, fail: { streak: 0, firstAt: 0, lastErr: '', warned: false, okAt: 0 } };
    // Sức khoẻ proxy phía sau: lỗi liên tiếp >= 5 lần trong >= 30s -> cảnh báo 1 lần lên log server (Telegram đang mất mạng).
    // Không tự xoay IP ở đây: proxy dùng chung với Brave profile, xoay từ phía Telegram sẽ đổi IP của profile đang chạy.
    const health = (ok, err, upName) => {
      const f = entry.fail;
      if (ok) { if (f.warned && log) log(`[tg-bridge] 127.0.0.1:${port} -- proxy phía sau đã nối lại được.`); Object.assign(f, { streak: 0, firstAt: 0, warned: false, okAt: Date.now() }); return; }
      if (!f.streak) f.firstAt = Date.now();
      f.streak++; f.lastErr = `${upName}: ${err}`;
      if (!f.warned && f.streak >= 5 && Date.now() - f.firstAt >= 30000) { f.warned = true; if (log) log(`[tg-bridge] ⚠ 127.0.0.1:${port} -- proxy phía sau lỗi ${f.streak} lần liên tiếp từ ${Math.round((Date.now() - f.firstAt) / 1000)}s trước (${f.lastErr}). Telegram dùng cầu nối này đang MẤT MẠNG -- proxy / IP chết, cần xoay IP hoặc đổi proxy.`); }
    };
    entry.server = net.createServer((c) => handleClient(c, () => entry.getUpstream(), log, () => entry.auth, health));
    entry.server.once('error', (e) => reject(new Error(e.code === 'EADDRINUSE' ? `cổng ${port} đang bị chương trình khác dùng` : e.message)));
    entry.server.listen(port, '127.0.0.1', () => { bridges.set(port, entry); resolve(); });
  });
}

function stopBridge(port) {
  const cur = bridges.get(port);
  if (cur) { cur.server.close(); bridges.delete(port); }
}

// Tình trạng proxy phía sau của cầu nối ở cổng port -> { streak, lastErr, warned, okAt } | null (chưa mở cầu)
function bridgeHealth(port) { const e = bridges.get(port); return e ? { ...e.fail } : null; }

module.exports = { startBridge, stopBridge, bridgePortFor, httpConnect, bridgeHealth };
