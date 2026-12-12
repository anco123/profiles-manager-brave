function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

async function waitAndScreenshot(page, path = 'data/screenshot.png') {
  // FIX: networkidle can hang indefinitely on pages with background
  // polling/websockets/analytics. Race it against a hard timeout and
  // fall back to 'load' so this never blocks the whole script.
  try {
    await page.waitForLoadState('networkidle', { timeout: 8000 });
  } catch {
    await page.waitForLoadState('load').catch(() => {});
  }
  await page.screenshot({ path });
  return path;
}

async function getPageInfo(page) {
  return {
    title: await page.title(),
    url: page.url(),
  };
}

function totp(secretBase32, digits = 6, stepSeconds = 30) {
  const crypto = require('crypto');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = secretBase32.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');

  let bits = '';
  for (const char of clean) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const keyBytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) keyBytes.push(parseInt(bits.slice(i, i + 8), 2));
  const key = Buffer.from(keyBytes);

  const counter = Math.floor(Date.now() / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binCode % Math.pow(10, digits)).padStart(digits, '0');
}

// Chấm đỏ con trỏ + vòng gợn khi click CHỈ để nhìn chuột lúc debug -- chúng là phần tử LẠ chèn vào DOM của trang (VD id="__visible_cursor__"),
// trang web đọc được -> dấu vết bot. Mặc định TẮT; muốn xem thì thêm dòng SHOW_CURSOR=1 vào file .env rồi khởi động lại server.
const showCursorEnabled = () => process.env.SHOW_CURSOR === '1';

// ---------- CHẾ ĐỘ CHẠY THỬ (DRY_RUN) ----------
// Bật bằng 1 trong 2 cách: file rỗng data/DRY_RUN (bật/tắt ngay, không cần khởi động lại server), HOẶC DRY_RUN=1 trong .env.
// Mặc định TẮT -- tắt thì mọi thứ chạy y như cũ.
// Khi BẬT:
//   - clickVisibly() đưa chuột tới nút như thường, nhưng nếu thứ NẰM ĐÚNG ĐIỂM SẮP NHẤN (hoặc 1 phần tử bao nó) là nút gây thay
//     đổi trên X (like/retweet/gửi bài/follow/xác nhận...) thì KHÔNG nhấn: chỉ ghi "[DRY_RUN] Lẽ ra bấm: ..." vào data/dry-run.log
//     + console, chụp màn hình data/dryrun-*.png, rồi trả về true như đã bấm. Các nút khác (cuộn, mở bài, Reply mở ô soạn, đóng
//     popup, Huỷ...) vẫn bấm thật.
//   - typeVisibly()/typeWithJitter() vào ô mật khẩu (type="password") hoặc ô 2FA (autocomplete="one-time-code") -> DỪNG luôn:
//     chạy thử chỉ dùng cho profile đã đăng nhập sẵn, đăng nhập thật để người dùng tự chạy.
// Lưu ý: vì không bấm thật, các bước "chờ xác nhận" sau đó (chờ chữ Following, chờ nút unlike...) sẽ báo chưa thấy -- bình thường
// khi chạy thử.
const DRY_RUN_FLAG = require('path').join(__dirname, '..', '..', 'data', 'DRY_RUN');
const DRY_RUN_LOG = require('path').join(__dirname, '..', '..', 'data', 'dry-run.log');
const dryRunEnabled = () => process.env.DRY_RUN === '1' || require('fs').existsSync(DRY_RUN_FLAG);
const DRY_RUN_BLOCKED_TESTIDS = ['like', 'unlike', 'retweet', 'unretweet', 'retweetConfirm', 'tweetButton', 'tweetButtonInline', 'confirmationSheetConfirm'];
const DRY_RUN_BLOCKED_LABEL = '^(Follow|Follow back|Following|Unfollow) @';

function dryRunLog(line) {
  const stamped = `${new Date().toLocaleTimeString('en-GB')} ${line}`;
  console.log(`[DRY_RUN] ${stamped}`);
  try { require('fs').appendFileSync(DRY_RUN_LOG, stamped + '\n'); } catch (_) {}
}

// Trả về mô tả nút bị chặn nằm tại điểm (x, y), hoặc null nếu bấm được. Kiểm tra cả phần tử tại điểm lẫn mọi phần tử bao nó
// (nút like của X là <button data-testid="like"> bọc icon <svg> -- điểm nhấn thường rơi vào svg/span bên trong).
async function dryRunBlockedAt(page, x, y) {
  return page.evaluate(({ x, y, ids, label }) => {
    const re = new RegExp(label);
    for (let n = document.elementFromPoint(x, y); n && n.nodeType === 1; n = n.parentElement) {
      const tid = n.getAttribute('data-testid');
      const al = n.getAttribute('aria-label') || '';
      if (tid && (ids.includes(tid) || /-(follow|unfollow)$/.test(tid))) return `testid=${tid}${al ? ` "${al.slice(0, 60)}"` : ''}`;
      if (re.test(al)) return `aria-label="${al.slice(0, 60)}"`;
    }
    return null;
  }, { x, y, ids: DRY_RUN_BLOCKED_TESTIDS, label: DRY_RUN_BLOCKED_LABEL }).catch(() => null);
}

// Chạy thử mà sắp gõ vào ô mật khẩu / 2FA -> dừng.
async function dryRunGuardTyping(locator) {
  if (!dryRunEnabled()) return;
  const secret = await locator.evaluate((el) => el.type === 'password' || /one-time-code/.test(el.getAttribute('autocomplete') || ''), undefined, { timeout: 2000 }).catch(() => false);
  if (secret) {
    dryRunLog('Dừng: định gõ vào ô mật khẩu/2FA -- chạy thử chỉ dùng cho profile đã đăng nhập sẵn.');
    throw new Error('[DRY_RUN] Profile cần đăng nhập -- chạy thử không nhập mật khẩu/2FA, hãy tự đăng nhập (tắt DRY_RUN) rồi chạy thử lại.');
  }
}

async function showVisibleCursor(page) {
  if (!showCursorEnabled()) return;
  const pos = page.__cursorPos || { x: 0, y: 0 };
  try {
    await page.evaluate((p) => {
      if (document.getElementById('__visible_cursor__')) return;
      const cursor = document.createElement('div');
      cursor.id = '__visible_cursor__';
      cursor.style.cssText = `
        position: fixed; width: 18px; height: 18px;
        margin: -9px 0 0 -9px; border-radius: 50%;
        background: rgba(255, 70, 70, 0.85); border: 2px solid #fff;
        box-shadow: 0 0 6px rgba(0,0,0,0.6); pointer-events: none;
        z-index: 2147483647;
      `;
      cursor.style.left = `${p.x}px`;
      cursor.style.top = `${p.y}px`;
      document.body.appendChild(cursor);
    }, pos);
  } catch {
    // FIX: page navigated / context destroyed mid-call. Nothing to do
    // here except swallow it -- the overlay will be re-injected on the
    // next call once the new document is ready.
  }
}

async function updateCursorDot(page, x, y) {
  if (!showCursorEnabled()) return;
  try {
    await page.evaluate(({ px, py }) => {
      const c = document.getElementById('__visible_cursor__');
      if (c) { c.style.left = `${px}px`; c.style.top = `${py}px`; }
    }, { px: x, py: y });
  } catch {
    // FIX: same race-condition guard as showVisibleCursor -- a
    // navigation mid-loop used to throw "Execution context was
    // destroyed" and crash the whole script. Now it's a no-op.
  }
}

async function moveMouseVisibly(page, x, y, steps, targetSize = 40) {
  // FIX (round 2): seed __cursorPos BEFORE showVisibleCursor runs.
  // Previously the overlay was created first using whatever
  // page.__cursorPos happened to be (often undefined -> {x:0,y:0}),
  // so the dot would flash in the top-left corner for a frame before
  // "jumping" to the real starting point once the animation loop
  // began. Seeding first means the dot is created already at the
  // correct starting position.
  if (!page.__cursorPos) {
    const viewport = page.viewportSize() || { width: 1280, height: 800 };
    page.__cursorPos = {
      x: randomBetween(viewport.width * 0.2, viewport.width * 0.8),
      y: randomBetween(viewport.height * 0.2, viewport.height * 0.8),
    };
  }
  await showVisibleCursor(page);

  const start = page.__cursorPos;

  const dx = x - start.x;
  const dy = y - start.y;
  const dist = Math.hypot(dx, dy);

  // FIX (round 2): moving to (approximately) where the cursor already
  // is doesn't need a multi-step Bezier animation -- the old code
  // still ran 8-12 pointless steps for a near-zero-distance move.
  if (dist < 2) {
    await page.mouse.move(x, y).catch(() => {});
    await updateCursorDot(page, x, y);
    page.__cursorPos = { x, y };
    return;
  }

  // Đường đi + tốc độ theo số đo thật (xem xlv1_humanInput.js): 150-530px mất ~0.6-1s, mousemove ~16ms/lần, đôi khi vượt đích chút.
  // `steps` (tham số cũ) không dùng nữa; tham số thứ 5 targetSize = cỡ đích (px) -- đích nhỏ / xa thì đi lâu hơn.
  await require('common/xlv1_humanInput').humanMove(page, start, x, y, targetSize, (px, py) => updateCursorDot(page, px, py));
  page.__cursorPos = { x, y };
}

// FIX: new helper -- checks the things Playwright's own .click() would
// normally check for you (in viewport, not covered by another
// element) before we bypass .click() to do the manual mouse down/up.
// Without this, a covered or off-screen element gets silently
// "clicked" at a coordinate that isn't actually it.
async function ensureActionable(page, locator, box) {
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  // re-measure after scrolling, since the box may have moved
  const freshBox = await locator.boundingBox();
  if (!freshBox) throw new Error('ensureActionable: element has no bounding box after scrolling into view');

  // FIX (round 2): the first pass only checked that *some* element
  // existed at that point, which is true almost always -- it never
  // actually confirmed that element was the target (or inside it).
  // A real overlay/modal/tooltip sitting on top would have passed the
  // old check silently. Now we compare the topmost element at the
  // point against the target node itself.
  //
  // Tâm lấy theo getBoundingClientRect() của CHÍNH phần tử (toạ độ của khung chứa nó) chứ không dùng tâm của boundingBox(): đó là toạ độ của cả trang
  // (boundingBox), mà phần tử nằm trong iframe thì elementFromPoint của iframe tính từ góc iframe -> lệch, báo "bị đè" oan, không click
  // được gì trong iframe. Ở khung chính 2 cách ra cùng 1 điểm.
  const isTopMost = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect(), topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!topEl && (topEl === el || el.contains(topEl));
  }).catch(() => true); // if the check itself fails (e.g. detached node), don't block the click on that

  if (!isTopMost) throw new Error('ensureActionable: target is covered by another element');
  return freshBox;
}

async function clickVisibly(page, locatorOrBox, timeout = 15000) {
  // Đóng hết tab ngoài tab chính (index 0) trước khi click, phòng
  // extension tự ý bật thêm tab giữa chừng -- xem xlv1_ensureSingleTab.js.
  // Giữ lại `page` (tab đang click): click trong tab mới do clickNewTab mở thì không tự đóng mất tab đó.
  await require('common/xlv1_ensureSingleTab').ensureSingleTab(page.context(), undefined, page);

  let box;
  if (locatorOrBox.boundingBox) {
    await locatorOrBox.waitFor({ state: 'visible', timeout });
    box = await locatorOrBox.boundingBox({ timeout });
    if (!box) throw new Error('clickVisibly: target has no bounding box (not visible?)');
    // FIX: this is the actionability check that was missing --
    // scrolls into view and confirms nothing else is sitting on top
    // of the element before we compute a raw coordinate to click.
    //
    // FIX (round 3): "covered by another element" thường là 1 popup/
    // overlay/tooltip VỪA hiện ra (do hover/di chuyển chuột ngay trước
    // đó) đè tạm lên element, không phải element thật sự không click
    // được. Trước khi báo lỗi, né chuột sang 1 điểm NGẪU NHIÊN khác
    // (không đi lại đúng đường cũ vừa làm lộ overlay), đợi 1 chút cho
    // overlay đó tự ổn định/biến mất, rồi đo + kiểm tra lại -- thử tối
    // đa 2 lần trước khi thật sự coi đây là lỗi.
    const MAX_COVERED_RETRIES = 2;
    let coveredErr = null;
    for (let attempt = 0; attempt <= MAX_COVERED_RETRIES; attempt++) {
      try {
        box = await ensureActionable(page, locatorOrBox, box);
        coveredErr = null;
        break;
      } catch (err) {
        const isCoveredErr = /covered by another element/.test(err.message);
        if (!isCoveredErr || attempt === MAX_COVERED_RETRIES) { coveredErr = err; break; }

        const viewport = page.viewportSize() || { width: 1280, height: 800 };
        const awayX = randomBetween(viewport.width * 0.1, viewport.width * 0.9);
        const awayY = randomBetween(viewport.height * 0.1, viewport.height * 0.9);
        await moveMouseVisibly(page, awayX, awayY);
        await page.waitForTimeout(300 + Math.random() * 400);

        // Đo lại box -- phần tử che/layout có thể đã dịch chuyển.
        box = await locatorOrBox.boundingBox({ timeout }).catch(() => box);
        if (!box) { coveredErr = new Error('clickVisibly: target has no bounding box (not visible?)'); break; }
      }
    }
    if (coveredErr) throw coveredErr;

    // FIX (round 2): a disabled element is visible and has a bounding
    // box, so nothing above catches it -- mouse.down()/up() at its
    // coordinates just silently does nothing. Fail loudly instead of
    // leaving the caller to wonder why the form never submitted.
    const enabled = await locatorOrBox.isEnabled().catch(() => true);
    if (!enabled) throw new Error('clickVisibly: target is disabled');
  } else {
    box = locatorOrBox;
  }
  if (!box) throw new Error('clickVisibly: target has no bounding box (not visible?)');

  // Điểm nhấn lệch tâm theo cỡ nút (đo được ~9px), không ra ngoài nút
  const { clickPoint, humanPressMouse } = require('common/xlv1_humanInput');
  const { x, y, size } = clickPoint(box);

  await moveMouseVisibly(page, x, y, undefined, size);
  if (showCursorEnabled()) await page.evaluate(({ x, y }) => {
    const ripple = document.createElement('div');
    ripple.style.cssText = `
      position: fixed; left: ${x}px; top: ${y}px; width: 8px; height: 8px;
      margin: -4px 0 0 -4px; border-radius: 50%;
      background: rgba(255, 70, 70, 0.9); pointer-events: none;
      z-index: 2147483647; transition: width .3s ease-out, height .3s ease-out, margin .3s ease-out, opacity .3s ease-out;
    `;
    document.body.appendChild(ripple);
    requestAnimationFrame(() => {
      ripple.style.width = '36px';
      ripple.style.height = '36px';
      ripple.style.margin = '-18px 0 0 -18px';
      ripple.style.opacity = '0';
    });
    setTimeout(() => ripple.remove(), 320);
  }, { x, y }).catch(() => {});

  if (dryRunEnabled()) {
    const blocked = await dryRunBlockedAt(page, x, y);
    if (blocked) {
      const shot = `data/dryrun-${Date.now()}.png`;
      await page.screenshot({ path: shot }).catch(() => {});
      dryRunLog(`Lẽ ra bấm: ${blocked} tại (${Math.round(x)}, ${Math.round(y)}) | url=${page.url().slice(0, 90)} | ảnh: ${shot} -- KHÔNG bấm`);
      await page.waitForTimeout(250 + Math.random() * 200); // giữ nhịp như vừa bấm
      return true;
    }
  }

  await humanPressMouse(page); // dừng ngắm ~250ms rồi nhấn, giữ 80-125ms (số đo thật)
  return true; // click xong -- lỗi thì đã throw ở trên. Nơi gọi kiểu `clicked = await clickVisibly(...); if (!clicked)` (mở post khi lướt Home, follow_friends) trước đây luôn nhận undefined -> tưởng click hỏng
}

async function typeVisibly(page, locator, text, delay = 70, timeout = 15000) {
  // FIX (round 2): originally used pressSequentially(text, { delay })
  // with one fixed delay for the whole string -- every inter-key gap
  // was identical, which is exactly the kind of uniform timing this
  // whole file is otherwise trying to avoid (see typeWithJitter).
  // Now delay is treated as a center point and jittered per key,
  // keeping the same function signature so existing call sites don't
  // need to change.
  await dryRunGuardTyping(locator); // chạy thử: không gõ mật khẩu/2FA
  await clickVisibly(page, locator, timeout);
  // Nhịp gõ theo số đo thật + kiểu tay của profile (xem xlv1_humanInput.js) -- tham số `delay` cũ không dùng nữa, giữ để không phải sửa nơi gọi.
  await require('common/xlv1_humanInput').humanType(page, text);
}

async function randomTabDelay(page) {
  const delay = Math.random() < 0.15
    ? 300 + Math.random() * 500
    : 70 + Math.random() * 180;
  await page.waitForTimeout(delay);
}

// ---------- Log debug vòng Tab (CHỈ ghi log, không đổi hành vi) ----------
// Bật bằng 1 trong 2 cách: DEBUG_TAB=1 trong .env (cần khởi động lại
// server), HOẶC tạo file rỗng data/DEBUG_TAB (bật/tắt ngay, không cần
// khởi động lại). Mỗi lần nhấn Tab ghi 1 dòng vào data/debug-tab.log + console:
// lần thứ mấy, element đang focus là gì, element cần tìm nằm trong/ngoài/
// chứa chỗ đang focus -- để biết vì sao vòng Tab không dừng.
const DEBUG_TAB_FLAG = require('path').join(__dirname, '..', '..', 'data', 'DEBUG_TAB');
const DEBUG_TAB_LOG = require('path').join(__dirname, '..', '..', 'data', 'debug-tab.log');
const debugTabEnabled = () => process.env.DEBUG_TAB === '1' || require('fs').existsSync(DEBUG_TAB_FLAG);

function debugTabLog(line) {
  const stamped = `${new Date().toLocaleTimeString('en-GB')} ${line}`;
  console.log(`[DEBUG_TAB] ${stamped}`);
  try { require('fs').appendFileSync(DEBUG_TAB_LOG, stamped + '\n'); } catch (_) {}
}

// Mô tả element đang focus + quan hệ với element cần tìm. Không bao giờ
// ghi value của ô input (tránh lộ mật khẩu/2FA vào log).
async function describeFocus(page, locator) {
  const target = await locator.evaluate((el) => {
    const a = document.activeElement;
    const desc = (n) => {
      if (!n) return 'null';
      const role = n.getAttribute && n.getAttribute('role');
      const tid = n.getAttribute && n.getAttribute('data-testid');
      const ac = n.getAttribute && n.getAttribute('autocomplete');
      const type = n.getAttribute && n.getAttribute('type');
      const name = (n.getAttribute && n.getAttribute('aria-label')) || (n.tagName !== 'INPUT' ? (n.innerText || '').trim().slice(0, 30) : '');
      return `<${n.tagName.toLowerCase()}${role ? ` role=${role}` : ''}${tid ? ` testid=${tid}` : ''}${ac ? ` autocomplete=${ac}` : ''}${type ? ` type=${type}` : ''}${n.tabIndex !== undefined ? ` tabindex=${n.tabIndex}` : ''}${name ? ` "${name.replace(/\s+/g, ' ')}"` : ''}>`;
    };
    let rel = 'ngoài';
    if (a === el) rel = 'TRÙNG';
    else if (a && el.contains(a)) rel = 'focus nằm TRONG target';
    else if (a && a.contains(el)) rel = 'focus BAO target';
    return `focus=${desc(a)} | target=${desc(el)} | quan hệ: ${rel}`;
  }, undefined, { timeout: 2000 }).catch((e) => `không đọc được target (${(e.message || '').split('\n')[0].slice(0, 80)})`);
  return `${target} | url=${page.url().slice(0, 80)}`;
}

async function focusFieldVaried(page, locator, timeout = 15000) {
  await locator.waitFor({ state: 'visible', timeout });

  const method = Math.random() < 0.5 ? 'click' : 'tab';

  if (method === 'click') {
    await clickVisibly(page, locator, timeout);
    return 'click';
  }

  const maxTabs = 25;
  const dbg = debugTabEnabled();
  if (dbg) debugTabLog(`focusField BẮT ĐẦU (max ${maxTabs}) ${await describeFocus(page, locator)}`);
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab');
    await randomTabDelay(page);
    const isFocused = await locator.evaluate((el) => el === document.activeElement).catch(() => false);
    if (dbg) debugTabLog(`focusField Tab ${i + 1}/${maxTabs} ${await describeFocus(page, locator)}`);
    if (isFocused) return 'tab';
  }
  if (dbg) debugTabLog(`focusField HẾT ${maxTabs} Tab không trúng -> click-fallback`);
  await clickVisibly(page, locator, timeout);
  return 'click-fallback';
}

async function confirmStepVaried(page, buttonLocator, timeout = 15000) {
  await buttonLocator.waitFor({ state: 'visible', timeout });

  const method = ['click', 'enter', 'tab-enter'][Math.floor(Math.random() * 3)];

  if (method === 'click') {
    await clickVisibly(page, buttonLocator, timeout);
    return 'click';
  }

  if (method === 'enter') {
    // FIX: previously pressed Enter unconditionally, with no check on
    // what actually had focus. If focus was sitting in a text field
    // (e.g. right after typing), Enter could submit the wrong form,
    // insert a newline, or trigger an unrelated default button.
    const alreadyFocused = await buttonLocator.evaluate((el) => el === document.activeElement).catch(() => false);
    if (alreadyFocused) {
      await page.keyboard.press('Enter');
      return 'enter';
    }
    // not focused on the target -- fall through to the tab-to-find-it path
  }

  const maxTabs = 15;
  const dbg = debugTabEnabled();
  let focused = await buttonLocator.evaluate((el) => el === document.activeElement).catch(() => false);
  if (dbg) debugTabLog(`confirmStep BẮT ĐẦU (method=${method}, max ${maxTabs}) ${await describeFocus(page, buttonLocator)}`);
  for (let i = 0; i < maxTabs && !focused; i++) {
    await page.keyboard.press('Tab');
    await randomTabDelay(page);
    focused = await buttonLocator.evaluate((el) => el === document.activeElement).catch(() => false);
    if (dbg) debugTabLog(`confirmStep Tab ${i + 1}/${maxTabs} ${await describeFocus(page, buttonLocator)}`);
  }
  if (dbg && !focused) debugTabLog(`confirmStep HẾT ${maxTabs} Tab không trúng -> click-fallback`);
  if (focused) {
    await page.keyboard.press('Enter');
    return 'tab-enter';
  }
  await clickVisibly(page, buttonLocator, timeout);
  return 'tab-enter-fallback-click';
}

async function typeWithJitter(page, locator, text, minDelay = 40, maxDelay = 160, timeout = 15000) {
  await locator.waitFor({ state: 'visible', timeout });
  await dryRunGuardTyping(locator); // chạy thử: không gõ mật khẩu/2FA
  await locator.focus(); // trước đây pressSequentially tự focus -- giữ nguyên hành vi đó
  // Nhịp gõ theo số đo thật (xem xlv1_humanInput.js) -- minDelay/maxDelay cũ không dùng nữa, giữ để không phải sửa nơi gọi.
  await require('common/xlv1_humanInput').humanType(page, text);
}

async function humanPause(page, minMs = 500, maxMs = 1600) {
  const totalMs = minMs + Math.random() * (maxMs - minMs);

  // Trước đây đây là page.waitForTimeout() thuần -- chuột đứng im
  // TUYỆT ĐỐI suốt cả khoảng này, kể cả những lần pause dài gần 1.6s.
  // Con người thật gần như không bao giờ để chuột bất động lâu như
  // vậy dù không định click gì -- vài hệ thống anti-bot chấm điểm dựa
  // trên đúng kiểu "khoảng lặng chuột" này. Chèn 1-2 lần rung nhẹ
  // trong lúc chờ, dùng LẠI moveMouseVisibly() đã có (đường cong +
  // easing + overshoot ngẫu nhiên) thay vì viết cơ chế di chuyển mới.
  if (!page.__cursorPos) {
    // Chưa có vị trí chuột thật nào trước đó (chưa từng click/move) --
    // rung ở đây sẽ làm chuột "từ hư không" nhảy vào giữa màn hình,
    // giả hơn là cứ đứng yên. Chỉ rung khi đã có vị trí thật để rung
    // QUANH nó.
    await page.waitForTimeout(totalMs);
    return;
  }

  // Pause càng ngắn thì càng ít lý do để rung (con người cũng không
  // kịp "nhấp nhổm" chuột trong nửa giây) -- xác suất/số lần rung tăng
  // dần theo độ dài của pause.
  const jiggleCount = totalMs < 700
    ? (Math.random() < 0.3 ? 1 : 0)
    : (Math.random() < 0.55 ? 1 : 2);

  if (jiggleCount === 0) {
    await page.waitForTimeout(totalMs);
    return;
  }

  const viewport = page.viewportSize() || { width: 1280, height: 800 };
  const segments = jiggleCount + 1;
  let used = 0;

  for (let i = 0; i < jiggleCount; i++) {
    const segmentMs = totalMs / segments;
    await page.waitForTimeout(segmentMs);
    used += segmentMs;

    // Rung nhẹ 15-50px quanh vị trí HIỆN TẠI -- không đi xa, không
    // băng qua phần tử khác trên trang, chỉ đủ để không đứng yên tuyệt
    // đối. Kẹp trong viewport để không móc chuột ra ngoài màn hình.
    const cur = page.__cursorPos;
    const angle = Math.random() * Math.PI * 2;
    const radius = 15 + Math.random() * 35;
    const targetX = Math.min(Math.max(cur.x + Math.cos(angle) * radius, 10), viewport.width - 10);
    const targetY = Math.min(Math.max(cur.y + Math.sin(angle) * radius, 10), viewport.height - 10);

    await moveMouseVisibly(page, targetX, targetY);
  }

  await page.waitForTimeout(Math.max(0, totalMs - used));
}

module.exports = {
  waitAndScreenshot,
  getPageInfo,
  totp,
  showVisibleCursor,
  moveMouseVisibly,
  clickVisibly,
  typeVisibly,
  focusFieldVaried,
  confirmStepVaried,
  typeWithJitter,
  humanPause,
};