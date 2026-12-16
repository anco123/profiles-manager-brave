/**
 * scripts/telv/telv1_loginWeb.js
 * -----------------------------------------------------------------------
 * Đăng nhập Telegram Web (web.telegram.org/a -- Telegram Web A) trong profile Brave đang chạy, LẤY TỪ account đang đăng nhập ở Telegram Portable:
 *   0. Portable + web đều chuyển giao diện tối (Night Mode).
 *   1. Mở web -- đã đăng nhập ĐÚNG account (số ở Settings của web = số Portable) thì thôi; đăng nhập account KHÁC thì Log Out rồi làm tiếp.
 *   2. Đọc SỐ ĐIỆN THOẠI của account ngay trong app Portable (menu -> Settings, đọc màn hình).
 *   3. Web: "Log in by phone number" -> gõ số -> Next. Telegram gửi mã vào app Portable (chat dịch vụ "Telegram" 777000),
 *      không gửi SMS, vì account đang đăng nhập ở đó.
 *   4. Đọc mã MỚI trong chat 777000 của Portable (khác mã đang có trước khi bấm Next) -> gõ vào web.
 *   5. Account có mật khẩu 2 lớp -> thử lần lượt từng mật khẩu trong config TG_2FA_PASSWORD (.env, mỗi dòng 1 mật khẩu) tới khi vào được.
 *
 * Mọi thao tác đều là hành vi người thật: web dùng clickEl / typeEl (đi chuột Fitts, gõ kiểu tay của profile); Portable dùng
 * telv_portable.ps1 (chuột / phím thật SendInput + chụp cửa sổ + OCR offline, bấm theo chữ đọc được). KHÔNG gọi API Telegram,
 * KHÔNG chèn code vào Telegram, KHÔNG chuyển session tdata.
 *
 * Trả về { status }:
 *   'Done_TG'                web đã đăng nhập
 *   'Need_2FA_Password'      tới bước mật khẩu 2 lớp nhưng config chưa có dòng TG_2FA_PASSWORD nào
 *   'TG_Proxy_Failed'        không đưa được proxy của Portable về đúng config (DỪNG, không chạy bằng IP sai)
 *   'TG_No_Portable_Profile' profile chưa gắn Telegram Portable (nút ✈ / ✎ ở Home) và không truyền portable
 *   'TG_Web_Not_Loaded'      web.telegram.org không lên (mạng / proxy)
 *   'TG_Web_Phone_Read_Failed' web đã đăng nhập nhưng không đọc được số ở Settings (không đăng xuất)
 *   'TG_Logout_Failed'       đăng xuất account sai không được
 *   'TG_Phone_Read_Failed'   không đọc được số điện thoại ở Portable (Portable chưa mở?)
 *   'TG_Phone_Rejected'      web không nhận số (sai số, bị chặn, FLOOD_WAIT...)
 *   'TG_Code_Timeout'        hết giờ chưa thấy mã mới trong Portable
 *   'TG_Code_Invalid'        web báo mã sai
 *   'TG_2FA_Failed'          đã thử HẾT các mật khẩu trong config mà không vào được
 *   'TG_2FA_Flood'           Telegram chặn tạm vì nhập sai nhiều lần (đợi rồi chạy lại)
 *   'TG_Login_Failed'        màn hình lạ ở bước nào đó (xem log + ảnh chụp)
 *
 * Usage (trong main.js):
 *   const { loginTelegramWeb } = require('telv/telv1_loginWeb');
 *   const tg = await loginTelegramWeb(page, context, log, require);   // tự dùng Telegram Portable gắn với profile đang chạy
 *   // hoặc chỉ định: loginTelegramWeb(page, context, log, require, 'C:\...\tele_portable_data_2PF\5')  (đường dẫn đầy đủ)
 *   //            hay: loginTelegramWeb(page, context, log, require, '5')  (tên folder trong DEFAULT_PORTABLE_ROOT)
 *   log(`Telegram Web: ${tg.status}`);
 * -----------------------------------------------------------------------
 */

const path = require('path');
const { execFile } = require('child_process');

const PS1 = path.join(__dirname, 'telv_portable.ps1');
// Folder gốc chứa các Portable -- lấy từ config (TG_PORTABLE_ROOT trong .env; server đặt sẵn vào process.env)
const DEFAULT_PORTABLE_ROOT = process.env.TG_PORTABLE_ROOT || path.resolve(__dirname, '..', '..', '..', 'tele_portable_data_2PF');

// Mật khẩu 2 lớp (cloud password): danh sách trong config -- file .env (KHÔNG có trong git), mỗi dòng 1 mật khẩu, thử từ trên xuống:
//   TG_2FA_PASSWORD=matkhau1
//   TG_2FA_PASSWORD=matkhau2
// (server gộp các dòng lại, ngăn bằng xuống dòng). Không có dòng nào = tới bước mật khẩu thì DỪNG (Need_2FA_Password).
// Có thể truyền riêng từng lần: loginTelegramWeb(..., { password: '...' }) hoặc { passwords: ['...', '...'] }.
const configPasswords = () => String(process.env.TG_2FA_PASSWORD || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

const WEB_URL = 'https://web.telegram.org/a/';

// ------------------------------------------------------------- Portable (PowerShell)
// Khoá: mỗi lúc chỉ 1 thao tác trên Portable (chuột / bàn phím của máy chỉ có 1) -- nhiều profile chạy song song thì xếp hàng.
function runPortable(action, portableProfile, portableRoot) {
  // Khoá chung cả server: chuột / bàn phím chỉ có 1 -- script đang thao tác thì lệnh đóng Portable khác (server.js: stopTg) phải chờ, và ngược lại
  const job = (globalThis.__tgScreenLock || Promise.resolve()).then(() => new Promise((resolve) => {
    execFile('powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1, '-Action', action, '-Profile', String(portableProfile), '-Root', portableRoot],
      { windowsHide: true, timeout: 150000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        // Chỉ lấy dòng RESULT -- KHÔNG đưa stdout ra log (có thể chứa mã)
        const line = String(stdout || '').split(/\r?\n/).reverse().find((l) => l.startsWith('RESULT '));
        let out = null;
        try { out = line ? JSON.parse(line.slice(7)) : null; } catch { out = null; }
        if (!out) out = { ok: false, error: (err && err.message ? err.message.split('\n')[0] : 'không có RESULT') + (stderr ? ` | ${String(stderr).slice(0, 200)}` : '') };
        resolve(out);
      });
  }));
  globalThis.__tgScreenLock = job.catch(() => {});
  return job;
}

const maskPhone = (p) => (p && p.length > 6 ? `${p.slice(0, 4)}***${p.slice(-3)}` : '***');

// ------------------------------------------------------------- Web
async function loginTelegramWeb(page, context, log, require, portableProfile, opts = {}) {
  const A = require('common/xlv1_actions');
  A.useLog(log);
  const { waitAny, waitEl, clickEl, hoverEl, typeEl, isShown, pause, shotScreen } = A;
  const L = (m) => log(`[loginTelegramWeb] ${m}`);
  const passwords = opts.passwords || (opts.password ? [opts.password] : configPasswords());

  // Telegram Portable dùng cho profile này -- giống nhau cho MỌI profile: không truyền thì lấy đúng folder gắn với profile đang chạy
  // (server gắn page.__tgPortableDir theo nút ✈ / ✎ ở Home; chưa sửa tay thì Brave_P_X <-> Portable X)
  const portableArgGiven = !!portableProfile;      // truyền tay 1 Portable khác -> không phải Portable của profile, không ép proxy config
  const src = portableProfile || page.__tgPortableDir;
  if (!src) { L('Profile này chưa gắn Telegram Portable (bấm ✎ ở thẻ profile để nhập đường dẫn).'); return { status: 'TG_No_Portable_Profile' }; }
  let portableRoot = opts.portableRoot || DEFAULT_PORTABLE_ROOT;
  if (path.win32.isAbsolute(String(src))) { portableRoot = path.win32.dirname(String(src)); portableProfile = path.win32.basename(String(src)); }
  else portableProfile = String(src);

  // Selector -- web.telegram.org/a (Telegram Web A) có id ổn định cho từng màn đăng nhập (đã soi trên web thật 11/2026)
  // form cũ vẫn nằm trong DOM khi chuyển màn -> chỉ lấy form đang hiện
  const AUTH = page.locator('#auth-qr-form:visible, #auth-phone-number-form:visible, #auth-code-form:visible, #auth-password-form:visible').first();
  const CHATS = page.locator('#LeftColumn, #Main').first();                  // giao diện chính -- chỉ có khi đã đăng nhập
  const BTN_PHONE = page.getByRole('button', { name: /phone number/i });     // "Log in by phone number" (ở màn QR)
  const PHONE_INPUT = page.locator('#sign-in-phone-number');
  const KEEP_SESSION = page.locator('#sign-in-keep-session');               // "Keep me signed in" -- phải tick để profile giữ phiên
  const BTN_NEXT = page.locator('#auth-phone-number-form').getByRole('button', { name: /^next$/i });
  const CODE_INPUT = page.locator('#sign-in-code, #auth-code-form input').first();
  const PASSWORD_INPUT = page.locator('#sign-in-password, #auth-password-form input[type="password"]').first();
  const authText = async () => (await page.locator('body').innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ').trim();
  const fail = async (status, step) => {
    const t = await authText();
    const shot = await shotScreen(page, `tg-${status}`).catch(() => null);
    L(`${status} ở bước "${step}". Màn hình: "${t.slice(0, 160)}"${shot ? ` -- ảnh: ${shot}` : ''}`);
    return { status, step };
  };

  // ---- Điều hướng trong web, như người dùng: nút ☰, menu, Settings, nút quay lại (KHÔNG dùng Esc để về -- Esc 2 lần web nhảy vào ô Search)
  const LEFT = page.locator('#LeftColumn');
  const BTN_MENU = page.getByRole('button', { name: /^Open menu$/ });
  const BTN_BACK = LEFT.getByRole('button', { name: /^(Go back|Return to chat list)$/ });
  const MI_SETTINGS = page.getByRole('menuitem', { name: /^Settings$/ });
  const MI_MORE = page.getByRole('menuitem', { name: /^More$/ });
  const MI_NIGHT = page.getByRole('menuitem', { name: /^Night Mode$/ });
  const NIGHT_SWITCH = page.locator('#darkmode');                            // công tắc gạt ngay trên dòng Night Mode
  const WEB_PHONE_ROW = LEFT.getByRole('button', { name: /Phone$/ });        // Settings: dòng "+84 ... / Phone"
  const BTN_MORE_OPT = LEFT.getByRole('button', { name: /^More options$/ }); // ⋮ ở Settings
  const MI_LOGOUT = page.getByRole('menuitem', { name: /^Log Out$/ });
  const DLG_LOGOUT = page.getByRole('dialog').getByRole('button', { name: /^Log Out$/ });
  const digits = (x) => String(x || '').replace(/\D/g, '');

  const toHome = async () => {                    // bấm nút quay lại tới khi thấy ☰
    for (let i = 0; i < 4 && !(await isShown(BTN_MENU)); i++) {
      if (await isShown(MI_SETTINGS)) return true; // menu ☰ đang mở sẵn
      if (!(await isShown(BTN_BACK)) || !(await clickEl(BTN_BACK, 5000))) break;
      await pause(page, 500, 1000);
    }
    return (await isShown(BTN_MENU)) || (await isShown(MI_SETTINGS));
  };
  const openMenu = async () => {
    if (!(await toHome())) return false;
    if (!(await isShown(MI_SETTINGS))) { if (!(await clickEl(BTN_MENU))) return false; }
    return waitEl(MI_SETTINGS, 8000);
  };
  const closeMenu = async () => {                 // đúng 1 lần Esc đóng menu (lần thứ 2 mới nhảy vào Search)
    if (await isShown(MI_SETTINGS)) { await page.keyboard.press('Escape'); await pause(page, 400, 800); }
  };
  const readWebPhone = async () => {
    if (!(await openMenu())) return null;
    await pause(page, 300, 700);
    if (!(await clickEl(MI_SETTINGS))) return null;
    if (!(await waitEl(WEB_PHONE_ROW, 15000))) return null;
    await pause(page, 600, 1300);                 // người dùng nhìn số
    const num = digits(await WEB_PHONE_ROW.first().innerText().catch(() => ''));
    await toHome();
    return num || null;
  };
  const ensureWebDark = async () => {
    if (!(await openMenu())) { L('Không mở được menu ☰ để chỉnh Night Mode.'); return false; }
    await pause(page, 300, 700);
    if (!(await isShown(MI_NIGHT))) {             // Web A hiện tại để Night Mode trong "More"; bản khác có thể nằm ngay trong ☰
      if (!(await isShown(MI_MORE)) || !(await hoverEl(MI_MORE)) || !(await waitEl(MI_NIGHT, 5000))) { L('Không thấy Night Mode trong menu.'); await closeMenu(); return false; }
    }
    if (await NIGHT_SWITCH.isChecked().catch(() => false)) { L('Web đã ở giao diện tối.'); await closeMenu(); return true; }
    await pause(page, 300, 800);
    await clickEl(MI_NIGHT);
    await page.waitForTimeout(1200);
    const ok = /theme-dark/.test((await page.locator('html').getAttribute('class').catch(() => '')) || '');
    L(ok ? 'Đã chuyển web sang giao diện tối.' : 'Đã bấm Night Mode nhưng web chưa thấy tối.');
    await closeMenu();
    await toHome();
    return ok;
  };
  const logoutWeb = async () => {
    if (!(await openMenu()) || !(await clickEl(MI_SETTINGS))) return false;
    if (!(await clickEl(BTN_MORE_OPT))) return false;
    await pause(page, 400, 900);
    if (!(await clickEl(MI_LOGOUT))) return false;
    await pause(page, 500, 1100);
    if (!(await clickEl(DLG_LOGOUT, 8000))) return false;   // hộp xác nhận "Log Out"
    return waitEl(AUTH, 30000);
  };
  const doneTG = async () => { await ensureWebDark(); return { status: 'Done_TG' }; };

  // 0) Portable phải đi đúng proxy config TRƯỚC mọi thao tác (lệch -> server đóng Portable, ghi proxy, mở lại). Lỗi -> DỪNG,
  //    không để Telegram chạy bằng IP sai. Chạy độc lập (không qua server) thì không có hàm này -> bỏ qua.
  if (typeof page.__tgEnsureProxy === 'function' && !portableArgGiven) {
    const px = await page.__tgEnsureProxy();
    if (!px.ok) { L(`Proxy Portable: ${px.error}`); return { status: 'TG_Proxy_Failed' }; }
    L(`Proxy Portable: ${px.changed ? `vừa đổi -> ${px.expected}${px.reopened ? ' (đã đóng rồi mở lại)' : ''}` : px.source === 'none' ? 'config chưa có proxy -- để nguyên' : 'đúng config'}${px.started ? ' -- đã mở Portable' : ''}`);
  }

  // 1) Portable đã đăng nhập chưa -- CHỈ NHÌN màn hình (không bấm). Quyết định theo bảng:
  //    Portable rồi + web chưa  -> đăng nhập web bằng mã đọc ở Portable (luồng bên dưới)
  //    Portable chưa + web chưa -> không có gì để làm: xong bước Telegram, đi tiếp action sau (KHÔNG phải lỗi)
  //    Portable chưa + web rồi  -> chiều ngược (đăng nhập Portable bằng mã ở web) -- CHƯA LÀM: báo TG_Portable_Not_Logged_In
  //    cả 2 rồi                 -> kiểm tra đúng account (luồng bên dưới)
  let st = null;
  for (let i = 1; i <= 3; i++) {          // Portable vừa mở có thể chưa vẽ xong giao diện
    st = await runPortable('state', portableProfile, portableRoot);
    if (st.ok && st.state !== 'unknown') break;
    L(`Lần ${i}/3 chưa nhận ra trạng thái Portable: ${st.ok ? `màn hình "${String(st.seen || '').slice(0, 80)}"` : st.error || '?'}`);
    if (i < 3) await page.waitForTimeout(5000);
  }
  if (!st.ok || st.state === 'unknown') return { status: 'TG_Portable_State_Unknown', step: 'nhìn màn hình Portable' };
  L(`Portable "${portableProfile}": ${st.state === 'loggedIn' ? 'ĐÃ đăng nhập' : `CHƯA đăng nhập (thấy "${st.seen}")`}`);

  if (st.state === 'loggedOut') {
    await require('common/xlv1_ensureSingleTab').ensureSingleTab(context, log);
    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => L(`goto: ${e.message}`));
    const w = await waitAny([CHATS, AUTH], 45000);
    if (w === -1) return fail('TG_Web_Not_Loaded', 'mở web (Portable chưa đăng nhập)');
    await pause(page, 1200, 2500);
    if (w === 1) {
      L('Portable và web ĐỀU chưa đăng nhập -- không có gì để đăng nhập, xong bước Telegram, đi tiếp.');
      return { status: 'TG_None_Logged_In' };
    }
    L('Web ĐÃ đăng nhập nhưng Portable CHƯA -- chiều ngược (đăng nhập Portable bằng mã ở web) chưa làm.');
    return { status: 'TG_Portable_Not_Logged_In', step: 'Portable chưa đăng nhập, web đã đăng nhập' };
  }

  // 2) Portable: giao diện tối (lỗi thì chỉ ghi log, không dừng luồng)
  const dk = await runPortable('dark', portableProfile, portableRoot);
  L(dk.ok ? `Portable: giao diện tối ${dk.changed ? '(vừa chuyển)' : '(đã tối sẵn)'}` : `Portable: chưa chỉnh được giao diện tối -- ${dk.error || '?'}`);

  // 3) Số điện thoại từ Portable -- cần cho cả 2 trường hợp (đăng nhập mới / kiểm tra đúng account)
  L(`Đọc số điện thoại ở Telegram Portable "${portableProfile}"...`);
  let ph = null;
  for (let i = 1; i <= 3; i++) {          // Portable vừa mở có thể chưa load xong giao diện -- thử lại vài lần
    ph = await runPortable('phone', portableProfile, portableRoot);
    if (ph.ok && ph.phone) break;
    L(`Lần ${i}/3 chưa đọc được số: ${ph.error || '?'}`);
    if (i < 3) await page.waitForTimeout(5000);
  }
  if (!ph.ok || !ph.phone) return { status: 'TG_Phone_Read_Failed' };
  L(`Số điện thoại Portable: ${maskPhone(ph.phone)}`);
  page.__tgPhone = ph.phone;   // main.js ghi số này vào Excel cột AX
  page.__tgUsername = ph.username || null;   // -> cột AY (rỗng = account không đặt username / OCR không thấy)
  if (ph.username) L(`Username Portable: ${ph.username.slice(0, 3)}***`);

  // 4) Mở web
  await require('common/xlv1_ensureSingleTab').ensureSingleTab(context, log);
  await page.goto(WEB_URL, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => L(`goto: ${e.message}`));
  const start = await waitAny([CHATS, AUTH], 45000);
  if (start === -1) return fail('TG_Web_Not_Loaded', 'mở web');
  await pause(page, 1200, 2500);

  if (start === 0) {
    // Đã đăng nhập: đúng account thì thôi; account khác thì đăng xuất rồi đăng nhập lại
    const webPhone = await readWebPhone();
    if (!webPhone) return fail('TG_Web_Phone_Read_Failed', 'đọc số ở Settings của web');   // không đọc được thì KHÔNG đăng xuất bừa
    if (webPhone === digits(ph.phone)) { L('Web đã đăng nhập đúng account của Portable.'); return doneTG(); }
    L(`Web đang đăng nhập account khác (${maskPhone('+' + webPhone)}) -- đăng xuất để đăng nhập lại.`);
    if (!(await logoutWeb())) return fail('TG_Logout_Failed', 'đăng xuất account sai');
    L('Đã đăng xuất.');
    await pause(page, 1500, 3000);
  }

  // Mã đang có sẵn trong chat 777000 TRƯỚC khi xin mã -- để lát nữa chỉ nhận mã MỚI
  let base = await runPortable('code', portableProfile, portableRoot);
  if (!base.ok && !base.noCode) {                          // lỗi thao tác (bị che, mất focus...) chứ không phải chat chưa có mã -> đọc lại 1 lần
    L(`Chưa đọc được chat 777000: ${base.error || '?'} -- thử lại.`);
    await page.waitForTimeout(3000);
    base = await runPortable('code', portableProfile, portableRoot);
  }
  const baseline = base.ok ? base.code : null;
  L(baseline ? 'Chat 777000 đang có 1 mã cũ -- sẽ chờ mã khác mã này.' : 'Chat 777000 chưa có mã nào đọc được.');

  // 5) Web: đăng nhập bằng số điện thoại
  if (!(await isShown(PHONE_INPUT))) {
    if (!(await clickEl(BTN_PHONE))) return fail('TG_Login_Failed', 'bấm "Log in by phone number"');
  }
  if (!(await waitEl(PHONE_INPUT, 15000))) return fail('TG_Login_Failed', 'chờ ô số điện thoại');
  await pause(page, 600, 1400);
  await typeEl(PHONE_INPUT, ph.phone, { typos: false });   // gõ cả mã nước -- web tự chọn đúng quốc gia
  await pause(page, 600, 1500);
  if (await isShown(KEEP_SESSION) && !(await KEEP_SESSION.isChecked().catch(() => true))) await A.checkEl(KEEP_SESSION);
  if (!(await clickEl(BTN_NEXT))) return fail('TG_Login_Failed', 'bấm Next');

  const afterPhone = await waitAny([CODE_INPUT, PASSWORD_INPUT, CHATS], 30000);
  if (afterPhone === -1) return fail('TG_Phone_Rejected', 'gửi số điện thoại');
  if (afterPhone === 2) { L('Đăng nhập xong.'); return doneTG(); }

  if (afterPhone === 0) {
    // 6) Chờ mã mới về Portable rồi gõ vào web
    L('Web đã xin mã -- chờ mã về app Portable...');
    await pause(page, 3000, 5000);
    const deadline = Date.now() + (opts.codeTimeoutMs || 120000);
    let code = null;
    for (let n = 1; Date.now() < deadline; n++) {
      const r = await runPortable('code', portableProfile, portableRoot);
      if (r.ok && r.code && r.code !== baseline) { code = r.code; break; }
      // Ghi rõ vì sao chưa có mã (r.seen đã che hết chữ số) -- trước đây im lặng tới khi hết giờ nên không biết hỏng ở đâu
      L(`Lần ${n}: ${r.ok ? 'vẫn chỉ thấy mã cũ' : r.error || '?'}${r.chatOk === false ? ' (KHÔNG chắc đang ở đúng chat 777000)' : ''}${r.seen ? ` -- màn hình: "${r.seen}"` : ''}`);
      await page.waitForTimeout(4000 + Math.random() * 3000);
    }
    if (!code) return fail('TG_Code_Timeout', 'chờ mã ở Portable');
    L(`Đã đọc được mã mới (${code.length} số) -- gõ vào web.`);
    await pause(page, 800, 1800);
    await typeEl(CODE_INPUT, code, { typos: false });        // web tự gửi khi đủ số

    const afterCode = await waitAny([CHATS, PASSWORD_INPUT], 30000);
    if (afterCode === 0) { L('Đăng nhập xong.'); return doneTG(); }
    if (afterCode === -1) {
      const t = await authText();
      return fail(/invalid|incorrect|wrong/i.test(t) ? 'TG_Code_Invalid' : 'TG_Login_Failed', 'gõ mã');
    }
  }

  // 6) Mật khẩu 2 lớp
  L('Account có mật khẩu 2 lớp.');
  if (!passwords.length) {
    L('Config chưa có dòng TG_2FA_PASSWORD nào (.env) -- dừng ở bước mật khẩu.');
    return { status: 'Need_2FA_Password' };
  }
  // Thử lần lượt từng mật khẩu: sai -> web vẫn ở ô mật khẩu -> xoá đi gõ cái tiếp theo. KHÔNG bao giờ ghi mật khẩu ra log, chỉ ghi số thứ tự.
  for (let i = 0; i < passwords.length; i++) {
    L(`Thử mật khẩu ${i + 1}/${passwords.length}...`);
    await pause(page, 800, 1800);
    if (!(await typeEl(PASSWORD_INPUT, passwords[i], { typos: false, enter: true }))) return fail('TG_2FA_Failed', 'gõ mật khẩu');
    const end = Date.now() + 20000;
    let inside = false;
    while (Date.now() < end) {
      if (await isShown(CHATS)) { inside = true; break; }
      const t = await authText();
      if (/too many|flood|try again later/i.test(t)) { L('Telegram chặn tạm vì nhập sai nhiều lần -- dừng.'); return fail('TG_2FA_Flood', `mật khẩu ${i + 1}`); }
      // web báo sai và ô mật khẩu vẫn còn, không còn đang xử lý -> chuyển sang mật khẩu sau
      if (/invalid|incorrect|wrong/i.test(t) && (await isShown(PASSWORD_INPUT))) break;
      await page.waitForTimeout(500 + Math.random() * 400);
    }
    if (inside) { L(`Đăng nhập xong (mật khẩu ${i + 1}).`); return doneTG(); }
    if (!(await isShown(PASSWORD_INPUT))) return fail('TG_2FA_Failed', `sau mật khẩu ${i + 1}`);   // màn hình lạ
    L(`Mật khẩu ${i + 1} không đúng.`);
  }
  return fail('TG_2FA_Failed', `đã thử hết ${passwords.length} mật khẩu`);
}

module.exports = { loginTelegramWeb, runPortable };

// Chạy độc lập để test (mở 1 Chrome có profile riêng, KHÔNG đụng profile nào của phần mềm):
//   node scripts/telv/telv1_loginWeb.js <thư mục profile Portable> <thư mục user-data của Chrome test>
// VD: node scripts/telv/telv1_loginWeb.js 2 C:\tmp\tg-web-test
if (require.main === module) {
  require('../../scriptsPath');
  const [portableProfile, userDataDir] = process.argv.slice(2);
  if (!portableProfile || !userDataDir) {
    console.error('Cách dùng: node scripts/telv/telv1_loginWeb.js <profile Portable> <thư mục user-data Chrome test>');
    process.exit(1);
  }
  (async () => {
    const { chromium } = require('playwright');
    const context = await chromium.launchPersistentContext(userDataDir, { headless: false, channel: 'chrome', viewport: null });
    const page = context.pages()[0] || await context.newPage();
    try {
      const res = await loginTelegramWeb(page, context, console.log, require, portableProfile);
      console.log('\n=> Kết quả:', res.status);
    } catch (e) {
      console.error('LỖI:', e.message);
    }
    // Để cửa sổ mở 30s cho người dùng xem rồi đóng (phiên đã lưu trong thư mục user-data, mở lại vẫn còn)
    await new Promise((r) => setTimeout(r, 30000));
    await context.close().catch(() => {});
  })();
}
