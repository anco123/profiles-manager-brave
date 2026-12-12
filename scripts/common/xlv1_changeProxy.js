/**
 * scripts/xlv1_changeProxy.js
 * -----------------------------------------------------------------------
 * Đổi IP của 1 proxy XOAY (rotating) bằng cách tự nhận diện proxy hiện
 * tại của PROFILE ĐANG CHẠY (qua `proxyInfo` -- server.js tra từ
 * profiles.json và truyền vào script, xem runScriptOnProfile trong
 * server.js), rồi GỌI link reset tương ứng THẲNG từ máy (Node fetch,
 * mạng nhà -- KHÔNG qua proxy), rồi tải thử 1 trang QUA proxy (tab của
 * profile) để chắc IP mới dùng được.
 *
 * VÌ SAO KHÔNG MỞ LINK RESET BẰNG TAB CỦA PROFILE NỮA:
 * mọi tab của profile đi qua proxy. Lúc cần reset nhất là lúc IP sau
 * proxy đã chết -> tab không ra được mạng (ERR_TUNNEL_CONNECTION_FAILED,
 * mọi trang chứ không riêng link reset) -> không bao giờ gọi được link
 * reset -> IP không đổi -> lặp mãi "mở link reset thất bại". Đã thử thật:
 * gọi thẳng thì v98proxy trả {"result":"success"} và proxy sống lại.
 * (Bản trước chuyển sang browser vì sợ trang reset chặn bot -- thử thì
 * trang trả JSON thô, không chặn.)
 *
 * KHÔNG đụng gì tới config proxy trong Playwright (host:port:username:
 * password của profile giữ NGUYÊN) -- chỉ IP THẬT đứng sau đúng config
 * đó đổi. Đây là lý do cách này hoạt động được dù Playwright không cho
 * đổi proxy của 1 browser đang chạy.
 *
 * CÁCH THÊM PROXY MỚI KHI MUA THÊM:
 *   Copy nguyên 1 khối `if (...)` bên dưới, đổi proxyServer/
 *   proxyUsername/proxyPassword (đúng như đã điền vào profile lúc tạo)
 *   và resetUrl cho đúng proxy mới.
 *
 * Usage (trong main.js, gọi NGAY ĐẦU, trước khi làm gì khác):
 *   const { changeProxy } = require('common/xlv1_changeProxy');
 *   await changeProxy(context, proxyInfo, log); // context + proxyInfo đều đã có sẵn trong main.js
 * -----------------------------------------------------------------------
 */

function getProxyResetUrl(proxyServer, proxyUsername, proxyPassword) {
  // sp07v2-01.v98proxy.xyz:37185:sp07v2-37185:UXWUG
  // (proxyServer lưu dạng "http://host:port" -- xem parseProxyLine() trong server.js)
  if (
    proxyServer === 'http://sp07v2-02.v98proxy.xyz:37238' &&
    proxyUsername === 'sp07v2-37238' &&
    proxyPassword === 'WNFET'
  ) {
    return 'https://v98proxy.xyz/sp07v2/37238-CKGPEMMEOL';
  }

  // s1.poolviettel.com:20001:ip2daae09ae:V0iKO3XJ3fJl (ip2.vn) -- Telegram Portable gắn với profile cũng đi qua proxy này (cầu nối),
  // xoay IP ở đây thì Telegram cũng đổi IP theo
  if (
    proxyServer === 'http://s1.poolviettel.com:20001' &&
    proxyUsername === 'ip2daae09ae' &&
    proxyPassword === 'V0iKO3XJ3fJl'
  ) {
    return 'https://api.ip2.vn/v1/rotate?key=ip2_69607bdf8953';
  }

  // s1.poolviettel.com:20004:ip27fd26e3d:dM0YwIuIuOf7 (ip2.vn, Viettel) -- thay cho 20001 từ 05/12/2026
  if (
    proxyServer === 'http://s1.poolviettel.com:20004' &&
    proxyUsername === 'ip27fd26e3d' &&
    proxyPassword === 'dM0YwIuIuOf7'
  ) {
    return 'https://api.ip2.vn/v1/rotate?key=ip2_8263e7ee398a';
  }

  // s2.poolviettel.com:20006:ip2971b055a:d3tKF6jA_ce8 (ip2.vn, Viettel) -- thay cho 20004 từ 10/12/2026
  if (
    proxyServer === 'http://s2.poolviettel.com:20006' &&
    proxyUsername === 'ip2971b055a' &&
    proxyPassword === 'd3tKF6jA_ce8'
  ) {
    return 'https://api.ip2.vn/v1/rotate?key=ip2_be0972a715e7';
  }

  // s1.poolviettel.com:20006:ip2f3bb57cb:ajAwjaiJhQlx (ip2.vn, Viettel) -- thêm 12/12/2026 (chạy song song với s2...:20006)
  if (
    proxyServer === 'http://s1.poolviettel.com:20006' &&
    proxyUsername === 'ip2f3bb57cb' &&
    proxyPassword === 'ajAwjaiJhQlx'
  ) {
    return 'https://api.ip2.vn/v1/rotate?key=ip2_daf0df1836e0';
  }


  // if (
  //   proxyServer === 'http://sp07v2-03.v98proxy.xyz:37565' &&
  //   proxyUsername === 'sp07v2-37565' &&
  //   proxyPassword === 'QRFWZ'
  // ) {
  //   return 'https://v98proxy.xyz/sp07v2/37565-IJGUTGBQTE';
  // }
  // Mua thêm proxy: copy khối if ở trên, đổi cả 3 giá trị cho đúng
  // proxy mới (đúng như đã điền vào profile) + resetUrl mới, VD:
  // if (
  //   proxyServer === 'http://<host mới>:<port mới>' &&
  //   proxyUsername === '<user mới>' &&
  //   proxyPassword === '<pass mới>'
  // ) {
  //   return '<reset link mới>';
  // }

  return null;
}

// Mở THẬT link reset bằng 1 tab riêng (không phải page chính) -- xem
// lý do ở đầu file. Chỉ log lại phản hồi (nếu đọc được) để dễ theo dõi,
// KHÔNG quyết định gì dựa vào đó -- việc IP mới đã dùng được hay chưa
// giờ xác nhận hoàn toàn bằng bước checkNetworkOnce() (tải thử 1 trang)
// ở dưới, đúng như yêu cầu.
// Gọi link reset THẲNG từ máy (Node fetch, mạng nhà) -- KHÔNG qua tab của profile. Tab của profile bắt buộc đi qua proxy, mà lúc cần
// reset nhất chính là lúc IP sau proxy đã chết (ERR_TUNNEL_CONNECTION_FAILED) -> gọi qua proxy thì không bao giờ tới được trang reset,
// changeProxy lặp mãi. Trang reset của v98proxy trả JSON thô, không chặn bot, nên không cần trình duyệt.
// `context` giữ trong tham số cho khỏi đổi chỗ gọi, không dùng tới.
// Số giây nhà cung cấp bắt chờ trước lần xoay kế tiếp, đọc từ phản hồi JSON của link reset (ip2.vn: "next_allowed_in": 180 --
// xoay xong phải đợi 180s mới xoay lại được). Không có trường nào như vậy (VD v98proxy trả {"result":"success"}) -> null.
function nextAllowedSecFrom(bodyText) {
  let j; try { j = JSON.parse(bodyText); } catch (_) { return null; }
  if (!j || typeof j !== 'object') return null;
  for (const k of ['next_allowed_in', 'retry_after', 'wait', 'wait_seconds', 'cooldown']) {
    const v = Number(j[k]);
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

// Trả { nextAllowedSec } (null nếu trang reset không nói). Lỗi -> throw, err.nextAllowedSec = số giây phải chờ nếu trang reset có nói
// (VD bị từ chối vì xoay quá sớm).
async function openResetLink(context, resetUrl, proxyServer, log, timeoutMs = 45000) { // ip2.vn xoay mất 12-20s+ -- 20s từng bị cắt ngang
  let nextAllowedSec = null;
  try {
    const response = await fetch(resetUrl, { signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': 'Mozilla/5.0' } });
    let bodyText = '';
    try { bodyText = (await response.text()).replace(/\s+/g, ' ').trim(); } catch (_) {} // body không đọc được -- chỉ là log tham khảo
    nextAllowedSec = nextAllowedSecFrom(bodyText);
    if (log) log(`[changeProxy] "${proxyServer}" -- gọi link reset (thẳng, không qua proxy) xong (HTTP ${response.status})${bodyText ? `: ${bodyText.slice(0, 200)}` : ''}`);
    if (!response.ok) throw new Error(`trang reset trả HTTP ${response.status}`);
    // HTTP 200 nhưng JSON báo không thành công (VD {"ok":false,...}) -> coi là thất bại
    try { const j = JSON.parse(bodyText); if (j && (j.ok === false || j.success === false)) throw new Error('trang reset báo không thành công'); } catch (e) { if (e.message === 'trang reset báo không thành công') throw e; }
    let json = null; try { json = JSON.parse(bodyText); } catch (_) { /* không phải JSON */ }
    return { nextAllowedSec, json };
  } catch (err) {
    const reason = err.name === 'TimeoutError' ? `quá ${timeoutMs}ms không phản hồi` : (err.cause && err.cause.message) || err.message;
    if (log) log(`[changeProxy] "${proxyServer}" -- gọi link reset thất bại: ${reason}`);
    err.nextAllowedSec = nextAllowedSec;
    throw err;
  }
}

// Xác nhận mạng đã sống qua context (đúng proxy vừa đổi) -- và QUAN
// TRỌNG HƠN, xác nhận nó THỰC SỰ TỐT chứ không chỉ "có phản hồi".
//
// Bản đầu tiên chỉ vào https://example.org/ (vài trăm byte) -- quá nhẹ,
// mạng yếu vẫn tải xong dễ dàng, không phản ánh đúng "có tốt hay
// không". Bản thứ hai đổi sang tải 300KB từ endpoint đo tốc độ của
// Cloudflare rồi tính KB/s -- gặp đúng vấn đề NGƯỢC LẠI: nhiều proxy/
// ISP xử lý traffic tới domain "speedtest" khác hẳn traffic bình
// thường (route riêng, giới hạn riêng), nên endpoint đó có thể báo
// "kém" dù duyệt web bình thường (đã tự tay thử tinhte.vn) vẫn mượt.
//
// Bản này: tải THẬT 1 trang web bình thường, phổ biến, không có bot-
// detection/CAPTCHA để lo (Wikipedia -- CDN toàn cầu cực ổn định,
// không bị chặn ở hầu hết mọi nơi, kích thước 1 trang vừa phải), rồi
// chỉ đánh giá bằng ĐÚNG tiêu chí đơn giản, thực tế: "trang có tải
// XONG (đủ nội dung thật, không phải trang chặn/rỗng) TRONG thời gian
// cho phép hay không" -- không tính KB/s, không phụ thuộc 1 công thức
// nào cả, đúng cách 1 người bình thường tự đánh giá "mạng có mượt
// không" khi thử load 1 trang.
async function checkNetworkOnce(context, log, timeoutMs = 20000, opts = {}) {
  const {
    url = 'https://www.wikipedia.org/',
    minContentLength = 10_000, // trang thật của Wikipedia luôn > mức này -- lọc trường hợp 1 trang chặn/rỗng trả về "thành công" giả
    proxyInfo = null,
  } = opts;

  // Có proxyInfo (mọi chỗ gọi trong file này) -> tải trang thử NGOÀI trình duyệt: request riêng của Playwright đi qua ĐÚNG proxy của profile,
  // không mở tab, không ghi lịch sử / cookie / cache vào profile, không cướp focus cửa sổ (bản cũ mở 1 tab wikipedia.org mỗi lần chạy).
  // Cùng proxy với trình duyệt nên mạng tốt / chết y như trình duyệt thấy. Proxy socks5 có mật khẩu (request của Playwright không hỗ trợ) -> tab như cũ.
  if (proxyInfo && proxyInfo.proxyServer) {
    const px = pxOf(proxyInfo);
    if (!(px.type === 'socks5' && px.user)) {
      const { request } = require('playwright');
      const server = /^[a-z0-9]+:\/\//i.test(proxyInfo.proxyServer) ? proxyInfo.proxyServer : `http://${proxyInfo.proxyServer}`;
      let api = null;
      try {
        api = await request.newContext({ proxy: { server, username: px.user || undefined, password: px.pass || undefined }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' });
        const startedAt = Date.now();
        const res = await api.get(url, { timeout: timeoutMs });
        const body = await res.text();
        const elapsedMs = Date.now() - startedAt;
        if (!res.ok()) { if (log) log(`[changeProxy] Kiểm tra mạng: HTTP ${res.status()} -- coi như chưa có mạng.`); return false; }
        if (body.length < minContentLength) { if (log) log(`[changeProxy] Kiểm tra mạng: tải xong trong ${elapsedMs}ms nhưng nội dung chỉ ${body.length} ký tự (dưới ngưỡng ${minContentLength}) -- nghi trang chặn của proxy.`); return false; }
        if (log) log(`[changeProxy] Kiểm tra mạng (qua proxy, không mở tab): tải xong trang thử (${body.length} ký tự) trong ${elapsedMs}ms -- kết nối tốt.`);
        return true;
      } catch (err) {
        if (log) log(`[changeProxy] Kiểm tra mạng (qua proxy, không mở tab): không tải xong trong ${timeoutMs}ms (${String(err.message).split('\n')[0]}) -- coi là không ổn định.`);
        return false;
      } finally {
        if (api) await api.dispose().catch(() => {});
      }
    }
  }

  const checkTab = await context.newPage();
  try {
    const startedAt = Date.now();
    // waitUntil: 'load' -- đợi tải xong CẢ ảnh/CSS, không chỉ HTML thô
    // (domcontentloaded), để phản ánh đúng trải nghiệm "trang mượt hay
    // không" như khi tự tay mở trang xem.
    // goto GỐC của Playwright (bỏ qua lớp canh mạng installNetGuard bên dưới -- không thì trang thử lỗi lại gọi xoay IP, vòng lặp)
    const response = await Object.getPrototypeOf(checkTab).goto.call(checkTab, url, { timeout: timeoutMs, waitUntil: 'load' });
    const elapsedMs = Date.now() - startedAt;

    if (!response || !response.ok()) {
      if (log) log(`[changeProxy] Kiểm tra mạng: HTTP ${response ? response.status() : 'không có phản hồi'} -- coi như chưa có mạng.`);
      return false;
    }

    const contentLength = (await checkTab.content()).length;
    if (contentLength < minContentLength) {
      if (log) log(`[changeProxy] Kiểm tra mạng: trang tải xong trong ${elapsedMs}ms nhưng nội dung chỉ ${contentLength} ký tự (dưới ngưỡng ${minContentLength}) -- nghi ngờ đây là trang chặn của proxy/captive portal, không phải trang thật.`);
      return false;
    }

    if (log) log(`[changeProxy] Kiểm tra mạng: tải xong trang thử (${contentLength} ký tự) trong ${elapsedMs}ms -- kết nối tốt.`);
    return true;
  } catch (err) {
    // Không tải xong trong timeoutMs (chậm/đứt giữa chừng), DNS fail,
    // proxy từ chối kết nối... -- log lại URL/tiêu đề trang hiện tại
    // nếu tab còn sống, để biết đang thấy gì thay vì đoán mò.
    let diag = '';
    try {
      const currentUrl = checkTab.url();
      const title = await checkTab.title();
      diag = ` [trang đang thấy: url="${currentUrl}" title="${title}"]`;
    } catch (_) {
      // tab đã hỏng hẳn -- bỏ qua, không có gì thêm để log
    }
    if (log) log(`[changeProxy] Kiểm tra mạng: không tải xong trong ${timeoutMs}ms (${err.message}) -- coi là không ổn định.${diag}`);
    return false;
  } finally {
    await checkTab.close().catch(() => {});
  }
}

// ===================================================================================================================
// XOAY IP CÓ KIỂM TRA + "ĐÈN GIAO THÔNG" THEO PROXY (bản 12/2026)
//   Mỗi lần xoay: đo IP THẬT qua proxy (đi từ Node như nút 🌐, web không thấy gì) trước và sau, rồi mới tin.
//   IP mới bị coi là HỎNG -> chờ hết thời gian chờ của nhà cung cấp rồi xoay tiếp, khi:
//     - không đo được IP (proxy / IP mới chết, không ra được mạng)
//     - trùng IP trước khi xoay (không đổi, hoặc nhà cung cấp trả về IP cũ khi xoay dồn dập)
//     - trùng IP THẬT của máy (proxy lộ IP nhà)
//     - trùng 1 trong vài IP tốt vừa dùng gần đây / IP đã bị đánh dấu hỏng
//     - link xoay tự báo ip == previous_ip (ip2.vn)
//     - IP mới đo được nhưng tải trang thử không được (checkNetworkOnce)
//   Tối đa PROXY_MAX_ROTATE lần (.env, mặc định 10) -- hết mà chưa có IP tốt thì ném lỗi, profile DỪNG (không chạy bằng IP xấu).
//
//   PROFILE NÀO MỞ LÊN CŨNG XOAY (không dùng ké IP của profile đang chạy). Chỉ bỏ qua khi CHÍNH profile đó đã xoay trong lần chạy
//   này rồi (VD main.js gọi changeProxy lần 2 sau bước xoay sẵn của server) -- không thì phải chờ thêm 3 phút vô ích.
//
//   ĐÈN GIAO THÔNG (mỗi proxy 1 đèn, chung cho mọi profile đang mở trên proxy đó -- giữ trong globalThis của process server):
//     - Profile mới mở: CHẶN mạng của riêng nó, chờ hết thời gian chờ của nhà cung cấp. Các profile khác vẫn chạy bằng IP cũ.
//     - Ngay trước khi gọi link xoay -> ĐÈN ĐỎ cho cả proxy:
//         * mọi thao tác (click, gõ, cuộn, chuột, phím, mở trang...) của mọi profile trên proxy đứng chờ ở đèn -- chặn ở tầng
//           Playwright phía Node (prototype Locator/Frame/Page/Mouse/Keyboard), script không phải sửa gì, không chèn gì vào trang
//         * request của các trang bị GIỮ LẠI (context.route), không bị cắt -- trang chỉ thấy tải chậm
//     - IP mới đạt -> ĐÈN XANH: request đang giữ đi tiếp bằng IP mới, thao tác chạy tiếp đúng chỗ đang dừng.
//     - Giữa 2 lần xoay (IP vừa xoay chưa đạt nhưng vẫn ra mạng được) -> tạm xanh, để profile khác chạy tiếp trong lúc chờ.
//     - Đèn đỏ quá PM_GATE_MAX_SEC (.env, mặc định 300s) -> thao tác đang chờ ném lỗi rõ ràng, request đang giữ bị huỷ.
//     - Request của trang lỗi kiểu MẤT PROXY (ERR_PROXY_/TUNNEL_/SOCKS_CONNECTION_FAILED) mà không phải do mình đang xoay ->
//       đèn đỏ, kiểm tra mạng, chết thì xoay (chỉ kiểm tra khi thấy lỗi, không kiểm tra trước mỗi thao tác).
//     - Đèn chỉ có tác dụng trong 1 server -- 2 máy dùng chung 1 proxy thì không biết nhau.
//   opts.force = bắt buộc xoay (VD x.com chặn IP hiện tại / mạng chết): IP hiện tại bị đánh dấu hỏng, đèn đỏ ngay.
//
//   Thử trường hợp IP chết: tạo file data/FAKE_DEAD_NET (nội dung = số lần, mặc định 2) -> N lần xoay đầu của mỗi lần gọi
//   changeProxy bị coi như IP mới chết. Thử xong XOÁ file.
// ===================================================================================================================
const nodePath = require('path');
const nodeFs = require('fs');

const STATE = (globalThis.__pmProxyState = globalThis.__pmProxyState || { proxies: new Map(), homeIp: null, homeAt: 0 });
// Dùng chung qua các lần nạp lại module (server xoá require cache mỗi lần chạy): cờ "được đi qua đèn" cho code của chính
// changeProxy (tab kiểm tra mạng dự phòng), để nó không tự chờ đèn do chính nó bật đỏ.
const GATE_G = (globalThis.__pmGateGlobal = globalThis.__pmGateGlobal || { bypass: new (require('async_hooks').AsyncLocalStorage)() });
const FAKE_DEAD_FILE = nodePath.join(__dirname, '..', '..', 'data', 'FAKE_DEAD_NET');
const RECENT_KEEP = 3;      // nhớ 3 IP tốt gần nhất của mỗi proxy
const BANNED_TTL = 6 * 3600e3; // IP đánh dấu hỏng: tránh trong 6 giờ
const gateMaxMs = () => (parseInt(process.env.PM_GATE_MAX_SEC, 10) || 300) * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const keyOf = (pi) => `${pi.proxyServer}|${pi.proxyUsername || ''}`;
function stateOf(pi) {
  const k = keyOf(pi);
  if (!STATE.proxies.has(k)) STATE.proxies.set(k, { lock: Promise.resolve(), nextAllowedAt: 0, goodIp: null, goodAt: 0, coolMs: 0, recent: [], banned: new Map(), active: new Map() });
  const s = STATE.proxies.get(k);
  if (!s.gate) s.gate = { red: false, since: 0, reason: '', p: Promise.resolve(), release: () => {}, seq: 0 };
  if (!s.ctxs) s.ctxs = new Map(); // BrowserContext -> { profileId, name, log } -- mọi profile đang mở trên proxy này
  return s;
}
function withLock(st, fn) {
  const job = st.lock.then(fn, fn);
  st.lock = job.catch(() => {});
  return job;
}
function fakeDeadCount() {
  try { const n = parseInt(nodeFs.readFileSync(FAKE_DEAD_FILE, 'utf8').trim(), 10); return Number.isFinite(n) && n >= 0 ? n : 2; } catch (_) { return 0; }
}
function pxOf(pi) { // proxyInfo -> { type, host, port, user, pass } cho checkIp
  const u = new URL(/^[a-z0-9]+:\/\//i.test(pi.proxyServer) ? pi.proxyServer : `http://${pi.proxyServer}`);
  return { type: /^socks/i.test(u.protocol) ? 'socks5' : 'http', host: u.hostname, port: parseInt(u.port, 10) || 80, user: pi.proxyUsername || decodeURIComponent(u.username || ''), pass: pi.proxyPassword || decodeURIComponent(u.password || '') };
}
async function measureIp(pi) { // -> { ip, city, country } | { error }
  try { const { checkIp } = require('../telv/telv_checkIp'); const r = await checkIp(pxOf(pi), { timeoutMs: 15000 }); return r; } catch (e) { return { error: e.message }; }
}
async function homeIp() { // IP thật của máy (đi thẳng, không proxy) -- nhớ 10 phút
  if (STATE.homeIp && Date.now() - STATE.homeAt < 600e3) return STATE.homeIp;
  for (const u of ['https://api.ipify.org', 'https://ipinfo.io/ip']) {
    try { const t = (await (await fetch(u, { signal: AbortSignal.timeout(8000) })).text()).trim(); if (/^[\d.:a-f]+$/i.test(t)) { STATE.homeIp = t; STATE.homeAt = Date.now(); return t; } } catch (_) { /* thử trang sau */ }
  }
  return STATE.homeIp; // không đo được -> dùng giá trị cũ (nếu có)
}
const isBanned = (st, ip) => { const t = st.banned.get(ip); return !!t && Date.now() - t < BANNED_TTL; };
const ipText = (m) => (m && m.ip ? `${m.ip}${m.city ? ` (${m.city})` : ''}` : `không đo được${m && m.error ? ` -- ${m.error}` : ''}`);

// Chặn / bỏ chặn MỌI request của profile MỚI MỞ (trong lúc chưa có IP tốt) -- request bị huỷ ngay
async function blockNet(context) {
  if (!context || context.__pmNetBlocked) return;
  context.__pmNetBlocker = (route) => route.abort('internetdisconnected').catch(() => {});
  context.__pmNetBlocked = true;
  await context.route('**/*', context.__pmNetBlocker).catch(() => { context.__pmNetBlocked = false; });
}
async function unblockNet(context) {
  if (!context || !context.__pmNetBlocked) return;
  context.__pmNetBlocked = false;
  await context.unroute('**/*', context.__pmNetBlocker).catch(() => {});
}

// ---- Đèn ---------------------------------------------------------------------------------------------------------
// Chờ đèn xanh. Đỏ quá PM_GATE_MAX_SEC -> ném lỗi (không treo vô hạn).
async function waitGreen(st) {
  if (!st.gate.red) return;
  const left = st.gate.since + gateMaxMs() - Date.now();
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`[đèn proxy] Mạng của proxy bị dừng quá ${gateMaxMs() / 1000}s (${st.gate.reason}) -- dừng thao tác, không chờ tiếp.`)), Math.max(0, left)); });
  try { await Promise.race([st.gate.p, timeout]); } finally { clearTimeout(t); }
}
// GIỮ request của 1 profile đang chạy tới khi đèn xanh (đi tiếp bình thường), quá hạn thì huỷ
async function holdNet(context, st) {
  if (!context || context.__pmNetHeld || context.__pmNetBlocked) return;
  context.__pmNetHeld = true;
  context.__pmNetHolder = async (route) => {
    try { await waitGreen(st); } catch (_) { return route.abort('internetdisconnected').catch(() => {}); }
    return route.fallback().catch(() => {});
  };
  await context.route('**/*', context.__pmNetHolder).catch(() => { context.__pmNetHeld = false; });
}
async function releaseNet(context) {
  if (!context || !context.__pmNetHeld) return;
  context.__pmNetHeld = false;
  await context.unroute('**/*', context.__pmNetHolder).catch(() => {});
}
// Bật đỏ cho cả proxy: giữ request của mọi profile đang mở trên proxy (profile đang bị chặn hẳn thì thôi)
async function gateRed(st, reason, L) {
  if (!st.gate.red) {
    st.gate.red = true; st.gate.since = Date.now(); st.gate.reason = reason; st.gate.seq++;
    st.gate.p = new Promise((r) => { st.gate.release = r; });
  } else st.gate.reason = reason;
  const live = [...st.ctxs.entries()].filter(([c]) => !c.__pmClosed);
  await Promise.all(live.map(([c]) => holdNet(c, st)));
  const names = live.filter(([c]) => !c.__pmNetBlocked).map(([, v]) => v.name);
  if (L) L(`ĐÈN ĐỎ (${reason})${names.length ? ` -- tạm dừng thao tác + giữ request của: ${names.join(', ')}` : ''}.`);
}
async function gateGreen(st, L) {
  const wasRed = st.gate.red;
  if (wasRed) { st.gate.red = false; st.gate.release(); }
  await Promise.all([...st.ctxs.keys()].map((c) => releaseNet(c)));
  if (wasRed && L) L(`ĐÈN XANH sau ${Math.round((Date.now() - st.gate.since) / 1000)}s -- các profile trên proxy chạy tiếp.`);
}

// Chặn thao tác ở tầng Playwright (phía Node): trước mỗi thao tác, hỏi đèn của context đó. Vá prototype 1 lần cho cả process.
const GATED = {
  Locator: ['click', 'dblclick', 'fill', 'type', 'pressSequentially', 'press', 'hover', 'check', 'uncheck', 'setChecked', 'tap', 'selectOption', 'setInputFiles', 'focus', 'dragTo', 'scrollIntoViewIfNeeded', 'clear', 'selectText', 'dispatchEvent'],
  Frame: ['goto', 'click', 'dblclick', 'fill', 'type', 'press', 'hover', 'check', 'uncheck', 'setChecked', 'tap', 'selectOption', 'setInputFiles', 'focus', 'dragAndDrop'],
  Page: ['reload', 'goBack', 'goForward'], // page.goto / page.click... đi qua Frame ở trên
  Mouse: ['click', 'dblclick', 'down', 'up', 'move', 'wheel'],
  Keyboard: ['down', 'up', 'press', 'type', 'insertText'],
};
function patchActions(page) {
  let protos;
  try {
    protos = {
      Locator: [Object.getPrototypeOf(page.locator('html')), (o) => o.page().context()],
      Frame: [Object.getPrototypeOf(page.mainFrame()), (o) => o.page().context()],
      Page: [Object.getPrototypeOf(page), (o) => o.context()],
      Mouse: [Object.getPrototypeOf(page.mouse), (o) => o._page && o._page.context()],
      Keyboard: [Object.getPrototypeOf(page.keyboard), (o) => o._page && o._page.context()],
    };
  } catch (_) { return; }
  for (const [kind, [proto, ctxOf]] of Object.entries(protos)) {
    if (!proto || proto.__pmGated) continue;
    proto.__pmGated = true;
    for (const name of GATED[kind]) {
      const orig = proto[name];
      if (typeof orig !== 'function') continue;
      proto[name] = async function gatedAction(...args) {
        let ctx = null; try { ctx = ctxOf(this); } catch (_) { /* không lấy được context -- cho qua */ }
        if (ctx && ctx.__pmGateWait && !GATE_G.bypass.getStore()) await ctx.__pmGateWait(`${kind}.${name}`);
        return orig.apply(this, args);
      };
    }
  }
}

// context: BrowserContext của profile đang chạy. proxyInfo: do server.js truyền vào script (proxyServer, proxyUsername,
// proxyPassword, resetUrl, profileId, profileName). opts: { force, checkTimeoutMs = 20000, retryDelayMs = 40000, maxRotations }
// -> { ip, reused } khi xong; ném lỗi khi hết số lần xoay mà vẫn chưa có IP tốt.
async function changeProxy(context, proxyInfo, log, opts = {}) {
  const { proxyServer, proxyUsername, proxyPassword, profileName, profileId } = proxyInfo || {};
  const tag = profileName || profileId ? `[${profileName || profileId}] ` : ''; // nhiều profile chạy song song -- gắn tên vào log
  const L = (msg) => { if (log) log(`${tag}[changeProxy] ${msg}`); };
  const who = profileName || profileId || 'profile';

  if (!proxyServer) { L('Profile này chưa gán proxy nào (proxyServer rỗng) -- bỏ qua bước đổi IP.'); return { ip: null, skipped: true }; }
  // Ưu tiên link reset đi kèm dòng proxy trong "Danh sách proxy" (server.js truyền vào proxyInfo.resetUrl) -- không có thì tra bảng trên
  const resetUrl = (proxyInfo && proxyInfo.resetUrl) || getProxyResetUrl(proxyServer, proxyUsername, proxyPassword);
  if (!resetUrl) {
    const msg = `Không nhận diện được proxy (${proxyServer} / user="${proxyUsername}") -- kiểm tra lại xlv1_changeProxy.js, có thể đây là proxy mới chưa được thêm vào getProxyResetUrl().`;
    L(msg);
    throw new Error(`[changeProxy] ${msg}`);
  }
  const { force = false, checkTimeoutMs = 20000, retryDelayMs = 40000 } = opts;
  const maxRotations = opts.maxRotations || parseInt(process.env.PROXY_MAX_ROTATE, 10) || 10;
  const st = stateOf(proxyInfo);
  // Nhà cung cấp báo số giây phải chờ (VD 429 "retry_after": 96) -> chờ đúng số đó + ngẫu nhiên 3-5s rồi xoay. Không báo số (lỗi mạng, 404...)
  // -> chờ retryDelayMs (40s).
  const waitFor = (sec) => (Number.isFinite(sec) && sec > 0 ? sec * 1000 + 3000 + Math.floor(Math.random() * 2001) : retryDelayMs);
  const chk = (m) => L(m.replace(/^\[changeProxy\] /, ''));

  // Trình duyệt của profile bị đóng giữa chừng (tắt tay / server đóng) trong lúc đang chờ xoay -> DỪNG, không gọi link xoay:
  // xoay cho 1 profile đã đóng là xoay vô ích, còn bắt các profile khác trên proxy phải chờ thêm ~3 phút của nhà cung cấp.
  let closed = !!(context && context.__pmClosed);
  const onClose = () => { closed = true; };
  if (context && typeof context.once === 'function') context.once('close', onClose);
  const isGone = () => {
    if (closed || (context && context.__pmClosed)) return true;
    try { const b = context && context.browser && context.browser(); if (b && !b.isConnected()) return true; } catch (_) { /* bỏ qua */ }
    return false;
  };
  const stopIfGone = (where) => {
    if (!isGone()) return;
    L(`Trình duyệt của ${who} đã đóng (${where}) -- BỎ xoay IP, trả đèn cho các profile khác.`);
    throw new Error(`[changeProxy] Trình duyệt của ${who} đã đóng -- bỏ xoay IP`);
  };
  // Ngủ từng quãng ngắn, đóng trình duyệt là dừng ngay
  const sleepWatch = async (ms, where) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { stopIfGone(where); await sleep(Math.min(2000, end - Date.now())); }
    stopIfGone(where);
  };
  const detach = () => { if (context && typeof context.off === 'function') context.off('close', onClose); };

  // Chính profile này đã xoay ở đầu lần chạy này (VD main.js gọi lại sau bước xoay sẵn của server) -> trả về NGAY, KHÔNG xếp hàng
  // vào khoá: khoá có thể đang bị profile khác giữ trong lúc chờ 3 phút của nhà cung cấp -- xếp hàng thì profile này đứng im 3 phút.
  if (!force && profileId && st.active.has(profileId) && !fakeDeadCount()) {
    L(`${who} đã xoay IP ở đầu lần chạy này rồi -- không xoay lại.`);
    detach();
    return { ip: st.goodIp, reused: true };
  }

  return withLock(st, async () => {
    stopIfGone('lúc tới lượt xoay');
    let fakeLeft = fakeDeadCount();
    if (fakeLeft) L(`[FAKE_DEAD_NET] Đang giả lập: ${fakeLeft} lần xoay đầu coi như IP mới chết (xoá data/FAKE_DEAD_NET để tắt).`);
    const home = await homeIp();
    let before = await measureIp(proxyInfo);
    L(`IP hiện tại của proxy: ${ipText(before)}${home ? ` · IP thật của máy: ${home}` : ''}`);

    // ---- Chính profile này đã xoay trong lần chạy này rồi (VD main.js gọi lại sau bước xoay sẵn của server) -> không xoay lại
    if (!force && !fakeLeft && profileId && st.active.has(profileId)) {
      L(`${who} đã xoay IP ở đầu lần chạy này rồi -- không xoay lại.`);
      return { ip: before.ip || null, reused: true };
    }
    if (force && before.ip) { st.banned.set(before.ip, Date.now()); L(`Bắt buộc xoay: đánh dấu IP ${before.ip} là hỏng (không nhận lại trong ${BANNED_TTL / 3600e3} giờ).`); }

    // Profile MỚI MỞ (chưa chạy gì): chặn hẳn mạng của nó, các profile khác chạy tiếp tới lúc gọi link xoay.
    // Bắt buộc xoay (mạng chết / IP bị chặn): đỏ ngay cho cả proxy -- IP hiện tại đã không dùng được.
    if (!force) { await blockNet(context); L('Đã CHẶN mạng của profile này cho tới khi có IP mới đạt.'); }
    else await gateRed(st, `${who}: IP hiện tại hỏng, đang xoay`, L);
    try {
      let cooldownHits = 0;
      for (let attempt = 1; attempt <= maxRotations; attempt++) {
        const wait = st.nextAllowedAt - Date.now();
        if (wait > 0) {
          const others = [...st.ctxs.values()].filter((v) => v.profileId !== profileId).map((v) => v.name);
          L(`Lần ${attempt}: chờ ${Math.ceil(wait / 1000)}s (thời gian chờ giữa 2 lần xoay của nhà cung cấp) rồi mới xoay${others.length && !st.gate.red ? ` -- trong lúc chờ ${others.join(', ')} vẫn chạy bằng IP cũ` : ''}...`);
          await sleepWatch(wait, 'trong lúc chờ nhà cung cấp');
        }
        stopIfGone('trước khi gọi link xoay');
        await gateRed(st, `${who} đang xoay IP`, L);
        L(`Lần ${attempt}/${maxRotations}: gọi link xoay...`);
        let r;
        try {
          r = await openResetLink(context, resetUrl, proxyServer, chk);
        } catch (err) {
          st.nextAllowedAt = Date.now() + waitFor(err && err.nextAllowedSec);
          // Bị từ chối vì CHƯA HẾT thời gian chờ (nhà cung cấp báo số giây) -- chưa xoay gì cả, không tính là 1 lần xoay (tối đa 10 lần như vậy)
          const cooldownOnly = err && err.nextAllowedSec > 0 && cooldownHits++ < 10;
          L(cooldownOnly
            ? `Lần ${attempt}: nhà cung cấp bảo chờ ${err.nextAllowedSec}s -- chờ ${Math.round((st.nextAllowedAt - Date.now()) / 1000)}s rồi xoay (không tính là 1 lần).`
            : `Lần ${attempt}: gọi link xoay thất bại -- sẽ thử lại sau ${Math.round((st.nextAllowedAt - Date.now()) / 1000)}s.`);
          // Không rõ proxy đã đổi hay chưa -- so với IP đã lưu TRƯỚC khi xoay (before). Link xoay có thể quá giờ / báo lỗi mà nhà cung cấp
          // VẪN xoay (12/12/2026: lần 1 quá 45s không phản hồi, lần 2 bị 429 "chờ 96s" = lần 1 thật ra đã xoay). Lỗi không phải cooldown thì
          // đo vài lần (IP đổi sau vài giây). IP đã khác IP cũ + không phải IP nhà / IP hỏng / IP vừa dùng -> coi như ĐÃ XOAY, đi kiểm tra tiếp.
          let now = { error: 'chưa đo' };
          for (const ms of err && err.nextAllowedSec > 0 ? [0] : [3000, 6000]) {
            if (ms) await sleep(ms);
            now = await measureIp(proxyInfo);
            if (now.ip && before.ip && now.ip !== before.ip) break;
          }
          const rotatedAnyway = now.ip && before.ip && now.ip !== before.ip && now.ip !== home && !isBanned(st, now.ip) && !st.recent.includes(now.ip);
          if (rotatedAnyway) {
            L(`Lần ${attempt}: link xoay báo lỗi nhưng IP ĐÃ ĐỔI (${ipText(before)} -> ${ipText(now)}) -- coi như đã xoay, kiểm tra IP mới.`);
            r = { nextAllowedSec: err && err.nextAllowedSec, json: null };
          } else {
            if (cooldownOnly) attempt--;
            if (now.ip && now.ip !== home && !isBanned(st, now.ip)) { L(`IP lúc này ${ipText(now)} vẫn ra mạng -- tạm xanh trong lúc chờ.`); await gateGreen(st, L); }
            continue;
          }
        }
        // KHÔNG chờ trước theo "next_allowed_in" (ip2.vn luôn báo 180s sau khi xoay xong -- chờ đủ thì profile sau mất ~3 phút): lần xoay
        // sau cứ gọi luôn, nhà cung cấp từ chối (429 retry_after) thì mới chờ đúng số giây nó báo + 3-5s (nhánh catch ở trên).
        st.coolMs = Number.isFinite(r.nextAllowedSec) && r.nextAllowedSec > 0 ? r.nextAllowedSec * 1000 : 0; // chỉ để tham khảo
        st.nextAllowedAt = 0;

        // IP đổi sau vài giây -- đo lại tới khi khác IP cũ (tối đa ~17s)
        let after = { error: 'chưa đo' };
        for (const ms of opts.ipPollMs || [2000, 5000, 10000]) {
          await sleep(ms);
          after = await measureIp(proxyInfo);
          if (after.ip && after.ip !== before.ip) break;
        }
        if (fakeLeft > 0) { fakeLeft--; after = { error: '[FAKE_DEAD_NET] giả lập IP mới chết' }; }

        let bad = '';
        if (!after.ip) bad = `không đo được IP qua proxy (${after.error}) -- IP mới chết / không ra được mạng`;
        else if (home && after.ip === home) bad = `IP ${after.ip} TRÙNG IP THẬT của máy -- proxy đang lộ IP nhà`;
        else if (before.ip && after.ip === before.ip) bad = `IP vẫn là ${after.ip} -- không đổi / quay về IP cũ`;
        else if (isBanned(st, after.ip)) bad = `IP ${after.ip} đã bị đánh dấu hỏng trước đó`;
        else if (st.recent.includes(after.ip)) bad = `IP ${after.ip} vừa dùng gần đây`;
        else if (r.json && r.json.ip && r.json.previous_ip && r.json.ip === r.json.previous_ip) bad = `link xoay báo ip = previous_ip (${r.json.ip}) -- không đổi`;
        if (bad) {
          L(`Lần ${attempt}: CHƯA ĐẠT -- ${bad}.`);
          // Vẫn ra mạng được bằng IP không phải IP nhà (chỉ là trùng / vừa dùng) -> tạm xanh cho profile khác trong lúc chờ xoay lại
          if (after.ip && after.ip !== home && !isBanned(st, after.ip)) await gateGreen(st, L);
          if (after.ip) before = after;
          continue;
        }

        L(`Lần ${attempt}: IP mới ${ipText(after)} (trước: ${ipText(before)}) -- thử tải trang...`);
        if (await checkNetworkOnce(context, chk, checkTimeoutMs, { proxyInfo })) {
          st.goodIp = after.ip; st.goodAt = Date.now();
          st.recent = [after.ip, ...st.recent.filter((x) => x !== after.ip)].slice(0, RECENT_KEEP);
          if (profileId) st.active.set(profileId, profileName || profileId);
          await unblockNet(context);
          await gateGreen(st, L);
          L(`Lần ${attempt}: XONG -- IP ${after.ip}, kết nối tốt, đi tiếp các bước sau.`);
          return { ip: after.ip, reused: false };
        }
        L(`Lần ${attempt}: IP ${after.ip} đo được nhưng tải trang thử không được -- đánh dấu hỏng, xoay tiếp.`);
        st.banned.set(after.ip, Date.now());
        before = after;
      }
      throw new Error(`[changeProxy] Đã xoay ${maxRotations} lần mà chưa có IP tốt (${proxyServer}) -- DỪNG profile, không chạy bằng IP xấu. Tăng PROXY_MAX_ROTATE trong .env nếu cần.`);
    } finally {
      await unblockNet(context);
      await gateGreen(st, L); // lỗi giữa chừng cũng không để đèn đỏ treo các profile khác
    }
  }).finally(detach);
}

// Báo profile đã chạy xong -- lần chạy sau của profile này phải xoay lại (server.js gọi khi script kết thúc)
function endProxyUse(proxyInfo) {
  if (!proxyInfo || !proxyInfo.proxyServer || !proxyInfo.profileId) return;
  const st = STATE.proxies.get(keyOf(proxyInfo));
  if (st) st.active.delete(proxyInfo.profileId);
}

// Kiểm tra mạng ngay lúc này; chết -> xoay (bắt buộc) tới khi có IP tốt. -> true khi mạng tốt (ném lỗi nếu hết số lần xoay)
async function ensureNetwork(context, proxyInfo, log, opts = {}) {
  const tag = proxyInfo && (proxyInfo.profileName || proxyInfo.profileId) ? `[${proxyInfo.profileName || proxyInfo.profileId}] ` : '';
  if (await checkNetworkOnce(context, log ? (m) => log(`${tag}${m}`) : null, opts.checkTimeoutMs || 20000, { proxyInfo })) return true;
  if (log) log(`${tag}[ensureNetwork] Mạng của profile đang chết -- xoay IP.`);
  await changeProxy(context, proxyInfo, log, { ...opts, force: true });
  return true;
}

// Canh mạng GIỮA CHỪNG + gắn profile vào đèn của proxy. server.js gọi 1 lần mỗi lần chạy script; proxyInfo / log của lần chạy
// mới nhất được dùng. Chỉ làm việc phía Node -- không chèn gì vào trang web.
//   - page.goto lỗi mạng (net::ERR_PROXY..., TUNNEL, TIMED_OUT...) -> kiểm tra mạng, chết thì xoay IP, rồi mở lại trang ĐÚNG 1 lần
//   - request của trang lỗi kiểu mất proxy -> đèn đỏ, kiểm tra mạng (chạy nền), chết thì xoay
//   - mọi thao tác chờ đèn xanh của proxy (xem patchActions)
const NET_ERR = /net::ERR_(PROXY_CONNECTION_FAILED|TUNNEL_CONNECTION_FAILED|CONNECTION_(RESET|REFUSED|CLOSED|TIMED_OUT|FAILED)|TIMED_OUT|INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|EMPTY_RESPONSE|SOCKS_CONNECTION_FAILED|ADDRESS_UNREACHABLE|NETWORK_CHANGED)/;
const PROXY_DEAD = /ERR_(PROXY_CONNECTION_FAILED|TUNNEL_CONNECTION_FAILED|SOCKS_CONNECTION_FAILED)/;
function installNetGuard(context, proxyInfo, log) {
  if (!context) return;
  context.__pmNetGuard = { proxyInfo, log };
  const hasProxy = !!(proxyInfo && proxyInfo.proxyServer);
  if (hasProxy) {
    const st = stateOf(proxyInfo);
    const name = proxyInfo.profileName || proxyInfo.profileId || 'profile';
    st.ctxs.set(context, { profileId: proxyInfo.profileId, name, log });
    // Mỗi thao tác hỏi đèn; báo log 1 lần cho mỗi đợt đỏ để biết profile nào đang đứng chờ
    context.__pmGateWait = async (what) => {
      const s = stateOf(context.__pmNetGuard.proxyInfo);
      if (!s.gate.red) return;
      if (context.__pmGateLoggedSeq !== s.gate.seq) {
        context.__pmGateLoggedSeq = s.gate.seq;
        const g = context.__pmNetGuard; if (g.log) g.log(`[${name}] [đèn proxy] Đang ĐỎ (${s.gate.reason}) -- ${what} chờ đèn xanh...`);
      }
      await waitGreen(s);
    };
  } else context.__pmGateWait = null;
  if (context.__pmNetGuardInstalled) return;
  context.__pmNetGuardInstalled = true;
  context.on('close', () => {
    context.__pmClosed = true;
    const g = context.__pmNetGuard;
    if (g && g.proxyInfo && g.proxyInfo.proxyServer) stateOf(g.proxyInfo).ctxs.delete(context);
  });
  // Request của trang chết vì MẤT PROXY (không phải do mình đang chặn / giữ) -> đỏ + kiểm tra mạng chạy nền
  context.on('requestfailed', (req) => {
    const g = context.__pmNetGuard;
    if (!g || !g.proxyInfo || !g.proxyInfo.proxyServer || context.__pmNetBlocked) return;
    const f = req.failure(); if (!f || !PROXY_DEAD.test(f.errorText || '')) return;
    const s = stateOf(g.proxyInfo);
    if (s.gate.red || s.checking || Date.now() - (s.checkedAt || 0) < 30000) return;
    s.checking = true;
    const name = g.proxyInfo.profileName || g.proxyInfo.profileId || 'profile';
    const L = (m) => { if (g.log) g.log(`[${name}] [netGuard] ${m}`); };
    L(`Request ${String(req.url()).slice(0, 80)} lỗi ${f.errorText} -- nghi mất proxy, dừng các profile trên proxy để kiểm tra mạng.`);
    (async () => {
      await gateRed(s, `${name}: nghi mất proxy, đang kiểm tra mạng`, L);
      try {
        if (await checkNetworkOnce(context, (m) => L(m.replace(/^\[changeProxy\] /, '')), 20000, { proxyInfo: g.proxyInfo })) { await gateGreen(s, L); return; }
        L('Mạng chết thật -- xoay IP.');
        await changeProxy(context, g.proxyInfo, g.log, { force: true });
      } catch (e) { L(`Kiểm tra / xoay IP lỗi: ${String(e.message).split('\n')[0]}`); } finally { await gateGreen(s, L); s.checking = false; s.checkedAt = Date.now(); }
    })();
  });
  const guard = (page) => {
    patchActions(page);
    if (page.__pmNetGuarded) return;
    page.__pmNetGuarded = true;
    const origGoto = page.goto.bind(page);
    page.goto = async (url, gotoOpts) => {
      try {
        return await origGoto(url, gotoOpts);
      } catch (err) {
        const g = context.__pmNetGuard;
        if (!g || !g.proxyInfo || !g.proxyInfo.proxyServer || !NET_ERR.test(String(err && err.message)) || context.__pmNetBlocked) throw err;
        const L = g.log || (() => {});
        L(`[netGuard] Mở ${url} lỗi mạng (${String(err.message).split('\n')[0]}) -- kiểm tra mạng / xoay IP rồi mở lại 1 lần.`);
        await ensureNetwork(context, g.proxyInfo, g.log);
        return origGoto(url, gotoOpts);
      }
    };
  };
  for (const p of context.pages()) guard(p);
  context.on('page', guard);
}

module.exports = { changeProxy, getProxyResetUrl, ensureNetwork, installNetGuard, endProxyUse, checkNetworkOnce, _gate: { stateOf, gateRed, gateGreen } }; // _gate: cho bài thử
