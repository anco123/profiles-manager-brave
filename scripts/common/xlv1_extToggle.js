// Bật / tắt 1 extension của profile đang chạy BẰNG GIAO DIỆN brave://extensions (mở tab mới, bấm công tắc như người, đóng tab).
// Dùng cho extension "bật khi cần" (VD YesCaptcha): ngày thường TẮT -> web không dò ra (đã đo: tắt thì fetch
// chrome-extension://<ID>/... báo không thấy, bật thì HTTP 200). Brave NHỚ trạng thái tắt qua các lần mở profile.
//
// Cách dùng (trong script):
//   const { setExtensionEnabled, YESCAPTCHA_ID } = require('common/xlv1_extToggle');
//   await setExtensionEnabled(context, YESCAPTCHA_ID, true, log);   // gặp captcha: bật
//   await page.reload();                                            // extension chỉ chèn vào trang tải SAU khi bật
//   ... chờ captcha được giải ...
//   await setExtensionEnabled(context, YESCAPTCHA_ID, false, log);  // xong thì tắt lại
// Trả về true nếu cuối cùng đúng trạng thái muốn, false nếu không làm được (không throw).
const { useLog, waitEl, clickEl, pause } = require('./xlv1_actions');

const YESCAPTCHA_ID = 'jiofmdifioeejeilfkpegipdjiopiekl';

// Công tắc của 1 extension trên trang brave://extensions (Playwright tự xuyên shadow DOM). id = ID extension (thuộc tính id của thẻ).
const toggleOf = (page, extId) => page.locator(`extensions-item#${extId} #enableToggle`);

// Đọc trạng thái công tắc như mắt nhìn: thuộc tính checked của cr-toggle (Brave tô màu theo đúng giá trị này)
const isOn = async (toggle) => toggle.evaluate((e) => Boolean(e.checked)).catch(() => null);

async function setExtensionEnabled(context, extId, on, log = console.log) {
  useLog(log);
  const tab = await context.newPage();
  try {
    await tab.goto('brave://extensions/');
    const toggle = toggleOf(tab, extId);
    if (!(await waitEl(toggle, 15000))) {
      log(`[extToggle] không thấy extension ${extId} trên brave://extensions (chưa nạp vào profile này?)`);
      return false;
    }
    if ((await isOn(toggle)) === on) return true;
    await pause(tab, 400, 1100);
    await clickEl(toggle);
    for (let i = 0; i < 20; i++) {
      if ((await isOn(toggle)) === on) {
        log(`[extToggle] đã ${on ? 'BẬT' : 'TẮT'} extension ${extId}`);
        await pause(tab, 300, 900);
        return true;
      }
      await tab.waitForTimeout(250);
    }
    log(`[extToggle] bấm rồi nhưng công tắc chưa đổi sang ${on ? 'BẬT' : 'TẮT'}`);
    return false;
  } catch (e) {
    log(`[extToggle] lỗi: ${e.message}`);
    return false;
  } finally {
    await tab.close().catch(() => {});
  }
}

module.exports = { setExtensionEnabled, YESCAPTCHA_ID };
